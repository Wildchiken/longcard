import { describe, expect, it } from 'vitest'
import { breakBalanced, breakLines } from '../linebreak'
import { fakeMeasurer } from '../measure'
import type { Run } from '../types'

const opt = (maxWidth: number, extra = {}) => ({
  maxWidth,
  size: 10,
  fontOf: () => '400 10px x',
  measure: fakeMeasurer(),
  ...extra,
})
const text = (runs: Run[], w: number, extra = {}) =>
  breakLines(runs, opt(w, extra)).map((l) => l.atoms.map((a) => a.text).join(''))

describe('breakLines', () => {
  it('breaks between any two Chinese characters', () => {
    expect(text([{ text: '一二三四五六七' }], 30)).toEqual(['一二三', '四五六', '七'])
  })

  it('never starts a line with closing punctuation', () => {
    // 。 would start line 2: it is pulled up together with the character before it
    expect(text([{ text: '一二三。四五' }], 30)).toEqual(['一二', '三。四', '五'])
  })

  it('lets the blank half of a closing mark hang past the line end', () => {
    expect(text([{ text: '一二三。四五' }], 35)).toEqual(['一二三。', '四五'])
  })

  it('pulls down a lone last character by narrowing only the last lines', () => {
    // size 9.5: narrowing by about one character takes one off a line of four
    expect(text([{ text: '一二三四五六七八九十甲乙丙' }], 40, { size: 9.5 })).toEqual(['一二三四', '五六七八', '九十甲', '乙丙'])
  })

  it('never ends a line with an opening bracket', () => {
    expect(text([{ text: '一二「三四' }], 30)).toEqual(['一二', '「三四'])
  })

  it('keeps Latin words whole and drops spaces at line ends', () => {
    expect(text([{ text: 'hello world again' }], 50)).toEqual(['hello', 'world', 'again'])
  })

  it('adds a gap between Chinese and Latin', () => {
    const [line] = breakLines([{ text: '中English' }], opt(500))
    expect(line.atoms[1].x).toBeCloseTo(10 + 2.2)
  })

  it('splits words longer than the line', () => {
    const lines = text([{ text: 'aaaaaaaaaaaaaaaaaaaa' }], 30)
    expect(lines.every((l) => l.length <= 6)).toBe(true)
    expect(lines.join('')).toBe('aaaaaaaaaaaaaaaaaaaa')
  })

  it('honours explicit newlines and indents', () => {
    const lines = breakLines([{ text: '一二\n三' }], opt(100, { indent: (n: number) => (n === 0 ? 20 : 0) }))
    expect(lines.length).toBe(2)
    expect(lines[0].atoms[0].x).toBe(20)
    expect(lines[0].last).toBe(true)
  })

  it('justifies all lines but the last', () => {
    const lines = breakLines([{ text: '一二三四五六七八' }], opt(32, { justify: true }))
    const first = lines[0]
    const lastAtom = first.atoms[first.atoms.length - 1]
    expect(lastAtom.x + lastAtom.w).toBeCloseTo(32)
    const end = lines[lines.length - 1]
    expect(end.width).toBeLessThan(32)
  })

  it('leaves a line ragged rather than spreading its letters far apart', () => {
    const lines = breakLines([{ text: '一二三四五六七八' }], opt(38, { justify: true }))
    expect(lines[0].width).toBe(30)
  })

  it('keeps styled runs inside one Latin word together', () => {
    expect(text([{ text: 'Long', bold: true }, { text: 'card is' }], 45)).toEqual(['Longcard', 'is'])
  })
})

describe('breakBalanced', () => {
  it('evens out title lines', async () => {
    const { breakBalanced } = await import('../linebreak')
    const lines = breakBalanced([{ text: '一二三四五六七' }], opt(60))
    expect(lines.map((l) => l.atoms.map((a) => a.text).join(''))).toEqual(['一二三四', '五六七'])
  })
})

describe('finishing touches', () => {
  it('does not leave one character alone on the last line', () => {
    const lines = text([{ text: '一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子' }], 100)
    expect(lines.length).toBe(3)
    expect(Array.from(lines[2]).length).toBeGreaterThan(1)
  })

  it('breaks a title after its punctuation instead of inside a word', () => {
    const lines = breakBalanced([{ text: '当城市开始收缩：我们该怎么办' }], opt(120)).map((l) => l.atoms.map((a) => a.text).join(''))
    expect(lines[0]).toBe('当城市开始收缩：')
  })
})
