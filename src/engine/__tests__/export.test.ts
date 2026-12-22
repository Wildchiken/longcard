import { describe, expect, it, vi } from 'vitest'
import { planPage } from '../export'
import { written } from './written'

const page = (chars: number) => written('# 海边\n\n' + '这一天没有安排，沿着海岸走，走累了就坐下，看船一条一条地回来。\n\n'.repeat(chars / 31), 'book', { mode: 'long' }).pages[0]
const computer = () => ({ side: 65_500, area: 142e6 })
const phone = () => ({ side: 65_500, area: 16e6 })
const partsOf = ({ cuts }: { cuts: number[] }) => cuts.slice(1).map((y, i) => y - cuts[i])

describe('planning the files of a long page', () => {
  const long = page(4000)
  const whole = [0, long.height]

  it('writes one PNG, however long it is', () => {
    expect(planPage(page(30_000), 'png', 3, phone).cuts).toHaveLength(2)
  })

  it('does not try out large canvases for a small picture', () => {
    const room = vi.fn(phone)
    const small = page(300)
    expect(planPage(small, 'jpeg', 2, room)).toEqual({ scale: 2, cuts: [0, small.height] })
    expect(room).not.toHaveBeenCalled()
  })

  it('gives a computer one sharp JPEG', () => {
    expect(planPage(long, 'jpeg', 2, computer)).toEqual({ scale: 2, cuts: whole })
  })

  it('shrinks a little before it cuts', () => {
    const { scale, cuts } = planPage(long, 'jpeg', 3, computer)
    expect(cuts).toEqual(whole)
    expect(scale).toBeLessThan(3)
    expect(scale).toBeGreaterThan(1)
  })

  it('cuts for a phone, and never goes below 1080 pixels across', () => {
    for (const asked of [1, 2, 3]) {
      const plan = planPage(long, 'jpeg', asked, phone)
      const parts = partsOf(plan)
      expect(parts.length).toBeGreaterThan(1)
      // no more of them than it takes
      expect(parts.length).toBe(Math.ceil((long.height * 1080) / 16e6))
      expect(plan.scale).toBeGreaterThanOrEqual(1)
      expect(plan.scale).toBeLessThanOrEqual(asked)
      for (const h of parts) expect(h * 1080 * plan.scale ** 2).toBeLessThanOrEqual(16e6 + 1)
    }
  })

  it('keeps to the 16,383 rows of a WebP', () => {
    const plan = planPage(long, 'webp', 2, computer)
    expect(partsOf(plan).length).toBeGreaterThan(1)
    expect(plan.scale).toBeGreaterThanOrEqual(1)
    for (const h of partsOf(plan)) expect(h * plan.scale).toBeLessThanOrEqual(16_381)
  })

  it('keeps the scale of a PDF, and its pages under 200 inches', () => {
    const plan = planPage(page(6000), 'pdf', 3, phone)
    expect(plan.scale).toBe(3)
    expect(partsOf(plan).length).toBeGreaterThan(1)
    for (const h of partsOf(plan)) expect(h).toBeLessThanOrEqual(19_200)
  })
})
