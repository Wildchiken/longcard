import type { TextStyle } from '../../themes/types'
import { titleWays, type Line } from '../linebreak'
import type { Op, Run } from '../types'
import { HAN, textOf, type Kit } from './kit'

/**
 * Set a title as large as the space allows, every line filled to the measure,
 * the way posters are set: short lines come out bigger than long ones.
 */
export function posterTitle(kit: Kit, title: Run[], style: TextStyle, box: { w: number; h: number; max: number }) {
  const probe = { ...style, size: 100 }
  const st = kit.styler(probe, { rich: false })
  const leading = HAN.test(textOf(title)) ? 1.14 : 1.02
  type Set = { lines: { line: Line; size: number }[]; h: number }
  let best: (Set & { score: number }) | null = null
  const ways = titleWays(title, { maxWidth: Infinity, size: 100, fontOf: st.font, measure: kit.measure }, 6)
  for (const way of ways) {
    if (!way) continue
    const n = way.lines.length
    // the line end does the comma's work
    const set = way.lines.map((l) => {
      const last = l.atoms[l.atoms.length - 1]
      const text = last?.text.replace(/[，,、]$/, '')
      if (!last || text === last.text) return l
      const w = text ? kit.measure.width(text, st.font(title[last.run])) : 0
      return { ...l, atoms: [...l.atoms.slice(0, -1), { ...last, text, w }], width: last.x + w }
    })
    const fit = set.map((l) => Math.min(box.max, (box.w / l.width) * 100))
    const least = Math.min(...fit)
    let sizes = fit.map((z) => Math.min(z, least * 1.8))
    const h = sizes.reduce((a, z) => a + z * leading, 0)
    if (h > box.h) sizes = sizes.map((z) => (z * box.h) / h)
    const ink = set.reduce((a, l, i) => a + (l.width / 100) * sizes[i] ** 2, 0)
    // lines that stop short of the margin waste the sheet
    const reach = set.reduce((a, l, i) => a + (l.width / 100) * sizes[i], 0) / (n * box.w)
    const score = ink * reach ** 1.6 * (way.bad ? 0.35 : 1)
    if (!best || score > best.score * 1.04) best = { score, h: Math.min(h, box.h), lines: set.map((line, i) => ({ line, size: sizes[i] })) }
  }
  const draw = (x: number, y: number, color: string): Op[] => {
    const ops: Op[] = []
    for (const { line, size } of best!.lines) {
      const k = size / 100
      const big = { ...line, atoms: line.atoms.map((a) => ({ ...a, x: a.x * k, w: a.w * k })), width: line.width * k }
      ops.push(...kit.lineOps(big, title, x, y, size * leading, size, kit.styler({ ...style, size }, { rich: false, color })))
      y += size * leading
    }
    return ops
  }
  return { h: best!.h, lines: best!.lines, draw }
}
