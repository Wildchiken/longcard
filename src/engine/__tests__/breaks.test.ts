import { describe, expect, it } from 'vitest'
import { compileStyle } from '../../style/compile'
import { PRESETS, presetById } from '../../style/presets'
import { addBreak, removeBreak } from '../breaks'
import { layout } from '../layout'
import { fakeMeasurer } from '../measure'
import { parseMarkdown } from '../parse'
import { autoTitle } from '../render'
import { autoHeadings } from '../structure'
import { suggestStyle } from '../suggest'
import { DEFAULT_SETTINGS } from '../types'

const cards = (md: string, id = 'book') =>
  layout({
    blocks: autoHeadings(parseMarkdown(autoTitle(md), true)),
    theme: compileStyle(presetById(id)!.spec, id),
    settings: { ...DEFAULT_SETTINGS, styleId: id, style: presetById(id)!.spec, mode: 'cards', cover: false },
    measure: fakeMeasurer(),
    image: () => ({ width: 800, height: 600 }),
  })

const DOC = '短标题\n\n第一段文字。\n\n第二段文字。\n\n1. 甲\n2. 乙\n3. 丙\n\n> 引用\n\n一、开头\n\n正文甲。\n\n二、结尾\n\n正文乙。'

describe('card breaks from the preview', () => {
  it('addresses the same blocks with and without the title mark', () => {
    const at = (md: string) => parseMarkdown(md, true).map((b) => b.at)
    expect(at(autoTitle(DOC))).toEqual(at(DOC))
  })

  it('puts a break before a paragraph and takes it out again', () => {
    const b = addBreak(DOC, '2')
    expect(b).toBe(DOC.replace('第二段', '+++\n\n第二段'))
    expect(removeBreak(b, '2')).toBe(DOC)
  })

  it('splits a list and keeps its numbers', () => {
    const b = addBreak(DOC, '3.2')
    expect(b).toContain('2. 乙\n\n+++\n\n3. 丙')
    expect(removeBreak(b, '4')).toBe(DOC)
    const last = parseMarkdown(b).filter((x) => x.type === 'listItem').at(-1)!
    expect(last.type === 'listItem' && last.index).toBe(3)
  })

  it('leaves the text alone when the address is not there', () => {
    expect(addBreak(DOC, '99')).toBe(DOC)
    expect(removeBreak(DOC, '1')).toBe(DOC)
  })

  it('every line offered starts a new card there, in every style, and can be undone', () => {
    for (const p of PRESETS) {
      const before = cards(DOC, p.id)
      const marks = before.flatMap((x) => x.marks ?? [])
      expect(marks.length).toBeGreaterThan(3)
      for (const m of marks) {
        const src = addBreak(DOC, m.at)
        const after = cards(src, p.id)
        expect(after.length).toBeGreaterThanOrEqual(before.length)
        const manual = after.filter((x) => x.manual)
        expect(manual).toHaveLength(1)
        expect(cards(removeBreak(src, manual[0].manual!), p.id)).toHaveLength(before.length)
      }
    }
  })
})

describe('style suggestions', () => {
  const s = (md: string) => suggestStyle(autoHeadings(parseMarkdown(autoTitle(md))))
  it('knows a poem, a how-to, notes, a line and an essay', () => {
    expect(s('静夜思\n\n床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。')).toBe('vertical')
    expect(s('# 怎么煮面\n\n## 烧水\n\n水要多。\n\n## 下面\n\n搅一下。\n\n## 出锅\n\n过凉水。')).toBe('steps')
    expect(s('# 读书笔记\n\n## 一\n\n- 地方政府\n- 土地财政\n\n## 二\n\n- 产业政策\n\n## 三\n\n- 城市化')).toBe('rail')
    expect(s('开一次，酸一次，急什么。')).toBe('quote')
    expect(s('# 外婆\n\n' + '外婆家灶台边上一直摆着三个腌菜坛子。'.repeat(12) + '\n\n' + '那时候不懂，觉得酸菜就是酸菜。'.repeat(12))).toBe('book')
  })
  it('knows a talk and a checklist', () => {
    expect(s('老板：早\n客人：早，一碗面\n老板：好')).toBe('talk')
    expect(s('问：什么时候开始写？\n答：现在。\n问：写不出来呢？\n答：写“写不出来”。')).toBe('talk')
    expect(s('# 出门\n\n- [x] 身份证\n- [ ] 充电器和线\n- [ ] 一双不怕湿的鞋')).toBe('list')
    // facts about an event are not a talk
    expect(s('# 读书会\n\n时间：周六下午两点\n\n地点：城南旧书店\n\n费用：每人二十元')).not.toBe('talk')
  })
  it('sees when a text is mostly photographs', () => {
    expect(s('# 海边\n\n![](a.jpg)\n\n第一天。\n\n![](b.jpg)\n\n第二天。')).toBe('collage')
    expect(s('# 海边\n\n![](a.jpg)\n\n' + '写了很长的一段话。'.repeat(60) + '\n\n![](b.jpg)')).not.toBe('collage')
  })
  it('stays quiet when nothing stands out', () => {
    expect(s('')).toBeNull()
    expect(s('# 清单\n\n- 牛奶\n- 鸡蛋\n- 面包')).toBeNull()
  })
})
