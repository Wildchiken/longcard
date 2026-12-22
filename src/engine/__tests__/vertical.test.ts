import { describe, expect, it } from 'vitest'
import { compileStyle } from '../../style/compile'
import { presetById } from '../../style/presets'
import { layout } from '../layout'
import { fakeMeasurer } from '../measure'
import { parseMarkdown } from '../parse'
import { DEFAULT_SETTINGS, type DocSettings, type Op, type Page } from '../types'
import { verticalDate, verticalText } from '../vertical'

const theme = compileStyle(presetById('vertical')!.spec, 'vertical')
const run = (md: string, extra: Partial<DocSettings> = {}) =>
  layout({
    blocks: parseMarkdown(md),
    theme,
    settings: { ...DEFAULT_SETTINGS, ...extra },
    measure: fakeMeasurer(),
    image: () => ({ width: 1600, height: 900 }),
    date: '2026.12.21',
  })
type Glyph = Extract<Op, { k: 'glyph' }>
const glyphs = (p: Page) => p.ops.filter((o): o is Glyph => o.k === 'glyph')
const read = (pages: Page[]) => pages.flatMap(glyphs).map((g) => g.text).join('')

const LONG = '外婆家灶台边上，一直摆着三个腌菜坛子。坛口用旧碗扣着，碗沿压一圈水。'.repeat(12)

describe('vertical text', () => {
  it('swaps marks for their vertical forms', () => {
    expect(verticalText('说是“封气”，她‘急’了')).toBe('说是「封气」，她『急』了')
    expect(verticalText('don’t stop')).toBe("don't stop")
    expect(verticalText('你好,世界!')).toBe('你好，世界！')
  })
  it('writes the date in Chinese', () => {
    expect(verticalDate('2026.12.21')).toBe('二〇二六年十二月二十一日')
    expect(verticalDate('2030.10.09')).toBe('二〇三〇年十月九日')
  })
})

describe('vertical layout', () => {
  it('runs down, then from right to left', () => {
    const g = glyphs(run(LONG, { mode: 'cards', showDate: false })[0])
    expect(g[1].x).toBe(g[0].x)
    expect(g[1].y).toBeGreaterThan(g[0].y)
    for (let i = 1; i < g.length; i++) expect(g[i].x).toBeLessThanOrEqual(g[i - 1].x + 0.01)
  })

  it('keeps every character, inside the page, in every size', () => {
    for (const mode of ['cards', 'long'] as const)
      for (const ratio of ['1:1', '3:4', '9:16'] as const)
        for (const fontScale of [0.8, 1, 1.4]) {
          const pages = run(LONG, { mode, ratio, fontScale, showDate: false })
          expect(read(pages)).toBe(LONG)
          for (const p of pages)
            for (const g of glyphs(p)) {
              expect(g.x).toBeGreaterThan(p.width * 0.05)
              expect(g.x).toBeLessThan(p.width * 0.95)
              expect(g.y).toBeGreaterThan(p.contentTop)
              expect(g.y).toBeLessThan(p.contentBottom)
            }
        }
  })

  it('stands short numbers and years up, lays words on their side', () => {
    const g = glyphs(run('到了 2026 年，用 Mac 做 12 件事', { mode: 'cards', showDate: false })[0])
    const as = (t: string) => g.find((o) => o.text === t)?.as
    expect(as('12')).toBe('up')
    expect(as('Mac')).toBe('side')
    expect(g.filter((o) => /^\d$/.test(o.text)).map((o) => o.text).join('')).toBe('2026')
    expect(as('，')).toBe('corner')
  })

  it('gives every emoji, flag and keycap a cell of its own, standing up', () => {
    const g = glyphs(run('海🌊🌿🇨🇳🇯🇵👨‍👩‍👧1️⃣，海', { mode: 'cards', showDate: false })[0])
    const own = g.slice(1, 7)
    expect(own.map((o) => o.text)).toEqual(['🌊', '🌿', '🇨🇳', '🇯🇵', '👨‍👩‍👧', '1️⃣'])
    own.forEach((o, i) => {
      expect(o.as).toBe('up')
      expect(o.y - g[i].y).toBeCloseTo(g[0].size)
    })
  })

  it('sets a mostly English text horizontally', () => {
    expect(run('# Hello\n\nA short story about the noodle shop downstairs.').flatMap(glyphs)).toEqual([])
  })

  it('keeps a stanza with its label', () => {
    const pages = run('风从河面上来\n带着一点水汽\n和远处的声音\n我在桥上\n站了一会儿\n\n**其二**\n\n傍晚的光\n落在绳上\n落在衬衫上\n母亲喊我', { mode: 'cards', showDate: false })
    const page = pages.find((p) => glyphs(p).some((g) => g.text === '傍'))!
    expect(glyphs(page).some((g) => g.text === '其')).toBe(true)
    expect(glyphs(page).some((g) => g.text === '喊')).toBe(true)
  })

  it('takes pictures, code, lists and dividers', () => {
    const md = '# 标题\n\n开头。\n\n![图](a.png)\n\n```\nnpm install\n```\n\n- [x] 做完了\n- 没做\n\n1. 第一\n\n---\n\n> 引用一句\n\n结尾。'
    for (const mode of ['cards', 'long'] as const) {
      const pages = run(md, { mode, signature: '阿木' })
      expect(pages.flatMap((p) => p.ops).filter((o) => o.k === 'image')).toHaveLength(1)
      expect(read(pages)).toContain('结尾。')
    }
  })

  it.each(['年终总结｜这一年我学会了告别', '写在最后：慢慢来，一切都会好的！'])('does not set a cover smaller for its pauses: %s', (t) => {
    const [first] = glyphs(run('# ' + t + '\n\n正文。', { mode: 'cards', ratio: '9:16', showDate: false })[0])
    expect(Number(/([\d.]+)px/.exec(first.font)![1])).toBeGreaterThan(theme.cover.title.size * 0.9)
  })
})
