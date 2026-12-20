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

// Three kinds of page. Each is a different structure, not a different colour;
// colour variations live inside a style as palettes.
export const PRESETS: Preset[] = [
  // A printed book: serif on warm paper, centred title with an ornament,
  // indented paragraphs, centred section heads and “— 完 —” at the end.
  p(
    'book',
    '书页',
    'Book',
    {
      fonts: { heading: 'serif', body: 'serif' },
      size: { title: 25, h2: 17, body: 16, line: 2.05, para: 9, padX: 28, padY: 60, titleGap: 30 },
      detail: {
        layout: 'article', titleAlign: 'center', titleDeco: 'ornament', h2: 'center', quote: 'plain', hr: 'stars', list: 'cn',
        mark: 'under', paper: 'fibre', indent: true, meta: true, endMark: 'fin', cover: 'center', footer: 'center', number: 'dash',
      },
    },
    [
      c('米黄', 'Ivory', '#F4EEE2', '#2D2822', '#1D1915', '#8C3A2B', '#9A8F80'),
      c('宣纸', 'Rice', '#FAF8F3', '#2B2A27', '#171614', '#A13A2A', '#9B968C'),
      c('青灰', 'Celadon', '#E8ECE7', '#29302C', '#161D19', '#3F6B5C', '#86908A'),
      c('夜读', 'Night', '#17191D', '#C8C2B6', '#ECE6D9', '#D2A35C', '#77746D'),
    ],
  ),
  // A cover: a block of colour fills the top of the page with a very large
  // title at its foot; the article starts below with a drop cap.
  p(
    'cover',
    '封面',
    'Cover',
    {
      fonts: { heading: 'serif', body: 'serif' },
      size: { title: 52, h2: 19, body: 16, line: 1.95, para: 13, padX: 28, padY: 44, titleGap: 20 },
      detail: {
        layout: 'cover', titleAlign: 'left', titleDeco: 'none', h2: 'accent', quote: 'bar', hr: 'short', list: 'dot',
        mark: 'under', dropCap: true, endMark: 'square', cover: 'bottom', footer: 'split', number: 'slash',
      },
    },
    [
      // accent is the block colour
      c('松绿', 'Pine', '#F8F6F1', '#2A2B28', '#1B1D1A', '#2E4A3B', '#8E8B82'),
      c('藏青', 'Navy', '#F6F5F2', '#25272C', '#141823', '#1F3557', '#898B91'),
      c('砖红', 'Brick', '#F8F4EF', '#2C2622', '#1C1612', '#A23B2A', '#968B82'),
      c('墨黑', 'Ink', '#F7F7F5', '#262626', '#111111', '#1A1A1A', '#8C8C8A'),
    ],
  ),
  // A quote card: a big quote mark, a few centred lines and the source at the
  // foot. Made for excerpts and sayings; a line starting with “——” is the speaker.
  p(
    'quote',
    '引文',
    'Quote',
    {
      fonts: { heading: 'serif', body: 'serif' },
      size: { title: 24, h2: 18, body: 24, line: 1.85, para: 10, padX: 44, padY: 80, titleGap: 20 },
      detail: {
        layout: 'quote', titleAlign: 'center', titleDeco: 'none', h2: 'center', quote: 'plain', hr: 'short', list: 'dot',
        mark: 'under', cover: 'center', footer: 'center', number: 'plain',
      },
    },
    [
      c('素白', 'Paper', '#FAF8F4', '#1F1D1A', '#1F1D1A', '#C5A46A', '#9A958C'),
      c('米黄', 'Ivory', '#F3ECDD', '#2A251E', '#2A251E', '#A6452E', '#968B79'),
      c('青灰', 'Slate', '#E9ECEB', '#222827', '#222827', '#4E7268', '#87918E'),
      c('夜', 'Night', '#16181B', '#E6E1D6', '#E6E1D6', '#C9A86A', '#7C7A74'),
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
