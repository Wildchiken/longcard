import type { Theme } from '../../themes/types'
import { shift, type Box, type Kit } from './kit'

// Where a set of cards is cut. All cuts are chosen together: every way to end
// a card has a price, and the cheapest set of cuts wins. One unit is about
// what a card with nothing on it costs.

/** What a kind of page minds, and how much. */
interface Taste {
  /** a paragraph cut between two lines */
  cut: number
  /** a bubble, a cell or a slip of paper torn in two */
  tear: number
  /** paper left empty at the end of the text, against the same on any other card */
  tail: number
  /** how far the gaps of a card may open to use up what is left */
  give: number
}

function tasteOf(T: Theme): Taste {
  if (T.quoteCard) return { cut: 0.34, tear: 0.4, tail: 1, give: 0.4 }
  if (T.talk) return { cut: 0.3, tear: 0.4, tail: 1, give: 0.7 }
  if (T.form) return { cut: 0.3, tear: 0.4, tail: 0.8, give: 0.5 }
  if (T.collage) return { cut: 0.3, tear: 0.34, tail: 1, give: 0.5 }
  if (T.section?.kind === 'bands') return { cut: 0.26, tear: 0.3, tail: 1, give: 0.5 }
  if (T.section?.kind === 'rail') return { cut: 0.16, tear: 0.3, tail: 0.7, give: 0.55 }
  // a book fills its pages and lets the last one run short
  if (T.sink) return { cut: 0.05, tear: 0.3, tail: 0.3, give: 0.35 }
  return { cut: 0.18, tear: 0.3, tail: 0.7, give: 0.55 }
}

/** The space between two boxes on one card. */
function gapOf(T: Theme, prev: Box, box: Box) {
  // a band ends and begins with room of its own
  if (box.clear || box.band) return prev.mb + 2 * T.section!.pad
  // the text beside a rail starts level with what is in it
  const gap = prev.reach !== undefined && box.reach === undefined ? 0 : Math.max(prev.mb, box.mt)
  // stepping into or out of a quote: its box or its marks get some air
  return gap + (box.quote > 0 !== prev.quote > 0 ? T.quote.space ?? 0 : 0)
}

/** Puts boxes one under the other. The plan and the drawing both go by it. */
export function stackOf(T: Theme, start = 0) {
  let y = start
  let rail = 0
  let prev: Box | null = null
  return {
    /** where the next box goes, and how much space is above it */
    add(box: Box) {
      const gap = prev ? gapOf(T, prev, box) : 0
      y += gap
      // nothing new starts in the rail, or across it, beside the last thing in it
      if (prev && box.reach !== undefined) y = Math.max(y, rail + box.mt)
      if (prev && box.span) y = Math.max(y, rail + box.mt * 0.6)
      if (box.reach !== undefined) rail = y + box.reach
      const top = y
      y += box.h
      prev = box
      return { y: top, gap }
    },
    get end() {
      return Math.max(y, rail)
    },
    get empty() {
      return !prev
    },
  }
}

const heightOf = (T: Theme, boxes: Box[], start = 0) => {
  const stack = stackOf(T, start)
  for (const b of boxes) stack.add(b)
  return stack.end
}

/** Is the sheet, the bubble or the cell behind box `i` cut above it? */
export const tornAt = (boxes: Box[], i: number) => !!boxes[i]?.panel?.inside && boxes[i - 1]?.panel?.id === boxes[i].panel!.id

const startOf = (boxes: Box[], i: number) => (tornAt(boxes, i) ? -(boxes[i].panel!.lead ?? 0) : 0)

/** The smallest a picture may get, on a card with `room`. */
const leastOf = (box: Box, room: number) => Math.min(box.h, room) * (box.least ?? 0.5)

const newBlock = (prev: Box | undefined, box: Box) => !box.k || prev?.blk !== box.blk

/** The price of starting a new card between two boxes. */
function priceOfCut(prev: Box, box: Box, taste: Taste) {
  // a heading and its text, the first two lines of a paragraph: only if nothing else is left
  if (prev.keep) return 4
  if (!newBlock(prev, box)) {
    const torn = !!box.panel?.inside
    const stub = Math.min(box.k!, box.n! - box.k!) <= 2 ? (torn ? 0.16 : 0.04) : 0
    // after a full stop a cut hurts less
    return (torn ? taste.tear : taste.cut) * (prev.stop ? 0.6 : 1) + stub
  }
  let c = prev.tie ?? 0
  if (box.head) c -= box.head === 2 ? 0.1 : 0.05
  if (box.divider) c -= 0.08
  if (prev.divider) c += 0.12
  if (prev.item && box.item) c += box.item === 1 || prev.item === 1 ? 0.06 : 0.03
  if (prev.quote && box.quote) c += 0.12
  return c
}

/** One more card costs a little; empty paper costs by its square, so that sets come out even. */
function priceOfCard(empty: number, give: number, tail: number) {
  const e = Math.max(0, empty - give)
  const full = 1 - empty
  return 0.12 + 1.5 * e * e * tail + (full < 0.34 ? (0.5 * (0.34 - full)) / 0.34 : 0)
}

export interface Card {
  /** the boxes on it: from … to (not included) */
  from: number
  to: number
  /** how much of their height the pictures on it give up, from 0 to 1 of what they can */
  shrink: number
}

/** `steps`: every band has a card of its own. */
export function plan({ T }: Kit, boxes: Box[], room: number, steps: boolean): { cards: Card[]; cost: number; size: number } {
  const taste = tasteOf(T)
  const n = boxes.length
  // the cheapest way to have set everything before box i, and the card that ends there
  const best = Array.from({ length: n + 1 }, () => ({ cost: Infinity, size: 0, from: -1, card: null as Card | null }))
  best[0].cost = 0
  const ends = (j: number) => j === n || !!boxes[j].brk || (steps && !!boxes[j].band)

  for (let i = 0; i < n; i++) {
    if (best[i].cost === Infinity) continue
    const take = (to: number, cost: number, size = 0, card: Card | null = null) => {
      if (best[i].cost + cost < best[to].cost - 1e-9) best[to] = { cost: best[i].cost + cost, size: best[i].size + size, from: i, card }
    }
    if (boxes[i].brk) {
      take(i + 1, 0)
      continue
    }
    const stack = stackOf(T, startOf(boxes, i))
    /** what pictures can give up, and what gaps can take up */
    let flex = 0
    let gaps = 0
    let head = -1
    for (let j = i; j < n; j++) {
      if (j > i && ends(j)) break
      let box = boxes[j]
      const last = ends(j + 1)
      // a card break divides already: no line at the top of a card, and no card for it
      if (box.divider && stack.empty) {
        take(j + 1, 0)
        continue
      }
      if (j === i && box.again) box = { ...box, h: box.h + box.again.h }
      if (box.fit) {
        if (box.h > room) box = { ...box, h: room }
        flex += box.h - leastOf(box, room)
      }
      const fresh = !stack.empty && newBlock(boxes[j - 1], box)
      const { gap } = stack.add(box)
      if (fresh) gaps += gap
      if (box.pads) gaps += box.pads
      const used = stack.end
      if (box.head) head = used
      const over = used - room
      if (over > flex + 0.5 && j > i) break
      let c = priceOfCard(Math.max(0, -over) / room, (gaps * taste.give) / room, last ? taste.tail : 1)
      if (over > 0.5) c += over > flex + 0.5 ? 2 : 0.05 + 0.5 * (over / flex) ** 2
      if (!last) {
        const next = boxes[j + 1]
        c += priceOfCut(box, next, taste)
        // if a paragraph has to be cut, then at the foot of a full card
        if (!newBlock(box, next) && !box.keep) c += (0.6 * Math.max(0, -over)) / room
        // two lines under a heading, and the rest overleaf
        if (head >= 0 && !next.head && used - head < room * 0.15) c += 0.12
      }
      take(j + 1, c, used / room, { from: i, to: j + 1, shrink: over > 0.5 && flex ? Math.min(1, over / flex) : 0 })
    }
  }
  const cards: Card[] = []
  for (let j = n; j > 0; j = best[j].from) if (best[j].card) cards.unshift(best[j].card!)
  return { cards, cost: best[n].cost, size: best[n].size }
}

const sized = (box: Box, { h, ops }: Pick<Box, 'h' | 'ops'>): Box => ({ ...box, h, ops })

/** The boxes of a card as they will be drawn: pictures give way when it is too
 *  full; what is left over goes to the number of a step, and to the gaps. */
export function settle({ T }: Kit, boxes: Box[], card: Card, room: number): Box[] {
  const set = boxes.slice(card.from, card.to)
  while (set[0]?.divider) set.shift()
  while (set[set.length - 1]?.divider) set.pop()
  const last = set.length - 1
  if (last < 0) return set
  if (set[last].closes && boxes[card.to]?.again) set[last] = { ...set[last], ops: [...set[last].ops, ...set[last].closes] }
  const { again } = set[0]
  if (again) set[0] = sized(set[0], { h: again.h + set[0].h, ops: [...again.ops, ...shift(set[0].ops, again.h)] })
  set.forEach((b, i) => {
    if (!b.fit || (!card.shrink && b.h <= room)) return
    const h = Math.min(b.h, room)
    set[i] = sized(b, b.fit(h - card.shrink * (h - leastOf(b, room))))
  })

  const spare = () => room - heightOf(T, set, startOf(boxes, card.from))
  const step = set.findIndex((b) => b.grow)
  if (step >= 0 && !card.shrink) set[step] = sized(set[step], set[step].grow!(set[step].h + Math.max(0, spare()), set.some((b) => b.fit)))

  // nearly full: the gaps open until the text ends at the foot; otherwise only a little
  const left = spare()
  if (left <= 2) return set
  const gaps = set.map((b, i) => (i && newBlock(set[i - 1], b) && !b.band && !b.clear && set[i - 1].reach === undefined ? Math.max(set[i - 1].mb, b.mt) : 0))
  const all = gaps.reduce((a, g) => a + g, 0) + set.reduce((a, b) => a + (b.pads ?? 0), 0)
  if (!all) return set
  const { give } = tasteOf(T)
  const k = left <= all * give ? left / all : give * 0.4
  return set.map((b, i) => {
    const out = gaps[i] ? { ...b, mt: gaps[i] * (1 + k) } : { ...b }
    // a cell opens as much below its words as above them
    if (b.pads) {
      out.h += (b.pads / 2) * k
      out.ops = shift(b.ops, (b.pads / 2) * k)
    }
    const first = set[i - b.k!]
    if (b.k === b.n! - 1 && first?.blk === b.blk && first.pads) out.h += (first.pads / 2) * k
    return out
  })
}
