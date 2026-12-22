import table from 'virtual:fonts'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../types'
import { PRESETS } from '../../style/presets'
import { compileStyle } from '../../style/compile'
import { SAMPLE_EN, SAMPLE_ZH } from '../../store/sample'
import { isSquare, isWide } from '../fonts'
import { readCut } from '../fonttable'
import { layout } from '../layout'
import { lettersOf, type Letters } from '../letters'
import { fakeMeasurer } from '../measure'
import { parseMarkdown } from '../parse'
import { makePdf } from '../pdf'

describe('the font table', () => {
  const cuts = Object.fromEntries(Object.entries(table.cuts).map(([k, v]) => [k, readCut(v)]))

  it('holds every character once', () => {
    for (const [name, pieces] of Object.entries(cuts)) {
      const all = pieces.flat()
      expect(new Set(all).size, name).toBe(all.length)
      expect(Math.min(...pieces.map((p) => p.length)), name).toBeGreaterThan(0)
      expect(Math.max(...pieces.map((p) => p.length)), name).toBeLessThan(130)
    }
  })
  it('has the common characters in its first files', () => {
    const early = new Set(cuts.han.slice(0, 120).flat())
    expect(early.size).toBeGreaterThan(2700)
    const text = [...'的一是在不了有和人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动同工也能下过子说产种面而方后多定行学法所民得经，。、；：！？（）《》“”0123456789abcXYZ']
    expect(text.filter((c) => !early.has(c.codePointAt(0)!))).toEqual([])
  })
  it('knows a face for every family a style can ask for', () => {
    const families = new Set(table.faces.map((f) => f.family))
    for (const f of ['Noto Serif SC', 'Noto Sans SC', 'LXGW WenKai', 'ZCOOL XiaoWei', 'JetBrains Mono', 'Fraunces']) expect(families).toContain(f)
  })
})

describe('characters of known width', () => {
  it('are the square ones', () => {
    for (const c of '汉字，。「」（）！？カナ𠮷') expect(isWide(c.codePointAt(0)!), c).toBe(true)
    for (const c of 'Aa1.“”—…·•️😀') expect(isWide(c.codePointAt(0)!), c).toBe(false)
  })
  it('are not trusted in uploaded fonts or XiaoWei', () => {
    expect(isSquare('400 48px "Noto Serif SC", sans-serif')).toBe(true)
    expect(isSquare('400 48px "LC User ab12", "Noto Sans SC", sans-serif')).toBe(false)
    expect(isSquare('400 48px "ZCOOL XiaoWei", "Noto Serif SC", sans-serif')).toBe(false)
  })
})

describe('the letters of a picture', () => {
  const blocks = parseMarkdown('# 标题\n\n正文里有**粗体**和*斜体*，还有 `code`。\n\n## 第一节\n\n- 一条\n')
  const measure = fakeMeasurer()
  const notes = (id: string, mode: 'long' | 'cards') => {
    const p = PRESETS.find((x) => x.id === id)!
    const theme = compileStyle(p.spec, p.id)
    const settings = { ...DEFAULT_SETTINGS, styleId: p.id, style: p.spec, mode, signature: '阿木', watermark: '水印' }
    const info = { mode, seed: 1, title: '标题', signature: '阿木', showSignature: true, pageNumbers: true, date: '2026.12.22', watermark: '水印' }
    const all: Letters = new Map()
    for (const page of layout({ blocks, theme, settings, measure, image: () => undefined, date: '2026.12.22' })) lettersOf({ theme, info }, page, measure.width, 0, page.height, all)
    return all
  }
  it.each(PRESETS.map((p) => p.id))('%s: text, marks, footers and the watermark, each in its own font', (id) => {
    for (const mode of ['long', 'cards'] as const) {
      const all = notes(id, mode)
      const every = new Set([...all.values()].flatMap((s) => [...s]))
      for (const c of '标题正文里有粗体和斜还code第一节条阿木水印') if (!(c === '第' || c === '一' || c === '节')) expect(every, `${mode} ${c}`).toContain(c)
      // the title's face is not asked for the words of the text
      const heavy = [...all].filter(([f]) => f.startsWith('900')).flatMap(([, s]) => [...s])
      if (id !== 'quote') expect(heavy).not.toContain('正')
    }
  })
})

describe('makePdf', () => {
  it('writes a table of where each object starts, and it is right', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9])
    const blob = makePdf([{ w: 1080, h: 1440, jpeg, pw: 2160, ph: 2880 }, { w: 1080, h: 19000, jpeg, pw: 900, ph: 15833 }], '外婆的坛子')
    const text = new TextDecoder('latin1').decode(await blob.arrayBuffer())
    const start = Number(/startxref\n(\d+)/.exec(text)![1])
    expect(text.slice(start, start + 4)).toBe('xref')
    const rows = [...text.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]))
    expect(rows).toHaveLength(9)
    rows.forEach((at, i) => expect(text.slice(at, at + 8)).toContain(`${i + 1} 0 obj`))
    expect(text).toContain('/MediaBox [0 0 810 1080]')
    expect(text).toContain('/Title <FEFF')
  })
})

it('the sample texts can be set without the system font', () => {
  const has = new Set(Object.values(table.cuts).flatMap((c) => readCut(c).flat()))
  for (const text of [SAMPLE_ZH, SAMPLE_EN]) expect([...text].filter((c) => c.trim() && !has.has(c.codePointAt(0)!))).toEqual([])
})
