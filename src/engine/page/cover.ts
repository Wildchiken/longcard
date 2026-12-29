import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { PAGE_WIDTH, type Block, type Op, type Page, type Run } from '../types'
import { posterTitle } from './bigtitle'
import { collageCover } from './collage'
import { formCover } from './form'
import { bracketCover } from './quotecard'
import { talkCover } from './talk'
import { coverAcross } from '../vertical'
import { U, baselineIn, byline, isSection, scaled, shift, stripSectionNumber, tallCard, textOf, type Kit } from './kit'

// The first card. Each kind of page opens its own way: a book has a title
// page, a poster fills the sheet, a manual lists its steps.

export type Photo = Extract<Block, { type: 'image' }>

const ratioOf = (kit: Kit, p: Photo) => {
  const info = kit.input.image(p.src)!
  return info.height / info.width
}

/** A photograph as wide as `w`, no higher than `h`: what does not fit is cut off, more of it below than above. */
function framed(kit: Kit, p: Photo, x: number, y: number, w: number, h: number): Op {
  const whole = w * ratioOf(kit, p)
  return h >= whole - 1 ? { k: 'image', x, y, w, h: whole, src: p.src } : { k: 'image', x, y, w, h, src: p.src, cut: { from: (whole - h) * 0.42, h: whole } }
}

/** Under this share of it, a photograph is not what it was: it stays in the text. */
const ENOUGH = 0.6
/** the part of a card its photograph may take */
const SHARE = { poster: 0.62, grid: 0.52 }

/** The photograph that opens the text, if the cover of this style shows one and has room for it. */
export function coverPhoto(kit: Kit, blocks: Block[]): Photo | null {
  const { T } = kit
  const grid = T.cover.kind === 'grid'
  if (!T.hero && !grid) return null
  const intro = blocks[1]
  const words = intro?.type === 'paragraph' && !intro.quote && Array.from(textOf(intro.runs)).length <= 60
  const p = words ? blocks[2] : intro
  if (p?.type !== 'image' || p.quote) return null
  const info = kit.input.image(p.src)
  // too small to be looked at that large
  if (!info || info.width < 500) return null
  // A long caption needs a normal, breakable text area. Keep it together
  // with its picture in the article instead of squeezing the title away.
  if (p.caption) {
    const st = grid ? T.cover.small : T.hero!.kicker
    const cap = kit.place([{ text: p.caption }], st, kit.X, 0, kit.W)
    if (cap.h > kit.pageH * 0.12) return null
  }
  const whole = (grid ? kit.W : PAGE_WIDTH) * ratioOf(kit, p)
  return kit.pageH * (grid ? SHARE.grid : SHARE.poster) >= whole * ENOUGH ? p : null
}

/** The poster: a sheet of colour with the title filling it. Without a fixed
 *  height it is as tall as its words need. */
export function poster(kit: Kit, title: Run[], sub: Run[] | null, height?: number, room = 360 * U, photo: Photo | null = null): { ops: Op[]; h: number } {
  const { X, W, T, s } = kit
  const H = T.hero!
  if (photo && height) {
    // the title on the ink above, the photograph out to the edges below
    const ph = Math.round(Math.min(height * (sub ? SHARE.poster - 0.04 : SHARE.poster), PAGE_WIDTH * ratioOf(kit, photo)))
    const cap = photo.caption ? kit.place([{ text: photo.caption }], { ...H.kicker, font: { ...H.kicker.font, weight: 400 } }, X, 0, W) : null
    const ink = height - ph
    const head = poster(kit, title, sub, ink - (cap ? cap.h : 0))
    const ops = [...head.ops, framed(kit, photo, 0, ink, PAGE_WIDTH, ph)]
    if (cap) ops.splice(1, 0, { k: 'rect', x: 0, y: head.h - 1, w: PAGE_WIDTH, h: cap.h + 2, color: H.color }, ...shift(cap.ops, ink - cap.h - 9 * U))
    return { ops, h: height }
  }
  const foot = sub ? kit.place(sub, scaled(H.meta, s), X, 0, W * 0.86) : { ops: [] as Op[], h: 0 }
  const top = H.inset + H.kicker.size + 26 * U
  const gap = (foot.h ? 40 : 14) * U
  const head = posterTitle(kit, title, T.headings[1], {
    w: W,
    h: height ? height - top - gap - foot.h - H.inset : room,
    // at its usual size two characters fill the sheet
    max: T.headings[1].size * (height ? 5.3 : 2.66) * s,
  })
  const h = height ?? top + head.h + gap + foot.h + H.inset
  const ops: Op[] = [{ k: 'rect', x: 0, y: 0, w: PAGE_WIDTH, h, color: H.color }]
  const ky = H.inset + H.kicker.size * 0.8
  ops.push(...byline(kit, H.kicker, X, ky, W))
  // Keep a short subtitle close to its headline on an unillustrated poster.
  const loose = height === kit.pageH && tallCard(kit) ? Math.max(0, h - top - head.h - gap - foot.h - H.inset) : 0
  ops.push(...head.draw(X, top + loose * 0.36, H.title), ...shift(foot.ops, h - H.inset - foot.h - loose * 0.54))
  return { ops, h }
}

/** The title page of a bound book: a frame of a thick and a thin rule, the title,
 *  who wrote it, and the date at the foot. */
function titlePage(kit: Kit, title: Run[]): Op[] {
  const { T, s, pageH: H } = kit
  const inset = 26 * U
  const w = PAGE_WIDTH - inset * 2
  const h = H - inset * 2
  const color = T.cover.frame ?? T.ink
  const box = (d: number, t: number): Op[] => [
    { k: 'rect', x: inset + d, y: inset + d, w: w - d * 2, h: t, color },
    { k: 'rect', x: inset + d, y: inset + h - d - t, w: w - d * 2, h: t, color },
    { k: 'rect', x: inset + d, y: inset + d + t, w: t, h: h - (d + t) * 2, color },
    { k: 'rect', x: inset + w - d - t, y: inset + d + t, w: t, h: h - (d + t) * 2, color },
  ]
  const x = inset + 24 * U
  const tw = w - 48 * U
  // as large as the longest clause allows: "新 Mac 到手，/ 我会先做的 8 件事"
  const font = { ...T.cover.title.font, weight: 700 }
  const f = fontString(font, 100)
  const text = textOf(title)
  const widest = Math.max(...(text.match(/[^，：；、？！｜|]+[，：；、？！｜|]?/g) ?? [text]).map((c) => kit.measure.width(c, f)), 1)
  const n = Array.from(text).length
  const most = T.cover.title.size * (n <= 4 ? 1.75 : n <= 8 ? 1.26 : 1.1) * Math.min(1.15, s)
  const size = Math.max(T.cover.title.size * 0.72, Math.min(most, ((tw * 0.99) / widest) * 100))
  const by: TextStyle = { ...T.cover.sub, font: T.quote.font ?? T.cover.sub.font, size: 17 * U, align: 'center', color: T.body.color }
  const credit = kit.name ? kit.place([{ text: kit.name }], by, x, 0, tw) : null
  const maxH = h - (kit.date ? 100 : 74) * U - (credit ? credit.h + 20 * U : 0)
  const set = (size: number) => kit.place(title, { ...T.cover.title, font, size, lineHeight: 1.36, align: 'center' }, x, 0, tw, { balance: true })
  let head = set(size)
  for (let z = size; head.h > maxH && z > 8 * U; ) {
    z *= 0.92
    head = set(z)
  }
  const y = inset + 40 * U + Math.max(0, Math.min(maxH - head.h, H * 0.36 - head.h / 2 - inset - 40 * U))
  return [
    ...box(0, 2.4 * U),
    ...box(5 * U, 0.7 * U),
    ...shift(head.ops, y),
    ...(credit ? shift(credit.ops, y + head.h + 20 * U) : []),
    ...(kit.date ? kit.place([{ text: kit.date }], { ...by, font: T.cover.small.font, size: 12.5 * U }, x, inset + h - 42 * U, tw).ops : []),
  ]
}

/** A magazine: the title on top; below a heavy rule, who and when beside what it is about. */
function gridCover(kit: Kit, title: Run[], sub: Run[] | null, photo: Photo | null, top: number, bottom: number): Op[] {
  const { T, X, W, s, pageH: H } = kit
  const S = T.section!
  const small = T.cover.small
  const col = X + S.inset + S.gap
  const text = sub ? kit.place(sub, { ...scaled(T.cover.sub, s), align: 'left' }, col, 0, X + W - col, { rich: true }) : null
  const by = [kit.name, kit.date].filter(Boolean)
  const adv = small.size * small.lineHeight
  const at = bottom - Math.max(text?.h ?? 0, by.length * adv) - 18 * U
  const area = at - top - 26 * U
  const style = { ...T.cover.title, size: T.cover.title.size * Math.min(1.15, s) }
  const ops: Op[] = [{ k: 'rect', x: X, y: at, w: W, h: S.rule, color: S.line }]
  if (photo) {
    const cap = photo.caption ? kit.place([{ text: photo.caption }], { ...small, align: 'left' }, X, 0, W) : null
    const under = cap ? cap.h + 5 * U : 0
    const room = area - under + 8 * U
    const whole = W * ratioOf(kit, photo)
    const least = Math.min(whole, Math.max(whole * ENOUGH, room * 0.5))
    const head = posterTitle(kit, title, style, { w: W, h: room - least - 18 * U, max: style.size * 0.7 })
    const ph = Math.min(whole, room - head.h - 18 * U)
    const y = at - 18 * U - under - ph
    ops.push(...head.draw(X, top - 6 * U, style.color), framed(kit, photo, X, y, W, ph))
    if (cap) ops.push(...shift(cap.ops, y + ph + 5 * U))
  } else ops.push(...posterTitle(kit, title, style, { w: W, h: Math.min(area, H * 0.56), max: style.size }).draw(X, top - 6 * U, style.color))
  by.forEach((line, i) => ops.push(...kit.place([{ text: line }], small, X, at + 18 * U + i * adv, S.inset + S.gap).ops))
  if (text) ops.push(...shift(text.ops, at + 14 * U))
  return ops
}

/** A manual: the title on top, the steps to come at the foot. */
function contentsCover(kit: Kit, title: Run[], sub: Run[] | null, top: number, bottom: number): Op[] {
  const { T, X, W, s, pageH: H } = kit
  const S = T.section!
  const { blocks } = kit.input
  // a step without a heading is listed by its first words
  const heads = blocks.flatMap((b, i) => {
    if (!isSection(b) || !('runs' in b)) return []
    const next = blocks[i + 1]
    return [b.runs.length ? stripSectionNumber(b.runs) : next && 'runs' in next ? next.runs : []]
  })
  const listed = heads.length >= 2 && heads.length <= 9 ? heads : []
  const row = Math.min(38 * U, (H * 0.5) / Math.max(1, listed.length))
  const ss = scaled(T.cover.sub, s)
  const item: TextStyle = { ...ss, size: Math.min(16 * U, row * 0.44), lineHeight: 1, color: T.ink }
  const y0 = bottom - listed.length * row
  const ops: Op[] = []
  const f = fontString(item.font, item.size)
  listed.forEach((runs, i) => {
    const y = y0 + i * row
    ops.push({ k: 'rect', x: X, y, w: W, h: 2, color: S.line })
    ops.push(...kit.place([{ text: String(i + 1) }], { ...item, font: S.number.font, color: S.number.color }, X, y + (row - item.size) / 2, 30 * U).ops)
    // one line each: a long heading is cut, the card itself has it whole
    const x = X + 30 * U
    let t = textOf(runs).replace(/\n/g, ' ')
    if (kit.measure.width(t, f) > X + W - x) {
      while (t && kit.measure.width(t + '…', f) > X + W - x) t = Array.from(t).slice(0, -1).join('')
      t = t.replace(/[，。、；：,.;:]$/, '') + '…'
    }
    ops.push(...kit.place([{ text: t }], item, x, y + (row - item.size) / 2, W).ops)
  })
  const text = sub ? kit.place(sub, ss, X, 0, W, { rich: true }) : null
  const by = kit.name || kit.date
  const small = T.cover.small.size
  const room = y0 - top - (text ? text.h + 16 * U : 0) - (by && listed.length ? 48 : 30) * U
  const style = { ...T.cover.title, size: T.cover.title.size * Math.min(1.15, s) }
  const head = posterTitle(kit, title, style, { w: W, h: Math.max(60 * U, Math.min(room, H * 0.56)), max: style.size })
  const offset = !listed.length && tallCard(kit) ? Math.max(0, room - head.h) * 0.38 : 0
  ops.push(...head.draw(X, top - 6 * U + offset, style.color))
  if (text) ops.push(...shift(text.ops, top + head.h + 10 * U + offset))
  const at = listed.length ? y0 - small * 2.4 : bottom - small
  if (by) ops.push(...byline(kit, T.cover.small, X, baselineIn(at, small * T.cover.small.lineHeight, small), W))
  return ops
}

export function coverPage(kit: Kit, title: Run[], sub: Run[] | null, photo: Photo | null = null): Page {
  const { T, X, W, s, pageH: H } = kit
  const top = T.cardPadding.top
  const bottom = H - T.cardPadding.bottom
  const page = (ops: Op[]): Page => ({
    index: 0, total: 0, width: PAGE_WIDTH, height: H, ops, contentTop: 0, contentBottom: H, cover: true, num: 0, numTotal: 0, starts: [],
  })
  if (T.hero) return page(poster(kit, title, sub, H, undefined, photo).ops)
  if (T.talk) return page(talkCover(kit, title, sub, top, bottom))
  if (T.collage) return page(collageCover(kit, title, sub, top, bottom))
  if (T.form) return page(formCover(kit, title, sub, top, bottom))
  if (T.brackets) return page(bracketCover(kit, title, top, bottom))
  if (T.vertical) return page(coverAcross(kit, title))
  if (T.cover.kind === 'titlepage') return page(titlePage(kit, title))
  if (T.cover.kind === 'grid' && T.section) return page(gridCover(kit, title, sub, photo, top, bottom))
  if (T.cover.kind === 'contents' && T.section) return page(contentsCover(kit, title, sub, top, bottom))

  const ts = scaled(T.cover.title, Math.min(1.15, s))
  const ss = scaled(T.cover.sub, s)
  const subW = W * 0.9
  const subX = ss.align === 'center' ? X + (W - subW) / 2 : X
  const text = sub ? kit.place(sub, ss, subX, 0, subW, { rich: true }) : null
  // a long title gets smaller until there is air above and below it
  let head = kit.place(title, ts, X, 0, W, { balance: true })
  for (let k = 0.94; k > 0.55 && head.h + (text?.h ?? 0) > (bottom - top) * 0.74; k -= 0.06) head = kit.place(title, { ...ts, size: ts.size * k }, X, 0, W, { balance: true })
  const gap = text ? ts.size * 0.8 : 0
  const total = head.h + gap + (text?.h ?? 0)
  const y = T.cover.valign === 'top' ? top + 40 : T.cover.valign === 'bottom' ? bottom - total - 40 : (top + bottom - total) / 2
  const small = T.faded ? byline(kit, T.cover.small, X, bottom, W) : []
  return page([...shift(head.ops, y), ...shift(text?.ops ?? [], y + head.h + gap), ...small])
}
