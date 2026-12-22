import { PAGE_WIDTH, type Op, type Page } from '../types'
import { U, shift, type Box, type Kit } from './kit'

interface Sheet {
  /** colour behind everything, then sheets and bubbles, then rules and boxes, then the text */
  ground: Op[]
  floor: Op[]
  under: Op[]
  ops: Op[]
  bottom: number
  marks: { at: string; pos: number }[]
  manual?: string
}

const sheet = (bottom: number): Sheet => ({ ground: [], floor: [], under: [], ops: [], bottom, marks: [] })

/** A stack of boxes → one long page, or as many cards as it takes. */
export function paginate(kit: Kit, boxes: Box[], hasCover: boolean, trim = 0): { pages: Page[]; fill: number; loose: boolean } {
  const { T, cards, pad, X, W, pageH } = kit
  const top = pad.top
  const limit = cards ? pageH - pad.bottom - trim : Infinity
  const bandPad = T.section?.kind === 'bands' ? T.section.pad : 0
  const bands = boxes.filter((b) => b.band).length
  // a manual gives every step a card of its own, unless there are too many
  const stepPerCard = cards && bands >= 2 && bands <= 9

  const pages: Sheet[] = []
  let cur = sheet(top)
  let y = top
  let prevMb = 0
  let prevQuote = 0
  let empty = true
  let railEnd = 0
  let spans: { start: number; end: number; x: number; w: number }[] = []
  let band = 0
  let bandFrom = 0
  let bleed = 0
  let panel: { of: NonNullable<Box['panel']>; from: number; to: number; cut: number } | null = null
  /** the rule that closes a table where its card ends */
  let closes: Op[] | null = null

  const closePanel = (cut: number, torn: boolean) => {
    if (!panel) return
    const { of, from, to, cut: above } = panel
    const start = from - above
    const h = to + cut - start
    cur.floor.push({ k: 'fn', x: of.x, y: start, h, fn: (ctx) => of.paint(ctx, h, above > 0, torn) })
    panel = null
  }
  const closeQuotes = (from: number) => {
    for (let d = spans.length; d > from; d--) {
      const q = spans[d - 1]
      const x = q.x + (d - 1) * T.quote.indent
      const w = q.w - (d - 1) * T.quote.indent
      const h = q.end - q.start
      cur.under.push({ k: 'fn', x, y: q.start, h, fn: (ctx) => T.quote.paint(ctx, 0, 0, w, h) })
    }
    spans = spans.slice(0, from)
  }
  /** how far along: one mark per step, or per card */
  const progress = (done: number, of: number): Op[] => {
    const gap = 4 * U
    const w = (W - gap * (of - 1)) / of
    return Array.from({ length: of }, (_, i) => ({ k: 'rect', x: X + i * (w + gap), y: 20 * U, w, h: 3 * U, color: i < done ? T.section!.number.color : T.section!.line }))
  }
  const closeBand = (to: number) => {
    if (band && band % 2) cur.ground.push({ k: 'rect', x: 0, y: bandFrom, w: PAGE_WIDTH, h: to - bandFrom, color: T.section!.tint! })
    if (band && stepPerCard) cur.under.push(...progress(band, bands))
  }
  const newPage = (next?: Box) => {
    closeQuotes(0)
    if (closes && next?.again) cur.ops.push(...closes)
    const torn = !!panel && !!next?.panel?.inside && next.panel.id === panel.of.id
    bleed = torn ? next!.panel!.bleed : 0
    closePanel(bleed, torn)
    y = Math.max(y, railEnd)
    if (cards) closeBand(pageH)
    bandFrom = 0
    railEnd = 0
    cur.bottom = y
    pages.push(cur)
    cur = sheet(top)
    y = top
    prevMb = 0
    empty = true
  }

  boxes.forEach((given, i) => {
    let box = given
    const prev = boxes[i - 1]
    if (box.brk) {
      if (cards && !empty) newPage()
      if (cards) cur.manual = box.at
      return
    }
    if (box.band && stepPerCard && !empty) newPage()
    // the text beside a rail starts level with what is in it
    let gap = empty || (prev?.reach !== undefined && box.reach === undefined) ? 0 : Math.max(prevMb, box.mt)
    // stepping into or out of a quote: give its box or marks some air
    if (!empty && box.quote > 0 !== prevQuote > 0) gap += T.quote.space ?? 0
    prevQuote = box.quote
    if (cards) {
      // keep chains (headings, first lines) together with what follows
      if (!empty && !prev?.keep) {
        let need = gap + box.h
        let j = i
        let mb = box.mb
        while (boxes[j].keep && j + 1 < boxes.length && !boxes[j + 1].brk && !(boxes[j + 1].band && stepPerCard)) {
          j++
          need += Math.max(mb, boxes[j].mt) + boxes[j].h
          mb = boxes[j].mb
        }
        need = Math.max(need, gap + (box.reach ?? 0))
        if (y + need > limit && need <= limit - top) {
          newPage(box)
          gap = 0
        }
      }
      if (!empty && y + gap + box.h > limit) {
        newPage(box)
        gap = 0
      }
      if (box.h > limit - top && box.fit) box = box.fit(limit - top)
    }
    if (box.divider && cards && empty) return
    if (empty && box.again) box = { ...box, h: box.h + box.again.h, ops: [...box.again.ops, ...shift(box.ops, box.again.h)] }
    if (box.clear || box.band) {
      const edge = empty ? 0 : y + prevMb + bandPad
      if (!empty) closeBand(edge)
      if (!empty) gap = edge - y + bandPad
      band = box.band ?? 0
      bandFrom = edge
    }
    y += gap
    // the rest of a sheet: its margin is there already, the gap goes
    const lead = empty && bleed ? (box.panel?.lead ?? 0) : 0
    y -= lead
    // nothing new starts in the rail beside the last thing in it
    if (box.reach !== undefined) {
      if (!empty) y = Math.max(y, railEnd + box.mt)
      railEnd = y + box.reach
    }
    if (box.topRule && !empty) cur.under.push(...shift(box.topRule, y))
    if (box.quote < spans.length) closeQuotes(box.quote)
    for (let d = 0; d < box.quote; d++) {
      if (spans[d]) spans[d].end = y + box.h
      else spans[d] = { start: y, end: y + box.h, x: box.cx ?? X, w: box.cw ?? W }
    }
    // a card can start here, but not between a heading and its text
    if (cards && given.at && !empty && !prev?.keep) cur.marks.push({ at: given.at, pos: y - gap / 2 })
    if (panel && panel.of.id !== box.panel?.id) closePanel(0, false)
    if (box.panel) {
      if (panel) panel.to = y + box.h
      else panel = { of: box.panel, from: y + lead, to: y + box.h, cut: bleed }
      bleed = 0
    }
    cur.ops.push(...shift(box.ops, y))
    y += box.h
    closes = box.closes ? shift(box.closes, y - given.h) : null
    prevMb = box.clear ? 0 : box.mb
    empty = false
  })

  closeQuotes(0)
  closePanel(0, false)
  y = Math.max(y, railEnd)
  cur.bottom = y
  let height = cards ? pageH : Math.max(Math.ceil(y + pad.bottom), 600)
  closeBand(height)
  // a cover that already holds every word needs no blank card after it
  if (!empty || (!pages.length && !hasCover)) pages.push(cur)

  const lower = (p: Sheet, dy: number) => {
    p.ops = shift(p.ops, dy)
    p.ground = shift(p.ground, dy)
    p.floor = shift(p.floor, dy)
    p.under = shift(p.under, dy)
    p.marks = p.marks.map((m) => ({ ...m, pos: m.pos + dy }))
    p.bottom += dy
  }
  if (!cards && T.minAspect && height < PAGE_WIDTH * T.minAspect) {
    const full = Math.round(PAGE_WIDTH * T.minAspect)
    lower(cur, (full - height) / 2)
    height = full
  }
  // how full the last card is, before anything is moved to the middle
  const fill = pages.length ? (pages[pages.length - 1].bottom - top) / (limit - top) : 1
  // a quote sits in the middle of its card
  if (cards && T.quoteCard) for (const p of pages) lower(p, Math.max(0, (limit - p.bottom) / 2))

  // a board is hung in the middle too, a little high
  if (cards && T.collage) for (const p of pages) lower(p, Math.max(0, (limit - p.bottom) * 0.42))

  const manual = cards && T.section?.kind === 'bands'
  if (manual && !stepPerCard && pages.length > 1 && pages.length <= 24) pages.forEach((p, i) => p.under.push(...progress(i + 1, pages.length)))
  // every card on the grid hangs from a heavy rule
  if (cards && T.section?.kind === 'rail') for (const p of pages) p.under.push({ k: 'rect', x: X, y: top - 16 * U, w: W, h: T.section.rule, color: T.section.line })

  const last = pages[pages.length - 1]
  return {
    fill,
    // the last card may be drawn in by setting the text a touch smaller
    loose: cards && pages.length > 1 && !last.manual && !stepPerCard,
    pages: pages.map((p, i) => ({
      index: i,
      total: pages.length,
      width: PAGE_WIDTH,
      height,
      ops: [...p.ground, ...p.floor, ...p.under, ...p.ops],
      contentTop: top,
      contentBottom: cards ? limit + trim : p.bottom,
      cover: false,
      marks: p.marks,
      manual: p.manual,
      num: i + 1,
      bare: manual && pages.length <= 24,
      numTotal: pages.length,
    })),
  }
}
