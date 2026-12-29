import { rng } from '../../themes/kit'
import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { splitRuns } from '../structure'
import type { Block, Op, Run } from '../types'
import { posterTitle } from './bigtitle'
import { HAN, U, baselineIn, fitLabel, isSection, scaled, shift, stripSectionNumber, tallCard, textOf, type Box, type Kit } from './kit'

// A checklist, set like a printed form: one frame, a line under every item, a
// box to tick in front of it, and the groups as solid bars.

type Item = Extract<Block, { type: 'listItem' }>

export const CELL = 12 * U
const PAD = 11 * U
const COUNT = 78 * U
const EDGE = 2 * U
const LINE = 1 * U
/** the box in front of an item; its words stand one CELL further on */
const TICK = 27 * U
export const itemAt = (s: number) => TICK * s + CELL

const frame = (x: number, y: number, w: number, h: number, color: string): Op[] => [
  { k: 'rect', x, y, w, h: EDGE, color },
  { k: 'rect', x, y: y + h - EDGE, w, h: EDGE, color },
  { k: 'rect', x, y, w: EDGE, h, color },
  { k: 'rect', x: x + w - EDGE, y, w: EDGE, h, color },
]

/** Marked words are underlined with the pen that made the ticks. */
function penned(kit: Kit, o: Op): Op {
  const { mark, form } = kit.T
  if (o.k !== 'rect' || mark.kind !== 'under' || o.color !== mark.color) return o
  const { x, w } = o
  const em = o.h / 0.16
  return {
    k: 'fn', x, y: o.y + em * 0.09, h: em * 0.2,
    fn: (ctx) => {
      const r = rng(Math.round(x * 7 + w * 13))
      const n = Math.max(3, Math.round(w / (em * 2.4)))
      ctx.strokeStyle = form!.tick
      ctx.lineCap = ctx.lineJoin = 'round'
      ctx.lineWidth = em * 0.085
      ctx.beginPath()
      let px = em * -0.08
      let py = (r() - 0.5) * em * 0.08
      ctx.moveTo(px, py)
      for (let i = 1; i <= n; i++) {
        const qx = (w * i) / n + (i === n ? em * r() * 0.16 : 0)
        const qy = (r() - 0.5) * em * 0.11
        ctx.quadraticCurveTo((px + qx) / 2, (py + qy) / 2 + (r() - 0.5) * em * 0.12, qx, qy)
        px = qx
        py = qy
      }
      ctx.stroke()
    },
  }
}

/** One stroke of a felt pen, larger than its box: it presses at the turn and lifts
 *  off at the end. No two are the same. */
function tick(ctx: CanvasRenderingContext2D, size: number, color: string, seed: number) {
  const k = size / 28
  const r = rng(seed)
  const off = (n: number) => (r() - 0.5) * 2 * n
  ctx.fillStyle = color
  ctx.translate(size / 2, size / 2)
  ctx.rotate(off(0.13))
  ctx.scale(1 + off(0.13), 1 + off(0.13))
  ctx.translate(-size / 2 + off(1.6 * k), -size / 2 + off(1.6 * k))
  type P = [number, number]
  const from: P = [5 + off(1.5), 11 + off(1.5)]
  const turn: P = [13 + off(1.2), 22 + off(1)]
  const end: P = [36 + off(5), -7 + off(4)]
  const press = 1 + off(0.12)
  const curve = (a: P, c: P, b: P, u: number): P => {
    const v = 1 - u
    return [v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]]
  }
  for (let t = 0; t <= 1; t += 0.006) {
    const down = t < 0.3
    const u = down ? t / 0.3 : (t - 0.3) / 0.7
    const [x, y] = down ? curve(from, [turn[0] - 3.5, turn[1] - 7], turn, u) : curve(turn, [turn[0] + 5, turn[1] - 14], end, u)
    const wide = (down ? 1.7 + u : 2.7 - 1.5 * u ** 1.3) * press * k
    ctx.beginPath()
    ctx.ellipse(x * k, y * k, wide, wide * 0.86, -0.6, 0, Math.PI * 2)
    ctx.fill()
  }
}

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
        ops: shift(b.ops.map((o) => penned(kit, o)), top),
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

/** Words of somebody else: beside a bar that stands where an item has its box.
 *  `goesOn`: the cell above is part of the same quote. */
export function formQuote(kit: Kit, boxes: Box[], goesOn: boolean): Box[] {
  const { X, s } = kit
  const pad = PAD * s
  const bar = { k: 'rect' as const, x: X + CELL + TICK * s - 3 * U, w: 3 * U, color: kit.T.form!.line }
  const set = cell(kit, boxes.map((b) => ({ ...b, ops: [{ ...bar, y: 0, h: b.h }, ...b.ops] })), pad, !goesOn)
  if (goesOn && set[0]) set[0].topRule = [{ ...bar, y: -pad, h: pad * 2 }]
  return set.map((b) => ({ ...b, pads: undefined }))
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
    // the last cell closed the form: opened again, a hair more than its line is wide
    { k: 'rect', x: X + EDGE, y: y - 1, w: W - EDGE * 2, h: EDGE + 2, color: F.paper },
    ...Array.from({ length: rows }, (_, i): Op => ({ k: 'rect', x: X, y: from + (i * left) / rows, w: W, h: LINE, color })).slice(torn ? 1 : 0),
  ]
}

const items = (blocks: Block[]) => blocks.filter((b): b is Item => b.type === 'listItem' && b.depth === 0 && b.quote === 0)

/** How many items: worth saying where the list is what the text is. */
function countOf(blocks: Block[]) {
  const n = items(blocks).length
  const rest = blocks.filter((b) => b.type !== 'heading' && b.type !== 'listItem' && b.type !== 'hr' && b.type !== 'pagebreak').length
  return n >= 2 && n < 1000 && n >= rest ? n : 0
}

/** Title on the left, how many items on the right. */
export function formHead(kit: Kit, runs: Run[], blocks: Block[]): Box[] {
  const { T, s, X, W } = kit
  const F = T.form!
  const n = countOf(blocks)
  const h1 = scaled(T.headings[1], s)
  const w = W - CELL * 2 - (n ? COUNT : 0)
  const head = kit.place(runs, h1, X + CELL, 0, w, { balance: true })
  const h = Math.max(head.h + 30 * U, n ? 92 * U : 0)
  const ops: Op[] = [...shift(head.ops, (h - EDGE - head.h) / 2), { k: 'rect', x: X, y: h - EDGE, w: W, h: EDGE, color: F.line }]
  if (n) ops.push({ k: 'rect', x: X + W - COUNT, y: 0, w: LINE, h, color: F.line }, ...tally(kit, X + W - COUNT + 10 * U, 0, h, n, '', HAN.test(textOf(runs))))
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
  // a little higher than its place: no pale line where two pixels share its edge
  return cell(kit, [{ h, mt: 0, mb: 0, keep: true, quote: 0, ops: [{ k: 'rect', x: X, y: -LINE / 2, w: W, h: h + LINE, color: F.line }, ...shift(p.ops, 4 * U)] }], 0, false)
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
  const main: TextStyle = { ...body, size: body.size * (sub ? 0.94 : long ? 1 : 1.06), lineHeight: 1.5, justify: false }
  const minor: TextStyle = { ...body, size: body.size * 0.84, lineHeight: 1.55, justify: false }
  const size = sub ? 19 * U * s : TICK * s
  const x0 = X + CELL + (sub ? itemAt(s) * Math.min(b.depth, 2) : 0)
  const x = x0 + size + CELL
  const w = X + W - CELL - x
  const st = kit.styler(main, { rich: true, color: main.color })
  const strong = long || sub ? st : { font: (r: Run) => st.font({ ...r, bold: true }), color: what.some((r) => r.link || r.mark || r.code) ? st.color : () => main.color }
  // two lines of one length look set; more of them look like a mistake
  const even = (runs: Run[], font: (r: Run) => string) => runs.reduce((a, r) => a + measure.width(r.text, font(r)), 0) < w * 1.9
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
      if (done) tick(ctx, size, F.tick, Array.from(textOf(b.runs)).reduce((a, c) => a * 3 + c.codePointAt(0)!, b.index * 97) >>> 0)
    } })
  const light = kit.styler(minor, { rich: true })
  const set = [
    ...kit.textBoxes(what, main, { x, w, st: strong, mt: 0, mb: 0, quote: 0, balance: even(what, strong.font), firstExtra: () => mark }),
    ...(note.length ? kit.textBoxes(note, minor, { x, w, st: light, mt: 0, mb: 0, quote: 0, balance: even(note, light.font) }) : []),
  ]
  // one item, one cell: cut only when it is very long
  if (set.length <= 8) set.forEach((box, i) => (box.keep = i < set.length - 1))
  // When a list almost fits, take a little more from cell padding than
  // from the labels, keeping the checkboxes and their text legible.
  const padding = tallCard(kit) && s < 1 ? Math.max(0.68, 3 * s - 2) : s
  return cell(kit, set, (sub ? 7 * U : PAD) * padding, !sub)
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
  const all = countOf(blocks)
  const zh = HAN.test(textOf(title))
  const named = groups.filter((g) => g.n)
  const f = fontString({ ...F.font, weight: 700 }, 11 * U)
  const each = all > 0 && named.length >= 2 && named.length <= 4 && named.reduce((a, g) => a + g.n, 0) === all
  const cells = each ? named : all ? [{ name: '', n: all }] : []
  // who and when are fields of the form: beside a single count, or in a row of their own
  const { name: author, date } = kit
  const fields = [author, date].filter(Boolean)
  const beside = cells.length === 1 ? fields : []
  const row = fields.length && !beside.length ? 40 * U : 0
  const foot = cells.length ? 88 * U : 0
  const h = bottom - top
  const ops = frame(X, top, W, h, F.line)
  const y = top + h - row - foot
  if (foot) ops.push({ k: 'rect', x: X, y, w: W, h: EDGE, color: F.line })
  if (row) ops.push({ k: 'rect', x: X, y: y + foot, w: W, h: foot ? LINE : EDGE, color: F.line })
  const cw = W / Math.max(1, cells.length + beside.length)
  const field = (text: string, x: number, w: number, base: number, right = false) => {
    const style: TextStyle = { font: { ...F.font, weight: 700 }, size: 14 * U, lineHeight: 1.4, color: F.line }
    const wide = kit.measure.width(text, fontString(style.font, style.size))
    const size = style.size * Math.max(0.6, Math.min(1, (w * 0.99) / wide))
    const label = fitLabel(kit, text, fontString(style.font, size), w)
    return kit.place([{ text: label }], { ...style, size, align: right ? 'right' : 'left' }, x, base, w).ops
  }
  beside.forEach((text, i) => {
    const x = X + (i + 1) * cw
    ops.push({ k: 'rect', x, y, w: LINE, h: foot, color: F.line }, ...field(text, x + 11 * U, cw - 20 * U, y + foot - 31 * U))
  })
  if (row)
    fields.forEach((text, i) => {
      const x = X + (i * W) / fields.length
      if (i) ops.push({ k: 'rect', x, y: y + foot, w: LINE, h: row, color: F.line })
      ops.push(...field(text, x + 15 * U, W / fields.length - 30 * U, y + foot + 11 * U, !!date && i === fields.length - 1))
    })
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
  const head = posterTitle(kit, title, T.cover.title, { w: inner, h: Math.min(y - top - 36 * U - (text ? text.h + 14 * U : 0), kit.pageH * 0.56), max: T.cover.title.size })
  const loose = tallCard(kit) && !cells.length ? Math.max(0, y - top - 52 * U - head.h - (text?.h ?? 0)) : 0
  ops.push(...head.draw(X + 15 * U, top + 14 * U + loose * 0.38, T.cover.title.color))
  if (text) ops.push(...shift(text.ops, y - text.h - 14 * U - loose * 0.57))
  return ops
}
