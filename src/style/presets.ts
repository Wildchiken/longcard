import { BASE_SPEC, mergeSpec, type SpecPatch, type StyleSpec } from './spec'

export interface Preset {
  id: string
  group: 'read' | 'paper' | 'bold'
  zh: string
  en: string
  spec: StyleSpec
}

const p = (id: string, group: Preset['group'], zh: string, en: string, patch: SpecPatch): Preset => ({
  id,
  group,
  zh,
  en,
  spec: mergeSpec(BASE_SPEC, { ...patch, name: zh }),
})

// Ordered by how often people will want them: everyday reading first, then
// literary and handmade looks, then loud ones for covers and lists. Each one
// changes the page structure (title block, top and bottom of the page, width
// of the text, heading style), not only the colours.
export const PRESETS: Preset[] = [
  // ── 阅读 ──
  // Clean sans, wide measure for phones, author / date / reading time under the title.
  p('paper', 'read', '清读', 'Clear', {
    colors: { bg: '#FCFCFA', text: '#262626', heading: '#111111', accent: '#2F66D0', muted: '#8B8B86' },
    fonts: { heading: 'sans', body: 'sans' },
    size: { title: 27, h2: 19, body: 16, line: 1.9, para: 14, padX: 24, padY: 44, titleGap: 22 },
    detail: {
      titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'short', list: 'dot', mark: 'box',
      meta: true, footer: 'split', number: 'slash', cover: 'bottom',
    },
  }),
  // A printed book: serif on warm paper, narrow centred column, indented paragraphs, “— 完 —”.
  p('book', 'read', '书页', 'Book', {
    colors: { bg: '#F5F0E6', text: '#2D2822', heading: '#1D1915', accent: '#8C3A2B', muted: '#9A8F80' },
    fonts: { heading: 'serif', body: 'serif' },
    size: { title: 25, h2: 18, body: 16, line: 2, para: 8, padX: 30, padY: 60, titleGap: 24 },
    detail: {
      titleAlign: 'center', titleDeco: 'ornament', h2: 'plain', quote: 'plain', hr: 'stars', list: 'cn', mark: 'under',
      paper: 'fibre', indent: true, meta: true, endMark: 'fin', cover: 'center', footer: 'center', number: 'dash',
    },
  }),
  // A magazine feature: hairline masthead, very large title, larger lead paragraph, ■ at the end.
  p('folio', 'read', '杂志', 'Feature', {
    colors: { bg: '#F7F4EE', text: '#24211D', heading: '#14120F', accent: '#B5341F', muted: '#8C8478' },
    fonts: { heading: 'serif', body: 'serif' },
    size: { title: 34, h2: 20, body: 15.5, line: 1.9, para: 12, padX: 26, padY: 40, titleGap: 18 },
    detail: {
      titleAlign: 'left', titleDeco: 'none', masthead: 'line', h2: 'rule', quote: 'marks', hr: 'ornament', list: 'number',
      mark: 'under', lead: true, meta: true, endMark: 'square', cover: 'bottom', footer: 'split', number: 'roman',
    },
  }),
  // Study notes: numbered sections, highlighter headings, faint grid.
  p('study', 'read', '笔记', 'Notes', {
    colors: { bg: '#FFFEFA', text: '#2A2A2A', heading: '#161616', accent: '#E8A317', muted: '#93918A' },
    fonts: { heading: 'sans', body: 'sans' },
    size: { title: 28, h2: 19, body: 15.5, line: 1.85, para: 12, padX: 24, padY: 46, titleGap: 22 },
    detail: {
      titleAlign: 'left', titleDeco: 'bar', h2: 'underline', quote: 'block', hr: 'line', list: 'square', mark: 'band',
      paper: 'grid', meta: true, cover: 'top', footer: 'split', number: 'slash',
    },
  }),
  // Night reading: warm grey on near-black, amber accents, low contrast for the eyes.
  p('night', 'read', '夜读', 'Night', {
    colors: { bg: '#17191D', text: '#C8C2B6', heading: '#ECE6D9', accent: '#D2A35C', muted: '#77746D' },
    fonts: { heading: 'serif', body: 'serif' },
    size: { title: 26, h2: 18, body: 16, line: 2, para: 15, padX: 28, padY: 56, titleGap: 24 },
    detail: {
      titleAlign: 'center', titleDeco: 'rule', h2: 'accent', quote: 'bar', hr: 'dots', list: 'dot', mark: 'under',
      paper: 'grain', meta: true, endMark: 'fin', cover: 'center', footer: 'center', number: 'plain',
    },
  }),

  // ── 纸张 ──
  // A handwritten letter: Kai on ruled paper, indented, no decoration.
  p('letter', 'paper', '信笺', 'Letter', {
    colors: { bg: '#FBF8F0', text: '#2E3440', heading: '#232A35', accent: '#5B7DA8', muted: '#958F82' },
    fonts: { heading: 'kai', body: 'kai' },
    size: { title: 25, h2: 18, body: 16.5, line: 2.1, para: 0, padX: 30, padY: 56, titleGap: 26 },
    detail: {
      titleAlign: 'center', titleDeco: 'none', h2: 'plain', quote: 'plain', hr: 'wave', list: 'dash', mark: 'under',
      paper: 'ruled', indent: true, justify: true, headingBold: false, cover: 'center', footer: 'stack', number: 'plain',
    },
  }),
  // A journal page: dotted paper, tape on the title, wavy headings, a sticky note for quotes.
  p('journal', 'paper', '手账', 'Journal', {
    colors: { bg: '#FAF6EC', text: '#3A3A3A', heading: '#33384D', accent: '#E07A5F', muted: '#A39E92' },
    fonts: { heading: 'kai', body: 'sans' },
    size: { title: 27, h2: 19, body: 15, line: 1.95, para: 13, padX: 28, padY: 52, titleGap: 24 },
    detail: {
      titleAlign: 'left', titleDeco: 'tape', h2: 'squiggle', quote: 'note', hr: 'wave', list: 'square', mark: 'band',
      paper: 'dots', headingBold: false, cover: 'center', footer: 'split', number: 'plain',
    },
  }),

  // ── 醒目 ──
  // A newspaper: black masthead band, heavy title, larger lead, inverse highlights.
  p('weekly', 'bold', '报刊', 'Paper', {
    colors: { bg: '#F1EEE6', text: '#22211E', heading: '#111111', accent: '#151515', muted: '#7E7A70' },
    fonts: { heading: 'sans', body: 'serif' },
    size: { title: 33, h2: 20, body: 15, line: 1.85, para: 10, padX: 24, padY: 36, titleGap: 18 },
    detail: {
      titleAlign: 'left', titleDeco: 'underline', masthead: 'band', h2: 'rule', quote: 'marks', hr: 'double', list: 'number',
      mark: 'invert', paper: 'newsprint', lead: true, indent: true, endMark: 'square', cover: 'bottom', footer: 'split', number: 'slash',
    },
  }),
  // A poster: the title sits in a full-width colour block; red labels for sections.
  p('poster', 'bold', '海报', 'Poster', {
    colors: { bg: '#FFFDF8', text: '#1E1E1E', heading: '#111111', accent: '#E2432A', muted: '#8E8A82' },
    fonts: { heading: 'sans', body: 'sans' },
    size: { title: 36, h2: 19, body: 15.5, line: 1.85, para: 13, padX: 24, padY: 44, titleGap: 24 },
    detail: {
      titleAlign: 'left', titleDeco: 'hero', h2: 'label', quote: 'bar', hr: 'short', list: 'number', mark: 'band',
      meta: true, cover: 'poster', footer: 'split', number: 'slash',
    },
  }),
]

export const PRESET_GROUPS: { id: Preset['group']; zh: string; en: string }[] = [
  { id: 'read', zh: '阅读', en: 'Reading' },
  { id: 'paper', zh: '纸张', en: 'Paper' },
  { id: 'bold', zh: '醒目', en: 'Bold' },
]

export const presetById = (id: string) => PRESETS.find((x) => x.id === id)
