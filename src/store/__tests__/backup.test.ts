import { strToU8, zipSync } from 'fflate'
import { beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../engine/types'
import type { Doc } from '../db'

const db = vi.hoisted(() => ({ texts: new Map<string, Doc>(), pictures: new Map<string, Blob>() }))
vi.mock('../db', () => ({
  StoreError: Error,
  uid: () => crypto.randomUUID(),
  listDocs: async () => [...db.texts.values()],
  putDoc: async (d: Doc) => void db.texts.set(d.id, d),
  getImageBlob: async (id: string) => (id === 'unread' ? Promise.reject(new Error('no connection')) : db.pictures.get(id)),
  putImageAs: async (id: string, b: Blob) => void db.pictures.set(id, b),
  listFontBlobs: async () => [],
}))
import { makeBackup, restoreBackup } from '../backup'
import { useDocs } from '../docs'

const doc = (id: string, content: string, more = {}): Doc => ({ id, title: content, content, settings: DEFAULT_SETTINGS, createdAt: 1, updatedAt: 2, ...more })

beforeEach(() => {
  db.texts.clear()
  db.pictures.clear()
})

it('takes along what is here, saved or not, and says what is missing', async () => {
  db.pictures.set('p1', new Blob(['x'], { type: 'image/png' }))
  useDocs.setState({ docs: [doc('a', '还没存上 ![](lc:p1) ![](lc:unread) ![](lc:gone)'), doc('b', ' ')] })
  const { file, docs, lost } = await makeBackup()
  expect([docs, lost]).toEqual([1, 1])
  db.pictures.clear()
  expect(await restoreBackup(file)).toMatchObject({ added: 1, same: 0 })
  expect(db.texts.get('a')!.content).toContain('还没存上')
  expect([...db.pictures.keys()]).toEqual(['p1'])
})

it('does not let a wrong value in', async () => {
  const docs = [doc('a', '一', { settings: { ...DEFAULT_SETTINGS, watermark: 5, signature: null } }), { id: 'a b', content: 'x' }, { id: 'c' }, null]
  const file = new Blob([zipSync({ 'longcard.json': strToU8(JSON.stringify({ kind: 'longcard-backup', docs })) }) as BlobPart])
  expect(await restoreBackup(file)).toMatchObject({ added: 1 })
  expect(db.texts.get('a')!.settings).toEqual(DEFAULT_SETTINGS)
})
