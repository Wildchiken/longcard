import { describe, expect, it } from 'vitest'
import { styleFor } from '../../store/choose'
import { DATE, NAME, written } from './written'

// The pages for what one has read: a line, a few lines, a passage with a
// sentence marked, an excerpt with one's own words.

const LINE = '此情可待成追忆，只是当时已惘然。\n\n—— 李商隐《锦瑟》'
const NOTE = '其实地上本没有路，走的人多了，也便成了路。\n\n—— 鲁迅《故乡》\n\n今天在地铁上又看到。'
const PAGE = '路上只我一个人，背着手踱着。这一片天地好像是我的；我也像超出了平常的自己，到了另一世界里。==我爱热闹，也爱冷静；==像今晚上，什么都可以想。\n\n—— 朱自清《荷塘月色》'
const texts = (md: string, id: string, s = {}) => written(md, id, s).pages.map((p) => p.ops.flatMap((o) => (o.k === 'text' ? [o] : [])))

describe('pages for reading', () => {
  it.each(['excerpt', 'window'])('%s: says whose words they are, without the dash', (id) => {
    const { words } = written(LINE, id)
    expect(words[0]).toContain('李商隐《锦瑟》')
    expect(words[0]).not.toContain('—')
    expect(words[0].includes('“')).toBe(id === 'excerpt')
  })

  it.each(['excerpt', 'window', 'quote'])('%s: a line of verse is not broken', (id) => {
    const ops = texts(LINE, id)[0]
    const row = (c: string) => ops.find((o) => o.text.includes(c))!.y
    expect(row('此')).toBe(row('忆'))
    expect(row('只')).toBe(row('惘'))
    expect(row('此')).not.toBe(row('只'))
  })

  it('excerpt: a second mark closes it in the middle of the page', () => {
    expect(written(LINE, 'excerpt').words[0]).not.toContain('”')
  })

  it('window: a long text is on plain paper', () => {
    const long = '写得很平实，没有一句多余的话。'.repeat(20)
    expect(written(LINE, 'window').pages[0].article).toBeFalsy()
    for (const mode of ['long', 'cards'] as const) expect(written(long, 'window', { mode }).pages.every((p) => p.article)).toBe(true)
  })

  it('marked: other words step back only if there is a marked one', () => {
    const ink = (md: string, c: string) => texts(md, 'marked')[0].find((o) => o.text.includes(c))!.color
    expect(ink(PAGE, '热')).not.toBe(ink(PAGE, '路'))
    const plain = PAGE.replaceAll('==', '')
    expect(ink(plain, '热')).toBe(ink(plain, '路'))
    expect(ink(plain, '路')).not.toBe(ink(PAGE, '路'))
  })

  it('note: the excerpt is on the band, one’s own words below it', () => {
    for (const s of [{}, { mode: 'cards' as const }]) {
      const { pages } = written(NOTE, 'note', s)
      const band = pages[0].ops.find((o) => o.k === 'rect')!
      const y = (c: string) => pages[0].ops.flatMap((o) => (o.k === 'text' && o.text.includes(c) ? [o.y] : []))[0]
      expect(band).toMatchObject({ x: 0, y: 0, w: 1080 })
      const end = band.k === 'rect' ? band.h : 0
      expect(y('鲁')).toBeLessThan(end)
      expect(y('铁')).toBeGreaterThan(end)
    }
  })

  it('note: on a square card a long answer begins on the next one', () => {
    const { words } = written(NOTE + '以前觉得他在鼓劲，现在觉得他只是说了实话。'.repeat(5), 'note', { mode: 'cards', ratio: '1:1' })
    expect(words[0]).not.toContain('地铁')
    expect(words[1]).toContain('地铁')
    expect(words.join('').split(NAME).length - 1).toBeGreaterThan(0)
    expect(words.join('').split(DATE).length - 1).toBe(1)
  })

  it('is suggested for what was copied from a book', () => {
    expect(styleFor(LINE, 'book')).toBe('excerpt')
    expect(styleFor(NOTE, 'book')).toBe('note')
    expect(styleFor(PAGE, 'book')).toBe('marked')
  })
})
