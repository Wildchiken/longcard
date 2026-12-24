import { describe, expect, it } from 'vitest'
import { styleFor } from '../../store/choose'
import { amountIn, factsIn, soundIn, stopIn } from '../page/handy'
import { written } from './written'

const RECIPE = '# 番茄炒蛋\n\n2 人份 · 10 分钟\n\n- 番茄 2 个\n- 鸡蛋 3 个\n- 盐 少许\n\n1. 鸡蛋打散，热油下锅，凝固就盛出。\n2. 番茄切块，炒到出沙，放糖和盐。'
const WORD = '# 落苏\n\nluò sū 名词\n\n江浙一带对茄子的叫法。\n\n> “今朝落苏蛮新鲜。”\n\n夏天就吃这个。'
const DAY = '# 岛上一天\n\n![](lc:a)\n\n06:40 码头看日出\n风大，多穿一件\n\n09:00 环岛骑车\n\n12:30 阿婆面馆\n\n17:50 灯塔\n最后一班船 18:30'
const RATIOS = ['3:4', '4:5', '1:1', '9:16'] as const
const once = (s: string, part: string) => expect(s.split(part)).toHaveLength(2)

describe('a recipe', () => {
  it.each([['番茄 2 个', '番茄', '2 个'], ['盐：少许', '盐', '少许'], ['番茄2个', '番茄', '2个'], ['小葱 一把', '小葱', '一把'], ['Flour 200 g', 'Flour', '200 g'], ['Salt, a pinch', 'Salt', 'a pinch']])('%s', (l, name, amount) => expect(amountIn(l)).toEqual({ name, amount }))
  it.each(['加热 10 分钟', '鸡蛋打散，热油下锅，凝固就盛出。', '虾米', '3 个鸡蛋', '第一条'])('not %s', (l) => expect(amountIn(l)).toBeNull())
  it('knows for how many and how long', () => {
    expect(factsIn('2 人份 · 10 分钟')).toEqual(['2 人份', '10 分钟'])
    expect(factsIn('一人份 15 分钟')).toEqual(['一人份', '15 分钟'])
    expect(factsIn('Serves 2 · 10 minutes')).toEqual(['Serves 2', '10 minutes'])
    expect(factsIn('等了 10 分钟，水开了。')).toBeNull()
  })
  it.each(RATIOS)('is one card: %s', (ratio) => {
    const { words } = written(RECIPE, 'recipe', { mode: 'cards', ratio })
    expect(words).toHaveLength(1)
    for (const part of ['番茄炒蛋', '2 人份', '少许', '热油下锅']) once(words[0].replace(/\s+/g, ' '), part)
  })
})

describe('a word', () => {
  it('reads how it sounds and what it is', () => {
    expect(soundIn('luò sū 名词')).toEqual({ sound: 'luò sū', kinds: ['名词'] })
    expect(soundIn('/ˈpɛtrɪkɔː/ noun')).toEqual({ sound: '/ˈpɛtrɪkɔː/', kinds: ['noun'] })
    expect(soundIn('〔动词〕')).toEqual({ sound: '', kinds: ['动词'] })
  })
  it.each(['江浙一带对茄子的叫法。', 'The smell of rain', 'hello', '名词解释'])('not %s', (l) => expect(soundIn(l)).toBeNull())
  it('takes the sound out of the title', () => expect(written('# 侬好（nóng hǎo）\n\n上海话里的“你好”。', 'entry').words[0]).toMatch(/^侬好nóng hǎo上/))
  it.each(RATIOS)('is one card: %s', (ratio) => expect(written(WORD, 'entry', { mode: 'cards', ratio }).words).toHaveLength(1))
})

describe('the plan of a day', () => {
  it.each([['06:40 码头看日出', '06:40', ''], ['9:00-10:30 早饭', '9:00', '10:30'], ['傍晚：灯塔', '傍晚', ''], ['6:40 am Sunrise', '6:40 am', ''], ['第一天 到站', '第一天', '']])('%s', (l, time, until) => expect(stopIn(l)).toMatchObject({ time, until }))
  it.each(['06:40', '晚上好', '中间休息', '最后一班船 18:30', '3:2 赢了'])('not %s', (l) => expect(stopIn(l)).toBeNull())
  it('says everything once, notes under their stop', () => {
    const { pages, words } = written(DAY, 'trip')
    for (const part of ['岛上一天', '06:40', '码头看日出', '风大，多穿一件', '最后一班船']) once(words[0], part)
    const text = pages[0].ops.flatMap((o) => (o.k === 'text' ? [o] : []))
    const at = (c: string) => text.find((o) => o.text.includes(c))!
    expect(at('风').x).toBe(at('码').x)
    expect(at('风').y).toBeGreaterThan(at('码').y)
    expect(at('环').y).toBeGreaterThan(at('风').y)
  })
  it('loses nothing: words before, between and after the hours', () => {
    const { words } = written('# 婚礼\n\n早点睡。\n\n- 6:00 化妆，伴娘一起\n- 9:00 接亲（带红包）\n\n> 别忘了戒指\n\n- 晚上 回家\n\n有事打电话给小满。', 'trip')
    for (const part of ['早点睡', '伴娘一起', '带红包', '别忘了戒指', '回家', '有事打电话']) once(words[0], part)
    const mixed = written('# 今天\n\n先吃早饭\n9:00 出门\n带伞\n11:00 到了', 'trip').words[0]
    for (const part of ['先吃早饭', '出门', '带伞', '到了']) once(mixed, part)
  })
  it.each(RATIOS)('is one card: %s', (ratio) => expect(written(DAY, 'trip', { mode: 'cards', ratio }).words).toHaveLength(1))
})

it('each is suggested for its own kind of text', () => {
  expect(styleFor(RECIPE, 'book')).toBe('recipe')
  expect(styleFor(WORD, 'book')).toBe('entry')
  expect(styleFor(DAY, 'book')).toBe('trip')
  expect(styleFor('# 购物清单\n\n- 番茄 2 个\n- 牛奶 1 盒\n- 面包', 'book')).not.toBe('recipe')
  expect(styleFor('# 读书\n\n去年冬天 9:00 开始读，一直读到开春，每天晚上读一点，读完就睡。', 'book')).not.toBe('trip')
})
