import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { splitRuns } from '../structure'
import { PAGE_WIDTH, type Block, type Op, type Run } from '../types'
import { posterTitle } from './bigtitle'
import { HAN, U, baselineIn, isSection, scaled, shift, stripSectionNumber, textOf, type Box, type Kit } from './kit'

// A checklist, set like a printed form: one frame, a line under every item, a
// box to tick in front of it, and the groups as solid bars.

type Item = Extract<Block, { type: 'listItem' }>

export const CELL = 12 * U
const PAD = 11 * U
const COUNT = 78 * U
const EDGE = 2 * U
const LINE = 1 * U

const frame = (x: number, y: number, w: number, h: number, color: string): Op[] => [
  { k: 'rect', x, y, w, h: EDGE, color },
  { k: 'rect', x, y: y + h - EDGE, w, h: EDGE, color },
  { k: 'rect', x, y, w: EDGE, h, color },
  { k: 'rect', x: x + w - EDGE, y, w: EDGE, h, color },
]

/** Put boxes into one cell of the form: gaps become part of the cell, a line on top. */
export function cell(kit: Kit, boxes: Box[], pad = PAD * kit.s, rule = true): Box[] {
  const { X, W } = kit
  const F = kit.T.form!
  let before = 0
  return boxes.map((box, i): Box => {
    const wrap = (b: Box): Box => {
      const top = i ? Math.max(before, b.mt) : pad
      const h = top + b.h + (i === boxes.length - 1 ? pad : 0)
      return {
        ...b,
        h,
        mt: 0,
        mb: 0,
        quote: 0,
        ops: shift(b.ops, top),
        pads: i || !rule ? undefined : pad * 2,
        topRule: i || !rule ? undefined : [{ k: 'rect', x: X, y: 0, w: W, h: LINE, color: F.line }],
        panel: { id: -1, inside: i > 0, x: X, w: W, bleed: PAD, paint: (ctx, h) => {
          ctx.strokeStyle = F.line
          ctx.lineWidth = EDGE
          ctx.strokeRect(EDGE / 2, EDGE / 2, W - EDGE, h - EDGE)
        } },
      }
    }
    const out = wrap(box)
    if (box.fit) out.fit = (max) => wrap(box.fit!(max - pad * 2))
    before = box.mb
    return out
  })
}

/** What is left of a card is still the form: empty rows down to its foot. */
export function formFoot(kit: Kit, from: number, to: number, torn: boolean): Op[] {
  const { X, W } = kit
  const F = kit.T.form!
  const left = to - from
  if (left < 14 * U) return []
  const color = F.line
  const y = from - EDGE
  // a cell that goes on overleaf only gets longer
  const rows = torn ? 1 : Math.max(1, Math.round(left / (46 * U)))
  return [
    ...frame(X, y, W, to - y, color),
    { k: 'rect', x: X + EDGE, y, w: W - EDGE * 2, h: EDGE, color: F.paper },
    ...Array.from({ length: rows }, (_, i): Op => ({ k: 'rect', x: X, y: from + (i * left) / rows, w: W, h: LINE, color })).slice(torn ? 1 : 0),
  ]
}

const items = (blocks: Block[]) => blocks.filter((b): b is Item => b.type === 'listItem' && b.depth === 0 && b.quote === 0)

/** Title on the left, how many items on the right. */
export function formHead(kit: Kit, runs: Run[], blocks: Block[]): Box[] {
  const { T, s, X, W } = kit
  const F = T.form!
  const n = items(blocks).length
  const count = n >= 2 && n < 1000
  const h1 = scaled(T.headings[1], s)
  const w = W - CELL * 2 - (count ? COUNT : 0)
  const head = kit.place(runs, h1, X + CELL, 14 * U, w, { balance: true })
  const h = Math.max(head.h + 30 * U, count ? 92 * U : 0)
  const ops: Op[] = [...head.ops, { k: 'rect', x: X, y: h - EDGE, w: W, h: EDGE, color: F.line }]
  if (count) ops.push({ k: 'rect', x: X + W - COUNT, y: 0, w: LINE, h, color: F.line }, ...tally(kit, X + W - COUNT + 10 * U, 0, h, n, '', HAN.test(textOf(runs))))
  return cell(kit, [{ h, mt: 0, mb: 0, keep: true, quote: 0, ops }], 0)
}

/** A large number with a small word above it, or on both sides of it. */
function tally(kit: Kit, x: number, y: number, h: number, n: number, name: string, zh: boolean): Op[] {
  const F = kit.T.form!
  const small: TextStyle = { font: { ...F.font, weight: 700 }, size: 11 * U, lineHeight: 1.4, color: F.line }
  const font = fontString({ ...F.font, weight: 900 }, (n > 99 ? 30 : 40) * U)
  const above = name || (zh ? '共' : '')
  const below = name ? '' : zh ? '项' : 'items'
  const mid = name ? y + h - 14 * U : y + h / 2 + 14 * U
  return [
    ...(above ? kit.place([{ text: above }], small, x, y + 8 * U, 400).ops : []),
    { k: 'text', x: x - 1 * U, y: mid, text: String(n), font, color: F.line },
    ...(below ? kit.place([{ text: below }], small, x, y + h - 24 * U, 400).ops : []),
  ]
}

/** The name of a group: white on a solid bar. */
export function formGroup(kit: Kit, runs: Run[]): Box[] {
  const { T, s, X, W } = kit
  const F = T.form!
  const st = { ...scaled(T.headings[2], s), color: F.paper, align: 'left' as const }
  const p = kit.place(runs, st, X + CELL, 0, W - CELL * 2)
  const h = p.h + 8 * U
  return cell(kit, [{ h, mt: 0, mb: 0, keep: true, quote: 0, ops: [{ k: 'rect', x: X, y: 0, w: W, h, color: F.line }, ...shift(p.ops, 4 * U)] }], 0, false)
}

/** "车票：截图存一份" → what it is, and the remark about it */
export function remark(runs: Run[]): [Run[], Run[]] {
  const text = textOf(runs)
  const m = /\n|(?<!\d)[：:](?!\/\/)|[：:](?![\d/])|\s+[—–|｜-]+\s+|——/.exec(text)
  if (!m || !m.index || Array.from(text.slice(0, m.index)).length > 18 || !text.slice(m.index + m[0].length).trim()) return [runs, []]
  return splitRuns(runs, m.index, m[0].length)
}

export function formItem(kit: Kit, b: Item): Box[] {
  const { T, s, X, W, measure } = kit
  const F = T.form!
  const sub = b.depth > 0
  const [what, note] = remark(b.runs.length ? b.runs : [{ text: ' ' }])
  const long = !note.length && Array.from(textOf(what)).length > 24
  const done = b.task === true
  const body = scaled(T.body, s)
  const main: TextStyle = { ...body, size: body.size * (sub ? 0.94 : long ? 1 : 1.06), lineHeight: 1.5, justify: false, color: done ? F.done : T.body.color }
  const minor: TextStyle = { ...body, size: body.size * 0.84, lineHeight: 1.55, justify: false, color: done ? F.done : T.body.color }
  const size = (sub ? 19 : 27) * U * s
  const x0 = X + CELL + (sub ? (27 * U * s + CELL) * Math.min(b.depth, 2) : 0)
  const x = x0 + size + CELL
  const w = X + W - CELL - x
  const st = kit.styler(main, { rich: true, color: main.color })
  const strong = long || sub ? st : { font: (r: Run) => st.font({ ...r, bold: true }), color: done || !what.some((r) => r.link || r.mark || r.code) ? () => main.color : st.color }
  const adv = main.size * main.lineHeight
  const cy = adv / 2
  const mark: Op[] = []
  if (b.ordered && b.task === null) {
    const f = fontString({ ...F.font, weight: 900 }, size * 0.92)
    const t = String(b.index)
    mark.push({ k: 'text', x: x0 + (size - measure.width(t, f)) / 2, y: baselineIn(0, adv, size * 0.92), text: t, font: f, color: F.line })
  } else
    mark.push({ k: 'fn', x: x0, y: cy - size / 2, h: size, fn: (ctx) => {
      ctx.strokeStyle = F.line
      ctx.lineWidth = EDGE
      ctx.strokeRect(EDGE / 2, EDGE / 2, size - EDGE, size - EDGE)
      if (!done) return
      // a tick by hand, larger than its box
      const k = size / 28
      ctx.strokeStyle = F.tick
      ctx.lineWidth = 4 * k
      ctx.lineCap = ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(6 * k, 11 * k)
      ctx.bezierCurveTo(9 * k, 13 * k, 12 * k, 17 * k, 14 * k, 21 * k)
      ctx.bezierCurveTo(18 * k, 10 * k, 25 * k, 1 * k, 34 * k, -6 * k)
      ctx.stroke()
    } })
  const set = [
    ...kit.textBoxes(what, main, { x, w, st: strong, mt: 0, mb: 0, quote: 0, balance: true, firstExtra: () => mark }),
    ...(note.length ? kit.textBoxes(note, minor, { x, w, st: kit.styler(minor, { rich: true, color: minor.color }), mt: 0, mb: 0, quote: 0, balance: true }) : []),
  ]
  // one item, one cell: cut only when it is very long
  if (set.length <= 8) set.forEach((box, i) => (box.keep = i < set.length - 1))
  return cell(kit, set, (sub ? 7 * U : PAD) * s, !sub)
}

/** The first card: the title filling the form, and how much there is in each group. */
export function formCover(kit: Kit, title: Run[], sub: Run[] | null, top: number, bottom: number): Op[] {
  const { T, X, W } = kit
  const F = T.form!
  const { blocks } = kit.input
  const groups: { name: string; n: number }[] = []
  for (const b of blocks) {
    if (isSection(b) && 'runs' in b) groups.push({ name: textOf(stripSectionNumber(b.runs)), n: 0 })
    else if (b.type === 'listItem' && b.depth === 0 && groups.length) groups[groups.length - 1].n++
  }
  const all = items(blocks).length
  const zh = HAN.test(textOf(title))
  const named = groups.filter((g) => g.n)
  const f = fontString({ ...F.font, weight: 700 }, 11 * U)
  const each = named.length >= 2 && named.length <= 4 && named.reduce((a, g) => a + g.n, 0) === all
  const cells = each ? named : all >= 2 && all < 1000 ? [{ name: '', n: all }] : []
  const foot = cells.length ? 88 * U : 0
  const by = T.cover.small
  const h = bottom - top
  const ops = frame(X, top, W, h, F.line)
  const y = top + h - foot
  if (foot) ops.push({ k: 'rect', x: X, y, w: W, h: EDGE, color: F.line })
  const cw = W / Math.max(1, cells.length)
  cells.forEach((g, i) => {
    const x = X + i * cw
    if (i) ops.push({ k: 'rect', x, y, w: LINE, h: foot, color: F.line })
    let name = g.name
    const room = cw - 20 * U
    if (kit.measure.width(name, f) > room) {
      while (name && kit.measure.width(name + '…', f) > room) name = Array.from(name).slice(0, -1).join('')
      name += '…'
    }
    ops.push(...tally(kit, x + 11 * U, y, foot, g.n, name, zh))
  })
  const inner = W - 30 * U
  const text = sub ? kit.place(sub, T.cover.sub, X + 15 * U, 0, inner, { rich: true }) : null
  const head = posterTitle(kit, title, T.cover.title, { w: inner, h: y - top - 36 * U - (text ? text.h + 14 * U : 0), max: T.cover.title.size })
  ops.push(...head.draw(X + 15 * U, top + 14 * U, T.cover.title.color))
  if (text) ops.push(...shift(text.ops, y - text.h - 14 * U))
  if (kit.name) ops.push(...kit.place([{ text: kit.name }], by, X, bottom + 9 * U, W).ops)
  if (kit.date) ops.push(...kit.place([{ text: kit.date }], { ...by, align: 'right' }, X, bottom + 9 * U, PAGE_WIDTH - X * 2).ops)
  return ops
}
