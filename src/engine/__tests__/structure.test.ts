import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '../parse'
import { autoHeadings } from '../structure'
import { tidyBlocks } from '../tidy'

const shape = (md: string) =>
  autoHeadings(tidyBlocks(parseMarkdown(md))).map((b) =>
    b.type === 'heading' ? `h${b.level}:${b.runs.map((r) => r.text).join('')}` : b.type === 'paragraph' ? `p:${b.runs.map((r) => r.text).join('').slice(0, 6)}` : b.type,
  )

describe('autoHeadings', () => {
  it('turns 一、二、 on their own lines into headings', () => {
    expect(shape('开头一段。\n\n一、为什么要早起\n\n正文正文。\n\n二、怎么开始\n\n正文正文。')).toEqual([
      'p:开头一段。',
      'h2:一、为什么要早起',
      'p:正文正文。',
      'h2:二、怎么开始',
      'p:正文正文。',
    ])
  })

  it('splits a short first clause off the body', () => {
    expect(shape('一、拥有身体。这是最容易低估的事。\n\n二、保留欲望：这是我的担忧。')).toEqual([
      'h2:一、拥有身体',
      'p:这是最容易低',
      'h2:二、保留欲望',
      'p:这是我的担忧',
    ])
  })

  it('takes a heading line followed by the body on the next line', () => {
    expect(shape('一、身体\n站在海边吹风。\n\n二、欲望\n保留无聊的时间。')).toEqual(['h2:一、身体', 'p:站在海边吹风', 'h2:二、欲望', 'p:保留无聊的时'])
  })

  it('nests （一） under 一、', () => {
    expect(shape('一、大标题\n\n（一）小标题\n\n正文。\n\n（二）另一个\n\n正文。\n\n二、第二部分\n\n正文。')).toEqual([
      'h2:一、大标题',
      'h3:（一）小标题',
      'p:正文。',
      'h3:（二）另一个',
      'p:正文。',
      'h2:二、第二部分',
      'p:正文。',
    ])
  })

  it('reads 第一章 and numbers', () => {
    expect(shape('第一章 出发\n\n正文。\n\n第二章 到达\n\n正文。')).toEqual(['h2:第一章 出发', 'p:正文。', 'h2:第二章 到达', 'p:正文。'])
    expect(shape('1、准备\n\n正文。\n\n2、出发\n\n正文。')).toEqual(['h2:1、准备', 'p:正文。', 'h2:2、出发', 'p:正文。'])
  })

  it('leaves lists, single numbers and long sentences alone', () => {
    // one after another: a list
    expect(shape('1、鸡蛋\n\n2、牛奶\n\n3、面包')).toEqual(['p:1、鸡蛋', 'p:2、牛奶', 'p:3、面包'])
    // only one
    expect(shape('一、只有这一条\n\n正文。')).toEqual(['p:一、只有这一', 'p:正文。'])
    // not counting up
    expect(shape('三、甲\n\n正文。\n\n一、乙\n\n正文。')[0]).toBe('p:三、甲')
    // the number starts a long sentence, not a heading
    const long = '一、我们在讨论这个问题的时候往往忽略了一个非常重要的前提就是所有人都默认会一直增长下去'
    expect(shape(`${long}\n\n正文。\n\n二、另一个同样很长很长很长很长很长很长很长很长很长很长很长很长很长的句子\n\n正文。`)[0]).toBe('p:一、我们在讨')
  })
})
