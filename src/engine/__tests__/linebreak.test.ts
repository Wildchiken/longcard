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

  it('fills a line that starts with a quote mark like any other', () => {
    // the mark's blank half hangs out on the left, so the letters must still reach the right edge
    const [, l] = breakLines([{ text: '一二三四五六七八九十甲「乙丙丁戊己庚辛壬癸子丑寅卯辰」' }], opt(113, { justify: true }))
    expect(l.atoms[0].text).toBe('「')
    expect(l.atoms.at(-1)!.x + l.atoms.at(-1)!.w).toBeCloseTo(113)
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

describe('titles', () => {
  const title = (t: string, em: number, runs: Run[] = [{ text: t }]) =>
    breakBalanced(runs, opt(em * 10)).map((l) => l.atoms.map((a) => a.text).join(''))

  it.each([
    ['新 Mac 到手，我会先做的 8 件事', 7, ['新 Mac 到手，', '我会先做的', '8 件事']],
    ['用 Claude Code 重构一个五年没有维护的老项目', 7, ['用 Claude Code', '重构一个五年', '没有维护的', '老项目']],
    ['为什么越来越多的年轻人开始逃离北上广深', 9, ['为什么越来越多的', '年轻人开始', '逃离北上广深']],
  ])('keeps words whole and breaks at pauses: %s', (t, em, want) => {
    expect(title(t, em)).toEqual(want)
  })

  it('never loses or adds a character, and never overflows', () => {
    const all = ['读完《人类简史》之后，我对“进步”这个词有了新的理解', '杭州周末两日游｜不赶路版本 🍵', 'How to write a great README in 10 minutes', '一二三四五六七八九十甲乙']
    for (const t of all)
      for (let em = 3; em <= 14; em++) {
        const lines = breakBalanced([{ text: t }], opt(em * 10))
        // but for a bar between two parts, where the line ends in its place
        const plain = (x: string) => x.replace(/[ ｜]/g, '')
        expect(plain(lines.map((l) => l.atoms.map((a) => a.text).join('')).join(''))).toBe(plain(t))
        for (const l of lines) expect(l.width).toBeLessThanOrEqual(em * 10 + 0.01)
        expect(lines.map((l) => l.last)).toEqual(lines.map((_, i) => i === lines.length - 1))
      }
  })

  it.each([
    ['给新手的咖啡机选购建议', 7, ['给新手的', '咖啡机选购建议']],
    ['和楼下面馆老板聊了二十分钟', 8, ['和楼下面馆老板', '聊了二十分钟']],
    ['第一次一个人去看病', 7, ['第一次', '一个人去看病']],
    ['凌晨四点的菜市场', 7, ['凌晨四点的', '菜市场']],
  ])('does not cut a word the dictionary lacks, or a number from its counter: %s', (t, em, want) => {
    expect(title(t, em).join('/').replace(/\/$/, '')).toBe(want.join('/'))
  })

  it('lets the line end do the work of a bar between two parts', () => {
    expect(title('杭州周末两日游｜不赶路版本', 9)).toEqual(['杭州周末两日游', '不赶路版本'])
    expect(title('一个人的城市——上海十年', 8)).toEqual(['一个人的城市', '上海十年'])
    expect(title('杭州周末两日游｜不赶路版本', 20)).toEqual(['杭州周末两日游｜不赶路版本'])
  })

  it('does not split a book title or start a line with ｜', () => {
    expect(title('读完《人类简史》之后，我对“进步”这个词有了新的理解', 9).some((l) => l.includes('《') && !l.includes('》'))).toBe(false)
    expect(title('杭州周末两日游｜不赶路版本', 7).some((l) => l.startsWith('｜'))).toBe(false)
  })

  it('breaks the same whether or not part of the title is bold', () => {
    const t = '新 Mac 到手，我会先做的 8 件事'
    expect(title(t, 7, [{ text: '新 Mac 到手，我会' }, { text: '先做的 8 件', bold: true }, { text: '事' }] as Run[])).toEqual(title(t, 7))
  })
})
