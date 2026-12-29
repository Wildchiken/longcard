import { describe, expect, it } from 'vitest'
import type { Page } from '../types'
import { verticalDate } from '../vertical'
import { DATE, NAME, written } from './written'

const title = '楼下那家面馆'
const byline = '城市厨房编辑部文稿整理小组与这条街的十二位住户们共同编写'
const credit = byline + '，也感谢一路陪伴我们的朋友们和邻居们。'
const when = verticalDate(DATE)
const story = '# ' + title + '\n\n' + '开了十一年，换过两次招牌，没换过汤。老板每天五点起来熬骨头。'.repeat(18)

function inside(page: Page) {
  for (const g of page.ops) {
    if (g.k !== 'glyph') continue
    expect(g.x - g.size / 2).toBeGreaterThan(0)
    expect(g.x + g.size / 2).toBeLessThan(page.width - (page.cover ? 136 : 0))
    expect(g.y - g.size / 2).toBeGreaterThan(page.contentTop)
    expect(g.y + g.size / 2).toBeLessThan(page.contentBottom)
  }
}

describe('stitched vertical pages', () => {
  it.each(['cards', 'book'] as const)('keeps a title alone on a single signed cover in %s', (mode) => {
    for (const showDate of [true, false])
      for (const showSignature of [true, false]) {
        const { pages, words } = written('# ' + title, 'vertical', { mode, ratio: '9:16', showDate, showSignature })
        expect(pages).toHaveLength(1)
        expect(pages[0]).toMatchObject({ cover: true, index: 0, total: 1 })
        if (mode === 'book') expect(pages[0]).toMatchObject({ num: 1, numTotal: 8 })
        expect(words[0]).toBe(title + (showDate ? when : '') + (showSignature ? NAME : ''))
        inside(pages[0])
      }
  })

  it('keeps the date and an entire long signature beside the slip', () => {
    const { words, pages } = written('# ' + title, 'vertical', { mode: 'cards', ratio: '9:16', signature: byline })
    expect(words).toEqual([title + when + byline])
    inside(pages[0])
  })

  it('does not introduce a separate cover or a new page of credits for a short note', () => {
    for (const mode of ['cards', 'book'] as const)
      for (const ratio of ['1:1', '9:16'] as const) {
        const { pages, words } = written('今天下雨。', 'vertical', { mode, ratio, fontScale: 1.4, signature: credit })
        expect(pages).toHaveLength(1)
        expect(pages[0].cover).toBe(false)
        expect(words[0]).toContain(when + credit)
        inside(pages[0])
      }
  })

  it.each(['cards', 'book', 'long'] as const)('keeps the full credit and dates only the last page in %s', (mode) => {
    for (const ratio of ['1:1', '9:16'] as const) {
      const { pages, words } = written(story, 'vertical', { mode, ratio, signature: credit })
      if (mode !== 'long') {
        expect(pages[0].cover).toBe(true)
        expect(words[0]).toBe(title + credit)
        expect(words.slice(0, -1).join('')).not.toContain(when)
      }
      expect(words.at(-1)).toContain(when + credit)
      pages.forEach(inside)
    }
  })

  it('marks a shortened paragraph in the signature field and stays clear of the binding', () => {
    const { pages, words } = written('# ' + title.repeat(12), 'vertical', { mode: 'cards', ratio: '1:1', signature: credit.repeat(8) })
    expect(words[0]).toContain(title.repeat(12) + when)
    expect(words[0].endsWith('…')).toBe(true)
    inside(pages[0])
  })
})
