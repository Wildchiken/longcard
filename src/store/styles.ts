import { create } from 'zustand'
import { newWidths } from '../engine/fonts'
import { customFamily } from '../style/compile'
import { moveOn } from '../style/legacy'
import { PRESETS, presetById } from '../style/presets'
import { sanitizeSpec, type StyleSpec } from '../style/spec'
import { deleteFont, listFontBlobs, putFont, uid } from './db'
import { local } from './local'

// Saved templates, the default style for new documents, and uploaded fonts.
// Templates are small, so they live in localStorage; font files go to IndexedDB.

export interface Template {
  id: string
  spec: StyleSpec
  createdAt: number
}

export interface UserFont {
  id: string
  name: string
}

const TPL_KEY = 'lc.templates'
const DEFAULT_KEY = 'lc.defaultStyle'

export function readTemplates(): Template[] {
  try {
    const raw = JSON.parse(local.get(TPL_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw.flatMap((t) => {
      const spec = sanitizeSpec(t?.spec)
      return spec && typeof t.id === 'string' ? [{ id: t.id, spec, createdAt: Number(t.createdAt) || 0 }] : []
    })
  } catch {
    return []
  }
}

/** The style a new document starts with: what the user set as default, else the first preset. */
export function defaultStyle(): { styleId: string; style: StyleSpec } {
  try {
    const raw = JSON.parse(local.get(DEFAULT_KEY) || 'null')
    const spec = raw && sanitizeSpec(raw.style)
    if (spec) return { styleId: String(raw.styleId ?? ''), style: moveOn(String(raw.styleId ?? ''), spec) }
  } catch {
    /* fall through */
  }
  return { styleId: PRESETS[0].id, style: PRESETS[0].spec }
}

/** The untouched version of a style, to tell whether it was edited and to reset it. */
export function originalOf(styleId: string): StyleSpec | null {
  if (styleId.startsWith('tpl:')) return useStyles.getState().templates.find((t) => 'tpl:' + t.id === styleId)?.spec ?? null
  return presetById(styleId)?.spec ?? null
}

interface State {
  templates: Template[]
  fonts: UserFont[]
  fontsReady: boolean
  saveTemplate: (spec: StyleSpec) => Template
  updateTemplate: (id: string, spec: StyleSpec) => void
  removeTemplate: (id: string) => void
  setDefault: (styleId: string, style: StyleSpec) => void
  loadFonts: () => Promise<void>
  addFont: (file: File) => Promise<UserFont>
  removeFont: (id: string) => Promise<void>
}

export function writeTemplates(templates: Template[]) {
  local.set(TPL_KEY, JSON.stringify(templates))
  useStyles.setState({ templates })
}

const faces = new Map<string, FontFace>()

async function register(id: string, blob: Blob) {
  if (faces.has(id)) return
  const face = new FontFace(customFamily(id), await blob.arrayBuffer())
  await face.load()
  document.fonts.add(face)
  faces.set(id, face)
  newWidths()
}

function unregister(id: string) {
  const face = faces.get(id)
  if (face) document.fonts.delete(face)
  faces.delete(id)
  newWidths()
}

export const useStyles = create<State>((set, get) => ({
  templates: readTemplates(),
  fonts: [],
  fontsReady: false,

  // another tab may have changed the templates: go by what is stored
  saveTemplate(spec) {
    const t: Template = { id: uid().slice(0, 8), spec, createdAt: Date.now() }
    writeTemplates([...readTemplates(), t])
    return t
  },
  updateTemplate(id, spec) {
    writeTemplates(readTemplates().map((t) => (t.id === id ? { ...t, spec } : t)))
  },
  removeTemplate(id) {
    writeTemplates(readTemplates().filter((t) => t.id !== id))
  },
  setDefault(styleId, style) {
    local.set(DEFAULT_KEY, JSON.stringify({ styleId, style }))
  },

  async loadFonts() {
    const all = await listFontBlobs().catch(() => [])
    await Promise.all(all.map((f) => register(f.id, f.blob).catch(() => undefined)))
    set({ fonts: all.map(({ id, name }) => ({ id, name })), fontsReady: true })
  },
  async addFont(file) {
    const id = uid().replace(/-/g, '').slice(0, 10)
    await register(id, file) // throws on a file that is not a font
    const name = file.name.replace(/\.(ttf|otf|woff2?|ttc)$/i, '').slice(0, 30)
    try {
      await putFont({ id, name, blob: file })
    } catch (e) {
      unregister(id)
      throw e
    }
    const f = { id, name }
    set({ fonts: [...get().fonts, f] })
    return f
  },
  async removeFont(id) {
    await deleteFont(id)
    unregister(id)
    set({ fonts: get().fonts.filter((f) => f.id !== id) })
  },
}))
