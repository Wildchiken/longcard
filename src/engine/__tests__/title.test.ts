import { describe, expect, it } from 'vitest'
import { autoTitle, toBlocks } from '../render'
import { suggestStyle } from '../suggest'

const LONG = '正文写了好几句话，讲清楚了事情的来龙去脉，也讲了自己的看法。'.repeat(3)
const titled = (line: string, rest = LONG) => autoTitle(`${line}\n\n${rest}`).startsWith('# ')

describe('the first line as the title', () => {
  it.each(['2026 年终总结', '30岁之后，我才明白的10个道理', '为什么我劝你不要轻易裸辞？', '12月22日 冬至 晴', '3.5 元一斤的橘子', '第三章 雨夜', '读书笔记：《置身事内》', '**我的一天**'])('takes %s', (s) => expect(titled(s)).toBe(true))

  it.each(['亲爱的妈妈：', '各位同事：', '我想说：', '“少即是多”', '大家好！', '各位好', 'Hi team,', '月份　收入　支出', '下雨了。', '1. 早睡', '小林 12:03', '2026-12-22 12:03 小林', '[22/12/2026, 12:03:05] Anna: Are you coming?', '时间：周六下午', 'https://a.com/x', '#话题', '- 列表'])('does not take %s', (s) => expect(titled(s)).toBe(false))

  it('leaves the first half of a short quote alone', () => {
    for (const s of ['生活不是等暴风雨过去\n\n而是学会在雨中跳舞\n\n——《雨中曲》', '愿你\n\n被这个世界温柔相待', '下雨了\n\n雨停了']) expect(autoTitle(s)).toBe(s)
    // on a quote card even a long rest does not make one
    expect(autoTitle(`有人说\n\n${LONG}`, 'quote')).toBe(`有人说\n\n${LONG}`)
  })

  it('knows a poem, and a line above a sentence', () => {
    expect(titled('静夜思', '床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。')).toBe(true)
    expect(titled('外婆的腌菜坛子', '开一次，酸一次，急什么。')).toBe(true)
  })

  it('sees one right above a list', () => {
    expect(autoTitle('周末要带的\n- 伞\n- 水')).toBe('# 周末要带的\n- 伞\n- 水')
    expect(autoTitle('先说三点：\n1. 甲\n2. 乙')).toBe('先说三点：\n1. 甲\n2. 乙')
  })

  it('does not take one of several for the title of all', () => {
    expect(titled('第一章 出发', `${LONG}\n\n第二章 到达\n\n${LONG}`)).toBe(false)
    expect(titled('老板：早', `客人：早，一碗面\n\n老板：${LONG}`)).toBe(false)
  })
})

describe('a page with one line', () => {
  const one = (md: string, kind?: Parameters<typeof toBlocks>[1]) => toBlocks(md, kind).map((b) => (b.type === 'heading' ? 'h' + b.level : b.type))
  it('is set as the title, but a quote stays a quote', () => {
    const s = '今天不想上班，只想在被窝里躺着。'
    expect(one(s)).toEqual(['h1'])
    expect(toBlocks(s)[0]).toMatchObject({ runs: [{ text: s }], at: '0' })
    expect(one(s, 'quote')).toEqual(['paragraph'])
    expect(one(s, 'vertical')).toEqual(['paragraph'])
    expect(one('# 只有标题', 'quote')).toEqual(['paragraph'])
    expect(one('# 只有标题', 'vertical')).toEqual(['h1'])
  })
  it('stays what it is when it is long, a list or a quotation', () => {
    expect(one(LONG)).toEqual(['paragraph'])
    expect(one('- 牛奶')).toEqual(['listItem'])
    expect(one('> 引用')).toEqual(['paragraph'])
    expect(one('甲\n乙')).toEqual(['paragraph'])
  })
})

describe('suggestions for plain text', () => {
  const s = (md: string) => suggestStyle(toBlocks(md))
  it('does not take prices, times and outlines for verse', () => {
    expect(s('# 我的一天\n\n7:30 起床\n8:00 出门\n9:00 到公司\n12:30 吃饭\n23:00 关灯')).toBe('trip')
    expect(s('# 大纲\n\n第一讲 相机\n\n1.1 光圈\n1.2 快门\n\n第二讲 构图\n\n2.1 三分法\n2.2 引导线')).not.toBe('vertical')
    expect(s('# 静夜思\n\n李白\n\n床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。')).toBe('vertical')
  })
  it('does not take facts for people, nor things for verse', () => {
    expect(s('# 杭州门店\n\n西湖店：文三路，早上十点\n滨江店：江南大道，早上九点\n余杭店：文一西路，早上九点')).not.toBe('talk')
    expect(s('小林：到了吗\n\n老周：刚出地铁\n\n小林：我在门口')).toBe('talk')
    expect(s('今天的早餐\n🥛牛奶一杯\n🍞吐司两片\n🍓草莓五颗\n元气满满')).toBeNull()
  })
  it('sees the sections of an answer that begins at ###', () => {
    expect(s('### 光照\n\n- 早上晒太阳\n\n### 温差\n\n- 多穿一件\n\n### 吃饭\n\n- 七分饱')).toBe('essay')
  })
})
