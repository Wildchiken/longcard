import { BASE_SPEC, mergeSpec, type SpecPatch, type StyleSpec } from './spec'

export interface Palette {
  zh: string
  en: string
  colors: StyleSpec['colors']
}

export interface Preset {
  id: string
  zh: string
  en: string
  spec: StyleSpec
  /** colour schemes made for this layout; the first is the default */
  palettes: Palette[]
}

const p = (id: string, zh: string, en: string, patch: SpecPatch, palettes: Palette[]): Preset => ({
  id,
  zh,
  en,
  spec: mergeSpec(BASE_SPEC, { ...patch, colors: palettes[0].colors, name: zh }),
  palettes,
})

const c = (zh: string, en: string, bg: string, text: string, heading: string, accent: string, muted: string): Palette => ({
  zh,
  en,
  colors: { bg, text, heading, accent, muted },
})

// Five styles, each a different kind of page rather than a different colour.
// Colour variations live inside a style as palettes.
export const PRESETS: Preset[] = [
  // Everyday sharing: clean sans, wide measure for phones, author / date / reading time.
  p(
    'paper',
    '清读',
    'Clear',
    {
      fonts: { heading: 'sans', body: 'sans' },
      size: { title: 26, h2: 18.5, body: 16, line: 1.88, para: 15, padX: 24, padY: 44, titleGap: 20 },
      detail: {
        titleAlign: 'left', titleDeco: 'rule', h2: 'plain', quote: 'bar', hr: 'short', list: 'dot', mark: 'band',
        meta: true, footer: 'split', number: 'slash', cover: 'bottom',
      },
    },
    [
      c('白', 'White', '#FCFCFA', '#2A2A2A', '#111111', '#2F66D0', '#8E8E89'),
      c('米', 'Cream', '#F6F2EA', '#2C2924', '#16130F', '#B4532A', '#968E80'),
      c('雾蓝', 'Mist', '#EDF1F4', '#27313B', '#131D27', '#2F6EA6', '#7D8894'),
      c('浅绿', 'Sage', '#EEF2EC', '#28302A', '#141B16', '#3B7A57', '#7F8A81'),
    ],
  ),
  // A printed book: serif on warm paper, centred title with an ornament,
  // indented paragraphs and “— 完 —” at the end.
  p(
    'book',
    '书页',
    'Book',
    {
      fonts: { heading: 'serif', body: 'serif' },
      size: { title: 24, h2: 18, body: 16, line: 2, para: 8, padX: 28, padY: 60, titleGap: 24 },
      detail: {
        titleAlign: 'center', titleDeco: 'ornament', h2: 'plain', quote: 'plain', hr: 'stars', list: 'cn', mark: 'under',
        paper: 'fibre', indent: true, meta: true, endMark: 'fin', cover: 'center', footer: 'center', number: 'dash',
      },
    },
    [
      c('米黄', 'Ivory', '#F5F0E6', '#2D2822', '#1D1915', '#8C3A2B', '#9A8F80'),
      c('宣纸', 'Rice', '#FAF8F3', '#2B2A27', '#171614', '#A13A2A', '#9B968C'),
      c('青灰', 'Celadon', '#E8ECE7', '#29302C', '#161D19', '#3F6B5C', '#86908A'),
    ],
  ),
  // A magazine feature: hairline masthead, very large title, a larger lead
  // paragraph, rules over sections and ■ at the end.
  p(
    'folio',
    '杂志',
    'Feature',
    {
      fonts: { heading: 'serif', body: 'serif' },
      size: { title: 33, h2: 20, body: 15.5, line: 1.9, para: 13, padX: 26, padY: 40, titleGap: 18 },
      detail: {
        titleAlign: 'left', titleDeco: 'none', masthead: 'line', h2: 'rule', quote: 'marks', hr: 'ornament', list: 'number',
        mark: 'under', lead: true, meta: true, endMark: 'square', cover: 'bottom', footer: 'split', number: 'roman',
      },
    },
    [
      c('朱红', 'Vermilion', '#F7F4EE', '#24211D', '#14120F', '#B5341F', '#8C8478'),
      c('黑白', 'Mono', '#FFFFFF', '#1F1F1F', '#0E0E0E', '#111111', '#8A8A8A'),
      c('藏青', 'Navy', '#F3F1EC', '#22252B', '#111522', '#1F3A68', '#868A92'),
    ],
  ),
  // Night reading: warm grey on near-black, low contrast for the eyes.
  p(
    'night',
    '夜读',
    'Night',
    {
      fonts: { heading: 'serif', body: 'serif' },
      size: { title: 25, h2: 18, body: 16, line: 2, para: 15, padX: 26, padY: 56, titleGap: 24 },
      detail: {
        titleAlign: 'center', titleDeco: 'rule', h2: 'accent', quote: 'bar', hr: 'dots', list: 'dot', mark: 'under',
        paper: 'grain', meta: true, endMark: 'fin', cover: 'center', footer: 'center', number: 'plain',
      },
    },
    [
      c('暖黑', 'Warm', '#17191D', '#C8C2B6', '#ECE6D9', '#D2A35C', '#77746D'),
      c('墨蓝', 'Ink', '#121722', '#C1C7D1', '#E9EDF3', '#7FA7D9', '#6B7380'),
      c('墨绿', 'Pine', '#121A17', '#BFCAC2', '#E3ECE6', '#8CC2A0', '#6C7A72'),
    ],
  ),
  // A journal page: Kai headings on dotted paper, tape on the title, wavy
  // section lines and a sticky note for quotes.
  p(
    'journal',
    '手账',
    'Journal',
    {
      fonts: { heading: 'kai', body: 'kai' },
      size: { title: 27, h2: 19, body: 16, line: 1.95, para: 13, padX: 26, padY: 52, titleGap: 24 },
      detail: {
        titleAlign: 'left', titleDeco: 'tape', h2: 'squiggle', quote: 'note', hr: 'wave', list: 'square', mark: 'band',
        paper: 'dots', headingBold: false, cover: 'center', footer: 'split', number: 'plain',
      },
    },
    [
      c('奶油', 'Butter', '#FAF6EC', '#3A3A3A', '#33384D', '#E07A5F', '#A39E92'),
      c('牛皮', 'Kraft', '#EBDDC5', '#3B3127', '#2E241A', '#A0522D', '#8C7B66'),
      c('樱粉', 'Blossom', '#FBF1F0', '#3B3335', '#3A2E33', '#D56B7E', '#A8979A'),
      c('抹茶', 'Matcha', '#F1F3E6', '#333A2E', '#2C3524', '#6E8B3D', '#96998A'),
    ],
  ),
]

export const presetById = (id: string) => PRESETS.find((x) => x.id === id)

/** Quick size and spacing steps, applied on top of a style's own values. */
export const SIZE_STEPS = [
  { id: 's', zh: '小', en: 'S', k: 0.92 },
  { id: 'm', zh: '中', en: 'M', k: 1 },
  { id: 'l', zh: '大', en: 'L', k: 1.1 },
] as const

export const SPACE_STEPS = [
  { id: 'tight', zh: '紧凑', en: 'Tight', line: -0.14, para: 0.6 },
  { id: 'normal', zh: '适中', en: 'Normal', line: 0, para: 1 },
  { id: 'loose', zh: '宽松', en: 'Loose', line: 0.16, para: 1.4 },
] as const

const half = (n: number) => Math.round(n * 2) / 2

export function sized(spec: StyleSpec, base: StyleSpec, k: number): StyleSpec['size'] {
  return { ...spec.size, title: Math.round(base.size.title * k), h2: half(base.size.h2 * k), body: half(base.size.body * k) }
}

export function spaced(spec: StyleSpec, base: StyleSpec, step: (typeof SPACE_STEPS)[number]): StyleSpec['size'] {
  return { ...spec.size, line: Math.round((base.size.line + step.line) * 100) / 100, para: Math.round(base.size.para * step.para) }
}
