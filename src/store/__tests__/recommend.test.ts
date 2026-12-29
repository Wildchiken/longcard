import { describe, expect, it } from 'vitest'
import { formatImageRef } from '../../engine/imageref'
import { layout } from '../../engine/layout'
import { fakeMeasurer } from '../../engine/measure'
import { toBlocks } from '../../engine/render'
import { DEFAULT_SETTINGS } from '../../engine/types'
import { compileStyle } from '../../style/compile'
import { OFFERED } from '../../style/presets'
import { recommendedStyles, styleFor } from '../choose'
import { SAMPLE_EN, SAMPLE_ZH } from '../sample'

describe('a shortlist for the current manuscript', () => {
  it.each([SAMPLE_ZH, SAMPLE_EN])('keeps the opening essay ahead of an embedded checklist', (text) => {
    expect(recommendedStyles(text, 'cards').slice(0, 2)).toEqual(['essay', 'book'])
    expect(recommendedStyles(text, 'book').slice(0, 2)).toEqual(['book', 'essay'])
    expect(recommendedStyles(text)).not.toContain('list')
  })

  it('offers only active styles, without duplicates, even for an empty page', () => {
    const active = OFFERED.map((p) => p.id)
    for (const text of ['', '早。', '+++\n\n+++', SAMPLE_EN, SAMPLE_ZH, '![](lc:a)', '- [ ] Milk\n- [ ] Bread']) {
      for (const mode of ['long', 'cards', 'book'] as const) {
        const ids = recommendedStyles(text, mode)
        expect(ids.length).toBeGreaterThanOrEqual(3)
        expect(ids.length).toBeLessThanOrEqual(5)
        expect(new Set(ids).size).toBe(ids.length)
        expect(ids.every((id) => active.includes(id))).toBe(true)
        if (mode === 'book') expect(ids.slice(0, 3)).toEqual(expect.arrayContaining(['book', 'essay']))
      }
    }
  })

  it('keeps the opt-in paste suggestion and respects saved templates', () => {
    const text = '# 夜航\n\n![](lc:boat)\n\n两岸的灯亮了。'
    expect(recommendedStyles(text, 'cards')[0]).toBe('film')
    expect(styleFor(text, 'book')).toBe('film')
    expect(styleFor(text, 'film')).toBeNull()
    expect(styleFor(text, 'tpl:mine')).toBeNull()
  })

  it.each([
    ['早安。', 'line'],
    ['Keep going.\n\n— Grandma', 'excerpt'],
    ['# 购物清单\n\n- 牛奶\n- 盐\n- 黄油', 'list'],
    ['# 今日\n\n- [x] 回电\n- [ ] 买花', 'list'],
    ['# This week\n\n- New hours: 9am to 5pm\n- New shop: Central Station', 'tiles'],
    ['# 整理文件\n\n1. 选中\n2. 重命名\n3. 保存', 'steps'],
    ['Night Train - Amu\nSnow Line - North House', 'roll'],
    ['![](lc:boat)', 'film'],
    ['![](lc:a)\n\n![](lc:b)', 'collage'],
    ['# Morning\n\n![](lc:boat)\n\nI went outside in the morning to see if the last of the snow had gone.', 'caption'],
  ])('recognises %s', (text, best) => {
    expect(recommendedStyles(text, 'cards')[0]).toBe(best)
  })

  it('counts the imported caption when deciding whether to put text on a photo', () => {
    const src = formatImageRef({ id: 'dusk', caption: '沿着堤岸再往前走，到了桥头就可以看见码头。'.repeat(4) })
    const picks = recommendedStyles('# 傍晚的海\n\n![](' + src + ')', 'cards')
    expect(picks[0]).toBe('caption')
    expect(picks).not.toContain('film')
  })

  it('does not discard checkmarks or misread technical documents as quotes', () => {
    const tasks = '- [ ] Night Train - Amu\n- [x] Snow Line - North House'
    expect(recommendedStyles(tasks)).not.toContain('roll')
    expect(recommendedStyles(tasks)).not.toContain('tiles')
    for (const text of ['~~~js\nconsole.log(1)\n~~~', '| A | B |\n|---|---|\n| 1 | 2 |', '海边\n\n![](lc:a)\n\n' + '然后我沿着海岸走回家。'.repeat(50)]) {
      const ids = recommendedStyles(text)
      for (const id of ['line', 'film', 'collage', 'window', 'excerpt']) expect(ids).not.toContain(id)
    }
  })

  it('includes the intended layout for all 25 published examples in each language', async () => {
    const source = '../../../scripts/pictures/texts.mjs'
    const data = await import(source)
    for (const lang of ['zh', 'en']) {
      const examples = { ...data.BOARD[lang], ...data.READING[lang], ...data.EVERYDAY[lang], ...data.OCCASIONS[lang], ...data.HANDY[lang], ...data.MODERN[lang] }
      for (const { id } of OFFERED) {
        const md = examples[id]
        const ids = recommendedStyles(md, 'cards')
        expect(ids, lang + ' ' + id).toContain(id)
        for (const pick of ids) {
          const style = OFFERED.find((p) => p.id === pick)!.spec
          const settings = { ...DEFAULT_SETTINGS, styleId: pick, style, mode: 'cards' as const, ratio: '9:16' as const }
          const theme = compileStyle(style, pick)
          const blocks = toBlocks(md, style.detail.layout)
          const pages = layout({ blocks, settings, theme, measure: fakeMeasurer(), image: () => ({ width: 900, height: 1600 }) })
          const sample = lang + ' ' + id + ' in ' + pick
          expect(pages.length, sample).toBeGreaterThan(0)
          for (const p of pages) {
            expect(p.ops.length, sample).toBeGreaterThan(0)
            const inside = p.ops.every((op) => op.k !== 'text' || (op.y > 0 && op.y < p.height))
            expect(inside, sample).toBe(true)
          }
        }
      }
    }
  })
})
