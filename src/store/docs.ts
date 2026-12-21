import { create } from 'zustand'
import { docTitle } from '../engine/parse'
import { DEFAULT_SETTINGS, type DocSettings } from '../engine/types'
import { moveOn } from '../style/legacy'
import { presetById } from '../style/presets'
import { sanitizeSpec } from '../style/spec'
import { imageIds } from './imageids'
import { deleteDoc, deleteImage, getDoc, listDocs, putDoc, uid, type Doc } from './db'
import { SAMPLE_EN, SAMPLE_ZH } from './sample'
import { defaultStyle } from './styles'

const LAST_KEY = 'lc.lastDoc'
const DEFAULTS_KEY = 'lc.defaults'

type Carry = Pick<DocSettings, 'mode' | 'ratio' | 'signature' | 'showSignature' | 'pageNumbers' | 'cover' | 'showDate' | 'watermark'>

function savedDefaults(): Partial<Carry> {
  try {
    return JSON.parse(localStorage.getItem(DEFAULTS_KEY) || '{}')
  } catch {
    return {}
  }
}

function rememberDefaults(s: DocSettings) {
  // new documents keep your signature, watermark and output choices
  const { mode, ratio, signature, showSignature, pageNumbers, cover, showDate, watermark } = s
  localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ mode, ratio, signature, showSignature, pageNumbers, cover, showDate, watermark }))
}

// documents from the first rewrite named a theme instead of carrying a style
const OLD_THEMES: Record<string, string> = {
  folio: 'cover',
  weekly: 'cover',
  journal: 'book',
  kraft: 'book',
  plain: 'book',
  night: 'book',
  poster: 'cover',
  riso: 'cover',
}

// styles from the previous version: [new style, palette index]
const RETIRED: Record<string, [string, number?]> = {
  paper: ['book', 1],
  folio: ['cover'],
  night: ['book', 3],
  journal: ['book'],
}

function migrate(doc: Doc): Doc {
  const s = doc.settings as DocSettings & { themeId?: string }
  const spec = sanitizeSpec(s.style)
  const gone = RETIRED[s.styleId]
  if (spec && gone) {
    const p = presetById(gone[0])!
    const colors = gone[1] === undefined ? p.spec.colors : p.palettes[gone[1]].colors
    return { ...doc, settings: { ...DEFAULT_SETTINGS, ...s, styleId: p.id, style: { ...p.spec, colors }, fontScale: 1 } }
  }
  if (spec) return { ...doc, settings: { ...DEFAULT_SETTINGS, ...s, style: moveOn(s.styleId, spec), fontScale: 1 } }
  const p = presetById(OLD_THEMES[s.themeId ?? ''] ?? '') ?? presetById(DEFAULT_SETTINGS.styleId)!
  const { themeId: _drop, ...rest } = s
  void _drop
  return { ...doc, settings: { ...DEFAULT_SETTINGS, ...rest, styleId: p.id, style: p.spec, fontScale: 1 } }
}

function makeDoc(content: string): Doc {
  const now = Date.now()
  return {
    id: uid(),
    title: docTitle(content),
    content,
    settings: { ...DEFAULT_SETTINGS, ...savedDefaults(), ...defaultStyle() },
    createdAt: now,
    updatedAt: now,
  }
}

interface State {
  ready: boolean
  doc: Doc | null
  docs: Doc[]
  /** deleted texts, newest first */
  bin: Doc[]
  dirty: boolean
  saveFailed: boolean
  init: (lang: 'zh' | 'en') => Promise<void>
  open: (id: string) => Promise<void>
  create: (content?: string) => Promise<void>
  duplicate: (id: string) => Promise<void>
  /** Move to the bin. Resolves to false when there was nothing in it to keep. */
  remove: (id: string) => Promise<boolean>
  restore: (id: string) => Promise<void>
  erase: (id: string) => Promise<void>
  /** Read everything from the store again, after a backup came in. */
  reload: () => Promise<void>
  setContent: (content: string) => void
  setSettings: (patch: Partial<DocSettings>) => void
  flush: () => Promise<void>
}

/** Deleted texts stay in the bin this long. */
export const BIN_DAYS = 30

/** Remove a text for good, with the pictures no other text uses. */
async function eraseDoc(doc: Doc) {
  await deleteDoc(doc.id)
  const used = new Set((await listDocs()).flatMap((d) => imageIds(d.content)))
  for (const id of imageIds(doc.content)) if (!used.has(id)) await deleteImage(id)
}

const byDate = (a: Doc, b: Doc) => b.updatedAt - a.updatedAt
const byDeleted = (a: Doc, b: Doc) => b.deletedAt! - a.deletedAt!

let askedToKeep = false
/** Ask the browser not to clear the texts when the disk runs low. */
function keepStorage() {
  if (askedToKeep) return
  askedToKeep = true
  void navigator.storage?.persist?.().catch(() => undefined)
}

let saveTimer: ReturnType<typeof setTimeout> | null = null

export const useDocs = create<State>((set, get) => {
  const scheduleSave = () => {
    set({ dirty: true })
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().flush(), 600)
  }

  return {
    ready: false,
    doc: null,
    docs: [],
    bin: [],
    dirty: false,
    saveFailed: false,

    async init(lang) {
      const all = (await listDocs()).map(migrate)
      let docs = all.filter((d) => !d.deletedAt)
      const old = Date.now() - BIN_DAYS * 86_400_000
      const bin = all.filter((d) => d.deletedAt && d.deletedAt >= old).sort(byDeleted)
      for (const d of all) if (d.deletedAt && d.deletedAt < old) void eraseDoc(d)
      if (!docs.length) {
        const d = makeDoc(bin.length ? '' : lang === 'zh' ? SAMPLE_ZH : SAMPLE_EN)
        await putDoc(d)
        docs = [d]
      }
      const last = localStorage.getItem(LAST_KEY)
      const doc = docs.find((d) => d.id === last) ?? docs[0]
      set({ docs, doc, bin, ready: true })
      for (const ev of ['pagehide', 'visibilitychange'] as const)
        window.addEventListener(ev, () => {
          if (ev === 'pagehide' || document.visibilityState === 'hidden') void get().flush()
        })
    },

    async open(id) {
      await get().flush()
      const raw = await getDoc(id)
      if (!raw) return
      localStorage.setItem(LAST_KEY, id)
      set({ doc: migrate(raw) })
    },

    async create(content = '') {
      await get().flush()
      const d = makeDoc(content)
      await putDoc(d)
      localStorage.setItem(LAST_KEY, d.id)
      set({ doc: d, docs: [d, ...get().docs] })
    },

    async duplicate(id) {
      await get().flush()
      const from = get().docs.find((d) => d.id === id)
      if (!from) return
      const now = Date.now()
      const d: Doc = { ...from, id: uid(), createdAt: now, updatedAt: now }
      await putDoc(d)
      localStorage.setItem(LAST_KEY, d.id)
      set({ doc: d, docs: [d, ...get().docs] })
    },

    async remove(id) {
      // save first: a late save would bring the text back to the list
      await get().flush()
      const gone = get().docs.find((d) => d.id === id)
      if (!gone) return false
      const keep = !!gone.content.trim()
      if (keep) {
        const binned = { ...gone, deletedAt: Date.now() }
        await putDoc(binned)
        set({ bin: [binned, ...get().bin] })
      } else await deleteDoc(id)
      const docs = get().docs.filter((d) => d.id !== id)
      if (get().doc?.id === id) {
        if (docs.length) {
          set({ docs })
          await get().open(docs[0].id)
        } else {
          const d = makeDoc('')
          await putDoc(d)
          set({ docs: [d], doc: d })
        }
      } else set({ docs })
      return keep
    },

    async restore(id) {
      const d = get().bin.find((x) => x.id === id)
      if (!d) return
      const back = { ...d }
      delete back.deletedAt
      await putDoc(back)
      set({ bin: get().bin.filter((x) => x.id !== id), docs: [back, ...get().docs].sort(byDate) })
      await get().open(id)
    },

    async erase(id) {
      const d = get().bin.find((x) => x.id === id)
      if (!d) return
      await get().flush() // a picture may just have been copied out of it
      await eraseDoc(d)
      set({ bin: get().bin.filter((x) => x.id !== id) })
    },

    async reload() {
      await get().flush()
      const all = (await listDocs()).map(migrate)
      set({ docs: all.filter((d) => !d.deletedAt), bin: all.filter((d) => d.deletedAt).sort(byDeleted) })
    },

    setContent(content) {
      const doc = get().doc
      if (!doc || doc.content === content) return
      set({ doc: { ...doc, content, title: docTitle(content), updatedAt: Date.now() } })
      scheduleSave()
    },

    setSettings(patch) {
      const doc = get().doc
      if (!doc) return
      const settings = { ...doc.settings, ...patch }
      rememberDefaults(settings)
      set({ doc: { ...doc, settings, updatedAt: Date.now() } })
      scheduleSave()
    },

    async flush() {
      if (saveTimer) {
        clearTimeout(saveTimer)
        saveTimer = null
      }
      const doc = get().doc
      if (!doc || !get().dirty) return
      try {
        await putDoc(doc)
      } catch {
        set({ saveFailed: true })
        return
      }
      keepStorage()
      // typing may have gone on while this was being written
      set({ saveFailed: false, dirty: get().doc !== doc && get().doc?.id === doc.id, docs: [doc, ...get().docs.filter((d) => d.id !== doc.id)] })
    },
  }
})
