import type { TextStyle } from '../../themes/types'
import { breakLines, tokens } from '../linebreak'
import { textOf, U, scaled, type Box, type Kit, type Styler } from './kit'
import type { Block, Op, Run } from '../types'

// Tables: columns as wide as their words, shared out when there is not room
// for all of them, and rules the way each kind of page would print them.

type Table = Extract<Block, { type: 'table' }>

/** "1,280", "¥36", "15%", "3.5 斤": figures line up on the right. */
const FIGURE = /^[-+±≈~<>≤≥]?\s?[¥￥$€£]?\s?\d[\d,.:/×x–-]*\s?(?:%|‰|°C?|[a-zA-Z]{1,3}|[\u4e00-\u9fff]{1,2})?$/

/** Where the words of every column stand, unless the author has said. */
function sides(b: Table, n: number) {
  const out = Array.from({ length: n }, (_, c) => b.align[c] ?? 'left')
  // only the last columns: a figure on the right next to words on the left reads as one
  for (let c = n - 1; c > 0 && !b.align[c]; c--) {
    const cells = b.rows.map((r) => textOf(r[c] ?? []).trim()).filter(Boolean)
    if (!cells.length || !cells.every((t) => FIGURE.test(t) || /^[-–—/]+$/.test(t))) break
    out[c] = 'right'
  }
  return out
}

/** One box per row. The head comes again where the table goes on overleaf. */
export function table(kit: Kit, b: Table, at: { x: number; w: number }): Box[] {
  const { T, s, measure } = kit
  const L = T.table
  const n = Math.max(b.head.length, ...b.rows.map((r) => r.length))
  if (!n) return []
  const headed = b.head.some((c) => textOf(c).trim())
  const all = headed ? [b.head, ...b.rows] : b.rows
  const body = scaled(T.body, s)
  const gap = 11 * U
  const inset = L.head?.fill ? 9 * U : L.inset ?? 0
  const room = at.w - inset * 2 - gap * (n - 1)
  const align = sides(b, n)
  const cell = (r: number, c: number): Run[] => {
    const strong = (headed && r === 0) || (L.first && c === 0 && n > 2)
    return (all[r][c] ?? []).map((run) => (strong ? { ...run, bold: true } : run))
  }
  const stylerOf = (r: number, size: number): Styler => {
    const top = headed && r === 0 ? L.head : undefined
    const st = kit.styler({ ...body, size, font: top?.font ?? body.font }, { rich: true, color: top?.ink })
    return top?.ink ? { font: st.font, color: () => top.ink! } : st
  }

  // ── how wide every column would like to be, and how narrow it can get ──
  const wish = (size: number) => {
    const natural = new Array<number>(n).fill(0)
    const least = new Array<number>(n).fill(0)
    all.forEach((_, r) => {
      const st = stylerOf(r, size)
      for (let c = 0; c < n; c++) {
        let w = 0
        for (const run of cell(r, c)) {
          const font = st.font(run)
          for (const line of run.text.split('\n')) {
            for (const t of tokens(line)) {
              const x = measure.width(t, font)
              w += x
              // a word is not cut; Chinese can be, but not to a single column of characters
              least[c] = Math.max(least[c], Math.min(x, size * 6))
            }
          }
        }
        natural[c] = Math.max(natural[c], w + size * 0.3)
      }
    })
    return { natural, least: least.map((x, c) => Math.min(natural[c], Math.max(x + size * 0.1, size * 3.2))) }
  }
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
  // a little smaller than the text, and smaller still when the columns are many
  let size = body.size * 0.9
  let m = wish(size)
  while (sum(m.natural) > room && size > body.size * 0.74) m = wish((size *= 0.96))
  let widths: number[]
  if (sum(m.natural) <= room) {
    const spare = (room - sum(m.natural)) / n
    widths = m.natural.map((x) => x + spare)
  } else {
    // everyone gets what they need, the long columns share what is left
    const want = m.natural.map((x, c) => Math.sqrt(Math.max(0, x - m.least[c])))
    const left = room - sum(m.least)
    widths = left > 0 ? m.least.map((x, c) => x + (want[c] / Math.max(1e-6, sum(want))) * left) : m.least.map((x) => (x * room) / sum(m.least))
  }

  // ── the rows ──
  const adv = size * 1.5
  const padY = size * (L.head?.fill ? 0.5 : 0.55)
  const rule = (y: number, [color, h]: [string, number]): Op => ({ k: 'rect', x: at.x, y, w: at.w, h, color })
  const m0 = T.body.paraGap * s + 7 * U
  const last = all.length - 1
  const rows = all.map((_, r): Box => {
    const st = stylerOf(r, size)
    const style: TextStyle = { ...body, size }
    let x = at.x + inset
    let lines = 1
    const ops: Op[] = []
    for (let c = 0; c < n; c++) {
      const runs = cell(r, c)
      const set = runs.length ? breakLines(runs, { maxWidth: widths[c] + size * 0.2, size, fontOf: st.font, measure }) : []
      lines = Math.max(lines, set.length)
      set.forEach((l, i) => ops.push(...kit.lineOps(l, runs, x, padY + i * adv, adv, style.size, st, align[c], widths[c])))
      x += widths[c] + gap
    }
    const h = lines * adv + padY * 2
    const head = headed && r === 0
    if (head && L.head?.fill) ops.unshift({ k: 'rect', x: at.x, y: 0, w: at.w, h, color: L.head.fill })
    if (r === 0 && L.outer) ops.push(rule(0, L.outer))
    if (head && L.under) ops.push(rule(h - L.under[1], L.under))
    if (r === last) {
      if (L.outer) ops.push(rule(h - L.outer[1], L.outer))
    } else if (!head && L.row) ops.push(rule(h - L.row[1], L.row))
    // the head stays with the first row, and the last row is not left on its own
    return { h, mt: r ? 0 : m0, mb: r === last ? m0 : 0, keep: head || (r === last - 1 && last > 2), quote: b.quote, ops }
  })
  if (headed) for (const row of rows.slice(1)) row.again = { h: rows[0].h, ops: rows[0].ops }
  // where a card ends, the table is closed with its rule
  if (L.outer) for (const row of rows.slice(0, -1)) row.closes = [rule(row.h - L.outer[1], L.outer)]
  return rows
}
