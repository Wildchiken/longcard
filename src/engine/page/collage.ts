import { rng } from '../../themes/kit'
import type { TextStyle } from '../../themes/types'
import { imageSource } from '../images'
import { drawOps } from '../paint'
import type { Block, Op, Run } from '../types'
import { posterTitle } from './bigtitle'
import { HAN, U, readingTime, scaled, shift, textOf, type Box, type Kit } from './kit'

// A board with photographs taped to it: every picture is a print with a white
// border, lying a little askew, and the words are on slips of paper beside or
// between them. Prints keep the shape of the photograph; only the large one
// that opens the page is trimmed a little to fill its place.

type Photo = Extract<Block, { type: 'image' }>
type Heading = Extract<Block, { type: 'heading' }>
type Paragraph = Extract<Block, { type: 'paragraph' }>

const EDGE = 7 * U
const PAD_X = 13 * U
const PAD_Y = 10 * U
/** how far a slip lies over the print it belongs to */
const LAP = 14 * U
const TILT = [-1.6, 1.8, -2.3, 1.3, -1.2, 2.2, -1.9]
/** slips lie a little askew too, long ones less */
const LEAN = [0.9, -0.7, 0.6, -1.1, 0.8, -0.6]
const rad = (deg: number) => (deg * Math.PI) / 180

/** Canvas shadows ignore the scale of the drawing: hand it over. */
function shadow(ctx: CanvasRenderingContext2D, alpha: number, blur: number, dy: number) {
  const m = ctx.getTransform()
  const k = Math.hypot(m.a, m.b)
  ctx.shadowColor = `rgba(20,30,34,${alpha})`
  ctx.shadowBlur = blur * k
  ctx.shadowOffsetY = dy * k
}

function sheet(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, lift: number) {
  ctx.save()
  ctx.fillStyle = color
  if (lift > 1) {
    shadow(ctx, 0.3, 16 * U, 8 * U)
    ctx.fillRect(4 * U, 6 * U, w - 8 * U, h - 10 * U)
  }
  shadow(ctx, 0.26, 2.5 * U, 1 * U)
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

/** A piece of tape over (x, y): torn at both ends, creased, never twice the same. */
function strip(ctx: CanvasRenderingContext2D, x: number, y: number, deg: number, color: string, seed: number) {
  const r = rng(seed)
  const w = (54 + r() * 20) * U
  const h = (17 + r() * 3) * U
  const tooth = (i: number) => (i % 2 ? 0.8 + r() * 1.8 : r() * 0.5) * U
  ctx.save()
  ctx.translate(x + (r() - 0.5) * 14 * U, y - 1.5 * U)
  ctx.rotate(rad(deg + (r() - 0.5) * 7))
  const n = 9
  ctx.beginPath()
  ctx.moveTo(-w / 2, -h / 2)
  ctx.lineTo(w / 2, -h / 2)
  for (let i = 1; i <= n; i++) ctx.lineTo(w / 2 - tooth(i), -h / 2 + (h * i) / n)
  for (let i = n; i >= 1; i--) ctx.lineTo(-w / 2 + tooth(i), -h / 2 + (h * i) / n)
  ctx.closePath()
  ctx.save()
  shadow(ctx, 0.2, 2 * U, 0.8 * U)
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
  ctx.clip()
  for (let i = 0; i < 7; i++) {
    const at = -w / 2 + r() * w
    ctx.fillStyle = r() > 0.45 ? 'rgba(255,255,255,0.16)' : 'rgba(90,60,0,0.05)'
    ctx.fillRect(at, -h, (0.6 + r() * 5) * U, h * 2)
  }
  ctx.restore()
}

/** Draw `ops`, made around the origin, turned about the middle of w × h. */
const turned = (x: number, y: number, w: number, h: number, deg: number, fn: (ctx: CanvasRenderingContext2D) => void): Op => ({
  k: 'fn', x, y, h,
  fn: (ctx) => {
    ctx.translate(w / 2, h / 2)
    ctx.rotate(rad(deg))
    ctx.translate(-w / 2, -h / 2)
    fn(ctx)
  },
})

// ── one print ──

interface Shape {
  photo: Photo
  /** height of the photograph for a width of 1 */
  ratio: number
}

const shapeOf = (kit: Kit, photo: Photo): Shape => {
  const info = kit.input.image(photo.src)
  return { photo, ratio: info ? info.height / info.width : 0.75 }
}

function captionOf(kit: Kit, photo: Photo, w: number, align: 'center' | 'right' = 'center') {
  if (!photo.caption) return { h: 0, ops: [] as Op[] }
  const st: TextStyle = { font: kit.T.body.font, size: 11.5 * U * Math.min(1.15, kit.s), lineHeight: 1.5, color: '#3a3f40', align }
  const p = kit.place([{ text: photo.caption }], st, EDGE + 2 * U, 0, w - EDGE * 2 - 4 * U, { balance: true })
  return { h: p.h + 3 * U, ops: p.ops }
}

/** Height of a print whose sheet is `w` wide. */
const printH = (kit: Kit, s: Shape, w: number, ratio = s.ratio) => (w - EDGE * 2) * ratio + EDGE * 2 + captionOf(kit, s.photo, w).h

function print(kit: Kit, s: Shape, x: number, y: number, w: number, deg: number, tape: number | null, ratio = s.ratio, align: 'center' | 'right' = 'center'): Op {
  const C = kit.T.collage!
  const cap = captionOf(kit, s.photo, w, align)
  const iw = w - EDGE * 2
  const ih = iw * ratio
  const h = ih + EDGE * 2 + cap.h
  return turned(x, y, w, h, deg, (ctx) => {
    sheet(ctx, w, h, C.print, 2)
    const img = imageSource(s.photo.src)
    if (img) {
      const { width, height } = kit.input.image(s.photo.src)!
      // trimmed evenly on both sides when the place has another shape
      const cw = Math.min(width, height / ratio)
      const ch = Math.min(height, width * ratio)
      ctx.drawImage(img, (width - cw) / 2, (height - ch) / 2, cw, ch, EDGE, EDGE, iw, ih)
    } else {
      ctx.fillStyle = 'rgba(127,127,127,0.2)'
      ctx.fillRect(EDGE, EDGE, iw, ih)
    }
    drawOps(ctx, shift(cap.ops, EDGE + ih + 4 * U))
    if (tape !== null) strip(ctx, w * tape, 0, -deg * 1.7 - 2, C.tape, Math.round(w * 3 + h * 7 + deg * 100))
  })
}

// ── several prints ──

/** Split photographs into rows that come out about equally tall. */
export function rowsOf(ratios: number[], width: number, target: number, alone = 0.35): number[] {
  const n = ratios.length
  const best = Array.from({ length: n + 1 }, () => ({ cost: Infinity, size: 0 }))
  best[0].cost = 0
  for (let i = 0; i < n; i++)
    for (let k = 1; k <= 3 && i + k <= n; k++) {
      const row = ratios.slice(i, i + k)
      const h = width / row.reduce((a, r) => a + 1 / r, 0)
      // one alone can be made smaller, a row that is too low cannot be saved
      const off = k === 1 && h > target ? alone : Math.log(h / target)
      const cost = best[i].cost + off * off + (h < target * 0.55 ? 1.5 : 0)
      if (cost < best[i + k].cost) best[i + k] = { cost, size: k }
    }
  const out: number[] = []
  for (let i = n; i > 0; i -= best[i].size) out.unshift(best[i].size)
  return out
}

interface Rows {
  h: number
  ops: Op[]
  /** where the prints begin and end across the page */
  x0: number
  x1: number
  captioned: boolean
}

/** The state that makes one scene differ from the next. */
interface Turn {
  n: number
  side: boolean
  /** slips so far */
  slips: number
}

function oneRow(kit: Kit, row: Shape[], turn: Turn, k: number, alone: boolean, tape: boolean): Rows {
  const { X, W } = kit
  const n = row.length
  const sum = row.reduce((a, s) => a + 1 / s.ratio, 0)
  const ops: Op[] = []
  if (n === 1) {
    const [s] = row
    const share = (s.photo.size ?? 100) / 100
    const most = (alone ? 330 : 270) * U
    const wide = s.ratio < 0.5 ? 1 : alone ? 0.95 : 0.8
    const w = Math.max(80 * U, Math.min(W * wide, most / s.ratio + EDGE * 2) * share * k)
    const room = W - w
    const x = X + room * (alone && room < W * 0.3 ? 0.5 : turn.side ? 0.92 : 0.08)
    const deg = TILT[turn.n % TILT.length] * (w > W * 0.7 ? 0.65 : 1)
    ops.push(print(kit, s, x, 0, w, deg, tape ? (turn.n % 2 ? 0.36 : 0.56) : null))
    turn.n++
    turn.side = !turn.side
    return { h: printH(kit, s, w), ops, x0: x, x1: x + w, captioned: !!s.photo.caption }
  }
  // same height for all, the sheets just touching each other
  const lap = 5 * U
  const inner = Math.min((W + lap * (n - 1) - EDGE * 2 * n) / sum, 280 * U) * k
  const ws = row.map((s) => inner / s.ratio + EDGE * 2)
  const total = ws.reduce((a, w) => a + w, 0) - lap * (n - 1)
  let x = X + (W - total) / 2
  let h = 0
  row.forEach((s, i) => {
    const dy = (i + turn.n) % 2 ? 9 * U : 0
    const deg = TILT[turn.n % TILT.length] * 0.85
    ops.push(print(kit, s, x, dy, ws[i], deg, tape && i % 2 === 0 ? 0.5 : null))
    h = Math.max(h, dy + printH(kit, s, ws[i]))
    x += ws[i] - lap
    turn.n++
  })
  return { h, ops, x0: X + (W - total) / 2, x1: X + (W + total) / 2, captioned: row.some((s) => s.photo.caption) }
}

// ── slips of paper ──

interface Words {
  head: Heading | null
  body: Paragraph[]
}

/** A heading on a dark label, stuck over the corner of its slip like the title over its photograph. */
function label(kit: Kit, head: Heading, w: number) {
  const { T, s, measure } = kit
  const C = T.collage!
  const style = scaled(T.headings[2], s)
  const p = kit.place(head.runs, { ...style, font: { ...style.font, weight: 900 }, size: style.size * 1.28, lineHeight: 1.36, color: C.ink, align: 'left' }, 9 * U, 1.5 * U, w, { balance: true })
  const wide = Math.max(...p.ops.map((o) => (o.k === 'text' ? o.x + measure.width(o.text, o.font) : 0))) + 9 * U
  const h = p.h + 3 * U
  return {
    w: wide,
    h,
    draw: (x: number, y: number): Op => turned(x, y, wide, h, -1.5, (ctx) => {
      ctx.fillStyle = C.label
      ctx.fillRect(0, 0, wide, h)
      drawOps(ctx, p.ops)
    }),
  }
}
/** how far a label reaches out of its slip */
const OUT = { x: 7 * U, y: 9 * U }

/** The words of a short slip, set to a width. */
function slip(kit: Kit, words: Words, w: number) {
  const { T, s } = kit
  const body = scaled(T.body, s)
  const inner = w - PAD_X * 2
  const ops: Op[] = []
  let y = PAD_Y
  let tag: Op | null = null
  let least = 0
  if (words.head && words.head.level < 3) {
    const l = label(kit, words.head, inner)
    tag = l.draw(-OUT.x, -OUT.y)
    least = l.w - OUT.x - PAD_X * 0.4
    y = words.body.length ? l.h - OUT.y + 5 * U : l.h - OUT.y - PAD_Y + 7 * U
  } else if (words.head) {
    const p = kit.place(words.head.runs, { ...scaled(T.headings[3], s), align: 'left' }, PAD_X, 0, inner, { balance: true })
    ops.push(...shift(p.ops, y))
    y += p.h + (words.body.length ? 2 * U : 0)
  }
  words.body.forEach((b, i) => {
    if (i) y += T.body.paraGap * s
    const way = (balance: boolean) => kit.place(b.runs, { ...body, justify: false }, PAD_X, 0, inner, { rich: true, balance })
    let p = way(false)
    if (p.lines <= 3) p = way(true)
    ops.push(...shift(p.ops, y))
    y += p.h
  })
  // the slip is cut to its words
  // a heading with nothing under it is only its label
  const bare = !!tag && !words.body.length
  if (bare) y = label(kit, words.head!, inner).h - OUT.y - PAD_Y
  const end = Math.max(least, ...ops.map((o) => (o.k === 'text' ? o.x + kit.measure.width(o.text, o.font) : 0)))
  const size = { h: y + PAD_Y, w: Math.min(w, end + PAD_X + 1 * U) }
  return {
    ...size,
    /** lying a little askew, long ones less */
    draw: (x: number, y: number, n: number): Op =>
      turned(x, y, size.w, size.h, LEAN[n % LEAN.length] * Math.min(1, (150 * U) / size.w + 0.25), (ctx) => {
        if (!bare) sheet(ctx, size.w, size.h, kit.T.collage!.slip, 1)
        drawOps(ctx, tag ? [...ops, tag] : ops)
      }),
  }
}

const lengthOf = (w: Words) => Array.from([w.head, ...w.body].map((b) => (b ? textOf(b.runs) : '')).join('')).length

// ── scenes: which words go with which photographs ──

type Scene =
  | { kind: 'photos'; photos: Photo[]; words?: Words; first?: boolean; at?: string }
  | { kind: 'text'; blocks: Block[] }
  | { kind: 'break'; block: Block }

/** Words short and plain enough to lie on one slip next to a print. */
function wordsOf(s: Scene | undefined): Words | null {
  if (s?.kind !== 'text') return null
  const [a, ...rest] = s.blocks
  const head = a.type === 'heading' && !a.quote ? a : null
  const body = head ? rest : s.blocks
  if (body.length > 3 || body.some((b) => b.type !== 'paragraph' || b.quote)) return null
  const w = { head, body: body as Paragraph[] }
  return lengthOf(w) <= 90 ? w : null
}

export function scenes(blocks: Block[]): Scene[] {
  const raw: Scene[] = []
  for (const b of blocks) {
    const last = raw[raw.length - 1]
    if (b.type === 'pagebreak') raw.push({ kind: 'break', block: b })
    else if (b.type === 'image') {
      if (last?.kind === 'photos') last.photos.push(b)
      else raw.push({ kind: 'photos', photos: [b], at: b.at })
    } else if (b.type === 'hr') raw.push({ kind: 'text', blocks: [] })
    else if (last?.kind === 'text' && !(b.type === 'heading' && last.blocks.some((x) => x.type !== 'heading'))) last.blocks.push(b)
    else raw.push({ kind: 'text', blocks: [b] })
  }
  const list = raw.filter((s) => s.kind !== 'text' || s.blocks.length)

  const out: Scene[] = []
  for (let i = 0; i < list.length; i++) {
    const s = list[i]
    const next = list[i + 1]
    if (s.kind === 'text' && next?.kind === 'photos') {
      const words = wordsOf(s)
      if (words) {
        i++
        // "## 第一天", the photo, then the words
        const after = words.head && !words.body.length ? wordsOf(list[i + 1]) : null
        if (after && !after.head) {
          words.body = after.body
          i++
        }
        out.push({ ...next, words, first: true, at: s.blocks[0].at })
        continue
      }
    }
    if (s.kind === 'photos') {
      const words = wordsOf(next)
      if (words && !words.head) {
        i++
        out.push({ ...s, words })
        continue
      }
    }
    out.push(s)
  }
  return out
}

/** Photographs with the words that belong to them, as boxes. */
function photoScene(kit: Kit, scene: Extract<Scene, { kind: 'photos' }>, turn: Turn): Box[] {
  const { X, W, s } = kit
  const shapes = scene.photos.map((p) => shapeOf(kit, p))
  const words = scene.words
  // prints get a little smaller before a card is left half empty
  const mk = (h: number, ops: Op[], mt: number, mb: number): Box => ({ h, ops, mt, mb, keep: false, quote: 0, least: 0.7 })
  const GAP = 22 * U

  const lean = words ? turn.slips++ : 0
  // on a card of its own a photograph is as large as on the cover, its words below it
  const large = (max: number): Box => {
    const [shape] = shapes
    const right = turn.side
    const text = words ? slip(kit, words, W * 0.86) : null
    const lap = shape.photo.caption ? -4 * U : LAP * 1.2
    const under = text ? text.h - lap : 0
    const cap = captionOf(kit, shape.photo, W * 0.9).h
    const pw = Math.min(W * 0.96, Math.max(W * 0.4, (max - under - cap - EDGE * 2 - 6 * U) / shape.ratio + EDGE * 2))
    const ph = printH(kit, shape, pw)
    const px = X + (W - pw) * (right ? 0.7 : 0.3)
    const ops: Op[] = [print(kit, shape, px, 0, pw, TILT[turn.n % TILT.length] * 0.6, right ? 0.6 : 0.4)]
    // at the other edge of the card, but always touching the print
    if (text) ops.push(text.draw(right ? Math.max(X + 2 * U, px + 30 * U - text.w) : Math.min(X + W - text.w - 2 * U, px + pw - 30 * U), ph - lap, lean))
    return mk(ph + under, ops, GAP, GAP)
  }
  const roomy = shapes.length === 1 && !shapes[0].photo.size
  // an upright photograph leaves room for the words beside it
  if (words && roomy && shapes[0].ratio >= 0.9) {
    const [shape] = shapes
    const left = !turn.side
    const deg = TILT[turn.n % TILT.length]
    const at = { ...turn }
    const make = (k: number): Box | null => {
      const pw = Math.min(W * 0.62, 250 * U / shape.ratio) * k
      const ph = printH(kit, shape, pw)
      const sw = W - pw + LAP
      const text = slip(kit, words, sw)
      if (text.h > ph * 0.86) return null
      // the two of them stand nearer the middle than the edge
      const inset = Math.max(0, W - pw - text.w + LAP) * 0.42
      const px = left ? X + inset : X + W - pw - inset
      const sx = left ? px + pw - LAP : px - text.w + LAP
      const sy = shape.photo.caption ? 24 * U : left ? ph * 0.86 - text.h : 34 * U
      return mk(ph, [print(kit, shape, px, 0, pw, deg, left ? 0.36 : 0.6), text.draw(sx, sy, lean)], GAP, GAP)
    }
    const box = make(1)
    if (box) {
      turn.n++
      turn.side = !turn.side
      return [{ ...box, fit: (max) => make(Math.max(0.5, (max / box.h) * 0.98)) ?? box, grow: (max) => grown(box, max, at) }]
    }
  }
  /** set large, if that is much of a difference and there is room for it */
  function grown(box: Box, max: number, at: Turn) {
    const now = { ...turn }
    Object.assign(turn, at)
    const b = large(max)
    Object.assign(turn, now)
    return b.h > box.h * 1.12 && b.h <= max + 1 ? b : box
  }

  const few = shapes.length < 3
  const sizes = rowsOf(shapes.map((x) => x.ratio), W, (shapes.length > 5 ? 118 : few ? 200 : 150) * U, few ? 0.316 : 0.35)
  const text = words ? slip(kit, words, W * (lengthOf(words) > 40 || s > 1.1 ? 0.9 : 0.8)) : null
  const boxes: Box[] = []
  let i = 0
  sizes.forEach((n, r) => {
    const row = shapes.slice(i, i + n)
    i += n
    const start = { ...turn }
    const side = turn.side
    const make = (k: number, t: Turn): Box => {
      const over = text && scene.first && r === 0
      const set = oneRow(kit, row, t, k, shapes.length === 1, !over)
      const under = text && !scene.first && r === sizes.length - 1
      // on the free side, but always lying over the print
      const sx = text ? Math.max(set.x0 + 30 * U - text.w, Math.min(set.x1 - 30 * U, side ? X + 4 * U : X + W - text.w - 4 * U)) : 0
      let { ops, h } = set
      if (over) {
        const dy = text.h - LAP
        ops = [...shift(ops, dy), text.draw(sx, 0, lean)]
        h += dy
      }
      if (under) {
        const dy = h - (set.captioned ? -5 * U : LAP * 1.2)
        ops = [...ops, text.draw(sx, dy, lean)]
        h = dy + text.h
      }
      return mk(h, ops, r ? 8 * U : GAP, r === sizes.length - 1 ? GAP : 8 * U)
    }
    const box = make(1, turn)
    // smaller prints until the scene fits its card
    box.fit = (max) => {
      let best = box
      for (let k = 0.92; best.h > max && k > 0.3; k -= 0.06) best = make(k, { ...start })
      return best
    }
    if (roomy) box.grow = (max) => grown(box, max, start)
    boxes.push(box)
  })
  // two rows belong on one card, a little smaller if need be
  if (kit.cards && boxes.length === 2) {
    const all = boxes[0].h + boxes[1].h + 8 * U
    const k = roomOf(kit) / all
    if (k > 0.62) {
      if (k < 1) boxes.forEach((b, n) => (boxes[n] = { ...b.fit!(b.h * k), fit: b.fit }))
      if (boxes[0].h + boxes[1].h + 8 * U <= roomOf(kit)) boxes[0].keep = true
    }
  }
  return boxes
}

const roomOf = (kit: Kit) => kit.pageH - kit.pad.top - kit.pad.bottom

/** The whole text as boxes. `block` sets one ordinary block in a column. */
export function collage(kit: Kit, blocks: Block[], block: (b: Block, at: { x: number; w: number }) => Box[]): Box[] {
  const { X, W, input } = kit
  const boxes: Box[] = []
  const turn: Turn = { n: 0, side: false, slips: 0 }
  const title = blocks[0]
  if (title?.type === 'heading' && title.level === 1) {
    const shot = opening(blocks)
    const h = input.settings.mode === 'cards' ? kit.pageH * 0.62 : undefined
    const head = titlePiece(kit, title.runs, shot?.intro ? shot.photo : null, h)
    boxes.push({ h: head.h, mt: 0, mb: 18 * U, keep: true, quote: 0, ops: head.ops, at: title.at })
    blocks = blocks.slice(1).filter((b) => !(shot?.intro && b === shot.photo))
    turn.n = 1
  }
  let id = 0
  let opens = false
  for (const scene of scenes(blocks)) {
    if (scene.kind === 'break') {
      boxes.push({ h: 0, mt: 0, mb: 0, keep: false, quote: 0, ops: [], brk: true, at: scene.block.at })
      continue
    }
    if (scene.kind === 'photos') {
      const set = photoScene(kit, scene, turn)
      // opening words and the first photograph share a card
      if (kit.cards && set.length === 1 && boxes.length === 1 && opens) {
        const left = roomOf(kit) - boxes[0].h - 22 * U
        if (set[0].h > left && left > set[0].h * 0.62) set[0] = { ...set[0].fit!(left), fit: set[0].fit }
      }
      if (scene.at) set[0].at = scene.at
      boxes.push(...set)
      continue
    }
    const few = wordsOf(scene)
    if (few) {
      opens = !boxes.length
      const text = slip(kit, few, W - 14 * U)
      const x = X + (id++ % 2 ? W - text.w : few.head ? OUT.x : 0)
      const top = few.head ? OUT.y : 0
      boxes.push({ h: text.h + top, mt: 18 * U, mb: 18 * U, keep: false, quote: 0, at: scene.blocks[0].at, ops: [text.draw(x, top, turn.slips++)] })
      continue
    }
    // words of their own: one sheet, cut where a card ends
    const w = W - 14 * U
    const x = X + (id % 2 ? 14 * U : 0)
    const panel = ++id
    const set = scene.blocks.flatMap((b, i) => {
      const some = block(b, { x: x + PAD_X, w: w - PAD_X * 2 })
      if (b.at && some[0]) some[0].at = b.at
      if (b.type === 'heading' && some.length) some[some.length - 1].mb = 3 * U
      // the heading of a sheet is a label over its corner
      if (!i && b.type === 'heading' && b.level < 3 && !b.quote) {
        const l = label(kit, b, w - PAD_X * 2)
        return [{ ...some[0], h: l.h - OUT.y - PAD_Y, mt: OUT.y, mb: 5 * U, keep: true, n: 1, ops: [l.draw(x - OUT.x + (x === X ? OUT.x : 0), -OUT.y - PAD_Y)] }]
      }
      return some
    })
    let before = 0
    boxes.push(
      ...set.map((b, i): Box => {
        const top = i ? Math.max(before, b.mt) : PAD_Y
        const end = i === set.length - 1
        before = b.mb
        const wrap = (c: Box): Box => ({
          ...c,
          h: top + c.h + (end ? PAD_Y : 0),
          mt: i ? 0 : 18 * U,
          mb: end ? 18 * U : 0,
          ops: shift(c.ops, top),
          panel: { id: panel, inside: i > 0, x, w, bleed: PAD_Y, lead: top, paint: (ctx, h) => sheet(ctx, w, h, kit.T.collage!.slip, 1) },
        })
        const out = wrap(b)
        if (b.fit) out.fit = (max) => wrap(b.fit!(max - top - PAD_Y))
        return out
      }),
    )
  }
  return boxes
}

// ── how it opens ──

/** The photograph that opens the page: the first one. `intro`: it stands before
 *  any section, so the opening is its only place. */
export function opening(blocks: Block[]): { photo: Photo; intro: boolean } | null {
  const i = blocks.findIndex((b) => b.type === 'image' && b.quote === 0)
  if (i < 0) return null
  const before = blocks.slice(1, i)
  return { photo: blocks[i] as Photo, intro: before.length <= 2 && before.every((b) => b.type === 'paragraph') }
}

/** Photographs put above the title still open the page: under it. */
export function titleFirst(blocks: Block[]): Block[] {
  const i = blocks.findIndex((b) => b.type !== 'image')
  const title = blocks[i]
  if (i < 1 || title.type !== 'heading' || title.level !== 1) return blocks
  return [title, ...blocks.slice(0, i), ...blocks.slice(i + 1)]
}

/** Every line of the title on a strip of its own. */
function labels(kit: Kit, title: Run[], w: number, h: number, max: number) {
  const C = kit.T.collage!
  const px = 12 * U
  const style = kit.T.cover.title
  const zh = HAN.test(textOf(title))
  const leading = zh ? 1.32 : 1.24
  // the strips are taller than the lines on them
  const head = posterTitle(kit, title, style, { w: w - px * 2, h: (h * (zh ? 1.14 : 1.02)) / leading, max })
  const height = head.lines.reduce((a, l) => a + l.size * leading, 0)
  const draw = (x: number, y: number, deg: number): Op[] => {
    const parts: Op[] = []
    let ly = 0
    for (const { line, size } of head.lines) {
      const k = size / 100
      const lh = size * leading
      const big = { ...line, atoms: line.atoms.map((a) => ({ ...a, x: a.x * k, w: a.w * k })), width: line.width * k }
      parts.push({ k: 'rect', x: 0, y: ly, w: big.width + px * 2, h: lh + 3, color: C.label })
      parts.push(...kit.lineOps(big, title, px, ly, lh, size, kit.styler({ ...style, size }, { rich: false, color: C.ink })))
      ly += lh
    }
    return [turned(x, y, w, height, deg, (ctx) => drawOps(ctx, parts))]
  }
  return { h: height, draw }
}

/** The title, over the foot of the photograph when there is one. */
function titlePiece(kit: Kit, title: Run[], photo: Photo | null, height?: number, cover = false, second: Photo | null = null, sub: Run[] | null = null) {
  const { X, W, T, name, date } = kit
  const small = T.cover.small
  /** against the sizes this was drawn with */
  const z = T.headings[1].size / (30 * U)
  const by = [name, date, cover ? '' : readingTime(kit.input.blocks)].filter(Boolean).join('　')
  const meta = by ? kit.place([{ text: by }], { ...small, align: 'right' }, X, 0, W) : null
  const said = sub ? slip(kit, { head: null, body: [{ type: 'paragraph', runs: sub, quote: 0 }] }, W * (photo ? 0.82 : 0.86)) : null
  const metaH = (meta ? meta.h + 12 * U : 0) + (said ? said.h + (photo ? 6 : 10) * U : 0)
  const ops: Op[] = []
  let y = 0
  if (photo) {
    const shape = shapeOf(kit, photo)
    const tall = !!height && height > W * 1.45
    const w = W * (cover ? 0.95 : 0.91)
    const text = labels(kit, title, W * 0.98, (tall ? 170 : 116) * U, (tall ? 78 : cover ? 60 : 46) * U * z)
    const lap = Math.min(text.h * 0.72, 56 * U)
    const cap = printH(kit, shape, w) - printH(kit, { ...shape, photo: { ...photo, caption: undefined } }, w)
    // fill the place, but keep at least two thirds of the photograph
    const place = height ? (height - metaH - (text.h - lap) - cap - EDGE * 2) / (w - EDGE * 2) : 1.02
    const ratio = Math.min(Math.max(shape.ratio * 0.68, place), shape.ratio / 0.68)
    // a photograph too tall even so gets a narrower print
    const pw = ratio > place && height ? Math.max(w * 0.5, (w - EDGE * 2) * (place / ratio) + EDGE * 2) : w
    const ph = printH(kit, shape, pw, ratio)
    const spare = height ? Math.max(0, height - metaH - ph - text.h + lap) : 0
    y = spare * 0.45
    // room to spare, and more photographs: a second one looks out from behind
    if (second && spare > 130 * U) {
      const back = shapeOf(kit, { ...second, caption: undefined, size: undefined })
      const bh = spare + 34 * U
      const bw = Math.min(W * 0.66, (bh - EDGE * 2) / back.ratio + EDGE * 2)
      const h = printH(kit, back, bw)
      y = Math.max(0, spare + 34 * U - h) * 0.4
      ops.push(print(kit, back, X + W - bw, y, bw, 2.2, 0.6))
      y += h - 34 * U
    }
    ops.push(print(kit, shape, X + (W - pw) * 0.55, y, pw, -1.6, 0.4, ratio, 'right'))
    y += ph - lap + (cap ? lap * 0.6 : 0)
    ops.push(...text.draw(X - 4 * U, y, -1.6))
    y += text.h
  } else {
    const text = labels(kit, title, W, (height ?? 300 * U) - metaH - (cover ? 34 * U : 0), (cover ? T.cover.title.size : 46 * U * z))
    y = cover && height ? 14 * U + Math.max(0, height - metaH - 34 * U - text.h) * 0.36 : 6 * U
    ops.push(...text.draw(X, y, -1.6))
    y += text.h
  }
  if (said) {
    // under the photograph at the foot of the card; without one it follows the title
    const at = photo && height ? height - metaH + 6 * U : y + (photo ? 6 : 10) * U
    ops.push(said.draw(X + W - said.w, at, photo ? 1 : 0))
    y = at + said.h
  }
  if (meta) {
    const my = cover && height ? height - meta.h : y + 12 * U
    ops.push(...shift(meta.ops, my))
    y = my + meta.h
  }
  return { ops, h: y }
}

export function collageCover(kit: Kit, title: Run[], sub: Run[] | null, top: number, bottom: number): Op[] {
  const shot = opening(kit.input.blocks)
  // away from its section the photograph goes without its caption
  const photo = shot && (shot.intro ? shot.photo : { ...shot.photo, caption: undefined })
  const second = kit.input.blocks.filter((b): b is Photo => b.type === 'image')[1] ?? null
  return shift(titlePiece(kit, title, photo, bottom - top, true, second, sub).ops, top)
}
