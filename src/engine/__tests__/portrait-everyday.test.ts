import { describe, expect, it } from 'vitest'
import { fakeMeasurer } from '../measure'
import type { Op, Page } from '../types'
import { DATE, NAME, written } from './written'

const portrait = { mode: 'cards', ratio: '9:16' } as const
const textOf = (page: Page) => page.ops.filter((o): o is Extract<Op, { k: 'text' }> => o.k === 'text')
const end = (op: Extract<Op, { k: 'text' }>) => op.x + fakeMeasurer().width(op.text, op.font)
const size = (op: Extract<Op, { k: 'text' }>) => Number(/([\d.]+)px/.exec(op.font)![1])

describe('everyday cards on a narrow page', () => {
  it('allows the pronunciation to wrap before placing the part of speech and the rule', () => {
    const { pages } = written('# 前人栽树后人乘凉\n\nqián rén zāi shù hòu rén chéng liáng 成语\n\n比喻前人做的事情让后人受益。', 'entry', portrait)
    const text = textOf(pages[0])
    const tag = text.find((x) => x.text === '成语')!
    const last = text.find((x) => x.text.includes('liáng'))!
    expect(text.find((x) => x.text.includes('qián'))!.y).toBeLessThan(last.y)
    expect(tag.y).toBeGreaterThan(last.y + size(last))
    const rule = pages[0].ops.find((o) => o.k === 'rect' && o.w > 500)!
    expect(rule.y).toBeGreaterThan(tag.y)
  })

  it('does not let the quantity print over the ingredient', () => {
    const { pages } = written('# 蔬菜沙拉\n\n- 冷压初榨橄榄油：2平汤匙左右\n- 盐 适量', 'recipe', portrait)
    const text = textOf(pages[0])
    const ingredient = text.find((o) => o.text.startsWith('冷'))!
    const amount = text.find((o) => o.text.startsWith('2'))!
    expect(amount.y > ingredient.y + size(ingredient) || amount.x >= end(ingredient) + 8).toBe(true)
  })

  it('fits a large annual total and a long unit inside their row', () => {
    const { pages, theme } = written('# 年度步数\n\n12,543,681 步走过城市和山间的小路\n\n6 次晨跑', 'year', portrait)
    const page = pages[0]
    for (const op of textOf(page)) {
      expect(end(op), op.text).toBeLessThanOrEqual(page.width - theme.cardPadding.x + 1)
      expect(op.x).toBeGreaterThanOrEqual(0)
    }
    const rule = page.ops.find((op) => op.k === 'rect' && op.w > 500)!
    expect(textOf(page).find((op) => op.text.startsWith('步'))!.y).toBeGreaterThan(rule.y + 30)
  })

  it('keeps a long itinerary title on the card when the photo is panoramic', () => {
    const { pages } = written('# 从山脚的古城出发穿过草甸去看海上日出的一日行程\n\n![](lc:a)\n\n07:00 在古城南门集合', 'trip', portrait, () => ({ width: 3400, height: 300 }))
    const op = textOf(pages[0]).find((o) => o.text.startsWith('从'))!
    expect(op.y).toBeGreaterThan(size(op) * 0.8)
  })

  it('paginates a stop with a long note without repeating the time or losing the next stop', () => {
    const { pages, words } = written('# 开往海边的列车\n\n08:30 集合\n' + '车站广场旁有便利店，出发前在这里买好水和路上的干粮。'.repeat(20) + '\n10:45 到达海边', 'trip', portrait)
    const text = words.join('')
    expect(text.match(/08:30/g)).toHaveLength(1)
    expect(text.match(/干粮/g)).toHaveLength(20)
    expect(text).toContain('到达海边')
    for (const page of pages) for (const op of textOf(page)) expect(op.y).toBeLessThan(page.height)
  })

  it('reserves the review opening for the title and rating, leaving the creation date to the last page', () => {
    const { pages, words } = written('# 夜航船\n\n![](lc:a)\n\n8.5\n\n江边的夜。\n\n+++\n\n最后一场戏。', 'review', portrait)
    expect(textOf(pages[0]).some((op) => op.text.includes('8.5'))).toBe(true)
    expect(words[0]).not.toContain(DATE)
    expect(words.at(-1)).toContain(DATE)
  })

  it.each(['9:16', '1:1'] as const)('keeps the review caption below a two-line title inside a %s photo cover', (ratio) => {
    const caption = '十二月拍摄于江边，开场前最后一缕光照进影院。'
    const { pages, words } = written('# 一个人沿着冬天的河岸走到山脚的电影院\n\n![](lc:a?c=' + encodeURIComponent(caption) + ')\n\n8.5\n\n' + '山脚的电影院一直在放老片。'.repeat(6), 'review', { ...portrait, ratio }, () => ({ width: 700, height: 1200 }))
    expect(words[0]).toContain(caption)
    expect(words.join('').split(caption)).toHaveLength(2)
    const page = pages[0]
    for (const op of textOf(page)) expect(op.y, op.text).toBeLessThan(page.contentBottom - size(op) * 0.2)
  })

  it('keeps a rating out of a hundred within the text margins', () => {
    const { pages, theme } = written('# 江岸\n\n评分：100.0/100\n\n依然喜欢第一场漫长的夜戏。', 'review', portrait)
    const page = pages[0]
    const divisor = textOf(page).find((op) => op.text === '/100')!
    expect(end(divisor)).toBeLessThanOrEqual(page.width - theme.cardPadding.x)
  })

  it('keeps the score below the top of a panoramic review photo', () => {
    const { pages } = written('# 江岸\n\n![](lc:a)\n\n9.5\n\n山脚的电影院一直在放老片。', 'review', portrait, () => ({ width: 3400, height: 300 }))
    const score = textOf(pages[0]).find((op) => op.text === '9.5')!
    expect(score.y).toBeGreaterThan(size(score) * 0.76)
  })

  it.each([
    ['letter', '外婆：\n\n今天买到了上次说的花生。\n\n您的阿木\n12月24日'],
    ['invite', '# 搬新家 吃火锅\n\n12月24日 晚六点\n\n阿木 和 小满'],
  ])('preserves the handwritten signature and day on %s cards', (id, md) => {
    const { words } = written(md, id, portrait)
    const all = words.join('')
    expect(all.match(/12月24日/g)).toHaveLength(1)
    expect(all.match(/阿木/g)).toHaveLength(1)
    expect(all).not.toContain(NAME)
    expect(all).not.toMatch(/四月五日|2031/)
  })

  it('keeps long weather labels inside the diary margin', () => {
    const { pages, theme } = written('# 12月24日 暴雪转阴有风\n\n第一场雪。', 'diary', portrait)
    const page = pages[0]
    for (const op of textOf(page)) expect(end(op), op.text).toBeLessThanOrEqual(page.width - theme.cardPadding.x + 1)
  })
})
