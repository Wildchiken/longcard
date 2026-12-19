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

export const PRESETS: Preset[] = [
  // ── 阅读：安静、耐读 ──
  p('paper', 'read', '纸白', 'Paper', {
    colors: { bg: '#FFFFFF', text: '#2B2B2B', heading: '#111111', accent: '#2F6FEB', muted: '#8C8C8C' },
    fonts: { heading: 'sans', body: 'sans' },
    size: { title: 28, h2: 19, body: 15.5, line: 1.85, para: 13, padX: 30, padY: 46, titleGap: 20 },
    detail: { titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'short', list: 'dot', mark: 'band' },
  }),
  p('book', 'read', '书页', 'Book', {
    colors: { bg: '#F6F1E6', text: '#2E2924', heading: '#1F1B17', accent: '#8A2E22', muted: '#968C7E' },
    fonts: { heading: 'serif', body: 'serif' },
    size: { title: 26, h2: 18, body: 15, line: 2, para: 0, padX: 34, padY: 56, titleGap: 26 },
    detail: {
      titleAlign: 'center', titleDeco: 'ornament', h2: 'number', quote: 'plain', hr: 'stars', list: 'cn', mark: 'under',
      paper: 'fibre', cover: 'center', footer: 'center', number: 'dash', indent: true, justify: true,
    },
  }),
  p('folio', 'read', '杂志', 'Folio', {
    colors: { bg: '#F3EEE5', text: '#26221D', heading: '#161412', accent: '#C8341F', muted: '#8F867A' },
    fonts: { heading: 'serif', body: 'serif' },
    size: { title: 32, h2: 20, body: 15, line: 1.9, para: 12, padX: 30, padY: 48, titleGap: 24 },
    detail: {
      titleAlign: 'left', titleDeco: 'bar', h2: 'rule', quote: 'marks', hr: 'ornament', list: 'number', mark: 'under',
      dropCap: true, cover: 'bottom', footer: 'split', number: 'roman',
    },
  }),
  p('quiet', 'read', '素雅', 'Quiet', {
    colors: { bg: '#F4F3EE', text: '#3A3A36', heading: '#2A2A26', accent: '#7C8B6F', muted: '#9A998F' },
    fonts: { heading: 'xiaowei', body: 'kai' },
    size: { title: 27, h2: 18, body: 15.5, line: 2.05, para: 14, padX: 36, padY: 58, titleGap: 28 },
    detail: {
      titleAlign: 'center', titleDeco: 'rule', h2: 'plain', quote: 'corner', hr: 'dots', list: 'dash', mark: 'under',
      headingBold: false, cover: 'center', footer: 'stack', number: 'plain',
    },
  }),
  p('night', 'read', '夜读', 'Night', {
    colors: { bg: '#17181C', text: '#CFC9BD', heading: '#EEE8DC', accent: '#9DB8A3', muted: '#7A776F' },
    fonts: { heading: 'serif', body: 'serif' },
    size: { title: 27, h2: 18, body: 15, line: 2.05, para: 14, padX: 32, padY: 56, titleGap: 26 },
    detail: {
      titleAlign: 'center', titleDeco: 'rule', h2: 'accent', quote: 'bar', hr: 'dots', list: 'dot', mark: 'under',
      paper: 'grain', cover: 'center', footer: 'center', number: 'plain',
    },
  }),
  p('study', 'read', '笔记', 'Notes', {
    colors: { bg: '#FCFCFA', text: '#2C2F33', heading: '#1D2024', accent: '#E8A317', muted: '#8D9196' },
    fonts: { heading: 'sans', body: 'sans' },
    size: { title: 26, h2: 18, body: 14.5, line: 1.85, para: 11, padX: 28, padY: 42, titleGap: 18 },
    detail: {
      titleAlign: 'left', titleDeco: 'underline', h2: 'underline', quote: 'block', hr: 'line', list: 'number', mark: 'band',
      paper: 'grid', cover: 'top', footer: 'split', number: 'slash',
    },
  }),
  p('mono', 'read', '极简', 'Minimal', {
    colors: { bg: '#FFFFFF', text: '#1F1F1F', heading: '#000000', accent: '#E5484D', muted: '#9A9A9A' },
    fonts: { heading: 'sans', body: 'sans' },
    size: { title: 36, h2: 17, body: 15, line: 1.8, para: 14, padX: 34, padY: 64, titleGap: 34 },
    detail: {
      titleAlign: 'left', titleDeco: 'none', h2: 'number', quote: 'plain', hr: 'line', list: 'dash', mark: 'box',
      justify: false, cover: 'bottom', footer: 'split', number: 'slash',
    },
  }),

  // ── 纸张：有手感 ──
  p('letter', 'paper', '信纸', 'Letter', {
    colors: { bg: '#FBF8F0', text: '#2D3142', heading: '#1F2333', accent: '#4C6FA8', muted: '#9A968B' },
    fonts: { heading: 'kai', body: 'kai' },
    size: { title: 25, h2: 18, body: 16, line: 2.1, para: 0, padX: 36, padY: 54, titleGap: 22 },
    detail: {
      titleAlign: 'center', titleDeco: 'none', h2: 'plain', quote: 'plain', hr: 'wave', list: 'cn', mark: 'under',
      paper: 'ruled', indent: true, justify: true, headingBold: false, cover: 'center', footer: 'stack', number: 'plain',
    },
  }),
  p('journal', 'paper', '手账', 'Journal', {
    colors: { bg: '#FAF6EC', text: '#3B3530', heading: '#2B2520', accent: '#E07A5F', muted: '#A39A8E' },
    fonts: { heading: 'xiaowei', body: 'kai' },
    size: { title: 28, h2: 19, body: 15.5, line: 1.95, para: 12, padX: 32, padY: 52, titleGap: 24 },
    detail: {
      titleAlign: 'left', titleDeco: 'tape', h2: 'squiggle', quote: 'note', hr: 'wave', list: 'square', mark: 'band',
      paper: 'dots', headingBold: false, justify: false, cover: 'center', footer: 'split', number: 'plain',
    },
  }),
  p('kraft', 'paper', '牛皮纸', 'Kraft', {
    colors: { bg: '#D9C3A0', text: '#3A2A1A', heading: '#2A1C10', accent: '#A23B2A', muted: '#7D6448' },
    fonts: { heading: 'serif', body: 'serif' },
    size: { title: 28, h2: 18, body: 15, line: 1.95, para: 12, padX: 32, padY: 50, titleGap: 26 },
    detail: {
      titleAlign: 'center', titleDeco: 'stamp', h2: 'label', quote: 'frame', hr: 'double', list: 'dash', mark: 'under',
      paper: 'kraft', frame: 'double', cover: 'center', footer: 'center', number: 'dash',
    },
  }),
  p('matcha', 'paper', '抹茶', 'Matcha', {
    colors: { bg: '#EEF2E8', text: '#2F3A2E', heading: '#1F2A1E', accent: '#5F8D4E', muted: '#8B9886' },
    fonts: { heading: 'serif', body: 'sans' },
    size: { title: 27, h2: 18, body: 15, line: 1.9, para: 13, padX: 32, padY: 50, titleGap: 22 },
    detail: {
      titleAlign: 'left', titleDeco: 'rule', h2: 'bar', quote: 'block', hr: 'dots', list: 'dot', mark: 'band',
      paper: 'grain', cover: 'bottom', footer: 'split', number: 'slash',
    },
  }),
  p('sakura', 'paper', '樱花', 'Sakura', {
    colors: { bg: '#FBF1F1', text: '#4A3A3D', heading: '#3A2A2E', accent: '#D7738B', muted: '#AE9A9E' },
    fonts: { heading: 'xiaowei', body: 'sans' },
    size: { title: 28, h2: 18, body: 15, line: 1.95, para: 13, padX: 32, padY: 52, titleGap: 24 },
    detail: {
      titleAlign: 'center', titleDeco: 'rule', h2: 'accent', quote: 'corner', hr: 'dots', list: 'circle', mark: 'band',
      headingBold: false, cover: 'center', footer: 'center', number: 'plain',
    },
  }),

  // ── 醒目：观点、海报 ──
  p('weekly', 'bold', '周刊', 'Weekly', {
    colors: { bg: '#F1EEE6', text: '#1E1E1E', heading: '#111111', accent: '#111111', muted: '#6F6B63' },
    fonts: { heading: 'sans', body: 'serif' },
    size: { title: 34, h2: 20, body: 15, line: 1.85, para: 0, padX: 26, padY: 40, titleGap: 18 },
    detail: {
      titleAlign: 'left', titleDeco: 'underline', h2: 'rule', quote: 'marks', hr: 'double', list: 'number', mark: 'invert',
      paper: 'newsprint', indent: true, justify: true, cover: 'poster', footer: 'split', number: 'slash', frame: 'none',
    },
  }),
  p('poster', 'bold', '海报', 'Poster', {
    colors: { bg: '#FFD43B', text: '#1A1A1A', heading: '#111111', accent: '#E0352B', muted: '#6B5A12' },
    fonts: { heading: 'sans', body: 'sans' },
    size: { title: 40, h2: 20, body: 15, line: 1.8, para: 12, padX: 28, padY: 44, titleGap: 22 },
    detail: {
      titleAlign: 'left', titleDeco: 'none', h2: 'label', quote: 'bar', hr: 'line', list: 'number', mark: 'invert',
      justify: false, cover: 'poster', footer: 'split', number: 'slash', frame: 'inset',
    },
  }),
  p('midnight', 'bold', '深蓝', 'Midnight', {
    colors: { bg: '#0F1B33', text: '#D6DEEE', heading: '#FFFFFF', accent: '#6FA8FF', muted: '#7D8AA6' },
    fonts: { heading: 'sans', body: 'sans' },
    size: { title: 32, h2: 19, body: 15, line: 1.85, para: 13, padX: 30, padY: 50, titleGap: 24 },
    detail: {
      titleAlign: 'left', titleDeco: 'bar', h2: 'number', quote: 'block', hr: 'short', list: 'dot', mark: 'under',
      cover: 'bottom', footer: 'split', number: 'slash',
    },
  }),
]

export const PRESET_GROUPS: { id: Preset['group']; zh: string; en: string }[] = [
  { id: 'read', zh: '阅读', en: 'Reading' },
  { id: 'paper', zh: '纸张', en: 'Paper' },
  { id: 'bold', zh: '醒目', en: 'Bold' },
]

export const presetById = (id: string) => PRESETS.find((x) => x.id === id)
