import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { DocSettings } from '../engine/types'
import { readDoc } from './read'

export interface Doc {
  id: string
  title: string
  content: string
  settings: DocSettings
  createdAt: number
  updatedAt: number
  /** in the bin since; kept for a while so that it can come back */
  deletedAt?: number
}

/** A picture or a font. Private windows of Safari refuse a Blob, but take the bytes in it. */
interface StoredFile {
  id: string
  createdAt: number
  blob?: Blob
  bytes?: ArrayBuffer
  type?: string
}

export interface StoredFont {
  id: string
  name: string
  blob: Blob
}

interface Schema extends DBSchema {
  docs: { key: string; value: Doc; indexes: { updatedAt: number } }
  images: { key: string; value: StoredFile }
  fonts: { key: string; value: StoredFile & { name: string } }
}

type Database = IDBPDatabase<Schema>

// ── the connection ──

const connect = async () =>
  openDB<Schema>('longcard', 2, {
    upgrade(d, old) {
      if (old < 1) {
        d.createObjectStore('docs', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt')
        d.createObjectStore('images', { keyPath: 'id' })
      }
      // version history is gone: autosave and undo cover it
      const names = d.objectStoreNames as unknown as DOMStringList
      if (names.contains('versions')) d.deleteObjectStore('versions' as never)
      if (!names.contains('fonts')) d.createObjectStore('fonts', { keyPath: 'id' })
    },
    // a later version of the app, in another tab, cannot start before this lets go
    blocking: (_was, _next, e) => (e.target as IDBDatabase).close(),
  })

/** What is the matter, as far as people can do something about it. */
export type Trouble = 'full' | 'blocked' | 'other'

const isFull = (e: unknown) => (e as Error | null)?.name === 'QuotaExceededError'

/** Has the browser been told to keep nothing at all? */
function blocked() {
  try {
    return !localStorage
  } catch {
    return true
  }
}

/** The database did not do its work; nothing is wrong with what it was given. */
export class StoreError extends Error {
  readonly why: Trouble
  constructor(cause: unknown) {
    super(String(cause), { cause })
    this.why = isFull(cause) ? 'full' : blocked() ? 'blocked' : 'other'
  }
}

const SILENCE = new Error('the database does not answer')

/** Some databases never answer. One that did while the page was busy is heard all the same. */
function soon<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, no) => (timer = setTimeout(() => (timer = setTimeout(no, 100, SILENCE)), 4000)))
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

let link: Promise<Database> | null = null

/**
 * Let the database do something. iPhones cut the connection of a page in the
 * background, and it never comes back by itself: open another, try once more.
 */
async function use<T>(work: (d: Database) => Promise<T>): Promise<T> {
  for (let again = false; ; again = true) {
    const mine = (link ??= connect())
    try {
      return await soon(mine.then(work))
    } catch (e) {
      if (link === mine) link = null
      mine.then((d) => d.close(), () => undefined)
      if (again || isFull(e) || e === SILENCE) throw new StoreError(e)
    }
  }
}

/** Everything there is of one kind. A damaged record does not hide the others. */
async function all<S extends 'docs' | 'fonts'>(d: Database, store: S) {
  try {
    return await d.getAll(store)
  } catch {
    const keys = await d.getAllKeys(store)
    return (await Promise.all(keys.map((k) => d.get(store, k).catch(() => undefined)))).flatMap((x) => x ?? [])
  }
}

// ── the other tabs ──

let channel: BroadcastChannel | undefined

/** Hear of it when another tab has stored a text. */
export function onOtherTab(f: () => void) {
  try {
    channel = new BroadcastChannel('longcard')
    channel.onmessage = f
  } catch {
    /* no site data, so there is nothing to hear of */
  }
}

const tell = () => channel?.postMessage('texts')

// ── texts ──

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

/** The texts that can be read, newest first. A damaged one stays where it is. */
export async function listDocs(): Promise<Doc[]> {
  const found = await use((d) => all(d, 'docs'))
  return found.flatMap((x) => readDoc(x) ?? []).sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function putDoc(doc: Doc) {
  await use((d) => d.put('docs', doc))
  tell()
}

/** Look at what is stored under this id and store what `f` makes of it, with nothing in between. */
export async function updateDoc(id: string, f: (now: Doc | null) => Doc) {
  const r = await use(async (d) => {
    const tx = d.transaction('docs', 'readwrite')
    tx.done.catch(() => undefined) // the read says what went wrong, if it did
    const now = readDoc(await tx.store.get(id))
    const next = f(now)
    await Promise.all([tx.store.put(next), tx.done])
    return { now, next }
  })
  tell()
  return r
}

/** False when `may` does not agree with what is stored: then it stays. */
export async function deleteDoc(id: string, may: (now: Doc) => boolean): Promise<boolean> {
  const gone = await use(async (d) => {
    const tx = d.transaction('docs', 'readwrite')
    tx.done.catch(() => undefined)
    const now = readDoc(await tx.store.get(id))
    const ok = !now || may(now)
    if (ok) await tx.store.delete(id)
    await tx.done
    return ok
  })
  tell()
  return gone
}

// ── pictures and fonts ──

const blobOf = (f: StoredFile) => f.blob ?? new Blob([f.bytes!], { type: f.type })

async function putFile(store: 'images' | 'fonts', about: { id: string; name?: string }, blob: Blob) {
  const put = (file: Partial<StoredFile>) => use((d) => d.put(store, { ...about, createdAt: Date.now(), ...file } as StoredFile & { name: string }))
  try {
    await put({ blob })
  } catch (e) {
    if ((e as StoreError).why === 'full') throw e
    await put({ type: blob.type, bytes: await blob.arrayBuffer() })
  }
}

export async function putImage(blob: Blob): Promise<string> {
  const id = uid().replace(/-/g, '').slice(0, 16)
  await putFile('images', { id }, blob)
  return id
}

export const putImageAs = (id: string, blob: Blob) => putFile('images', { id }, blob)

export async function getImageBlob(id: string): Promise<Blob | undefined> {
  const f = await use((d) => d.get('images', id))
  return f && blobOf(f)
}

/**
 * Let go of pictures from before `day` that no stored text uses, nor anything
 * in `unsaved`: of all there are, or of these.
 */
export const dropImages = (unsaved: string, day: number, ids?: string[]) =>
  use(async (d) => {
    const tx = d.transaction(['docs', 'images'], 'readwrite')
    tx.done.catch(() => undefined)
    const images = tx.objectStore('images')
    const used = JSON.stringify(await tx.objectStore('docs').getAll()) + unsaved
    for (const id of ids ?? (await images.getAllKeys())) {
      if (used.includes(id)) continue
      const f = await images.get(id)
      if (f && f.createdAt < day) await images.delete(id)
    }
    await tx.done
  })

export async function listFontBlobs(): Promise<StoredFont[]> {
  return (await use((d) => all(d, 'fonts'))).map((f) => ({ id: f.id, name: f.name, blob: blobOf(f) }))
}

export const putFont = ({ id, name, blob }: StoredFont) => putFile('fonts', { id, name }, blob)

export const deleteFont = (id: string) => use((d) => d.delete('fonts', id))
