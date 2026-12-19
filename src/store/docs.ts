import { create } from 'zustand'
import { docTitle } from '../engine/parse'
import { DEFAULT_SETTINGS, type DocSettings } from '../engine/types'
import { addVersion, deleteDoc, getDoc, listDocs, listVersions, putDoc, uid, type Doc, type Version } from './db'
import { SAMPLE_EN, SAMPLE_ZH } from './sample'

const LAST_KEY = 'lc.lastDoc'
const DEFAULTS_KEY = 'lc.defaults'
const AUTO_VERSION_MS = 5 * 60 * 1000

function savedDefaults(): Partial<DocSettings> {
  try {
    return JSON.parse(localStorage.getItem(DEFAULTS_KEY) || '{}')
  } catch {
    return {}
  }
}

function rememberDefaults(s: DocSettings) {
  // new documents start with the last look and signature you used
  const { themeId, mode, ratio, fontScale, signature, showSignature, pageNumbers, cover, showDate, watermark } = s
  localStorage.setItem(
    DEFAULTS_KEY,
    JSON.stringify({ themeId, mode, ratio, fontScale, signature, showSignature, pageNumbers, cover, showDate, watermark }),
  )
}

function makeDoc(content: string): Doc {
  const now = Date.now()
  return {
    id: uid(),
    title: docTitle(content),
    content,
    settings: { ...DEFAULT_SETTINGS, ...savedDefaults() },
    createdAt: now,
    updatedAt: now,
  }
}

interface State {
  ready: boolean
  doc: Doc | null
  docs: Doc[]
  versions: Version[]
  dirty: boolean
  init: (lang: 'zh' | 'en') => Promise<void>
  open: (id: string) => Promise<void>
  create: () => Promise<void>
  remove: (id: string) => Promise<void>
  setContent: (content: string) => void
  setSettings: (patch: Partial<DocSettings>) => void
  snapshot: (reason: Version['reason']) => Promise<void>
  restore: (v: Version) => Promise<void>
  loadVersions: () => Promise<void>
  flush: () => Promise<void>
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
const lastVersion = new Map<string, { at: number; content: string }>()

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
    versions: [],
    dirty: false,

    async init(lang) {
      let docs = await listDocs()
      if (!docs.length) {
        const d = makeDoc(lang === 'zh' ? SAMPLE_ZH : SAMPLE_EN)
        d.settings = { ...d.settings, signature: d.settings.signature }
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
      const doc = await getDoc(id)
      if (!doc) return
      localStorage.setItem(LAST_KEY, id)
      set({ doc, versions: [] })
    },

    async create() {
      await get().flush()
      const d = makeDoc('')
      await putDoc(d)
      localStorage.setItem(LAST_KEY, d.id)
      set({ doc: d, docs: [d, ...get().docs], versions: [] })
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
          set({ docs: [d], doc: d, versions: [] })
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
      // automatic history: at most one version every few minutes of writing
      const lv = lastVersion.get(doc.id)
      if (!lv) lastVersion.set(doc.id, { at: Date.now(), content: doc.content })
      else if (Date.now() - lv.at > AUTO_VERSION_MS && lv.content !== doc.content) await get().snapshot('auto')
    },

    async snapshot(reason) {
      const doc = get().doc
      if (!doc) return
      await putDoc(doc)
      const versions = await listVersions(doc.id)
      if (reason !== 'manual' && versions[0]?.content === doc.content) return
      await addVersion({
        id: uid(),
        docId: doc.id,
        title: doc.title,
        content: doc.content,
        settings: doc.settings,
        createdAt: Date.now(),
        reason,
      })
      lastVersion.set(doc.id, { at: Date.now(), content: doc.content })
      await get().loadVersions()
    },

    async restore(v) {
      await get().snapshot('restore')
      const doc = get().doc
      if (!doc) return
      set({ doc: { ...doc, content: v.content, settings: v.settings, title: docTitle(v.content), updatedAt: Date.now() } })
      scheduleSave()
      await get().flush()
      await get().loadVersions()
    },

    async loadVersions() {
      const doc = get().doc
      if (!doc) return
      set({ versions: await listVersions(doc.id) })
    },
  }
})
