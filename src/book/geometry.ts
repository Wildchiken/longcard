/** Physical dimensions in millimetres. Faces use zero-based reading order. */
export const papers = {
  A4: [297, 210],
  A3: [420, 297],
  Letter: [279.4, 215.9],
} as const
export type Paper = keyof typeof papers
export const order = [4, 3, 2, 1, 5, 6, 7, 0] as const
export const cells = order.map((page, i) => ({
  page,
  col: i % 4,
  row: Math.floor(i / 4),
  upsideDown: i < 4,
}))
export function sheet(paper: Paper) {
  const [w, h] = papers[paper]
  const pw = w / 4,
    ph = h / 2
  return { w, h, pw, ph, cut: [pw, ph, pw * 3, ph], ratio: pw / ph }
}
export function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v))
}
export function range(x: number, a: number, b: number) {
  return clamp((x - a) / (b - a), 0, 1)
}
export function smooth(x: number) {
  return x * x * (3 - x * 2)
}

export type Vec = [number, number, number]
export type Panel = { page: number; a: Vec; b: Vec; c: Vec; d: Vec }
/** Unit width per page. y is up. z points toward the reader.
 * Each face is described in local reading orientation (a,b,c,d = TL, TR, BR, BL).
 * All hinges are isometries, including the diamond motion around the slit. */
export function mechanism(t: number, height: number): Panel[] {
  const pi = Math.PI,
    { cos, sin } = Math
  const phase = (i: number, j: number) => smooth(range(t, i, j))
  if (t >= 5) {
    // Four pairs share one spine. No two leaves cross during closing.
    const arc = ((1 - phase(5, 6)) * pi) / 2
    return Array.from({ length: 8 }, (_, page) => {
      const leaf = Math.floor(page / 2),
        angle = -arc * leaf
      const spine: Vec = [0, 0, 0],
        tip: Vec = [cos(angle), 0, sin(angle)]
      const [a, b] = page % 2 ? [tip, spine] : [spine, tip]
      return { page, a, b, c: [b[0], -height, b[2]], d: [a[0], -height, a[2]] }
    })
  }
  const across = pi * (phase(0, 0.64) - phase(1.12, 2))
  const along = pi * phase(2, 3)
  const diamond = (pi / 2) * (t < 4 ? phase(3, 4) * 0.5 : 0.5 + phase(4, 5) * 0.5)
  function corner(x: number, top: boolean, base: boolean): Vec {
    if (t <= 2) return [x < 0 ? x * cos(across) : x, base ? (top ? height : -height) : 0, x < 0 ? x * sin(across) : 0]
    if (t <= 3) return [x, base ? (top ? height * cos(along) : -height) : 0, base && top ? -height * sin(along) : 0]
    return [Math.sign(x) * (Math.abs(x) - 1 + cos(diamond)), base ? -height : 0, x === 0 ? (top ? -1 : 1) * sin(diamond) : 0]
  }
  return cells.map(({ page, col, upsideDown: top }) => {
    const left = top ? col - 1 : col - 2,
      right = top ? col - 2 : col - 1
    return {
      page,
      a: corner(left, top, false),
      b: corner(right, top, false),
      c: corner(right, top, true),
      d: corner(left, top, true),
    }
  })
}

export type Guides = 'full' | 'ticks' | 'none'

/** One manuscript can fill several independent, one-cut booklets. The unused
 * faces in the last one stay blank in every view, including the reading PDF. */
export function volumes(count: number) {
  return Math.max(1, Math.ceil(count / 8))
}
export function imposed(index: number) {
  return cells.map((cell) => ({ ...cell, page: cell.page + index * 8 }))
}

/** Measure the *inside* of the print border. Laying the text out at this
 * aspect ratio keeps a square square, including on Letter. */
export function printable(paper: Paper, margin: number) {
  const s = sheet(paper)
  const innerW = s.pw - 2 * margin,
    innerH = s.ph - 2 * margin
  return { ...s, innerW, innerH, margin, aspect: innerW / innerH }
}
