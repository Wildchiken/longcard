import { PAGE_WIDTH, type Op, type Page } from '../types'
import { formFoot } from './form'
import { U, shift, tallCard, type Box, type Kit } from './kit'
import { bookPlan, plan, settle, stackOf, tornAt } from './plan'

interface Placed {
  box: Box
  y: number
}

interface Sheet {
  set: Placed[]
  /** bands of colour, then sheets and bubbles, then rules and quote marks, then the words */
  ground: Op[]
  floor: Op[]
  under: Op[]
  ops: Op[]
  bottom: number
  /** its last bubble or cell goes on overleaf */
  torn: boolean
  marks: { at: string; pos: number }[]
  starts: Page['starts']
  manual?: string
}

/** Neighbours that share a key, as runs. */
function runsOf(list: Placed[], key: (b: Box) => number | undefined) {
  const out: Placed[][] = []
  let before: number | undefined
  for (const p of list) {
    const k = key(p.box)
    if (k !== undefined && k === before) out[out.length - 1].push(p)
    else if (k !== undefined) out.push([p])
    before = k
  }
  return out
}

export interface Paged {
  pages: Page[]
  /** how full every card is, from 0 to 1 */
  fills: number[]
  /** A list item or the last few words of a sentence are on the next card. */
  stranded: boolean
  /** the price of the cuts, and the height of everything, in cards */
  cost: number
  size: number
}

/** A stack of boxes → one long page, or as many cards as it takes. */
export function paginate(kit: Kit, boxes: Box[], hasCover: boolean, balance = false): Paged {
  const { T, cards, pad, X, W, pageH } = kit
  const top = pad.top
  const foot = cards ? pageH - pad.bottom : Infinity
  const room = foot - top
  const bands = boxes.filter((b) => b.band).length
  /** a review that is only a title yet */
  const bareTitle = !!T.review && boxes.length === 1 && !boxes[0].ops.some((o) => o.k === 'image')
  // a manual gives every step a card of its own, unless there are too many
  const steps = cards && bands >= 2 && bands <= 9
  const balanced = balance ? bookPlan(kit, boxes, room, 8 - Number(hasCover)) : null
  const cut = balanced ?? (cards ? plan(kit, boxes, room, steps) : { cards: [{ from: 0, to: boxes.length, shrink: 0 }], cost: 0, size: 0 })
  // a cover that already holds every word needs no blank card after it
  if (!cut.cards.length && !hasCover) cut.cards.push({ from: 0, to: 0, shrink: 0 })

  const sheets = cut.cards.map((card): Sheet => {
    const above = tornAt(boxes, card.from)
    const torn = tornAt(boxes, card.to)
    const p: Sheet = { set: [], ground: [], floor: [], under: [], ops: [], bottom: top, torn, marks: [], starts: [] }
    const before = boxes[card.from - 1]
    if (before?.brk) p.manual = before.at
    const stack = stackOf(T, above ? -(boxes[card.from].panel!.lead ?? 0) : 0)
    const set = cards ? settle(kit, boxes, card, room) : boxes.filter((b) => !b.brk)
    // who and when of a letter go down towards the foot of the sheet
    const low = set.findIndex((b) => b.foot)
    let drop = 0
    let lift = 0
    if (low >= 0) {
      const dry = stackOf(T)
      for (const b of set) dry.add(b)
      const end = cards ? room : PAGE_WIDTH * (T.minAspect ?? 0) - pad.bottom - top
      drop = Math.max(0, end - dry.end)
      // an invitation hangs a little above the middle, and who asks stands at its foot
      if (T.invite) lift = drop * 0.4
      else if (!T.modern) drop = Math.min(170 * U, drop)
    } else if (T.invite && set.length) {
      const dry = stackOf(T)
      for (const b of set) dry.add(b)
      if (!torn && cut.cards.length === 1) lift = Math.max(0, (cards ? room : PAGE_WIDTH * (T.minAspect ?? 0) - pad.bottom - top) - dry.end) * 0.44
    }
    set.forEach((box, i) => {
      const at = stack.add(box)
      const y = top + at.y + (low >= 0 && i >= low ? drop : lift)
      if (box.at) p.starts.push({ at: box.at, y })
      // a card can start here, but not between a heading and its text
      if (cards && box.at && i && !set[i - 1].keep) p.marks.push({ at: box.at, pos: y - at.gap / 2 })
      if (box.topRule && i) p.under.push(...shift(box.topRule, y))
      p.ops.push(...shift(box.ops, y))
      p.set.push({ box, y })
    })
    if (set.length) p.bottom = top + stack.end
    const heightOf = (run: Placed[], y: number) => run[run.length - 1].y + run[run.length - 1].box.h - y

    // the sheet behind boxes that share one; it reaches past the words where it is cut
    for (const run of runsOf(p.set, (b) => b.panel?.id)) {
      const of = run[0].box.panel!
      const cutAbove = above && run[0] === p.set[0]
      const cutBelow = torn && run[run.length - 1] === p.set[p.set.length - 1]
      const y = run[0].y + (cutAbove ? (of.lead ?? 0) - of.bleed : 0)
      const h = heightOf(run, y) + (cutBelow ? of.bleed : 0)
      p.floor.push({ k: 'fn', x: of.x, y, h, fn: (ctx) => of.paint(ctx, h, cutAbove, cutBelow) })
    }
    for (let d = 0; set.some((b) => b.quote > d); d++)
      for (const run of runsOf(p.set, (b) => (b.quote > d ? d : undefined))) {
        const { box, y } = run[0]
        const x = (box.cx ?? X) + d * T.quote.indent
        const w = (box.cw ?? W) - d * T.quote.indent
        const h = heightOf(run, y)
        p.under.push({ k: 'fn', x, y, h, fn: (ctx) => T.quote.paint(ctx, 0, 0, w, h) })
      }
    return p
  })
  const fills = sheets.map((p) => (p.bottom - top) / room)

  let height = cards ? pageH : Math.max(Math.ceil((sheets[0]?.bottom ?? 0) + pad.bottom), 600)
  const lower = (p: Sheet, dy: number) => {
    for (const k of ['ground', 'floor', 'under', 'ops'] as const) p[k] = shift(p[k], dy)
    p.marks = p.marks.map((m) => ({ ...m, pos: m.pos + dy }))
    p.starts = p.starts.map((m) => ({ ...m, y: m.y + dy }))
    for (const placed of p.set) placed.y += dy
    p.bottom += dy
  }
  if (!cards && T.minAspect && height < PAGE_WIDTH * T.minAspect) {
    const full = Math.round(PAGE_WIDTH * T.minAspect)
    // a band of colour stays at the top, and a page of a book begins there
    const share = T.note || T.letter || T.diary || T.year || T.invite || T.recipe || T.entry || T.trip || T.modern ? 0 : T.review ? (bareTitle ? 0.34 : 0) : T.faded ? 0.3 : 0.5
    if (share) for (const p of sheets) lower(p, (full - height) * share)
    height = full
  }
  // a quote sits in the middle of its card, a board hangs a little higher, and so does a talk of a few words
  const drop = !cards ? 0 : balanced ? 0.38 : T.quoteCard ? 0.5 : T.collage ? 0.42 : T.talk && sheets.length === 1 ? 0.4 : bareTitle ? 0.34 : 0
  if (drop) for (const p of sheets) lower(p, Math.max(0, (foot - p.bottom) * drop))
  // In tall cards set an isolated short passage slightly above the middle.
  // Fade out this offset as the text grows. Never displace a photograph,
  // a fixed footer, or the opening of a longer article.
  if (!drop && tallCard(kit)) {
    const single = !hasCover && sheets.length === 1 && (T.faded || T.entry || T.year || T.review || T.trip || T.modern?.kind === 'essay' || T.modern?.kind === 'caption')
    for (const p of sheets) {
      if (!single && !(steps && p.set[0]?.box.band)) continue
      if (p.ops.some((op) => op.k === 'image') || p.set.some(({ box }) => box.foot || box.base || box.full)) continue
      const spare = Math.max(0, foot - p.bottom)
      const weight = Math.min(1, Math.max(0, (spare / room - 0.2) / 0.35))
      if (weight) lower(p, spare * 0.38 * weight)
    }
  }
  for (const p of sheets)
    for (const { box } of p.set) if (box.base) p.ops.push(...shift(box.base.ops, Math.min(height, Math.max(box.base.least, PAGE_WIDTH * 1.7))))
  // a printed form goes on to its foot
  if (cards && T.form) for (const p of sheets) p.under.push(...formFoot(kit, p.bottom, foot, p.torn))

  // bands of colour, from edge to edge and down to the foot
  let band = 0
  let step = 0
  if (bands)
    for (const p of sheets) {
      let y = 0
      const fill = (to: number) => {
        if (band % 2) p.ground.push({ k: 'rect', x: 0, y, w: PAGE_WIDTH, h: to - y, color: T.section!.tint! })
        y = to
      }
      p.set.forEach(({ box, y }, i) => {
        if (!box.band && !box.clear) return
        if (i) fill(y - T.section!.pad)
        // where two stretches of plain paper meet, a line parts them
        if (i && box.clear && band % 2 === 0) p.under.push({ k: 'rect', x: X, y: y - T.section!.pad, w: W, h: 1 * U, color: T.section!.line })
        band = box.band ?? 0
        step = box.band ?? step
      })
      fill(height)
      if (steps && step) p.under.push(...progress(kit, step, bands))
    }
  const bare = cards && T.section?.kind === 'bands' && sheets.length <= 24
  if (bare && !steps && sheets.length > 1) sheets.forEach((p, i) => p.under.push(...progress(kit, i + 1, sheets.length)))
  // every card on the grid hangs from a heavy rule
  if (cards && T.section?.kind === 'rail') for (const p of sheets) p.under.push({ k: 'rect', x: X, y: top - 16 * U, w: W, h: T.section.rule, color: T.section.line })

  return {
    fills,
    stranded: cut.cards.some((c) => c.stranded),
    cost: cut.cost,
    size: cut.size,
    pages: sheets.map((p, i) => ({
      index: i,
      total: sheets.length,
      width: PAGE_WIDTH,
      height,
      ops: [...p.ground, ...p.floor, ...p.under, ...p.ops],
      contentTop: top,
      contentBottom: cards ? foot : p.bottom,
      cover: false,
      marks: p.marks,
      starts: p.starts,
      manual: p.manual,
      num: i + 1,
      bare: bare || p.set.some(({ box }) => box.bare),
      numTotal: sheets.length,
    })),
  }
}

/** How far along: one mark per step, or per card. */
function progress({ T, X, W }: Kit, done: number, of: number): Op[] {
  const gap = 4 * U
  const w = (W - gap * (of - 1)) / of
  return Array.from({ length: of }, (_, i) => ({ k: 'rect', x: X + i * (w + gap), y: 20 * U, w, h: 3 * U, color: i < done ? T.section!.number.color : T.section!.line }))
}
