// A style is plain data. Built-in styles, a user's saved templates and
// imported style files all use this one shape; compile.ts turns it into the
// drawing rules the layout engine uses.
//
// Sizes are CSS pixels on a 360 px wide phone page. The engine works in a
// 1080-unit space, so every size is multiplied by 3 when compiled.

export const UNIT = 3

export type FontKey = 'serif' | 'sans' | 'kai' | 'xiaowei' | 'mono' | 'medium' | 'light' | 'thin' | 'song' | 'songthin' | 'fang' | 'kailight' | 'inter' | 'jost' | 'bodoni' | 'cormorant' | `custom:${string}`

/** `one`: comes in the one weight it is chosen for, so a heading in it is not made bold */
export const FONT_CHOICES: { key: FontKey; zh: string; en: string; family: string[]; one?: boolean }[] = [
  { key: 'serif', zh: '宋体', en: 'Serif', family: ['Noto Serif SC'] },
  { key: 'sans', zh: '黑体', en: 'Sans', family: ['Noto Sans SC'] },
  { key: 'kai', zh: '楷体', en: 'Kai', family: ['LXGW WenKai'] },
  { key: 'xiaowei', zh: '小薇', en: 'XiaoWei', family: ['ZCOOL XiaoWei', 'Noto Serif SC'] },
  { key: 'medium', zh: '中黑', en: 'Medium', family: ['Inter Tight Medium', 'Noto Sans SC Medium'], one: true },
  { key: 'light', zh: '细黑', en: 'Light', family: ['Noto Sans SC Light'], one: true },
  { key: 'thin', zh: '极细黑', en: 'Thin', family: ['Noto Sans SC Thin'], one: true },
  { key: 'song', zh: '书宋', en: 'Light Serif', family: ['Noto Serif SC Light'], one: true },
  { key: 'songthin', zh: '细宋', en: 'Thin Serif', family: ['Noto Serif SC Thin'], one: true },
  { key: 'fang', zh: '仿宋', en: 'Fangsong', family: ['Zhuque Fangsong', 'Noto Serif SC'], one: true },
  { key: 'kailight', zh: '细楷', en: 'Light Kai', family: ['LXGW WenKai Light'], one: true },
  { key: 'inter', zh: 'Inter', en: 'Inter', family: ['Inter', 'Noto Sans SC'] },
  { key: 'jost', zh: 'Jost', en: 'Jost', family: ['Jost', 'Noto Sans SC Light'], one: true },
  { key: 'bodoni', zh: 'Bodoni', en: 'Bodoni', family: ['Bodoni Moda', 'Noto Serif SC'] },
  { key: 'cormorant', zh: 'Cormorant', en: 'Cormorant', family: ['Cormorant Garamond', 'Noto Serif SC Light'], one: true },
  { key: 'mono', zh: '等宽', en: 'Mono', family: ['JetBrains Mono', 'Noto Sans SC'] },
]

export const DETAIL_OPTIONS = {
  /** the kind of page: an article, a poster on top, a quote between
   *  brackets, text beside a rail, sections as numbered bands, vertical columns,
   *  speech bubbles, a checklist, photographs on a board, a line under a large
   *  quote mark, a line in the light of a window, a page with a sentence
   *  underlined, an excerpt with one's own words below, a letter, a diary, a review, a year in numbers, an invitation, a recipe, a word, the plan of a day, one large sentence, an essay with a large title,
   *  a photograph that runs off the page, a list of names, a photograph as a cover, or a few things on tiles */
  layout: ['article', 'cover', 'quote', 'rail', 'steps', 'vertical', 'talk', 'list', 'collage', 'excerpt', 'window', 'marked', 'note', 'letter', 'diary', 'review', 'year', 'invite', 'recipe', 'entry', 'trip', 'line', 'essay', 'caption', 'roll', 'film', 'tiles'],
  titleAlign: ['left', 'center'],
  titleDeco: ['none', 'rule', 'underline', 'bar', 'box', 'tape', 'stamp', 'ornament', 'hero', 'sunk'],
  masthead: ['none', 'line', 'band', 'running'],
  endMark: ['none', 'square', 'fin'],
  h2: ['plain', 'center', 'accent', 'bar', 'rule', 'label', 'number', 'underline', 'squiggle'],
  quote: ['bar', 'block', 'marks', 'corner', 'plain', 'note', 'frame'],
  hr: ['line', 'short', 'dots', 'stars', 'ornament', 'wave', 'double'],
  list: ['dot', 'dash', 'number', 'circle', 'square', 'cn'],
  mark: ['band', 'under', 'box', 'invert'],
  paper: ['plain', 'grain', 'fibre', 'dots', 'ruled', 'grid', 'kraft', 'newsprint'],
  frame: ['none', 'border', 'double', 'inset'],
  cover: ['center', 'bottom', 'top', 'poster'],
  footer: ['split', 'center', 'stack'],
  number: ['slash', 'dash', 'roman', 'plain'],
} as const

type Opt<K extends keyof typeof DETAIL_OPTIONS> = (typeof DETAIL_OPTIONS)[K][number]

export interface StyleSpec {
  v: 1
  name: string
  colors: { bg: string; text: string; heading: string; accent: string; muted: string }
  fonts: { heading: FontKey; body: FontKey }
  size: {
    title: number
    h2: number
    body: number
    line: number
    para: number
    padX: number
    padY: number
    titleGap: number
  }
  detail: {
    layout: Opt<'layout'>
    titleAlign: Opt<'titleAlign'>
    titleDeco: Opt<'titleDeco'>
    masthead: Opt<'masthead'>
    endMark: Opt<'endMark'>
    h2: Opt<'h2'>
    quote: Opt<'quote'>
    hr: Opt<'hr'>
    list: Opt<'list'>
    mark: Opt<'mark'>
    paper: Opt<'paper'>
    frame: Opt<'frame'>
    cover: Opt<'cover'>
    footer: Opt<'footer'>
    number: Opt<'number'>
    indent: boolean
    justify: boolean
    dropCap: boolean
    headingBold: boolean
    /** author · date · reading time under the title */
    meta: boolean
    /** first paragraph larger, as an introduction */
    lead: boolean
  }
}

/** Slider ranges for every size, in CSS px on a 360 px page. */
export const SIZE_RANGE: Record<keyof StyleSpec['size'], [number, number, number]> = {
  title: [18, 72, 1],
  h2: [14, 30, 1],
  body: [12, 28, 0.5],
  line: [1.3, 2.4, 0.05],
  para: [0, 30, 1],
  padX: [12, 64, 1],
  padY: [16, 90, 2],
  titleGap: [6, 50, 1],
}

export const BASE_SPEC: StyleSpec = {
  v: 1,
  name: '',
  colors: { bg: '#FFFFFF', text: '#262626', heading: '#111111', accent: '#2F6FEB', muted: '#8A8A8A' },
  fonts: { heading: 'sans', body: 'sans' },
  size: { title: 28, h2: 19, body: 15, line: 1.85, para: 12, padX: 32, padY: 48, titleGap: 22 },
  detail: {
    layout: 'article',
    titleAlign: 'left',
    titleDeco: 'none',
    masthead: 'none',
    endMark: 'none',
    h2: 'plain',
    quote: 'bar',
    hr: 'short',
    list: 'dot',
    mark: 'band',
    paper: 'plain',
    frame: 'none',
    cover: 'center',
    footer: 'split',
    number: 'slash',
    indent: false,
    justify: true,
    dropCap: false,
    headingBold: true,
    meta: false,
    lead: false,
  },
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }
export type SpecPatch = DeepPartial<StyleSpec>

export function mergeSpec(base: StyleSpec, p: SpecPatch): StyleSpec {
  return {
    ...base,
    ...(p.name !== undefined ? { name: p.name } : {}),
    colors: { ...base.colors, ...(p.colors as StyleSpec['colors']) },
    fonts: { ...base.fonts, ...(p.fonts as StyleSpec['fonts']) },
    size: { ...base.size, ...(p.size as StyleSpec['size']) },
    detail: { ...base.detail, ...(p.detail as StyleSpec['detail']) },
  }
}

const HEX = /^#[0-9a-f]{6}$/i
const clamp = (n: number, [a, b]: [number, number, number]) => Math.min(b, Math.max(a, n))

/**
 * Take anything (an imported file, old saved data) and return a valid spec,
 * keeping only fields we know, in ranges we draw well. Never throws on odd
 * values: unknown ones fall back to the base style.
 */
export function sanitizeSpec(raw: unknown, base: StyleSpec = BASE_SPEC): StyleSpec | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, Record<string, unknown>>
  const out = structuredClone(base)
  if (typeof r.name === 'string') out.name = (r.name as string).slice(0, 24)
  for (const k of Object.keys(out.colors) as (keyof StyleSpec['colors'])[]) {
    const v = r.colors?.[k]
    if (typeof v === 'string' && HEX.test(v)) out.colors[k] = v
  }
  for (const k of ['heading', 'body'] as const) {
    const v = r.fonts?.[k]
    if (typeof v === 'string' && (FONT_CHOICES.some((f) => f.key === v) || /^custom:[\w-]{1,40}$/.test(v))) out.fonts[k] = v as FontKey
  }
  for (const k of Object.keys(out.size) as (keyof StyleSpec['size'])[]) {
    const v = Number(r.size?.[k])
    if (Number.isFinite(v)) out.size[k] = clamp(v, SIZE_RANGE[k])
  }
  for (const k of Object.keys(DETAIL_OPTIONS) as (keyof typeof DETAIL_OPTIONS)[]) {
    const v = r.detail?.[k]
    if ((DETAIL_OPTIONS[k] as readonly string[]).includes(v as string)) (out.detail as Record<string, unknown>)[k] = v
  }
  for (const k of ['indent', 'justify', 'dropCap', 'headingBold', 'meta', 'lead'] as const) {
    const v = r.detail?.[k]
    if (typeof v === 'boolean') out.detail[k] = v
  }
  return out
}

/** The file people share: a style plus a marker so we know what it is. */
export function styleFile(spec: StyleSpec) {
  return JSON.stringify({ longcard: 'style', ...spec }, null, 2)
}

export function readStyleFile(text: string): StyleSpec | null {
  try {
    const raw = JSON.parse(text)
    if (raw?.longcard !== 'style') return null
    return sanitizeSpec(raw)
  } catch {
    return null
  }
}

export function sameSpec(a: StyleSpec, b: StyleSpec) {
  const strip = (s: StyleSpec) => JSON.stringify({ ...s, name: '' })
  return strip(a) === strip(b)
}
