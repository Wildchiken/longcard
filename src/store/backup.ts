import { strFromU8, strToU8, unzip, zip, type AsyncZippable } from 'fflate'
import { retryFailedImages } from '../engine/images'
import { DEFAULT_SETTINGS } from '../engine/types'
import { sanitizeSpec } from '../style/spec'
import { getImageBlob, listDocs, listFontBlobs, putDoc, putFont, putImageAs, type Doc } from './db'
import { imageIds } from './imageids'
import { readTemplates, writeTemplates, type Template } from './styles'

// A backup is one zip: every text, its pictures, saved templates and uploaded
// fonts. Bringing one back only ever adds; nothing here is overwritten.

const KIND = 'longcard-backup'
const ID = /^[\w-]{1,80}$/

interface FileEntry {
  id: string
  type: string
  name?: string
}

interface Manifest {
  kind: typeof KIND
  version: 1
  savedAt: number
  docs: Doc[]
  images: FileEntry[]
  templates: Template[]
  fonts: FileEntry[]
}

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer())

export async function makeBackup(now = Date.now()): Promise<{ file: File; docs: number }> {
  const docs = (await listDocs()).filter((d) => !d.deletedAt && d.content.trim())
  const files: AsyncZippable = {}
  const images: FileEntry[] = []
  for (const id of new Set(docs.flatMap((d) => imageIds(d.content)))) {
    const blob = await getImageBlob(id)
    if (!blob) continue
    images.push({ id, type: blob.type })
    files['images/' + id] = [await bytes(blob), { level: 0 }] // pictures are compressed already
  }
  const fonts: FileEntry[] = []
  for (const f of await listFontBlobs()) {
    fonts.push({ id: f.id, type: f.blob.type, name: f.name })
    files['fonts/' + f.id] = await bytes(f.blob)
  }
  const manifest: Manifest = { kind: KIND, version: 1, savedAt: now, docs, images, templates: readTemplates(), fonts }
  files['longcard.json'] = strToU8(JSON.stringify(manifest))
  const data = await new Promise<Uint8Array>((res, rej) => zip(files, (e, d) => (e ? rej(e) : res(d))))
  const d = new Date(now)
  const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
  return { file: new File([data as BlobPart], `longcard-${day}.zip`, { type: 'application/zip' }), docs: docs.length }
}

function readDoc(x: unknown): Doc | null {
  const d = x as Partial<Doc> | null
  if (!d || typeof d.id !== 'string' || !ID.test(d.id) || typeof d.content !== 'string') return null
  const s = (d.settings ?? {}) as Doc['settings']
  const style = sanitizeSpec(s.style)
  const at = Number(d.updatedAt) || Date.now()
  return {
    id: d.id,
    title: String(d.title ?? '').slice(0, 80),
    content: d.content,
    settings: { ...DEFAULT_SETTINGS, ...s, ...(style ? { style } : { style: DEFAULT_SETTINGS.style, styleId: DEFAULT_SETTINGS.styleId }) },
    createdAt: Number(d.createdAt) || at,
    updatedAt: at,
  }
}

/** Read a backup in. Returns how many texts were added; throws when the file is not a backup. */
export async function restoreBackup(file: Blob): Promise<{ added: number; same: number; fonts: number }> {
  const data = await bytes(file)
  const entries = await new Promise<Record<string, Uint8Array>>((res, rej) => unzip(data, (e, d) => (e ? rej(e) : res(d))))
  const m = JSON.parse(strFromU8(entries['longcard.json'] ?? strToU8('null'))) as Manifest | null
  if (m?.kind !== KIND || !Array.isArray(m.docs)) throw new Error('not a backup')

  // pictures first, so that no text is ever there without them
  for (const im of m.images ?? []) {
    const raw = entries['images/' + im.id]
    if (!raw || !ID.test(im.id) || !/^image\//.test(im.type) || (await getImageBlob(im.id))) continue
    await putImageAs(im.id, new Blob([raw as BlobPart], { type: im.type }))
  }
  retryFailedImages()

  const here = new Map((await listDocs()).map((d) => [d.id, d]))
  let added = 0
  let same = 0
  for (const x of m.docs) {
    const d = readDoc(x)
    if (!d) continue
    const cur = here.get(d.id)
    if (cur && cur.content === d.content) {
      if (cur.deletedAt) {
        await putDoc({ ...cur, deletedAt: undefined })
        added++
      } else same++
      continue
    }
    // both changed since: keep the one here, add the other beside it. The id
    // comes from the date, so reading the same backup twice adds nothing.
    const id = cur ? `${d.id}-${d.updatedAt.toString(36)}`.slice(0, 80) : d.id
    const copy = cur && here.get(id)
    if (copy && !copy.deletedAt) {
      same++
      continue
    }
    await putDoc({ ...d, id })
    added++
  }

  const have = readTemplates()
  const ids = new Set(have.map((t) => t.id))
  const templates = (Array.isArray(m.templates) ? m.templates : []).flatMap((t) => {
    const spec = sanitizeSpec(t?.spec)
    return spec && typeof t.id === 'string' && ID.test(t.id) && !ids.has(t.id) ? [{ id: t.id, spec, createdAt: Number(t.createdAt) || 0 }] : []
  })
  if (templates.length) writeTemplates([...have, ...templates])

  const known = new Set((await listFontBlobs()).map((f) => f.id))
  let fonts = 0
  for (const f of m.fonts ?? []) {
    const raw = entries['fonts/' + f.id]
    if (!raw || !ID.test(f.id) || known.has(f.id)) continue
    await putFont({ id: f.id, name: String(f.name ?? f.id).slice(0, 30), blob: new Blob([raw as BlobPart], { type: f.type }), createdAt: Date.now() })
    fonts++
  }
  return { added, same, fonts }
}
