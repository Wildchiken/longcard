import { describe, expect, it } from 'vitest'
import { PRESETS } from '../../style/presets'
import { cutPage } from '../cuts'
import type { Op, Page } from '../types'
import { written } from './written'

const say = '这一天没有安排，沿着海岸走，走累了就坐下，看船一条一条地回来。'
const section = (n: number) => `## 第${n}天

${say.repeat(3)}

![](lc:a?c=${encodeURIComponent('码头')})

${say.repeat(9)}

- 带伞
- 带水，路上没有店

> ${say.repeat(2)}

\`\`\`
walk --slowly
sit --down
\`\`\`

${say}`
const text = '# 海边\n\n' + Array.from({ length: 14 }, (_, i) => section(i + 1)).join('\n\n')
const pageOf = (id: string, md = text) => written(md, id, { mode: 'long' }).pages[0]

const isWord = (o: Op) => o.k === 'text' || o.k === 'glyph'
/** The rows that the letters of an op stand in for certain. */
const rowsOf = (o: Op) => {
  if (o.k === 'text') {
    const size = Number(/([\d.]+)px/.exec(o.font)![1])
    return [o.y - size * 0.8, o.y + size * 0.15]
  }
  return o.k === 'glyph' ? [o.y - o.size * 0.4, o.y + o.size * 0.4] : [o.y + 1, o.y + o.h - 1]
}
/** Everything that must stay whole: words, pictures, and what is drawn with nothing on it, like a print. */
const whole = (page: Page) =>
  page.ops.filter((o) => isWord(o) || o.k === 'image' || (o.k === 'fn' && !page.ops.some((x) => isWord(x) && x.y > o.y && x.y < o.y + o.h)))
const crossed = (ops: Op[], y: number) => ops.filter((o) => y > rowsOf(o)[0] && y < rowsOf(o)[1])

describe('cutting a long page', () => {
  it('leaves a page alone that fits', () => {
    const page = pageOf('book', '# 晨跑\n\n六点的河边没有人。')
    expect(cutPage(page, page.height)).toEqual([0, page.height])
  })

  it('never cuts through words or a picture, in any style', () => {
    for (const { id } of PRESETS) {
      const page = pageOf(id)
      for (const most of [15_000, 9_000]) {
        const cuts = cutPage(page, most)
        const parts = cuts.slice(1).map((y, i) => y - cuts[i])
        expect(parts.length, id).toBeGreaterThan(1)
        expect([cuts[0], cuts[cuts.length - 1]], id).toEqual([0, page.height])
        expect(Math.max(...parts), id).toBeLessThanOrEqual(most)
        expect(Math.max(...parts) / Math.min(...parts), id).toBeLessThan(1.6)
        for (const y of cuts.slice(1, -1)) expect(crossed(whole(page), y), `${id} at ${y}`).toEqual([])
      }
    }
  })

  it('cuts between bubbles and between framed sheets, not through them', () => {
    for (const id of ['talk', 'vertical']) {
      const page = pageOf(id)
      const paper = page.ops.filter((o) => o.k === 'fn')
      expect(paper.length).toBeGreaterThan(5)
      for (const y of cutPage(page, 9_000).slice(1, -1)) expect(crossed(paper, y), `${id} at ${y}`).toEqual([])
    }
  })

  it('parts two bands of colour on the line between them', () => {
    const page = pageOf('steps')
    const edges = page.ops.flatMap((o) => (o.k === 'rect' && o.w === page.width ? [o.y, o.y + o.h] : []))
    const cuts = cutPage(page, 9_000).slice(1, -1)
    // the sections are shorter than the parts, so every cut can be on such a line
    for (const y of cuts) expect(edges).toContain(y)
  })

  it('does not leave a heading behind without its text', () => {
    const md = '# 目录\n\n' + Array.from({ length: 40 }, (_, i) => `## 第${i}节\n\n${say.repeat(3).slice(0, 20 + i)}`).join('\n\n')
    for (const id of ['book', 'cover', 'quote', 'talk', 'list']) {
      const page = pageOf(id, md)
      const lines = page.ops.flatMap((o) => (o.k === 'text' && o.text.trim() ? [o] : [])).sort((a, b) => a.y - b.y)
      expect(lines.filter((l) => l.text.includes('节')), id).toHaveLength(40)
      const ends: string[] = []
      for (let most = 4_000; most < 12_000; most += 100) for (const y of cutPage(page, most).slice(1, -1)) ends.push(lines.filter((l) => l.y < y).pop()!.text)
      // where the parts only just hold the page, there is no other place
      expect(ends.filter((x) => x.includes('节')).length / ends.length, id).toBeLessThan(0.02)
    }
  })

  it('cuts a picture only when it is taller than a whole part', () => {
    const { pages } = written(`${say}\n\n![](lc:a)\n\n${say}`, 'book', { mode: 'long' }, () => ({ width: 100, height: 2000 }))
    const [page] = pages
    const most = 9_000
    const cuts = cutPage(page, most)
    expect(cuts[cuts.length - 1]).toBe(page.height)
    for (let i = 1; i < cuts.length; i++) expect(cuts[i] - cuts[i - 1]).toBeLessThanOrEqual(most)
    for (const y of cuts.slice(1, -1)) expect(crossed(page.ops.filter(isWord), y)).toEqual([])
  })
})
