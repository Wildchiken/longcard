import { describe, expect, it } from 'vitest'
import { compileStyle } from '../../style/compile'
import { PRESETS, presetById } from '../../style/presets'
import { layout } from '../layout'
import { codeLines } from '../linebreak'
import { fakeMeasurer } from '../measure'
import { parseMarkdown } from '../parse'
import { DEFAULT_SETTINGS, PAGE_WIDTH, type DocSettings, type Op, type Page } from '../types'

const run = (md: string, id: string, s: Partial<DocSettings> = {}, size = { width: 800, height: 600 }) =>
  layout({
    blocks: parseMarkdown(md),
    theme: compileStyle(presetById(id)!.spec, id),
    settings: { ...DEFAULT_SETTINGS, styleId: id, style: presetById(id)!.spec, ...s },
    measure: fakeMeasurer(),
    image: () => size,
  })
const wordsOn = (p: Page) => p.ops.map((o) => ('text' in o ? o.text : '')).join('')
const pictures = (p: Page) => p.ops.filter((o): o is Extract<Op, { k: 'image' }> => o.k === 'image')

const TABLE = '| 型号 | 价格 | 适合谁 |\n|---|---:|---|\n| 甲 | 2499 | 常坐飞机的人 |\n| 乙 | 2799 | 怕吵的人 |\n| 丙 | 3999 | 不在乎重量的人 |'

describe('tables', () => {
  it('reads head, rows and sides', () => {
    const [t] = parseMarkdown(TABLE)
    expect(t).toMatchObject({ type: 'table', align: [null, 'right', null] })
    if (t.type !== 'table') return
    expect(t.head.map((c) => c.map((r) => r.text).join(''))).toEqual(['型号', '价格', '适合谁'])
    expect(t.rows).toHaveLength(3)
  })

  it('shows every cell in every style, inside the page', () => {
    for (const { id } of PRESETS)
      for (const mode of ['long', 'cards'] as const) {
        const pages = run(`前面一段。\n\n${TABLE}\n\n后面一段。`, id, { mode, cover: false })
        const all = pages.map(wordsOn).join('')
        for (const w of ['型号', '2499', '3999']) expect(all, `${id} ${mode}`).toContain(w)
        for (const c of '常坐飞机的人不在乎重量') expect(all, `${id} ${mode}`).toContain(c)
        for (const p of pages)
          for (const o of p.ops) if (o.k === 'text') expect(o.x >= 0 && o.x < PAGE_WIDTH, `${id} ${mode} ${o.text}`).toBe(true)
      }
  })

  it('repeats its head on every card it goes on to', () => {
    const md = '| 编号 | 名称 |\n|---|---|\n' + Array.from({ length: 60 }, (_, i) => `| ${i + 1} | 第${i + 1}件东西 |`).join('\n')
    for (const id of ['book', 'cover', 'rail', 'list']) {
      const pages = run(md, id, { mode: 'cards', cover: false })
      expect(pages.length, id).toBeGreaterThan(1)
      for (const p of pages) {
        expect(wordsOn(p), id).toContain('编号')
        for (const o of p.ops) if (o.k === 'text') expect(o.y, id).toBeLessThanOrEqual(p.contentBottom + 2)
      }
    }
  })

  it('lines up figures on the right when they end the row', () => {
    const md = '| 项目 | 金额 |\n|---|---|\n| 房租 | 3,200 |\n| 交通 | 40 |'
    const ops = run(md, 'book', { mode: 'long' })[0].ops.filter((o): o is Extract<Op, { k: 'text' }> => o.k === 'text')
    const at = (t: string) => ops.find((o) => o.text === t)!
    expect(at('40').x).toBeGreaterThan(at('3,200').x)
  })
})

describe('code', () => {
  const opt = { maxWidth: 1000, size: 10, fontOf: () => '10px x', measure: { width: (t: string) => Array.from(t).length * 10 } }
  it('keeps what the lines are indented by', () => {
    expect(codeLines('a\n  b\n    c', opt).map(({ line }) => line.atoms[0].x)).toEqual([0, 20, 40])
  })
  it('sets four-space steps closer when the lines are too long', () => {
    const rows = codeLines('if a:\n    ' + 'word '.repeat(6) + '\n', { ...opt, maxWidth: 200 })
    expect(rows[1].line.atoms[0].x).toBe(20)
    // a line that goes on starts further in than its first part
    expect(rows[2].line.atoms[0].x).toBe(40)
  })
})

describe('photographs one after another', () => {
  const four = [1, 2, 3, 4].map((i) => `![](lc:p${i})`).join('\n\n')
  it('stands upright ones side by side, at one height', () => {
    const [p] = run(`两行字。\n\n${four}`, 'book', { mode: 'long' }, { width: 600, height: 800 })
    const pics = pictures(p)
    expect(pics).toHaveLength(4)
    expect(pics[0].y).toBe(pics[1].y)
    expect(pics[0].h).toBeCloseTo(pics[1].h)
    expect(pics[1].x).toBeGreaterThan(pics[0].x + pics[0].w)
  })
  it('keeps the shape of every one and stays inside the column', () => {
    for (const id of ['book', 'cover', 'rail', 'steps', 'quote', 'talk', 'list'])
      for (const p of run(`两行字。\n\n${four}`, id, { mode: 'cards', cover: false }, { width: 600, height: 800 }))
        for (const o of pictures(p)) {
          expect(o.h / o.w, id).toBeCloseTo(800 / 600, 1)
          expect(o.x, id).toBeGreaterThanOrEqual(0)
          expect(o.x + o.w, id).toBeLessThanOrEqual(PAGE_WIDTH)
          expect(o.y + o.h, id).toBeLessThanOrEqual(p.contentBottom + 2)
        }
  })
})
