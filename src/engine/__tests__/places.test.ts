import { describe, expect, it } from 'vitest'
import { PRESETS } from '../../style/presets'
import { placeOf, spotAt } from '../places'
import { written } from './written'

const para = (n: number) => `第${n}段：风从海上来，吹过晒着的渔网，也吹过门口打盹的老人，他翻了个身，又睡着了。`.repeat(3)
const text = ['# 海边的一天', para(1), '## 早上', para(2), '- 船回来了\n- 鱼在筐里\n- 猫在等', para(3), '## 晚上', para(4), '> 潮水有自己的钟。', para(5)].join('\n\n')

for (const { id } of PRESETS)
  describe(id, () => {
    for (const mode of ['long', 'cards'] as const) {
      const { pages, blocks } = written(text, id, { mode })
      const ats = [...new Set(blocks.flatMap((b) => (b.at ? [b.at] : [])))]

      it(`finds every block on the ${mode === 'long' ? 'long page' : 'cards'}, in the order of the text`, () => {
        let last = -1
        for (const at of ats) {
          const { page, y } = placeOf(pages, { at, share: 0 })
          const p = pages[page]
          expect(y).toBeGreaterThanOrEqual(0)
          expect(y).toBeLessThan(p.height)
          const far = page * 1e5 + y
          expect(far).toBeGreaterThanOrEqual(last)
          last = far
        }
        expect(last).toBeGreaterThan(0)
      })

      it(`comes back to the same block from the ${mode === 'long' ? 'long page' : 'cards'}`, () => {
        for (const p of pages)
          for (const s of p.starts) {
            const spot = spotAt(pages, pages.indexOf(p), s.y + 1, s.x === undefined ? undefined : s.x - 1)!
            const there = placeOf(pages, spot)
            expect(there.page).toBe(pages.indexOf(p))
            expect(Math.abs(there.y - s.y)).toBeLessThan(4)
          }
      })
    }
  })

it('goes on overleaf with a long paragraph', () => {
  const { pages } = written('# 一\n\n' + para(1).repeat(14), 'book', { mode: 'cards', cover: true })
  expect(pages.length).toBeGreaterThan(2)
  const spots = [0, 0.25, 0.5, 0.75, 1].map((share) => placeOf(pages, { at: '1', share }))
  expect(spots[0].page).toBe(1)
  expect(spots[4].page).toBe(pages.length - 1)
  for (const [i, spot] of spots.entries()) expect(spotAt(pages, spot.page, spot.y)!.share).toBeCloseTo(i / 4, 1)
})
