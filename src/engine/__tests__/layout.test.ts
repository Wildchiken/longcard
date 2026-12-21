import { describe, expect, it } from 'vitest'
import { layout } from '../layout'
import { fakeMeasurer } from '../measure'
import { parseMarkdown } from '../parse'
import { DEFAULT_SETTINGS, RATIO_HEIGHT, type DocSettings } from '../types'
import { compileStyle } from '../../style/compile'
import { PRESETS, presetById } from '../../style/presets'

const theme = (id: string) => compileStyle(presetById(id)!.spec, id)
const run = (md: string, s: Partial<DocSettings> = {}, styleId = 'book') =>
  layout({
    blocks: parseMarkdown(md),
    theme: theme(styleId),
    settings: { ...DEFAULT_SETTINGS, styleId, style: presetById(styleId)!.spec, ...s },
    measure: fakeMeasurer(),
    image: () => ({ width: 800, height: 600 }),
  })

const long = Array.from({ length: 40 }, (_, i) => `第${i}段：` + '这是一段用来测试分页的文字，'.repeat(6)).join('\n\n')

describe('layout', () => {
  it('makes one page in long mode, as tall as needed', () => {
    const pages = run(long, { mode: 'long' })
    expect(pages.length).toBe(1)
    expect(pages[0].height).toBeGreaterThan(5000)
  })

  it('splits cards and keeps text inside the content area', () => {
    for (const ratio of ['3:4', '1:1', '9:16', '4:5'] as const) {
      const pages = run(long, { mode: 'cards', ratio, cover: false })
      expect(pages.length).toBeGreaterThan(2)
      for (const p of pages) {
        expect(p.height).toBe(RATIO_HEIGHT[ratio])
        for (const op of p.ops) if (op.k === 'text') expect(op.y).toBeLessThanOrEqual(p.contentBottom + 2)
      }
    }
  })

  it('scales a picture and keeps its caption with it', () => {
    const cap = encodeURIComponent('图注文字')
    for (const id of ['book', 'rail', 'steps', 'vertical']) {
      const width = (md: string) => {
        const o = run(md, { mode: 'long' }, id)[0].ops.find((x) => x.k === 'image')!
        return 'w' in o ? o.w : 0
      }
      expect(width('正文。\n\n![](lc:a?w=50)') / width('正文。\n\n![](lc:a)')).toBeCloseTo(0.5, 1)
      for (let n = 1; n < 14; n++) {
        const pages = run('短句。\n\n'.repeat(n) + `![](lc:a?c=${cap})`, { mode: 'cards', cover: false }, id)
        const at = pages.filter((p) => p.ops.some((o) => o.k === 'image'))
        expect(at).toHaveLength(1)
        const words = at[0].ops.map((o) => ('text' in o ? o.text : '')).join('')
        for (const ch of '图注文字') expect(words).toContain(ch)
      }
    }
  })

  it('never leaves a heading alone at the bottom of a card', () => {
    const md = Array.from({ length: 12 }, (_, i) => `## 小标题${i}\n\n` + '正文内容，'.repeat(30)).join('\n\n')
    const pages = run(md, { mode: 'cards', cover: false })
    for (const p of pages) {
      const texts = p.ops.filter((o) => o.k === 'text')
      const last = texts[texts.length - 1]
      expect(last && 'font' in last && last.font.includes('700') && last.text.startsWith('小标题')).toBe(false)
    }
  })

  it('never strands one line of a paragraph on a card', () => {
    // the closing paragraph is moved down the page a line at a time
    for (let n = 1; n < 30; n++) {
      const md = Array.from({ length: n }, () => '短句。').join('\n\n') + '\n\n' + '末尾这一段话要占好几行，'.repeat(5)
      for (const id of ['book', 'rail', 'steps']) {
        const pages = run(md, { mode: 'cards', cover: false }, id)
        const counts = pages
          .map((p) => new Set(p.ops.flatMap((o) => (o.k === 'text' && /[末尾这一段话要占好几行]/.test(o.text) ? [o.y] : []))).size)
          .filter(Boolean)
        for (const c of counts) expect(c).toBeGreaterThan(1)
      }
    }
  })

  it('starts a new card at +++', () => {
    const pages = run('一\n\n+++\n\n二\n\n+++\n\n三', { mode: 'cards', cover: false })
    expect(pages.length).toBe(3)
  })

  it('puts the first heading on a cover card and numbers the rest', () => {
    const pages = run('# 封面标题\n\n副标题\n\n' + long, { mode: 'cards', cover: true })
    expect(pages[0].cover).toBe(true)
    expect(pages[1].num).toBe(1)
    expect(pages[1].numTotal).toBe(pages.length - 1)
  })

  it('shrinks an image that is taller than a card', () => {
    const pages = layout({
      blocks: parseMarkdown('![](x.png)'),
      theme: theme('book'),
      settings: { ...DEFAULT_SETTINGS, mode: 'cards', cover: false },
      measure: fakeMeasurer(),
      image: () => ({ width: 400, height: 4000 }),
    })
    const img = pages[0].ops.find((o) => o.k === 'image')!
    expect(img.k === 'image' && img.y + img.h).toBeLessThanOrEqual(pages[0].contentBottom + 1)
  })

  it('lays out every built-in style without throwing', () => {
    const md = '# 标题 Title\n\n首段文字 with **bold** *em* ==mark== `code`\n\n> 引用\n\n- a\n- [x] b\n\n1. c\n\n---\n\n```\ncode\n```\n\n![](a.png)'
    for (const t of PRESETS) {
      expect(run(md, { mode: 'long' }, t.id)[0].ops.length).toBeGreaterThan(10)
      expect(run(md, { mode: 'cards' }, t.id).length).toBeGreaterThan(0)
    }
  })
})
