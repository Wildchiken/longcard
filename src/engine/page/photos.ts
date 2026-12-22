import type { TextStyle } from '../../themes/types'
import { breakBalanced, breakLines, type Line } from '../linebreak'
import type { Block, Op } from '../types'
import { U, type Box, type Kit } from './kit'

// Photographs in a text: one alone, or several in rows of equal height.

type Photo = Extract<Block, { type: 'image' }>
interface Place {
  x: number
  w: number
  /** a picture narrower than its place hangs from this edge; without it, in the middle */
  hang?: number
}

const captionStyle = (kit: Kit): TextStyle => ({ font: kit.T.body.font, size: kit.T.body.size * 0.8 * kit.s, lineHeight: 1.6, color: kit.T.footer.color, align: 'center' })

const around = (kit: Kit) => Math.max(kit.T.body.paraGap * kit.s * 1.3, 12 * U) + (kit.T.image.space ?? 0)

/** One picture with the line under it: a single box, never split. */
export function photo(kit: Kit, b: Photo, { x, w, hang }: Place): Box {
  const { T, measure } = kit
  const info = kit.input.image(b.src)
  const share = (b.size ?? 100) / 100
  const cap: TextStyle = { ...captionStyle(kit), align: hang === undefined ? 'center' : 'left' }
  const capSt = kit.styler(cap, { rich: false })
  const capRuns = b.caption ? [{ text: b.caption }] : []
  const capLines: Line[] = b.caption ? breakBalanced(capRuns, { maxWidth: w * 0.86, size: cap.size, fontOf: capSt.font, measure }) : []
  const capAdv = cap.size * cap.lineHeight
  const sp = T.image.space ?? 0
  const capGap = capLines.length ? cap.size * 0.7 + sp : 0
  const capH = capGap + capLines.length * capAdv
  const ratio = info ? info.height / info.width : 0.6
  const make = (maxH: number): Box => {
    // a small picture is not blown up to fill the measure, unless it nearly does
    let iw = (info && info.width < w * 0.7 ? Math.max(info.width, w * 0.6) : w) * share
    let ih = iw * ratio
    if (ih > maxH - capH) {
      ih = Math.max(1, maxH - capH)
      iw = ih / ratio
    }
    const ix = hang === undefined ? x + (w - iw) / 2 : iw > w * 0.98 ? x : Math.min(hang, x + w - iw)
    const r = T.image.radius
    const seed = b.src.length
    const { paint, after } = T.image
    const ops: Op[] = []
    if (paint) ops.push({ k: 'fn', x: ix, y: 0, h: ih, fn: (ctx) => paint(ctx, 0, 0, iw, ih, seed) })
    ops.push(info ? { k: 'image', x: ix, y: 0, w: iw, h: ih, src: b.src, r } : { k: 'rect', x: ix, y: 0, w: iw, h: ih, color: 'rgba(127,127,127,0.15)', r })
    if (after) ops.push({ k: 'fn', x: ix, y: 0, h: ih, fn: (ctx) => after(ctx, 0, 0, iw, ih, seed) })
    // under the middle of the picture, or from its left edge
    const longest = Math.max(...capLines.map((l) => l.width))
    const cx = hang === undefined ? x + w * 0.07 : Math.min(ix, x + w - longest)
    capLines.forEach((l, i) => ops.push(...kit.lineOps(l, capRuns, cx, ih + capGap + i * capAdv, capAdv, cap.size, capSt, cap.align, w * 0.86)))
    const m = around(kit)
    return { h: ih + capH, mt: m, mb: m, keep: false, quote: b.quote, ops, fit: make }
  }
  return make(Infinity)
}

/** Pictures one after another: rows of equal height that fill the measure,
 *  portraits side by side, landscapes one under the other. */
export function photos(kit: Kit, set: Photo[], { x, w, hang }: Place): Box {
  const { T, measure } = kit
  const gap = 4 * U
  const ratio = set.map((b) => {
    const i = kit.input.image(b.src)
    return i ? i.height / i.width : 0.66
  })
  const cap = { ...captionStyle(kit), align: 'left' as const }
  const capSt = kit.styler(cap, { rich: false })
  const capAdv = cap.size * cap.lineHeight
  const capGap = cap.size * 0.6
  type Row = { from: number; to: number; h: number; cap: Line[][] }
  type Way = { rows: Row[]; h: number; cost: number }
  const n = set.length
  const ways: Way[] = []
  // every way to cut the set into rows; six pictures at most, so 32 of them
  for (let m = 0; m < 1 << (n - 1); m++) {
    const rows: Row[] = []
    let from = 0
    for (let i = 0; i < n; i++) {
      if (i < n - 1 && !(m & (1 << i))) continue
      const h = (w - gap * (i - from)) / ratio.slice(from, i + 1).reduce((a, r) => a + 1 / r, 0)
      const lines = set.slice(from, i + 1).map((b, k) => (b.caption ? breakLines([{ text: b.caption }], { maxWidth: h / ratio[from + k], size: cap.size, fontOf: capSt.font, measure }).slice(0, 2) : []))
      rows.push({ from, to: i + 1, h, cap: lines })
      from = i + 1
    }
    // rows of about the same height, none of them a mere strip
    const cost = rows.reduce((a, r) => a + Math.log(r.h / (w * 0.62)) ** 2 + 0.1 + (r.h < w * 0.36 ? 1 : 0), 0)
    const under = rows.map((r) => Math.max(...r.cap.map((l) => l.length)))
    ways.push({ rows, h: rows.reduce((a, r, i) => a + r.h + (under[i] ? capGap * (i < rows.length - 1 ? 2 : 1) + under[i] * capAdv : 0), 0) + gap * (rows.length - 1), cost })
  }
  ways.sort((a, b) => a.cost - b.cost)
  const lowest = ways.reduce((a, b) => (b.h < a.h ? b : a))
  const make = (maxH: number): Box => {
    const way = ways.find((v) => v.h <= maxH && v.cost < ways[0].cost + 1.2) ?? (lowest.h <= maxH ? lowest : ways.find((v) => v.h <= maxH * 1.15) ?? lowest)
    const k = Math.min(1, maxH / way.h)
    const ops: Op[] = []
    let y = 0
    for (const r of way.rows) {
      const wide = (w - gap * (r.to - r.from - 1)) * k + gap * (r.to - r.from - 1)
      let px = hang === undefined ? x + (w - wide) / 2 : k > 0.98 ? x : Math.min(hang, x + w - wide)
      const ph = r.h * k
      let low = 0
      for (let i = r.from; i < r.to; i++) {
        const pw = ph / ratio[i]
        const known = kit.input.image(set[i].src)
        ops.push(known ? { k: 'image', x: px, y, w: pw, h: ph, src: set[i].src, r: T.image.radius } : { k: 'rect', x: px, y, w: pw, h: ph, color: 'rgba(127,127,127,0.15)', r: T.image.radius })
        const lines = r.cap[i - r.from]
        lines.forEach((l, j) => ops.push(...kit.lineOps(l, [{ text: set[i].caption! }], px, y + ph + capGap + j * capAdv, capAdv, cap.size, capSt)))
        if (lines.length) low = Math.max(low, capGap + lines.length * capAdv)
        px += pw + gap
      }
      // the words belong to the row above them
      y += ph + low + gap + (low && r !== way.rows[way.rows.length - 1] ? capGap : 0)
    }
    const m = around(kit)
    return { h: y - gap, mt: m, mb: m, keep: false, quote: set[0].quote, ops, fit: make }
  }
  return make(Infinity)
}
