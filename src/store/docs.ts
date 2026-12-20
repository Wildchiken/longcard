import { create } from 'zustand'
import { docTitle } from '../engine/parse'
import { DEFAULT_SETTINGS, type DocSettings } from '../engine/types'
import { presetById } from '../style/presets'
import { sanitizeSpec } from '../style/spec'
import { deleteDoc, getDoc, listDocs, putDoc, uid, type Doc } from './db'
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
  if (spec) return { ...doc, settings: { ...DEFAULT_SETTINGS, ...s, style: spec, fontScale: 1 } }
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
  dirty: boolean
  init: (lang: 'zh' | 'en') => Promise<void>
  open: (id: string) => Promise<void>
  create: (content?: string) => Promise<void>
  remove: (id: string) => Promise<void>
  setContent: (content: string) => void
  setSettings: (patch: Partial<DocSettings>) => void
  flush: () => Promise<void>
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
    dirty: false,

    async init(lang) {
      let docs = (await listDocs()).map(migrate)
      if (!docs.length) {
        const d = makeDoc(lang === 'zh' ? SAMPLE_ZH : SAMPLE_EN)
        await putDoc(d)
        docs = [d]
      }
      const last = localStorage.getItem(LAST_KEY)
      const doc = docs.find((d) => d.id === last) ?? docs[0]
      set({ docs, doc, ready: true })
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

    async remove(id) {
      await deleteDoc(id)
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
      await putDoc(doc)
      set({ dirty: false, docs: [doc, ...get().docs.filter((d) => d.id !== doc.id)] })
    },
  }
})
