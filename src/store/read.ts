import { papers } from '../book/geometry'
import { docTitle } from '../engine/parse'
import { DEFAULT_SETTINGS, RATIO_HEIGHT, type DocSettings } from '../engine/types'
import { moveOn } from '../style/legacy'
import { presetById } from '../style/presets'
import { sanitizeSpec } from '../style/spec'
import type { Doc } from './db'

// What comes out of the database or a backup may be old or damaged. Each value
// is looked at by itself: one that cannot be right gives way to the usual one,
// and the others stay. One wrong value must never keep somebody from their words.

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

const find = <T>(list: Record<string, T>, key: unknown) => (typeof key === 'string' && Object.hasOwn(list, key) ? list[key] : undefined)

const CHOICES: { [k: string]: readonly string[] } = {
  mode: ['long', 'cards', 'book'],
  ratio: Object.keys(RATIO_HEIGHT),
  bookPaper: Object.keys(papers),
  bookGuides: ['full', 'ticks', 'none'],
}

/** The settings in `raw` that can be used as they are; the style is not among them. */
export function goodSettings(raw: unknown): Partial<DocSettings> {
  const s = Object(raw) as Record<string, unknown>
  const good = Object.entries(DEFAULT_SETTINGS).flatMap(([k, usual]) => {
    const v = s[k]
    if (k === 'bookMargin' && ![0, 3, 5].includes(v as number)) return []
    return k !== 'style' && typeof v === typeof usual && (!CHOICES[k] || CHOICES[k].includes(v as string)) ? [[k, v]] : []
  })
  return Object.fromEntries(good)
}

/** Styles that were changed by hand before the text went on to another one. */
function goodStyles(raw: unknown): Pick<DocSettings, 'tuned'> {
  const good = Object.entries(Object(raw) as object).flatMap(([id, x]) => {
    const spec = sanitizeSpec(x)
    return spec ? [[id, moveOn(id, spec)]] : []
  })
  return good.length ? { tuned: Object.fromEntries(good) } : {}
}

export function readSettings(raw: unknown): DocSettings {
  const s = Object(raw) as { style?: unknown; themeId?: unknown; tuned?: unknown; notTitle?: unknown }
  const rest = { ...DEFAULT_SETTINGS, ...goodSettings(raw), ...goodStyles(s.tuned), ...(typeof s.notTitle === 'string' && { notTitle: s.notTitle }), fontScale: 1 }
  const spec = sanitizeSpec(s.style)
  if (!spec) {
    const p = presetById(find(OLD_THEMES, s.themeId) ?? DEFAULT_SETTINGS.styleId)!
    return { ...rest, styleId: p.id, style: p.spec }
  }
  const gone = find(RETIRED, rest.styleId)
  if (!gone) return { ...rest, style: moveOn(rest.styleId, spec) }
  const p = presetById(gone[0])!
  const colors = gone[1] === undefined ? p.spec.colors : p.palettes[gone[1]].colors
  return { ...rest, styleId: p.id, style: { ...p.spec, colors } }
}

/** A text as the app can use it, or null when there are no words to be found. */
export function readDoc(raw: unknown): Doc | null {
  const d = Object(raw) as Partial<Doc>
  if (typeof d.id !== 'string' || typeof d.content !== 'string') return null
  const updatedAt = Number(d.updatedAt) || Date.now()
  return {
    id: d.id,
    title: typeof d.title === 'string' ? d.title : docTitle(d.content),
    content: d.content,
    settings: readSettings(d.settings),
    createdAt: Number(d.createdAt) || updatedAt,
    updatedAt,
    deletedAt: Number(d.deletedAt) || undefined,
  }
}
