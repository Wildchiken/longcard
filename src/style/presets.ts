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

// Nine kinds of page. Each is modelled on something printed and keeps its own
// structure on every page, headings or not; colours live inside a style as palettes.
export const PRESETS: Preset[] = [
  // A bound book: the fold and the page edges, a running head with the folio in
  // the outer corner, left and right pages in turn, chapters opening low on the
  // page, paragraphs indented and set solid.
  p(
    'book',
    '书页',
    'Book',
    {
      fonts: { heading: 'serif', body: 'serif' },
      size: { title: 28, h2: 17, body: 16, line: 1.95, para: 0, padX: 34, padY: 58, titleGap: 40 },
      detail: {
        layout: 'article', masthead: 'running', titleAlign: 'center', titleDeco: 'sunk', h2: 'center', quote: 'plain', hr: 'stars', list: 'cn',
        mark: 'under', indent: true, meta: true, footer: 'center', number: 'plain',
      },
    },
    [
      c('本白', 'Paper', '#F8F6F0', '#262523', '#141312', '#7A2E22', '#918C82'),
      c('米黄', 'Ivory', '#F1E9D6', '#2D2820', '#1D1914', '#8C3A2B', '#968A74'),
      c('青灰', 'Celadon', '#E6EBE6', '#28302C', '#151D19', '#33604F', '#7F8B84'),
      c('夜读', 'Night', '#1B1C1E', '#C6C1B6', '#EDE8DC', '#D2A35C', '#7D7A73'),
    ],
  ),
  // A poster: one strong ink, the title as large as the sheet allows, each line
  // filled to the margins. The text pages carry a strip of the same ink.
  p(
    'cover',
    '海报',
    'Poster',
    {
      fonts: { heading: 'sans', body: 'sans' },
      size: { title: 58, h2: 27, body: 16, line: 1.85, para: 13, padX: 26, padY: 44, titleGap: 20 },
      detail: {
        layout: 'cover', masthead: 'band', titleAlign: 'left', titleDeco: 'none', h2: 'accent', quote: 'bar', hr: 'line', list: 'square',
        mark: 'invert', lead: true, footer: 'split', number: 'slash',
      },
    },
    [
      // accent is the ink of the sheet, the paper shows through as the title
      c('朱红', 'Vermilion', '#F7F3EA', '#231F1C', '#16120F', '#E03A1E', '#8F877C'),
      c('群青', 'Ultramarine', '#F4F2EC', '#1F2230', '#12141F', '#2440C4', '#878897'),
      c('墨绿', 'Bottle', '#F3EFDF', '#20261F', '#121711', '#0F5A41', '#86897A'),
      c('墨黑', 'Ink', '#F5D547', '#1B1A16', '#0E0D0B', '#121210', '#7A6B24'),
    ],
  ),
  // A quote card: solid colour, two heavy corner brackets, and the words set as
  // large as there are few of them. “——” starts the speaker's line.
  p(
    'quote',
    '引文',
    'Quote',
    {
      fonts: { heading: 'serif', body: 'serif' },
      size: { title: 24, h2: 29, body: 24, line: 1.62, para: 12, padX: 34, padY: 60, titleGap: 20 },
      detail: {
        layout: 'quote', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', footer: 'center', number: 'plain',
      },
    },
    [
      c('姜黄', 'Mustard', '#F2BE2E', '#1C1810', '#1C1810', '#1C1810', '#6E550C'),
      c('湖蓝', 'Lake', '#BFD6E2', '#13212B', '#13212B', '#17455F', '#54707F'),
      c('胭脂', 'Rouge', '#C23A35', '#FFF3E6', '#FFF3E6', '#FFF3E6', '#F6BDAE'),
      c('夜', 'Night', '#17181A', '#EFE9DC', '#EFE9DC', '#F2BE2E', '#8B867B'),
    ],
  ),
  // A magazine grid: heavy rules, numbers, author and date hanging in a narrow
  // left column, and all the text in the column beside it.
  p(
    'rail',
    '边栏',
    'Rail',
    {
      fonts: { heading: 'serif', body: 'serif' },
      size: { title: 36, h2: 20, body: 15.5, line: 1.85, para: 11, padX: 22, padY: 40, titleGap: 18 },
      detail: {
        layout: 'rail', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', lead: true, endMark: 'square', cover: 'top', footer: 'split', number: 'slash',
      },
    },
    [
      c('黑白', 'Mono', '#FFFFFF', '#1E1E1E', '#0A0A0A', '#0A0A0A', '#7C7C7C'),
      c('普蓝', 'Prussian', '#EEF1F3', '#1E252D', '#0E1720', '#1D4F91', '#76808A'),
      c('柿红', 'Persimmon', '#F6F1EA', '#26211D', '#14100D', '#D9481C', '#8C8278'),
      c('夜', 'Night', '#131313', '#D3D0CA', '#F6F3EC', '#F6F3EC', '#807D77'),
    ],
  ),
  // A manual: each section is a band across the page, or a card of its own, under
  // a very large number. The first card lists the steps to come.
  p(
    'steps',
    '步骤',
    'Steps',
    {
      fonts: { heading: 'sans', body: 'sans' },
      size: { title: 34, h2: 23, body: 16, line: 1.8, para: 11, padX: 26, padY: 48, titleGap: 22 },
      detail: {
        layout: 'steps', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'short', list: 'dot',
        mark: 'band', meta: true, justify: false, footer: 'split', number: 'slash', cover: 'top',
      },
    },
    [
      c('松绿', 'Pine', '#F3F5EE', '#1F2723', '#0F1713', '#1C7A57', '#7E8A83'),
      c('橙', 'Orange', '#FBF6EF', '#29231D', '#17110B', '#EE5A0A', '#918678'),
      c('靛蓝', 'Indigo', '#F1F3FA', '#20243A', '#10132A', '#3F4FD6', '#80859E'),
      c('夜', 'Night', '#141816', '#CBD2CD', '#F0F4F0', '#58C79B', '#7A837E'),
    ],
  ),
  // Vertical columns on ruled letter paper, read from right to left, signed
  // with a seal; as cards, the cover is a stitched book. For essays and poems.
  p(
    'vertical',
    '竖排',
    'Vertical',
    {
      fonts: { heading: 'serif', body: 'serif' },
      size: { title: 38, h2: 18, body: 16, line: 1.95, para: 0, padX: 26, padY: 44, titleGap: 20 },
      detail: {
        layout: 'vertical', titleAlign: 'center', titleDeco: 'none', h2: 'plain', quote: 'plain', hr: 'ornament', list: 'cn',
        mark: 'under', paper: 'ruled', frame: 'double', indent: true, cover: 'center', footer: 'center', number: 'dash',
      },
    },
    [
      // accent is the colour of the rules and of the book cover
      c('靛蓝', 'Indigo', '#F7F3E9', '#26282B', '#15181D', '#2F4A6D', '#8B8779'),
      c('朱砂', 'Cinnabar', '#FAF5EA', '#2C2622', '#1C1612', '#A63A2B', '#978B7C'),
      c('松烟', 'Soot', '#F3F1EB', '#262624', '#121211', '#3B3B38', '#8B8983'),
      c('夜', 'Night', '#17191C', '#CBC5B8', '#EDE7DA', '#8E9BB0', '#7B786F'),
    ],
  ),
  // A conversation in speech bubbles, on a flat colour. “老板：” starts a turn;
  // without names, headings ask and the text under them answers.
  p(
    'talk',
    '对话',
    'Talk',
    {
      fonts: { heading: 'sans', body: 'sans' },
      size: { title: 34, h2: 16, body: 16, line: 1.7, para: 12, padX: 20, padY: 36, titleGap: 18 },
      detail: {
        layout: 'talk', titleAlign: 'left', titleDeco: 'none', h2: 'center', quote: 'bar', hr: 'dots', list: 'dot',
        mark: 'band', meta: true, justify: false, footer: 'split', number: 'slash',
      },
    },
    [
      // accent is the bubble of the one who asks
      c('蜜桃', 'Peach', '#F3BFAE', '#1D1B33', '#1D1B33', '#1D1B33', '#7C4F45'),
      c('薄荷', 'Mint', '#BFE0D0', '#12352C', '#0E2E26', '#0F4A3C', '#4A7365'),
      c('天蓝', 'Sky', '#C3D3F3', '#1B2348', '#151C3E', '#2438A0', '#55659A'),
      c('夜', 'Night', '#17181D', '#E4E0DA', '#F4F0EA', '#F0B59F', '#85838A'),
    ],
  ),
  // A checklist printed in one ink: a frame, a line and a box for every item,
  // groups as solid bars, and ticks by hand in a second colour.
  p(
    'list',
    '清单',
    'List',
    {
      fonts: { heading: 'sans', body: 'sans' },
      size: { title: 29, h2: 14, body: 16, line: 1.7, para: 8, padX: 20, padY: 26, titleGap: 16 },
      detail: {
        layout: 'list', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'plain', hr: 'line', list: 'dot',
        mark: 'under', justify: false, footer: 'split', number: 'slash',
      },
    },
    [
      // heading is the ink of the form, accent the pen
      c('蓝印', 'Blue', '#F1F3F6', '#1B3FA8', '#1B3FA8', '#D8402A', '#5D76BE'),
      c('墨黑', 'Black', '#F8F6F1', '#1B1A18', '#1B1A18', '#D8402A', '#807C74'),
      c('墨绿', 'Green', '#EDF3EA', '#145A40', '#145A40', '#E2571E', '#5E8A76'),
      c('夜', 'Night', '#15181F', '#D5DCF0', '#A9BBF0', '#FF7A5C', '#7580A3'),
    ],
  ),
  // Photographs taped to a coloured board, with slips of paper between them.
  // Prints keep the shape of the photograph, however many there are.
  p(
    'collage',
    '拼贴',
    'Collage',
    {
      fonts: { heading: 'sans', body: 'sans' },
      size: { title: 30, h2: 15, body: 14.5, line: 1.72, para: 8, padX: 18, padY: 32, titleGap: 16 },
      detail: {
        layout: 'collage', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dot',
        mark: 'band', meta: true, justify: false, footer: 'split', number: 'slash',
      },
    },
    [
      // text is on the slips, heading the label of the title, accent the tape
      c('雾蓝', 'Mist', '#B9C7C9', '#22292B', '#22292B', '#F0D682', '#3D4A4D'),
      c('陶土', 'Clay', '#DDB79F', '#33231B', '#3A2219', '#EFCB82', '#6B4736'),
      c('苔绿', 'Moss', '#B4BF9E', '#262C1C', '#28331C', '#EBD57E', '#4B5738'),
      c('夜', 'Night', '#1E2325', '#25292B', '#EFECE4', '#D9B85C', '#8D9695'),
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
