import { describe, expect, it } from 'vitest'
import { breakLines } from '../linebreak'
import { fakeMeasurer } from '../measure'
import type { Run } from '../types'
import { written } from './written'

const card = { mode: 'cards', ratio: '9:16', showDate: false, showSignature: false, pageNumbers: false } as const

function lines(text: string, style: string) {
  const { pages } = written(text, style, card)
  return pages.flatMap((page) => {
    const rows = new Map<number, { text: string; size: number }>()
    for (const op of page.ops) if (op.k === 'text') {
      const size = Number(/([\d.]+)px/.exec(op.font)![1]) / 3
      rows.set(op.y, { text: (rows.get(op.y)?.text ?? '') + op.text, size })
    }
    return [...rows.values()]
  })
}

describe('display sizes take the words into account', () => {
  it.each(['essay', 'film'])('keeps a demonstrative with its counter on a large %s heading', (id) => {
    const title = lines('# 楼下那家面馆', id)
    expect(title.map((l) => l.text)).toEqual(['楼下', '那家面馆'])
    expect(title[0].size).toBeGreaterThan(68)
  })

  it.each(['essay', 'film', 'line'])('does not strand an article on its own line in %s', (id) => {
    expect(lines('# An afternoon in the city', id).map((l) => l.text)).toEqual(['An afternoon', 'in the city'])
  })

  it('avoids a single short word between two wide lines in a headline', () => {
    const title = lines('# The Noodle Shop Downstairs', 'essay')
    expect(title.map(l => l.text)).toEqual(['The Noodle Shop', 'Downstairs'])
  })

  it.each(['9:16', '6:30', '2,300', '12,345.67'])('keeps %s whole when splitting a short sentence into two colours', (value) => {
    const set = lines('我们记下了 ' + value + '，明天再来。', 'line')
    expect(set.some((l) => l.text.includes(value))).toBe(true)
    expect(set.some((l) => l.text.startsWith('明天'))).toBe(true)
  })

  it('does not use a query string to split a two-colour sentence', () => {
    const { pages } = written('去看 https://example.org/?topic=spring，明天再来。', 'line', card)
    const words = pages[0].ops.filter((op) => op.k === 'text')
    const soft = words[words.length - 1].color
    expect(words.filter((op) => op.color === soft).map((op) => op.text).join('')).toBe('明天再来。')
  })

  it.each(['essay', 'film', 'cover', 'caption', 'line'])('wraps a web address before the entire %s heading becomes tiny', (id) => {
    const address = 'https://example.com/ThisIsQuiteALongPageTitle/?field=abc'
    const title = lines('# ' + address, id)
    expect(title.map((l) => l.text).join('')).toBe(address)
    expect(Math.min(...title.map((l) => l.size))).toBeGreaterThanOrEqual(19.9)
  })

  it('keeps every word of a paragraph pasted as a poster title', () => {
    const title = '雨停之后，沿着老街慢慢往前走就能望见那家面馆。'.repeat(9)
    expect(lines('# ' + title, 'cover').map((l) => l.text).join('')).toBe(title)
  })
})

const paragraph = (runs: Run[], width: number, justify = false) =>
  breakLines(runs, { maxWidth: width, size: 10, measure: fakeMeasurer(), fontOf: () => '400 10px x', justify })
    .map((l) => l.atoms.map((a) => a.text).join('')).join('/')

describe('everyday measures in running text', () => {
  it.each([true, false])('keeps the distance intact across styled runs when justify is %s', (justify) => {
    const runs = [{ text: '沿着河堤一直走了整整 ' }, { text: '12', bold: true }, { text: ' 公里才回到家里。' }]
    expect(paragraph(runs, 130, justify)).toContain('12 公里')
  })
  it('keeps a number with its unit even without spaces', () => {
    expect(paragraph([{ text: '天气刚好，窗台上还留着一盘新鲜的草莓。' }], 120)).toContain('一盘')
    expect(paragraph([{ text: '那家老店开了十一年。' }], 75)).toContain('十一年')
    expect(paragraph([{ text: '我们原本以为只要等10分钟就能坐上车。' }], 128)).toContain('10分钟')
  })
  it('lets a short final word bring a neighbour with it', () => {
    expect(paragraph([{ text: 'One more day in the city' }], 100)).toBe('One more day in/the city')
    expect(paragraph([{ text: 'Meet us in 20 minutes at the park' }], 105)).toContain('20 minutes')
  })
  it('respects explicit line breaks and retains all characters on a narrow measure', () => {
    const text = '路程 12\n公里，走了 130 分钟。'
    for (const width of [20, 30, 50, 150]) {
      const result = paragraph([{ text }], width)
      expect(result).toContain('12/公')
      expect(result.replace(/[ /]/g, '')).toBe(text.replace(/\s/g, ''))
    }
  })
})
