import { describe, expect, it } from 'vitest'
import { compileStyle } from '../../style/compile'
import { presetById } from '../../style/presets'
import { fakeMeasurer } from '../measure'
import { posterTitle } from '../page/bigtitle'
import { makeKit } from '../page/kit'
import { DEFAULT_SETTINGS } from '../types'
import { badEnds, plain, TITLES } from './titles'

const theme = compileStyle(presetById('cover')!.spec, 'cover')
const kit = makeKit({ blocks: [], theme, settings: DEFAULT_SETTINGS, measure: fakeMeasurer(), image: () => undefined })
/** the lines of a title and the size and width of each */
const set = (text: string, box: { w: number; h: number; max: number }) => {
  const head = posterTitle(kit, [{ text }], theme.headings[1], box)
  return { h: head.h, lines: head.lines.map((l) => ({ text: l.line.atoms.map((a) => a.text).join(''), size: l.size, w: (l.line.width * l.size) / 100 })) }
}
const texts = (text: string, box: { w: number; h: number; max: number }) => set(text, box).lines.map((l) => l.text)

/** the room for a title on cards of 9:16, 3:4 and 1:1, and on a sheet of its own style */
const STORY = { w: 924, h: 1500, max: 374 }
const TALL = { w: 924, h: 1000, max: 374 }
const LOW = { w: 924, h: 420, max: 374 }
const RAIL = { w: 948, h: 640, max: 281 }
const BOXES = [STORY, TALL, LOW, RAIL]

describe('posterTitle', () => {
  it('ends its lines between phrases', () => {
    for (const box of BOXES) {
      const wrong = TITLES.map((t) => [t, texts(plain(t), box)] as const).filter(([t, lines]) => badEnds(t, lines).length)
      expect(wrong.length / TITLES.length, wrong.map(([, l]) => l.join(' / ')).join('\n')).toBeLessThan(0.08)
      for (const t of TITLES) for (const l of texts(plain(t), box).slice(0, -1)) expect(l).not.toMatch(/[不没别未勿莫沒別]$/)
    }
  })

  it('lets the biggest lines give way when it is too tall, and the others keep the measure', () => {
    for (const box of BOXES)
      for (const t of TITLES) {
        const { h, lines } = set(plain(t), box)
        expect(h).toBeLessThanOrEqual(box.h + 0.01)
        const most = Math.max(...lines.map((l) => l.size))
        expect(most).toBeLessThanOrEqual(box.max)
        for (const l of lines) {
          expect(l.w).toBeLessThanOrEqual(box.w + 0.01)
          // only the biggest may stop short of the margin
          if (l.w < box.w - 0.01) expect(l.size, lines.map((l) => l.text).join(' / ')).toBeCloseTo(most)
        }
      }
  })

  it('lets a line end do the work of a pause, but keeps what is asked or called', () => {
    expect(texts('杭州周末｜两日游', TALL)).toEqual(['杭州周末', '两日游'])
    expect(texts('读《百年孤独》：孤独不是一种状态，而是一种选择', LOW)).toEqual(['读《百年孤独》', '孤独不是一种状态', '而是一种选择'])
    expect(texts('买房还是租房？算完这笔账我沉默了', LOW)).toEqual(['买房还是租房？', '算完这笔账我沉默了'])
    expect(texts('别再熬夜了！真的很累', TALL)[0]).toMatch(/！$/)
  })

  it('fills the sheet with a short title', () => {
    expect(texts('秋日短章', TALL)).toEqual(['秋日', '短章'])
    expect(set('停电', TALL).lines[0].size).toBe(TALL.max)
  })

  it('neither parts from one to another nor drops the dash between them', () => {
    for (const box of BOXES)
      for (const [t, range] of [['成都-重庆三日游', '成都-重庆'], ['初一 - 初七去哪儿玩', '初一 - 初七'], ['周一～周五带饭食谱', '周一～周五']]) expect(texts(t, box)[0]).toBe(range)
  })
})
