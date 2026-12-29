import { describe, expect, it } from 'vitest'
import { formatImageRef } from '../imageref'
import { DATE, NAME, written } from './written'

const title = '雨停之后，沿着河堤去找那家只在周末开门的旧书店'
const caption = '右边的楼梯通往旧书店，经过楼梯，穿过桥洞，沿着河岸继续往前走，傍晚就能看见远处的灯火。'
const body = '回来的路上，只剩下卖橘子的摊位。'
const photo = (text: string) => '![](' + formatImageRef({ id: 'a', caption: text }) + ')'
const portrait = () => ({ width: 900, height: 1600 })
const landscape = () => ({ width: 1600, height: 900 })
const settings = { mode: 'cards', ratio: '9:16' } as const

describe.each(['1:1', '9:16'] as const)('photos at %s', (ratio) => {
  for (const [id, image] of [['portrait', portrait], ['landscape', landscape]] as const) {
    it.each(['caption', 'film'])('keeps the ' + id + ' photo and all its text on paper in %s', (style) => {
      const { pages, words } = written(['# ' + title, photo(caption), body].join('\n\n'), style, { ...settings, ratio }, image)
      const ink = words.join('')
      for (const part of [title, caption, body, NAME, DATE]) expect(ink.split(part), part).toHaveLength(2)
      const first = pages[0]
      const shot = first.ops.find((o) => o.k === 'image')
      if (shot?.k !== 'image') throw new Error('missing photo')
      expect(shot.x + shot.w).toBe(first.width)
      expect(shot.y).toBe(0)
      expect(shot.cut!.w! / shot.cut!.h).toBeCloseTo(image().width / image().height, 2)
      for (const page of pages) {
        for (const op of page.ops) if (op.k === 'text') {
          expect(op.y, op.text).toBeGreaterThan(0)
          expect(op.y, op.text).toBeLessThan(style === 'caption' ? page.contentBottom : page.height)
        }
      }
    })
  }
  it.each(['caption', 'film'])('does not let paragraphs in the title run off a %s card', (style) => {
    const text = title.repeat(9)
    const { pages, words } = written('# ' + text + '\n\n' + body, style, { ...settings, ratio, showSignature: false, showDate: false, pageNumbers: false })
    expect(words.join('').replace(/\s/g, '')).toBe(text + body)
    for (const page of pages)
      for (const op of page.ops) if (op.k === 'text') {
        expect(op.y, op.text).toBeGreaterThan(0)
        expect(op.y, op.text).toBeLessThan(page.height)
      }
  })
  it.each(['caption', 'film'])('paginates an imported caption longer than one %s card', (style) => {
    const note = caption.repeat(17)
    const { pages, words } = written('# 弄堂\n\n' + photo(note) + '\n\n' + body, style, { ...settings, ratio, pageNumbers: false }, portrait)
    expect(pages.length).toBeGreaterThan(1)
    expect(words.join('')).toContain(note)
    expect(words.join('').split(body)).toHaveLength(2)
    expect(pages.flatMap((p) => p.ops).filter((o) => o.k === 'image')).toHaveLength(1)
    for (const page of pages)
      for (const op of page.ops) if (op.k === 'text') expect(op.y).toBeLessThan(page.contentBottom)
  })
  it.each(['caption', 'film'])('respects an explicit break before the first %s photograph', (style) => {
    const { pages } = written('# 城南\n\n+++\n\n' + photo('河边'), style, { ...settings, ratio })
    expect(pages[0].ops.some((o) => o.k === 'image')).toBe(false)
    expect(pages[1].ops.some((o) => o.k === 'image')).toBe(true)
  })
  it('keeps a brief note on the full-bleed cover and leaves the date in its upper corner', () => {
    const { pages, words } = written('# 夜航\n\n' + photo('春分前一天') + '\n\n船终于来了。', 'film', { ...settings, ratio })
    expect(pages).toHaveLength(1)
    expect(words[0]).toContain('春分前一天')
    expect(pages[0].ops.find((op) => op.k === 'image')).toMatchObject({ x: 0, y: 0, w: pages[0].width, h: pages[0].height })
    expect(pages[0].ops.find((op) => op.k === 'text' && op.text === DATE)!.x).toBeGreaterThan(pages[0].width / 2)
  })
  it('keeps a standalone title as a cover but starts a longer article with its actual text', () => {
    const cover = written('# 夜航', 'film', { ...settings, ratio })
    expect(cover.pages[0].bare).toBe(true)
    const article = written('# 夜航\n\n' + body.repeat(7), 'film', { ...settings, ratio })
    expect(article.words[0]).toContain(body)
  })
})
