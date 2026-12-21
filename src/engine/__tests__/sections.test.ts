import { describe, expect, it } from 'vitest'
import { layout, stripSectionNumber } from '../layout'
import { fakeMeasurer } from '../measure'
import { parseMarkdown } from '../parse'
import { DEFAULT_SETTINGS, RATIO_HEIGHT, type DocSettings, type Op } from '../types'
import { compileStyle } from '../../style/compile'
import { presetById } from '../../style/presets'

const run = (md: string, styleId: string, s: Partial<DocSettings> = {}) =>
  layout({
    blocks: parseMarkdown(md),
    theme: compileStyle(presetById(styleId)!.spec, styleId),
    settings: { ...DEFAULT_SETTINGS, styleId, style: presetById(styleId)!.spec, signature: '', ...s },
    measure: fakeMeasurer(),
    image: () => ({ width: 800, height: 600 }),
  })

const texts = (ops: Op[]) => ops.filter((o): o is Extract<Op, { k: 'text' }> => o.k === 'text')
const doc = `# 标题

开头一段，写在整页宽度里。

## 一、第一部分

正文一在这里。

## 二、第二部分

第二部分的正文，${'很长的一段，'.repeat(20)}

## Day 3 · 最后`

describe('section numbers', () => {
  it('drops the number people typed, keeps the rest', () => {
    const t = (s: string) => stripSectionNumber([{ text: s }])[0].text
    expect(t('一、系统设置')).toBe('系统设置')
    expect(t('（二）怎么做')).toBe('怎么做')
    expect(t('3. 小结')).toBe('小结')
    expect(t('第四部分 结语')).toBe('结语')
    expect(t('Day 1 · 西湖慢走')).toBe('西湖慢走')
    // not numbers of a section
    expect(t('一句话总结')).toBe('一句话总结')
    expect(t('8 件事')).toBe('8 件事')
    expect(t('3.5 版本更新')).toBe('3.5 版本更新')
  })
})

describe('rail', () => {
  it('puts numbers in the rail and the text in a column beside it', () => {
    const [page] = run(doc, 'rail', { mode: 'long' })
    const all = texts(page.ops)
    const n1 = all.find((o) => o.text === '01')!
    const n3 = all.find((o) => o.text === '03')!
    expect(n1 && n3).toBeTruthy()
    const body = all.find((o) => o.text.startsWith('正文一'))!
    expect(body.x).toBeGreaterThan(n1.x + 200)
    // so does the opening, before any section, and the title spans the page
    expect(all.find((o) => o.text.startsWith('开头'))!.x).toBe(body.x)
    expect(all.find((o) => o.text === '标题')!.x).toBe(n1.x)
    // a section never starts beside the previous rail
    expect(n3.y).toBeGreaterThan(all.find((o) => o.text === '02')!.y + 100)
  })
})

describe('steps', () => {
  it('numbers each heading and keeps cards inside their page', () => {
    const [page] = run(doc, 'steps', { mode: 'long' })
    const all = texts(page.ops)
    expect(all.filter((o) => /^[123]$/.test(o.text)).length).toBe(3)
    expect(all.some((o) => o.text.includes('一、'))).toBe(false)
    const long = doc + '\n\n' + Array.from({ length: 8 }, (_, i) => `## 第${i + 4}步\n\n` + '步骤内容，'.repeat(40)).join('\n\n')
    const cards = run(long, 'steps', { mode: 'cards', cover: false })
    expect(cards.length).toBeGreaterThan(2)
    for (const p of cards) {
      expect(p.height).toBe(RATIO_HEIGHT['3:4'])
      for (const op of texts(p.ops)) expect(op.y).toBeLessThanOrEqual(p.contentBottom + 2)
    }
  })

  it('gives every step a card and lists them on the cover', () => {
    const cards = run(doc, 'steps', { mode: 'cards' })
    expect(cards).toHaveLength(4)
    const cover = texts(cards[0].ops).map((o) => o.text)
    for (const t of ['第一部分', '第二部分', '最后']) expect(cover).toContain(t)
    cards.slice(1).forEach((p, i) => expect(texts(p.ops).some((o) => o.text === String(i + 1))).toBe(true))
  })

  it('lets bands touch from edge to edge, down to the foot of the page', () => {
    const [page] = run(doc, 'steps', { mode: 'long' })
    const bands = page.ops.filter((o): o is Extract<Op, { k: 'rect' }> => o.k === 'rect' && o.w === 1080)
    expect(bands).toHaveLength(2)
    expect(bands[1].y + bands[1].h).toBe(page.height)
  })
})

describe('closing words', () => {
  const md = '# 标题\n\n开头一段。\n\n## 甲\n\n甲的内容。\n\n---\n\n## 乙\n\n乙的内容。\n\n---\n\n结尾的话。'
  it('leave the last band after a divider', () => {
    const [page] = run(md, 'steps', { mode: 'long' })
    const inBand = (t: string) => {
      const y = texts(page.ops).find((o) => o.text.startsWith(t))!.y
      return page.ops.some((o) => o.k === 'rect' && o.w === 1080 && o.y < y && o.y + o.h > y)
    }
    expect(inBand('甲的')).toBe(true)
    expect(inBand('结尾')).toBe(false)
  })
  it('are ruled off without a number on the rail', () => {
    const all = texts(run(md, 'rail', { mode: 'long' })[0].ops)
    expect(all.find((o) => o.text.startsWith('结尾'))!.x).toBe(all.find((o) => o.text.startsWith('乙的'))!.x)
    expect(all.some((o) => o.text === '03')).toBe(false)
  })
})

describe('covers', () => {
  it('make no empty card when they hold every word', () => {
    const md = '# 外婆的腌菜坛子\n\n开一次，酸一次，急什么。\n\n——外婆'
    for (const id of ['cover', 'rail', 'steps']) {
      const pages = run(md, id, { mode: 'cards' })
      expect(pages).toHaveLength(1)
      expect(texts(pages[0].ops).map((o) => o.text).join('')).toContain('——外婆')
    }
  })
  it('keep a poster title inside its sheet, whatever its length', () => {
    for (const t of ['面', '外婆的腌菜坛子', '读完《人类简史》之后，我对“进步”这个词有了新的理解', 'How to write a great README in 10 minutes', 'Internationalization'])
      for (const ratio of ['1:1', '9:16'] as const) {
        const [cover] = run(`# ${t}\n\n一句话。\n\n正文。`, 'cover', { mode: 'cards', ratio })
        for (const o of texts(cover.ops)) {
          const size = Number(/([\d.]+)px/.exec(o.font)![1])
          expect(o.x + fakeMeasurer().width(o.text, o.font)).toBeLessThanOrEqual(1080 - 26 * 3 + 1)
          expect(o.y).toBeLessThan(RATIO_HEIGHT[ratio])
          expect(o.y - size).toBeGreaterThan(-1)
        }
      }
  })
})
