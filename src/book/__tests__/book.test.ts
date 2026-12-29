import { describe, expect, it } from 'vitest'
import { written } from '../../engine/__tests__/written'
import { DEFAULT_SETTINGS, pageHeight, PAGE_WIDTH, RATIO_HEIGHT } from '../../engine/types'
import { readSettings } from '../../store/read'
import { SAMPLE_EN, SAMPLE_ZH } from '../../store/sample'
import { OFFERED } from '../../style/presets'
import { lines } from '../draw'
import { printSize } from '../print'
import { imposed, mechanism, printable, sheet, volumes, type Paper, type Vec } from '../geometry'

const papers: Paper[] = ['A4', 'A3', 'Letter']
const book = (md: string, balance = true) =>
  written(md, 'book', { mode: 'book', bookBalance: balance, showDate: false, showSignature: false, pageNumbers: false })

describe('Eight pages per piece of paper', () => {
  it('carries every page to the proper cell of the proper volume', () => {
    for (let n = 1; n <= 257; n++) {
      const pages = Array.from({ length: volumes(n) }, (_, i) => imposed(i)).flat()
      expect(pages).toHaveLength(Math.ceil(n / 8) * 8)
      expect(pages.map((p) => p.page).sort((a, b) => a - b)).toEqual(Array.from({ length: pages.length }, (_, i) => i))
      for (const cell of pages.slice(-8)) expect(cell.upsideDown).toBe(cell.row === 0)
    }
    expect(imposed(1).map((c) => c.page + 1)).toEqual([13, 12, 11, 10, 14, 15, 16, 9])
  })
  it.each(papers)('the cut and folds of %s have physical coordinates', (paper) => {
    const { w, h, pw, ph } = sheet(paper)
    expect(lines(paper, 'none')).toEqual([])
    expect(lines(paper, 'full').filter((l) => l.cut)).toEqual([{ x: pw, y: ph, toX: 3 * pw, toY: ph, cut: true }])
    expect(lines(paper, 'ticks').filter((l) => l.cut)).toHaveLength(3)
    for (const l of lines(paper, 'ticks')) {
      expect(Math.min(l.x, l.toX, l.y, l.toY)).toBeGreaterThanOrEqual(0)
      expect(Math.max(l.x, l.toX)).toBeLessThanOrEqual(w)
      expect(Math.max(l.y, l.toY)).toBeLessThanOrEqual(h)
    }
    for (const margin of [0, 3, 5]) {
      const s = printable(paper, margin)
      const height = pageHeight({ ...DEFAULT_SETTINGS, mode: 'book', bookPaper: paper, bookMargin: margin })
      expect(Math.abs(height / PAGE_WIDTH - s.innerH / s.innerW)).toBeLessThan(0.5 / PAGE_WIDTH)
      expect(s.innerW + 2 * s.margin).toEqual(pw)
      expect(s.innerH + 2 * s.margin).toEqual(ph)
    }
  })
  it.each(papers)('limits native %s print memory without changing the physical shape', (paper) => {
    const { w, h } = sheet(paper)
    for (const count of [1, 2, 3, 10, 48, 200]) {
      const { width, height } = printSize(paper, count)
      expect(width * height).toBeLessThanOrEqual(16_000_000)
      expect(width * height * count).toBeLessThanOrEqual(36_000_000)
      expect(Math.abs(width - (height * w) / h)).toBeLessThan(1.5)
    }
    expect(printSize('A4', 1)).toEqual({ width: 3508, height: 2480 })
  })
  it('folding never stretches or shears the paper', () => {
    const distance = (a: Vec, b: Vec) => Math.hypot(...a.map((x, i) => x - b[i]))
    let error = 0
    for (const paper of papers) {
      const height = 1 / sheet(paper).ratio
      for (let i = 0; i <= 600; i++)
        for (const { a, b, c, d } of mechanism(i / 100, height)) {
          error = Math.max(
            error,
            Math.abs(distance(a, b) - 1),
            Math.abs(distance(c, d) - 1),
            Math.abs(distance(a, d) - height),
            Math.abs(distance(b, c) - height),
            Math.abs(distance(a, c) - Math.hypot(height, 1)),
          )
        }
    }
    expect(error).toBeLessThan(1e-9)
  })
  it('preserves card proportions and validates old and new settings', () => {
    const s = readSettings({ mode: 'book', bookPaper: 'Letter', bookGuides: 'none', bookMargin: 5, ratio: '9:16', bookBalance: false })
    expect(s).toMatchObject({ mode: 'book', bookPaper: 'Letter', bookGuides: 'none', bookMargin: 5, ratio: '9:16', bookBalance: false })
    expect(pageHeight({ ...s, mode: 'cards' })).toBe(RATIO_HEIGHT['9:16'])
    expect(readSettings({ bookPaper: 'constructor', bookGuides: 'oops', bookMargin: -50, bookBalance: 0 })).toEqual(DEFAULT_SETTINGS)
  })
})

describe('The same manuscript', () => {
  it.each([SAMPLE_ZH, SAMPLE_EN])('sets a short essay as a book without dropping words %#', (sample) => {
    const original = '# ' + sample
    const natural = book(original, false)
    const balanced = book(original)
    expect(balanced.pages.length).toBeGreaterThan(natural.pages.length)
    expect(balanced.pages).toHaveLength(8)
    // The running title repeats once per page. A section rule at the
    // beginning of a leaf is suppressed by settle(). Neither is body text.
    const header = sample.split('\n')[0].replace(/\s+/g, '')
    const body = (set: ReturnType<typeof book>) =>
      set.words
        .map((page, index) => {
          const text = page.replace(/\s+/g, '')
          expect(text.startsWith(header)).toBe(true)
          if (index === 0) expect(text).toBe(header)
          return text.slice(header.length).replaceAll('***', '')
        })
        .join('')
    expect(body(balanced)).toBe(body(natural))
    expect(balanced.words.some((s) => s.includes('***'))).toBe(false)
    expect(balanced.pages.some((p) => p.manual)).toBe(false)
    expect(balanced.pages.map((p) => p.num)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })
  it('keeps seven thoughts whole, and a heading with its list', () => {
    const text = '# 七日\n\n' + Array.from('一二三四五六日', (c) => '星期' + c + '，留下一句话。').join('\n\n')
    expect(book(text).pages).toHaveLength(8)
    const essay = book('# ' + SAMPLE_ZH)
    expect(essay.words.find((x) => x.includes('我的固定点法'))).toContain('辣椒油')
    expect(essay.words.find((x) => x.includes('这周想做的事'))).toContain('老板的手')
  })
  it('honours explicit breaks and keeps the very last paragraph', () => {
    const text = Array.from({ length: 19 }, (_, i) => '段落' + String(i).padStart(2, '0') + '的正文。').join('\n\n+++\n\n')
    expect(book(text).pages).toHaveLength(19)
    expect(book(text).words).toEqual(book(text, false).words)
    expect(book(text).words.at(-1)).toContain('段落18的正文')
    expect(book(text).pages.at(-1)?.numTotal).toBe(24)
  })
  it.each(papers)('all presets respect %s instead of the previous card ratio', (paper) => {
    for (const { id } of OFFERED) {
      const settings = { mode: 'book' as const, bookPaper: paper, ratio: '1:1' as const, bookMargin: 3 }
      const { pages } = written('# 从街口回家\n\n早上七点。\n\n风从窗户里吹进来。\n\n## 一片树叶\n\n又看见一片树叶。', id, settings)
      const height = pageHeight({ ...DEFAULT_SETTINGS, ...settings })
      expect(pages.length, id).toBeGreaterThan(0)
      expect(
        pages.every((p) => p.width === PAGE_WIDTH && p.height === height),
        id,
      ).toBe(true)
      for (const p of pages) for (const op of p.ops) expect(Number.isFinite(op.x + op.y), id).toBe(true)
    }
  })
})
