import { describe, expect, it } from 'vitest'
import { styleFor } from '../../store/choose'
import { tallyIn } from '../page/occasions'
import { toBlocks } from '../render'
import { DATE, NAME, written } from './written'

const YEAR = '# 阿木的 2026\n\n31 本书读完了\n\n4 次看海\n\n212 顿自己做的饭\n\n还有 1 只猫，是在楼下捡的。'
const INVITE = '# 搬新家 吃火锅\n\n一月二日　星期六　晚六点\n青石巷 12 号 三楼\n带上胃口就行\n\n阿木 和 小满'
const texts = (md: string, id: string, s = {}) => written(md, id, s).pages.map((p) => p.ops.flatMap((o) => (o.k === 'text' ? [{ ...o, size: Number(/([\d.]+)px/.exec(o.font)![1]) }] : [])))

describe('a line that counts', () => {
  it.each([
    ['31 本书读完了', '', '31', '本书读完了'],
    ['读了 31 本书', '读了', '31', '本书'],
    ['跑步：1,204 公里', '跑步', '1,204', '公里'],
    ['92% 的日子没吃糖', '', '92%', '的日子没吃糖'],
    ['3 年没断的习惯。', '', '3', '年没断的习惯'],
    ['31 books finished', '', '31', 'books finished'],
  ])('%s', (line, pre, n, post) => expect(tallyIn(line)).toEqual({ pre, n, post }))
  it.each(['还有 1 只猫，是在楼下捡的。', '2026 年', '我的 2026', '12 月 3 日', '8 点起床', '第 3 次搬家', '3-5 个人', '31', '读了 31 本书 看了 4 次海', '花了 ¥300 元'])('not %s', (line) => expect(tallyIn(line)).toBeNull())
})

describe('a year in numbers', () => {
  it('sets the numbers far larger than their words, and says everything once', () => {
    const [page] = texts(YEAR, 'year')
    const size = (c: string) => page.find((o) => o.text.includes(c))!.size
    expect(size('3')).toBeGreaterThan(size('书') * 3)
    expect(page.map((o) => o.text).join('')).toBe('阿木的 2026 31本书读完了4次看海212顿自己做的饭还有 1 只猫，是在楼下捡的。'.replace('2026 ', '2026'))
  })
  it.each(['3:4', '4:5', '1:1', '9:16'] as const)('stays on one card: %s', (ratio) => {
    expect(texts(YEAR, 'year', { mode: 'cards', ratio })).toHaveLength(1)
    expect(texts('# 我的 2026\n\n- 读了 31 本书\n- 跑步：1,204 公里\n- 看了 18 场电影\n- 去了 6 个城市', 'year', { mode: 'cards', ratio })).toHaveLength(1)
  })
  it('takes the first of a few lines for the title', () => {
    const [page] = texts('这一年\n31 本书\n4 次看海', 'year')
    expect(page.map((o) => o.text).join('')).toBe('这一年31本书4次看海')
  })
  it('leaves an article as it is', () => {
    const md = '# 读书\n\n去年冬天开始读的，一直读到开春。\n\n每天晚上读一点，读完就睡。\n\n后来换了灯。\n\n后来又换了椅子。\n\n一共 31 本书'
    expect(Math.max(...texts(md, 'year')[0].slice(4).map((o) => o.size))).toBeLessThan(80)
  })
})

describe('an invitation', () => {
  it('gives each half of the title a line, and hangs the hosts at the foot', () => {
    const [page] = texts(INVITE, 'invite')
    const y = (c: string) => page.find((o) => o.text.includes(c))!.y
    expect(y('吃')).toBeGreaterThan(y('搬') + 60)
    expect(y('满')).toBeGreaterThan(y('胃') + 60)
  })
  it('does not print the day it was typed beside the day of the feast', () => {
    expect(written(INVITE, 'invite').words[0]).not.toContain(DATE)
    expect(written('# 来坐坐\n\n带上胃口就行。', 'invite').words[0]).toContain(DATE)
  })
  it('is signed by whoever is named in it, or else by name', () => {
    expect(written(INVITE, 'invite').words[0]).not.toContain(NAME)
    expect(written(INVITE.replace('\n\n阿木 和 小满', ''), 'invite').words[0].endsWith(NAME)).toBe(true)
    // the last line is no name because it is short
    expect(written('# 吃火锅\n\n一月二日 晚六点\n\n带上胃口就行', 'invite').words[0]).toContain('带上胃口就行' + NAME)
  })
  it('keeps a line over the title there', () => {
    expect(toBlocks('请你来\n\n' + INVITE, 'invite').slice(0, 2).map((b) => b.type)).toEqual(['paragraph', 'heading'])
  })
  it.each(['3:4', '4:5', '1:1', '9:16'] as const)('is one card: %s', (ratio) => expect(texts('请你来\n\n' + INVITE, 'invite', { mode: 'cards', ratio })).toHaveLength(1))
})

it('each is suggested for its own kind of text', () => {
  expect(styleFor(YEAR, 'book')).toBe('year')
  expect(styleFor('请你来\n\n' + INVITE, 'book')).toBe('invite')
  expect(styleFor('# 番茄炒蛋\n\n- 番茄 2 个\n- 鸡蛋 3 个\n- 糖 1 勺', 'book')).not.toBe('year')
  expect(styleFor('# 周末安排\n\n周六 9:00 去修表，下午去看展。', 'book')).not.toBe('invite')
})
