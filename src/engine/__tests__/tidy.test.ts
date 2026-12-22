import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '../parse'
import { tidyBlocks, tidyText } from '../tidy'

describe('tidyText', () => {
  it('turns half-width punctuation in Chinese into full-width', () => {
    expect(tidyText('人生叙事:好好学习,掌握知识,获得能力')).toBe('人生叙事：好好学习，掌握知识，获得能力')
    expect(tidyText('下雨的下午?')).toBe('下雨的下午？')
    expect(tidyText('这很重要(真的)')).toBe('这很重要（真的）')
  })
  it('drops the space typed after a Chinese full stop', () => {
    expect(tidyText('没有白活。 这套叙事')).toBe('没有白活。这套叙事')
  })
  it('leaves English, numbers and times alone', () => {
    expect(tidyText('Hello, world: 3.14 at 10:30')).toBe('Hello, world: 3.14 at 10:30')
    expect(tidyText('约 26.7% 的单位')).toBe('约 26.7% 的单位')
    expect(tidyText('用 AI, 也用 GPT (beta)')).toBe('用 AI, 也用 GPT (beta)')
  })

  it('keeps the spaces of English around quotes and dashes', () => {
    for (const t of ['“less, but better.” The team’s backlog — all 214 tickets of it — is noise', '“We don’t need more ideas,” Dana said', '“wait”... he said'])
      expect(tidyText(`${t}，好。`)).toBe(`${t}，好。`)
    expect(tidyText('她说 “好” 然后走了 —— 一个人')).toBe('她说“好”然后走了——一个人')
  })
  it('keeps a dash between two languages even on both sides', () => {
    for (const t of ['learning rate — 学习率', '过拟合 — overfitting', 'a — b，好']) expect(tidyText(t)).toBe(t)
    expect(tidyText('这一天 — 他等了很久\n— 外婆')).toBe('这一天—他等了很久\n—外婆')
  })
  it('keeps a gap that was meant', () => {
    expect(tidyText('甲方：          乙方：')).toBe('甲方：          乙方：')
  })
  it('knows the dot of a number from a full stop', () => {
    expect(tidyText('一. 按摩仪\n十二.体检卡')).toBe('一. 按摩仪\n十二.体检卡')
    expect(tidyText('这是第一.好的.')).toBe('这是第一。好的。')
  })
  it('pairs straight quotes around or beside Chinese', () => {
    expect(tidyText('老师问"谁知道答案",没有人举手')).toBe('老师问“谁知道答案”，没有人举手')
    expect(tidyText('他说"OK"就走了')).toBe('他说“OK”就走了')
    expect(tidyText('27"和32"显示器')).toBe('27"和32"显示器')
  })
  it('widens marks between a figure or a letter and Chinese', () => {
    expect(tidyText('涨了50%,但是')).toBe('涨了50%，但是')
    expect(tidyText('价格(含税):100元')).toBe('价格（含税）：100元')
    expect(tidyText('太好了!!!真的??')).toBe('太好了！！！真的？？')
    // times, scores, thousands and faces stay
    expect(tidyText('12:30开会，比分3:2，共1,000元，哈哈:)')).toBe('12:30开会，比分3:2，共1,000元，哈哈:)')
  })
  it('makes three dots an ellipsis after Chinese, and leaves two', () => {
    expect(tidyText('真的吗...不会吧。。。')).toBe('真的吗……不会吧……')
    expect(tidyText('嗯。。3...2...1')).toBe('嗯。。3...2...1')
  })
  it('drops the spaces on both sides of 《》', () => {
    expect(tidyText('我喜欢 《围城》 和 《活着》')).toBe('我喜欢《围城》和《活着》')
    expect(tidyText('用 iPhone 《指南》')).toBe('用 iPhone 《指南》')
  })
  it('keeps the blank between brackets', () => {
    expect(tidyText('正确的是（ ）')).toBe('正确的是（ ）')
    expect(tidyText('（注 ）')).toBe('（注）')
  })
})

describe('tidyBlocks', () => {
  const runs = (md: string) => tidyBlocks(parseMarkdown(md)).flatMap((b) => ('runs' in b ? [b.runs.map((r) => r.text)] : []))

  it('sees across bold, and leaves code and links alone', () => {
    expect(runs('老师问"**谁知道**",没有人')).toEqual([['老师问“', '谁知道', '”，没有人']])
    expect(runs('用 `a, "b"` ,好')).toEqual([['用 ', 'a, "b"', '，好']])
  })
  it('leaves the indent of a paragraph to the page', () => {
    expect(runs('　　第一段。\n\n　　第二段，\n　　两行。')).toEqual([['第一段。'], ['第二段，', '\n', '两行。']])
    // one line set in is how the verse was written
    expect(runs('风\n　　吹过来\n雨')[0].join('')).toBe('风\n　　吹过来\n雨')
  })
})
