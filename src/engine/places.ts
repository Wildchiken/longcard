import type { Page } from './types'

// From a place in the text to a place on the pages, and back. The preview uses
// it to follow the writing, to stay where it was when the style changes, and
// to find the paragraph behind a click.

/** A block of the text (its address, see breaks.ts), and how far into it, from 0 to 1. */
export interface Spot {
  at: string
  share: number
}

const order = (at: string) => {
  const [block, item = 0] = at.split('.').map(Number)
  return block * 1e4 + item
}

/** The stretches of paper a block covers: from where it begins to where the next one does, also overleaf. */
function reach(pages: Page[], index: number, y: number) {
  const out: { page: number; from: number; to: number }[] = []
  for (let i = index; i < pages.length; i++) {
    const p = pages[i]
    const from = i === index ? y : p.contentTop
    const next = p.starts.filter((s) => (i === index ? s.y > y : true)).map((s) => s.y)
    const to = Math.min(p.contentBottom, ...next)
    if (to > from || i === index) out.push({ page: i, from, to: Math.max(from, to) })
    if (next.length) break
  }
  return out
}

/** Where a spot in the text is on the pages. */
export function placeOf(pages: Page[], { at, share }: Spot): { page: number; y: number } {
  const want = order(at)
  let hit: { page: number; y: number; n: number } | null = null
  // photographs may stand before the words that came first: look at every start
  pages.forEach((p, page) => {
    for (const s of p.starts) {
      const n = order(s.at)
      if (n <= want && (!hit || n > hit.n)) hit = { page, y: s.y, n }
    }
  })
  if (!hit) return { page: 0, y: 0 }
  const { page, y, n } = hit as { page: number; y: number; n: number }
  if (n !== want) return { page, y }
  const parts = reach(pages, page, y)
  let left = share * parts.reduce((sum, p) => sum + p.to - p.from, 0)
  for (const p of parts) {
    if (left <= p.to - p.from) return { page: p.page, y: p.from + left }
    left -= p.to - p.from
  }
  const end = parts[parts.length - 1]
  return { page: end.page, y: end.to }
}

/** Which spot of the text stands at a point of a page. */
export function spotAt(pages: Page[], index: number, y: number, x?: number): Spot | null {
  for (let i = index; i >= 0; i--) {
    const above = pages[i].starts.filter((s) => i < index || s.y <= y)
    if (!above.length) continue
    // on a vertical sheet all blocks begin at its top: the last one that is not further left
    const top = Math.max(...above.map((s) => s.y))
    const row = above.filter((s) => s.y === top)
    const hit = (x !== undefined && i === index ? row.filter((s) => s.x === undefined || s.x >= x) : row).at(-1) ?? row[0]
    const parts = reach(pages, i, hit.y)
    const all = parts.reduce((sum, p) => sum + p.to - p.from, 0)
    let before = 0
    for (const p of parts) {
      if (p.page === index) before += Math.min(p.to, Math.max(p.from, y)) - p.from
      else if (p.page < index) before += p.to - p.from
    }
    return { at: hit.at, share: all ? before / all : 0 }
  }
  const first = pages.flatMap((p) => p.starts)[0]
  return first ? { at: first.at, share: 0 } : null
}
