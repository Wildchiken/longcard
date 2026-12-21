import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { DocSettings } from '../engine/types'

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

export interface StoredImage {
  id: string
  blob: Blob
  createdAt: number
}

export interface StoredFont {
  id: string
  name: string
  blob: Blob
  createdAt: number
}

interface Schema extends DBSchema {
  docs: { key: string; value: Doc; indexes: { updatedAt: number } }
  images: { key: string; value: StoredImage }
  fonts: { key: string; value: StoredFont }
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null

function db() {
  if (!dbp) {
    dbp = openDB<Schema>('longcard', 2, {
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
    })
  }
  return dbp
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

export async function listDocs(): Promise<Doc[]> {
  const all = await (await db()).getAllFromIndex('docs', 'updatedAt')
  return all.reverse()
}

export async function getDoc(id: string) {
  return (await db()).get('docs', id)
}

export async function putDoc(doc: Doc) {
  await (await db()).put('docs', doc)
}

export async function deleteDoc(id: string) {
  await (await db()).delete('docs', id)
}

export async function putImage(blob: Blob): Promise<string> {
  const id = uid().replace(/-/g, '').slice(0, 16)
  await (await db()).put('images', { id, blob, createdAt: Date.now() })
  return id
}

export async function putImageAs(id: string, blob: Blob) {
  await (await db()).put('images', { id, blob, createdAt: Date.now() })
}

export async function deleteImage(id: string) {
  await (await db()).delete('images', id)
}

export async function getImageBlob(id: string): Promise<Blob | undefined> {
  return (await (await db()).get('images', id))?.blob
}

export async function listFontBlobs(): Promise<StoredFont[]> {
  return (await db()).getAll('fonts')
}

export async function putFont(f: StoredFont) {
  await (await db()).put('fonts', f)
}

export async function deleteFont(id: string) {
  await (await db()).delete('fonts', id)
}
