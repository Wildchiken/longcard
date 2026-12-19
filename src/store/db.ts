import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { DocSettings } from '../engine/types'

export interface Doc {
  id: string
  title: string
  content: string
  settings: DocSettings
  createdAt: number
  updatedAt: number
}

export interface Version {
  id: string
  docId: string
  title: string
  content: string
  settings: DocSettings
  createdAt: number
  reason: 'auto' | 'manual' | 'export' | 'restore'
}

export interface StoredImage {
  id: string
  blob: Blob
  createdAt: number
}

interface Schema extends DBSchema {
  docs: { key: string; value: Doc; indexes: { updatedAt: number } }
  versions: { key: string; value: Version; indexes: { docId: string } }
  images: { key: string; value: StoredImage }
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null

function db() {
  if (!dbp) {
    dbp = openDB<Schema>('longcard', 1, {
      upgrade(d) {
        d.createObjectStore('docs', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt')
        d.createObjectStore('versions', { keyPath: 'id' }).createIndex('docId', 'docId')
        d.createObjectStore('images', { keyPath: 'id' })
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
  const d = await db()
  const tx = d.transaction(['docs', 'versions'], 'readwrite')
  await tx.objectStore('docs').delete(id)
  const vs = tx.objectStore('versions')
  for (const key of await vs.index('docId').getAllKeys(id)) await vs.delete(key)
  await tx.done
}

export async function listVersions(docId: string): Promise<Version[]> {
  const all = await (await db()).getAllFromIndex('versions', 'docId', docId)
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

const KEEP_VERSIONS = 40

export async function addVersion(v: Version) {
  const d = await db()
  await d.put('versions', v)
  const all = await listVersions(v.docId)
  // keep manual saves longer than automatic ones
  const autos = all.filter((x) => x.reason !== 'manual')
  for (const old of autos.slice(KEEP_VERSIONS)) await d.delete('versions', old.id)
}

export async function putImage(blob: Blob): Promise<string> {
  const id = uid().replace(/-/g, '').slice(0, 16)
  await (await db()).put('images', { id, blob, createdAt: Date.now() })
  return id
}

export async function getImageBlob(id: string): Promise<Blob | undefined> {
  return (await (await db()).get('images', id))?.blob
}
