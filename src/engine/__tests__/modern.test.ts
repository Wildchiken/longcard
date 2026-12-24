import { describe, expect, it } from 'vitest'
import { styleFor } from '../../store/choose'
import { parseMarkdown } from '../parse'
import { isRoll, namedIn, thingsOf } from '../page/modern'
import { written } from './written'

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

it('an essay: the text beside its margin, headings back at the edge', () => {
  const at = (c: string) => textOf(written(ESSAY, 'essay').pages[0]).find((o) => o.text.includes(c))!
  expect(at('门').x).toBeGreaterThan(at('秋').x)
})

it('a photograph runs off the page, and is never pulled out of shape', () => {
  for (const [id, md] of [['caption', SHOT], ['film', COVER]])
    for (const ratio of RATIOS) {
      const shot = written(md, id, { mode: 'cards', ratio }).pages[0].ops.find((o) => o.k === 'image')!
      if (shot.k !== 'image') throw new Error('no picture')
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
