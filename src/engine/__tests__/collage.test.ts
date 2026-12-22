import { describe, expect, it } from 'vitest'
import { compileStyle } from '../../style/compile'
import { presetById } from '../../style/presets'
import { layout } from '../layout'
import { fakeMeasurer } from '../measure'
import { opening, rowsOf, scenes, titleFirst } from '../page/collage'
import { parseMarkdown } from '../parse'
import { DEFAULT_SETTINGS, type DocSettings } from '../types'
import { written } from './written'

// a photograph's name says its shape: "800x600.jpg"
const run = (md: string, s: Partial<DocSettings> = {}) =>
  layout({
    blocks: parseMarkdown(md, true),
    theme: compileStyle(presetById('collage')!.spec, 'collage'),
    settings: { ...DEFAULT_SETTINGS, styleId: 'collage', style: presetById('collage')!.spec, signature: '', ...s },
    measure: fakeMeasurer(),
    image: (src) => {
      const [w, h] = src.replace('.jpg', '').split('x').map(Number)
      return { width: w, height: h }
    },
  })
const kinds = (md: string) =>
  scenes(parseMarkdown(md)).map((s) => (s.kind === 'photos' ? s.photos.length + (s.words ? (s.words.head ? 'h' : '') + 'p'.repeat(s.words.body.length) : '') : s.kind))

describe('collage', () => {
  it('puts words with the photographs they belong to', () => {
    expect(kinds('## 一\n\n![](4x3.jpg)\n\n说一句。\n\n![](4x3.jpg)\n\n![](4x3.jpg)\n\n再说一句。')).toEqual(['1hp', '2p'])
    expect(kinds('![](4x3.jpg)\n\n## 二\n\n说一句。\n\n![](4x3.jpg)')).toEqual(['1', '1hp'])
    // long words get a sheet of their own
    expect(kinds('![](4x3.jpg)\n\n' + '很长。'.repeat(60))).toEqual(['1', 'text'])
  })
  it('finds the photograph that opens the page', () => {
    expect(opening(parseMarkdown('# 题\n\n开头。\n\n![](4x3.jpg)'))!.intro).toBe(true)
    expect(opening(parseMarkdown('# 题\n\n## 一\n\n![](4x3.jpg)'))!.intro).toBe(false)
    expect(opening(parseMarkdown('# 题\n\n没有照片。'))).toBeNull()
  })
  it('keeps the title a title when photographs stand above it', () => {
    const order = (md: string) => titleFirst(parseMarkdown(md)).map((b) => b.type)
    expect(order('![](4x3.jpg)\n\n![](4x3.jpg)\n\n# 题\n\n正文。')).toEqual(['heading', 'image', 'image', 'paragraph'])
    expect(order('![](4x3.jpg)\n\n## 小标题')).toEqual(['image', 'heading'])
  })
  it('makes rows of any number and shape', () => {
    for (let n = 1; n <= 24; n++) {
      const ratios = Array.from({ length: n }, (_, i) => [0.66, 1.33, 1, 0.33, 2.1][(i * 7 + n) % 5])
      expect(rowsOf(ratios, 1000, 360).reduce((a, b) => a + b, 0)).toBe(n)
    }
  })
  it('keeps every card inside its page and loses no photograph', () => {
    const shapes = ['1200x800', '800x1200', '1000x1000', '2400x700', '600x1600', '300x200']
    for (const n of [1, 2, 3, 5, 9, 16])
      for (const ratio of ['3:4', '1:1', '9:16'] as const) {
        const md = '# 很多照片\n\n## 一\n\n' + Array.from({ length: n }, (_, i) => `![](${shapes[(i * 5 + n) % 6]}.jpg)`).join('\n\n') + '\n\n拍完就回家了。'
        const pages = run(md, { mode: 'cards', ratio })
        // very little is one card, its title on it
        const cards = pages[0].cover ? pages.slice(1) : pages
        for (const p of cards) {
          expect(p.ops.length).toBeGreaterThan(0)
          for (const o of p.ops) if (o.k === 'fn') expect(o.y + o.h, `${n} ${ratio}`).toBeLessThanOrEqual(p.contentBottom + 30)
        }
        // one drawing per print, the slip under the words, and the title where there is no cover
        const drawn = cards.flatMap((p) => p.ops).filter((o) => o.k === 'fn').length
        expect(drawn, `${n} ${ratio}`).toBe(n + (pages[0].cover ? 1 : 2))
      }
  })
  it('sets a text without photographs too', () => {
    const md = '# 题目\n\n第一段。\n\n## 小标题\n\n- 甲\n- 乙\n\n> 引用'
    // the words lean with the slips they stand on, so ask what is drawn
    const all = written(md, 'collage', { mode: 'long' }).words.join('')
    for (const t of ['第一段', '小标题', '甲', '乙', '引用']) expect(all).toContain(t)
  })
})
