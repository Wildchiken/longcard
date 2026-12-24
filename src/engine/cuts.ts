import type { Op, Page } from './types'

// Where a page is cut when one file cannot hold it: between two lines at the
// least, better between two paragraphs, and never through a picture, a bubble
// or a sheet of paper as long as there is another way.

interface Span {
  from: number
  to: number
  /** words, and all of them bold, or part of one: a heading */
  bold?: boolean
}

/** The room that words take, with accents above and tails below. */
function inkOf(op: Op): Span | null {
  if (op.k === 'text') {
    const size = Number(/([\d.]+)px/.exec(op.font)![1])
    return { from: op.y - size, to: op.y + size * 0.3, bold: op.head || /\b[6-9]00 /.test(op.font) }
  }
  if (op.k === 'glyph') {
    // a word lying on its side runs down the column
    const half = (op.size / 2) * (op.as === 'side' ? Math.max(1, op.text.length * 0.7) : 1)
    return { from: op.y - half, to: op.y + half }
  }
  return null
}

/** From top to bottom, those that overlap made one. */
function joined(spans: Span[]): Span[] {
  const out: Span[] = []
  for (const s of [...spans].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1]
    if (last && s.from <= last.to) {
      last.to = Math.max(last.to, s.to)
      if (s.bold !== undefined) last.bold = s.bold && last.bold !== false
    } else out.push({ ...s })
  }
  return out
}

interface Place {
  y: number
  cost: number
}

/** The places for a cut, and how bad each of them is. */
function placesIn(page: Page, most: number): Place[] {
  const lines = joined(page.ops.flatMap((op) => inkOf(op) ?? []))
  const solid = [...lines]
  /** drawn behind words: paper, bubbles, frames */
  const sheets: Span[] = []
  /** where one colour of the ground meets the next */
  const edges: number[] = []
  for (const op of page.ops) {
    if (op.k === 'text' || op.k === 'glyph') continue
    const at = { from: op.y, to: op.y + op.h }
    if (op.k === 'rect' && op.x <= 0 && op.w >= page.width) edges.push(at.from, at.to)
    else if (op.k !== 'image' && lines.some((l) => l.from >= at.from && l.to <= at.to)) sheets.push(at)
    // the marks of a list are drawn around their y
    else solid.push(op.k === 'fn' && op.h < 100 ? { ...at, from: at.from - op.h / 2 } : at)
  }
  const through = (y: number) => sheets.filter((s) => s.from < y && y < s.to).length
  const sides = sheets.flatMap((s) => [s.from, s.to])
  const places: Place[] = []
  let heading = false
  joined(solid).forEach((below, i, all) => {
    if (!i) return
    const above = all[i - 1]
    const a = above.to
    const b = below.from
    const inside = (y: number) => y > a && y < b
    // a heading does not stay behind without its text, even with a line drawn under it
    if (above.bold !== undefined || above.to - above.from > 60) heading = !!above.bold
    // wide gaps are the ones between paragraphs, and above a heading
    const add = (y: number, gap: number) => places.push({ y, cost: through(y) + (heading ? 0.5 : 0) + 0.15 * Math.max(0, 1 - gap / 90) ** 2 })
    const bands = edges.filter(inside)
    for (const y of bands) add(y, b - a)
    if (bands.length) return
    // Beside the paper, not on it. Nearer to what is above: tape and labels
    // stick out at the top of their sheets.
    const steps = [a, ...sides.filter(inside), b].sort((x, y) => x - y)
    for (let k = 1; k < steps.length; k++) if (steps[k] > steps[k - 1]) add(steps[k - 1] + (steps[k] - steps[k - 1]) / 3, steps[k] - steps[k - 1])
  })
  // a picture can be taller than a whole part: then it is cut after all
  for (let y = most / 8; y < page.height; y += most / 8) places.push({ y, cost: 10 })
  // The best one of every few lines will do: to weigh all the lines of a very
  // long text against each other would take a second.
  const best = new Map<number, Place>()
  for (const p of places) {
    const near = Math.floor((p.y / most) * 60)
    const there = best.get(near)
    if (!there || p.cost < there.cost) best.set(near, p)
  }
  return [...best.values()].sort((a, b) => a.y - b.y)
}

/** The cheapest way to make `n` parts, about equally long, out of a page. */
function divide(places: Place[], n: number, most: number) {
  const even = places[places.length - 1].y / n
  let ways = places.map((_, i) => ({ cost: i ? Infinity : 0, cuts: [0] }))
  for (let k = 0; k < n; k++)
    ways = places.map((p, i) => {
      let best = { cost: Infinity, cuts: [0] }
      for (let j = i - 1; j >= 0 && p.y - places[j].y <= most; j--) {
        const cost = ways[j].cost + p.cost + ((p.y - places[j].y) / even - 1) ** 2
        if (cost < best.cost) best = { cost, cuts: [...ways[j].cuts, p.y] }
      }
      return best
    })
  return ways[ways.length - 1]
}

/** Cut a page into parts no longer than `most`: where every part begins, and the end of the last. */
export function cutPage(page: Page, most: number): number[] {
  if (page.height <= most) return [0, page.height]
  const places = [{ y: 0, cost: 0 }, ...placesIn(page, most), { y: page.height, cost: 0 }]
  const least = Math.ceil(page.height / most)
  let best = { cost: Infinity, cuts: [0] }
  // one part more is better than a cut through a bubble
  for (let n = least; n < least + 3 || best.cost === Infinity; n++) {
    const way = divide(places, n, most)
    way.cost += (n - least) * 0.3
    if (way.cost < best.cost) best = way
  }
  return best.cuts
}
