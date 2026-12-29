import { describe, expect, it } from 'vitest'
import { scribe } from '../letters'
import { fakeMeasurer } from '../measure'
import { paintPage } from '../paint'
import type { Op, Page } from '../types'
import { DATE, NAME, written } from './written'

const tall = { mode: 'cards', ratio: '9:16' } as const
const short = '# 快下雨了\n\n回到家，阳台上还晾着邻居送的被子。'
const texts = (p: Page) => p.ops.filter((o): o is Extract<Op, { k: 'text' }> => o.k === 'text')
const width = fakeMeasurer().width
const size = (font: string) => Number(/([\d.]+)px/.exec(font)![1])

describe('portrait composition', () => {
  it.each(['essay', 'caption', 'review', 'entry', 'trip', 'year', 'list', 'steps', 'cover'])('keeps the two parts of a short %s together', (id) => {
    const { pages } = written(short, id, { ...tall, showDate: false, showSignature: false })
    expect(pages).toHaveLength(1)
    const [page] = pages
    const lines = texts(page)
    expect(lines[0].y).toBeGreaterThan(page.height * 0.16)
    expect(lines.at(-1)!.y - lines[0].y).toBeLessThan(page.height * 0.48)
    if (!page.cover) expect(page.starts[0].y).toBeLessThan(lines[0].y)
  })

  it('leaves long and multi-page essays on their original top edge', () => {
    const page = written(short + '\n\n+++\n\n明天再去。', 'essay', tall).pages[0]
    expect(page.starts[0].y).toBe(page.contentTop)
    const long = written(short, 'essay', { mode: 'long', ratio: '9:16' }).pages[0]
    expect(long.starts[0].y).toBe(long.contentTop)
  })

  it.each(['excerpt', 'window'])('keeps only the source with the words in %s', (id) => {
    const quote = '# 锦瑟\n\n此情可待成追忆，\n只是当时已惘然。'
    const on = written(quote, id, tall)
    const off = written(quote, id, { ...tall, showDate: false, showSignature: false })
    expect(on.pages[0].ops).toEqual(off.pages[0].ops)
    expect(on.words[0]).toContain('《锦瑟》')
    for (const part of [NAME, DATE]) {
      expect(on.words[0].split(part)).toHaveLength(2)
      expect(off.words[0]).not.toContain(part)
    }
  })

  it.each(['line', 'film', 'cover', 'steps', 'talk', 'window', 'excerpt'])('fits the signature and date on separate ends in %s', (id) => {
    const signature = '海边面馆采访笔记和编辑小组'.repeat(4)
    const md = ['window', 'excerpt', 'talk'].includes(id) ? short + '\n\n' + '窗外还在下雨。'.repeat(36) : short
    const page = written(md, id, { ...tall, signature }).pages[0]
    const name = texts(page).find((o) => o.text.includes('海边'))!
    const date = texts(page).find((o) => o.text === DATE)!
    expect(name.y).toBe(date.y)
    expect(name.x + width(name.text, name.font)).toBeLessThan(date.x - 12)
    expect(date.x).toBeGreaterThan(page.width / 2)
  })

  it.each(['review', 'marked', 'recipe', 'year', 'entry'])('closes %s at the right even alongside a page number', (id) => {
    const { pages, theme } = written(short + '\n\n+++\n\n雨停了。', id, { ...tall, cover: false })
    const page = pages.at(-1)!
    const ctx = scribe(() => {}, width)
    const dates: number[] = []
    ctx.fillText = (t, x) => { if (t.includes(DATE) && ctx.textAlign === 'right') dates.push(x) }
    paintPage(ctx, page, theme, { scale: 1, info: { mode: 'cards', title: '', seed: 1, signature: NAME, showSignature: true, pageNumbers: true, date: DATE, watermark: '' } })
    expect(dates).toEqual([page.width - theme.cardPadding.x])
  })

  it('reserves the full height of a wrapped artist and retains notes inside a list item', () => {
    const artist = '山间临时交响乐团与合唱团的朋友们'
    const music = '# 新发现\n\n- 夜车 - ' + artist + '  \n  这一首适合傍晚听\n- 晴天 - 阿木'
    const { pages, words } = written(music, 'roll', tall)
    expect(words.join('')).toContain(artist)
    expect(words.join('')).toContain('这一首适合傍晚听')
    const lines = texts(pages[0])
    const last = lines.find((o) => o.text.endsWith('朋友们'))!
    const note = lines.find((o) => o.text.startsWith('这一首'))!
    expect(last.y).toBeLessThan(note.y)
    expect(note.y).toBeLessThan(lines.find((o) => o.text === '晴天')!.y)
  })

  it('gives the three indices equal space without touching the words', () => {
    const [page] = written('# 三件事\n\n- 开门：上午九点\n- 等人：十点\n- 出发：十一点', 'tiles', tall).pages
    const lines = texts(page)
    const ids = lines.filter((o) => /^[123]$/.test(o.text))
    expect(ids).toHaveLength(3)
    expect(new Set(ids.map((o) => o.font)).size).toBe(1)
    expect(size(ids[0].font)).toBeGreaterThan(70)
    for (const [i, title] of ['开门', '等人', '出发'].entries()) {
      expect(lines.find((o) => o.text === title)!.y).toBeGreaterThan(ids[i].y + size(ids[i].font))
    }
  })

  it.each(['9:16', '3:4', '4:5'] as const)('puts headings under both narrow and wide step numbers on %s cards', (ratio) => {
    const { pages } = written('# 早餐\n\n## 起锅\n\n水开再放。\n\n## 关火\n\n盖盖子。', 'steps', { ...tall, ratio, cover: false })
    for (const [i, title] of ['起锅', '关火'].entries()) {
      const text = pages.flatMap(texts)
      const n = text.find((o) => o.text === String(i + 1))!
      const h = text.find((o) => o.text === title)!
      expect(h.y).toBeGreaterThan(n.y)
      expect(h.x - n.x).toBeLessThan(70)
    }
  })

  it('fits a six-item camping checklist on a 4:5 card but respects a manual break', () => {
    const list = '# 周末露营\n\n- [x] 帐篷\n- [x] 睡袋：夜里只有 8 度\n- [x] 头灯\n- [ ] 火柴\n- [ ] 开瓶器：上次忘了\n- [ ] 垃圾袋：都带下山'
    const settings = { ...tall, ratio: '4:5' as const, cover: false }
    const { pages, words } = written(list, 'list', settings)
    expect(pages).toHaveLength(1)
    expect(words[0]).toContain('都带下山')
    expect(written(list.replace('头灯', '头灯\n\n+++\n'), 'list', settings).pages).toHaveLength(2)
  })

  it.each(['essay', 'book'])('fits a pasted paragraph as a %s title without losing its last line', (id) => {
    const title = '沿着老街慢慢往前走就能望见那家面馆'.repeat(11)
    const { pages, words } = written('# ' + title, id, { ...tall, pageNumbers: false })
    expect(words.join('')).toContain(title)
    for (const page of pages) for (const line of texts(page)) {
      expect(line.y).toBeGreaterThan(0)
      expect(line.y).toBeLessThan(page.height)
    }
  })
})
