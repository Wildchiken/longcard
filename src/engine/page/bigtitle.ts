import type { TextStyle } from '../../themes/types'
import { titleWays, type Line } from '../linebreak'
import type { Op, Run } from '../types'
import { HAN, textOf, type Kit } from './kit'

/**
 * Set a title as large as the space allows, every line filled to the measure,
 * the way posters are set: short lines come out bigger than long ones.
 */
export function posterTitle(kit: Kit, title: Run[], style: TextStyle, box: { w: number; h: number; max: number }) {
  const st = kit.styler({ ...style, size: 100 }, { rich: false })
  const leading = HAN.test(textOf(title)) ? 1.14 : 1.02
  // a few characters are read at one glance, wherever they break: let them fill the sheet
  const care = (textOf(title).match(/\p{L}/gu)?.length ?? 0) <= 5 ? 0.7 : 1.5
  let best: { lines: { line: Line; size: number }[]; score: number } | null = null
  for (const way of titleWays(title, { maxWidth: Infinity, size: 100, fontOf: st.font, measure: kit.measure }, 6, true)) {
    if (!way) continue
    const fit = way.lines.map((l) => (box.w / l.width) * 100)
    const most = Math.min(box.max, Math.min(...fit) * 1.8)
    const wide = fit.map((z) => Math.min(z, most))
    const sizes = capped(wide, box.h / leading)
    const ink = way.lines.reduce((a, l, i) => a + (l.width / 100) * sizes[i] ** 2, 0)
    // lines that stop short of the margin waste the sheet, if there is room below them
    const reach = wide.reduce((a, z, i) => a + z / fit[i], 0) / wide.length
    // but a phrase that stays whole is worth more than size
    const score = ink * reach * Math.exp(-care * way.cost) * (way.bad ? 0.3 : 1)
    if (!best || score > best.score * 1.04) best = { score, lines: way.lines.map((line, i) => ({ line, size: sizes[i] })) }
  }
  const { lines } = best!
  const draw = (x: number, y: number, color: string): Op[] => {
    const ops: Op[] = []
    for (const { line, size } of lines) {
      const k = size / 100
      const big = { ...line, atoms: line.atoms.map((a) => ({ ...a, x: a.x * k, w: a.w * k })), width: line.width * k }
      ops.push(...kit.lineOps(big, title, x, y, size * leading, size, kit.styler({ ...style, size }, { rich: false, color })))
      y += size * leading
    }
    return ops
  }
  return { h: lines.reduce((a, l) => a + l.size * leading, 0), lines, draw }
}

/** Sizes that add up to no more than `h`: the biggest give way first, so that the long lines still fill the measure. */
function capped(sizes: number[], h: number): number[] {
  const up = [...sizes].sort((a, b) => a - b)
  let left = h
  for (const [i, z] of up.entries()) {
    const share = left / (up.length - i)
    if (z > share) return sizes.map((s) => Math.min(s, share))
    left -= z
  }
  return sizes
}
