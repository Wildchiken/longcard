import { describe, expect, it } from 'vitest'
import { compileStyle } from '../../style/compile'
import { presetById } from '../../style/presets'
import { fakeMeasurer } from '../measure'
import { makeKit, type Box } from '../page/kit'
import { plan } from '../page/plan'
import { DEFAULT_SETTINGS } from '../types'
import { written } from './written'

const { spec } = presetById('essay')!
const theme = compileStyle(spec, 'essay')
const settings = { ...DEFAULT_SETTINGS, styleId: 'essay', style: spec, mode: 'cards', cover: false, showSignature: false, showDate: false, pageNumbers: false } as const
const kit = makeKit({ settings, theme, measure: fakeMeasurer(), image: () => undefined, blocks: [] })

/** Ten lines per card. Give the planner every possible line boundary. */
function paragraph(rows: string[][]) {
  return rows.map((row, k): Box => ({
    h: 100, mt: 0, mb: 0, keep: k === 0 || k === rows.length - 2, quote: 0, blk: 0, k, n: rows.length,
    stop: /[。!.]$/.test(row.at(-1)!),
    ops: row.map((text) => ({ k: 'text', text, x: 0, y: 72, font: '60px serif', color: '#111' })),
  }))
}

describe('reading across cards', () => {
  it('prefers a sentence ending near the middle while leaving book pages alone', () => {
    const rows = Array.from({ length: 16 }, () => ['街上一个人也没有'])
    rows[6] = ['走过路口，灯就亮了。']
    const boxes = paragraph(rows)
    const first = plan(kit, boxes, 1000, false).cards
    expect(first).toHaveLength(2)
    expect(first[0].to).toBe(7)
    const book = makeKit({ ...kit.input, settings: { ...settings, mode: 'book' } })
    expect(plan(book, boxes, 1000, false).cards[0].to).toBe(10)
  })

  it.each([['的', '烟', '。'], ['home. We left early.']])('avoids a fragment starting with %s on the next card even across styled runs', (...words) => {
    const rows = Array.from({ length: 18 }, () => ['街上一个人也没有'])
    rows[10] = words
    const cards = plan(kit, paragraph(rows), 1000, false).cards
    expect(cards).toHaveLength(2)
    expect(cards[0].to).toBe(9)
  })

  it('will not sacrifice a whole card just to stop at a comma', () => {
    const rows = Array.from({ length: 20 }, () => ['街上一个人也没有'])
    rows[8] = ['走过路口，']
    expect(plan(kit, paragraph(rows), 1000, false).cards.map((c) => c.to)).toEqual([10, 20])
  })

  it.each([7, 8, 9])('allows a full 3:4 paragraph of %i sentences to turn at a natural pause', (count) => {
    const text = '十二点以后，街上一个人也没有。我沿着小路往回走。昏黄的路灯照亮我的影子，走两步，就换一个方向。'.repeat(count)
    const { words } = written('# 小路\n\n' + text, 'essay', { ...settings, ratio: '3:4' })
    expect(words).toHaveLength(2)
    expect(words.join('')).toBe('小路' + text)
    expect(words[0]).toMatch(/[，。]$/)
    expect(words[1].length).toBeGreaterThan(text.length * 0.35)
  })

  it.each([2, 3, 4])('keeps a short list together or gives each side two items with %i closing sentences', (count) => {
    const intro = '十二点以后，街上一个人也没有。我沿着小路往回走。昏黄的路灯照亮我的影子，走两步，就换一个方向。'.repeat(3)
    const closing = '再过一个河湾就是故乡，隔着山也看得见老房子屋顶的烟。'.repeat(count)
    const breakfast = ['豆浆', '油条', '馒头', '饺子', '稀饭', '凉粉', '寿司', '番茄']
    const text = '# 小路\n\n' + intro + '\n\n## 买早点\n\n- ' + breakfast.join('\n- ') + '\n\n## 回程\n\n' + closing
    const { words } = written(text, 'essay', { ...settings, ratio: '3:4' })
    expect(words).toHaveLength(2)
    const perPage = words.map((w) => breakfast.filter((x) => w.includes(x)).length)
    expect(perPage).not.toContain(1)
    expect(perPage[0] + perPage[1]).toBe(breakfast.length)
    expect(words.find((w) => w.includes('买早点'))).toContain('豆浆')
  })

  it('keeps a requested break even when it isolates the last item', () => {
    const text = '# 买早点\n\n- 豆浆\n- 油条\n\n+++\n\n- 馒头'
    const { words, pages } = written(text, 'essay', { ...settings, ratio: '9:16' })
    expect(words).toHaveLength(2)
    expect(words[1]).toBe('馒头')
    expect(pages[1].manual).toBeTruthy()
    expect(written(text, 'essay', { ...settings, mode: 'long' }).pages).toHaveLength(1)
  })
})
