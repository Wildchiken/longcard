import { describe, expect, it } from 'vitest'
import { styleFor } from '../../store/choose'
import { scribe } from '../letters'
import { fakeMeasurer } from '../measure'
import { paintPage } from '../paint'
import { parseMarkdown } from '../parse'
import { isRoll, namedIn, thingsOf } from '../page/modern'
import { DATE, NAME, written } from './written'

const RATIOS = ['3:4', '4:5', '1:1', '9:16'] as const
const LINE = '雪落在水里，没有声音。'
const ESSAY = '# 山里的邮局\n\n邮局只有一间屋，门朝着河。\n\n## 秋天\n\n我在那里住了一个秋天，寄出去十一封信，收到两封。'
const SHOT = '# 傍晚的海\n\n![](lc:a)\n\n在码头等了四十分钟，天色只好了三分钟。拍完这张，手机就没电了，走回去的路上什么都没拍到。'
const SONGS = '# 冬天听的歌\n\n- 夜车 - 小满\n- 雪线以上 - 北屋乐队\n- 《给外婆》阿木\n- 天亮之前 — 小满'
const COVER = '# 夜航\n\n![](lc:a)\n\n船灯一亮，岸就远了。'
const NEWS = '# 这周三件事\n\n- 新店周六开门：青石巷 12 号，上午十点。\n- 老店照常：营业到晚上九点。\n- 招一位店员：会骑车就行。'
const KINDS = { line: LINE, essay: ESSAY, caption: SHOT, roll: SONGS, film: COVER, tiles: NEWS }
const once = (s: string, part: string) => expect(s.split(part), part).toHaveLength(2)
const textOf = (page: { ops: { k: string }[] }) => page.ops.flatMap((o) => (o.k === 'text' ? [o as unknown as { x: number; y: number; text: string; font: string; color: string }] : []))

describe.each(Object.entries(KINDS))('%s', (id, md) => {
  it.each(RATIOS)('is one card: %s', (ratio) => expect(written(md, id, { mode: 'cards', ratio }).words).toHaveLength(1))
  it('stays on the page', () => {
    for (const mode of ['long', 'cards'] as const)
      for (const page of written(md, id, { mode }).pages) for (const o of textOf(page)) {
        expect(o.x).toBeGreaterThanOrEqual(0)
        expect(o.y).toBeLessThan(page.height)
      }
  })
})

it('one line: what is said second is paler, and it stands at the foot', () => {
  const { pages: [page] } = written(LINE, 'line', { mode: 'cards' })
  const at = (c: string) => textOf(page).find((o) => o.text.includes(c))!
  expect(at('雪').color).not.toBe(at('没').color)
  expect(at('没').y).toBeGreaterThan(page.height * 0.75)
})

describe.each(['essay', 'line', 'caption', 'roll', 'tiles'])('prose in %s', (id) => {
  it.each(['long', 'cards', 'book'] as const)('uses the full measure with and without a date in %s', (mode) => {
    for (const ratio of RATIOS) {
      const options = { mode, ratio }
      const essay = ESSAY.replace('山里的邮局', '山间清晨')
      const withDate = written(essay, id, options)
      const hidden = written(essay, id, { ...options, showDate: false, showSignature: false })
      const left = mode === 'long' ? withDate.theme.padding.x : withDate.theme.cardPadding.x
      const positions = (pages: typeof withDate.pages) => pages.flatMap((p) => textOf(p).map(({ text, x, y }) => ({ text, x, y })))
      const lines = positions(withDate.pages)
      for (const first of ['邮', '秋', '我']) {
        expect(lines.find((o) => o.text.startsWith(first))?.x, first).toBeCloseTo(left)
      }
      expect(positions(hidden.pages)).toEqual(lines)
      expect(hidden.words.join('')).not.toContain(DATE)
      expect(hidden.words.join('')).not.toContain(NAME)
      expect(withDate.words.join('').split(DATE)).toHaveLength(2)
      expect(withDate.words.at(-1)).toContain(NAME)
    }
  })

  it('keeps the date off the opening card and the body aligned on later cards', () => {
    const { pages, words, theme } = written(ESSAY + '\n\n+++\n\n雪落在水里。', id, { mode: 'cards', ratio: '9:16' })
    expect(pages.length).toBeGreaterThan(1)
    expect(words.slice(0, -1).join('')).not.toContain(DATE)
    expect(words.at(-1)).toContain(DATE)
    expect(textOf(pages.at(-1)!).find((o) => o.text.startsWith('雪'))?.x).toBe(theme.cardPadding.x)
  })
})

it.each(['long', 'cards', 'book'] as const)('sets the date in the closing right corner in %s', (mode) => {
  const { pages, theme } = written(ESSAY + '\n\n+++\n\n还有一件事。', 'essay', { mode, ratio: '9:16' })
  const page = pages.at(-1)!
  const padding = mode === 'long' ? theme.padding : theme.cardPadding
  const ctx = scribe(() => {}, fakeMeasurer().width)
  const lines: { text: string; x: number; y: number; align: CanvasTextAlign }[] = []
  ctx.fillText = (text, x, y) => lines.push({ text, x, y, align: ctx.textAlign })
  paintPage(ctx, page, theme, {
    scale: 1,
    info: { mode, seed: 1, title: '山里的邮局', signature: NAME, showSignature: true, pageNumbers: true, date: DATE, watermark: '' },
  })
  const date = lines.filter((l) => l.text.includes(DATE))
  expect(date).toHaveLength(1)
  expect(date[0]).toMatchObject({ align: 'right', x: page.width - padding.x })
  expect(date[0].y).toBeGreaterThan(page.height - padding.bottom)
  expect(lines.find((l) => l.text.includes(NAME))?.x).toBe(padding.x)
  if (mode !== 'long') expect(date[0].text.endsWith(String(page.num))).toBe(true)
})

it('a photograph runs off the page, and is never pulled out of shape', () => {
  for (const [id, md] of [['caption', SHOT], ['film', COVER]])
    for (const ratio of RATIOS) {
      const { pages, theme } = written(md, id, { mode: 'cards', ratio })
      const shot = pages[0].ops.find((o) => o.k === 'image')!
      if (shot.k !== 'image') throw new Error('no picture')
      if (id === 'caption') expect(shot.x).toBe(theme.cardPadding.x)
      expect(shot.y).toBe(0)
      expect(shot.x + shot.w).toBe(1080)
      expect(shot.cut!.w! / shot.cut!.h).toBeCloseTo(800 / 600, 2)
    }
})

describe('names', () => {
  it.each([['夜车 - 小满', '夜车', '小满'], ['《呼兰河传》萧红', '呼兰河传', '萧红'], ['Night Train — Amu', 'Night Train', 'Amu'], ['边城 / 沈从文', '边城', '沈从文']])('%s', (l, name, by) => expect(namedIn(l)).toEqual({ name, by }))
  it.each(['夜车', '早上 8-9 点开门。', 'well-known', '他说——算了，不说了。'])('not %s', (l) => expect(namedIn(l)).toBeNull())
  it('says each once, and how many there are', () => {
    const [w] = written(SONGS, 'roll').words
    for (const part of ['夜车', '雪线以上', '北屋乐队', '给外婆', '冬天听的歌']) once(w, part)
    expect(w).toContain('4')
  })
  it('an article with a list in it is not one', () => expect(isRoll(parseMarkdown(`${'邮局只有一间屋，门朝着河。'.repeat(8)}\n\n- 信\n- 邮票`, true))).toBe(false))
})

describe('a few things', () => {
  it('reads a list, or short sections', () => {
    expect(thingsOf(parseMarkdown(NEWS, true))!.things).toHaveLength(3)
    expect(thingsOf(parseMarkdown('# 周报\n\n## 开门\n\n周六十点。\n\n## 招人\n\n会骑车就行。', true))!.things).toHaveLength(2)
    expect(thingsOf(parseMarkdown(ESSAY, true))).toBeNull()
  })
  it('keeps every word, whatever comes after', () => {
    const w = written(NEWS + '\n\n有事打电话给小满。', 'tiles').words.join('')
    for (const part of ['新店周六开门', '青石巷', '老店照常', '会骑车就行', '有事打电话']) once(w, part)
  })
})

it('each is suggested for its own kind of text', () => {
  expect(styleFor(SHOT, 'book')).toBe('caption')
  expect(styleFor(COVER, 'book')).toBe('film')
  expect(styleFor(SONGS, 'book')).toBe('roll')
  expect(styleFor(NEWS, 'book')).toBe('tiles')
  expect(styleFor('# 周末露营\n\n- 帐篷\n- 睡袋\n- 头灯', 'book')).not.toBe('roll')
})

it('no word of a title is cut in two', () => {
  const words = (id: string, md: string) => textOf(written(md, id, { mode: 'cards' }).pages[0])
  for (const [id, md] of [['essay', '# Grandma’s Responsibilities\n\nThree jars.'], ['line', 'Uncharacteristically quiet tonight.'], ['film', '# Internationalisation\n\n![](lc:a)']]) {
    const long = md.match(/[\p{L}’]{9,}/u)![0]
    expect(words(id, md).some((o) => o.text.includes(long)), id).toBe(true)
  }
})
