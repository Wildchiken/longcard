import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { titleWays, type Line } from '../linebreak'
import { PAGE_WIDTH, type Op, type Page, type Run } from '../types'
import { collageCover } from './collage'
import { formCover } from './form'
import { talkCover } from './talk'
import { HAN, U, isSection, readingTime, scaled, stripSectionNumber, textOf, type Kit } from './kit'

// The first card. Each kind of page opens its own way: a book has a title
// page, a poster fills the sheet, a manual lists its steps.

/**
 * Set a title as large as the space allows, every line filled to the measure,
 * the way posters are set: short lines come out bigger than long ones.
 */
export function posterTitle(kit: Kit, title: Run[], style: TextStyle, box: { w: number; h: number; max: number }) {
  const probe = { ...style, size: 100 }
  const st = kit.styler(probe, { rich: false })
  const leading = HAN.test(textOf(title)) ? 1.14 : 1.02
  type Set = { lines: { line: Line; size: number }[]; h: number }
  let best: (Set & { score: number }) | null = null
  const ways = titleWays(title, { maxWidth: Infinity, size: 100, fontOf: st.font, measure: kit.measure }, 6)
  for (const way of ways) {
    if (!way) continue
    const n = way.lines.length
    // the line end does the comma's work
    const set = way.lines.map((l) => {
      const last = l.atoms[l.atoms.length - 1]
      const text = last?.text.replace(/[，,、]$/, '')
      if (!last || text === last.text) return l
      const w = text ? kit.measure.width(text, st.font(title[last.run])) : 0
      return { ...l, atoms: [...l.atoms.slice(0, -1), { ...last, text, w }], width: last.x + w }
    })
    const fit = set.map((l) => Math.min(box.max, (box.w / l.width) * 100))
    const least = Math.min(...fit)
    let sizes = fit.map((z) => Math.min(z, least * 1.8))
    const h = sizes.reduce((a, z) => a + z * leading, 0)
    if (h > box.h) sizes = sizes.map((z) => (z * box.h) / h)
    const ink = set.reduce((a, l, i) => a + (l.width / 100) * sizes[i] ** 2, 0)
    // lines that stop short of the margin waste the sheet
    const reach = set.reduce((a, l, i) => a + (l.width / 100) * sizes[i], 0) / (n * box.w)
    const score = ink * reach ** 1.6 * (way.bad ? 0.35 : 1)
    if (!best || score > best.score * 1.04) best = { score, h: Math.min(h, box.h), lines: set.map((line, i) => ({ line, size: sizes[i] })) }
  }
  const draw = (x: number, y: number, color: string): Op[] => {
    const ops: Op[] = []
    for (const { line, size } of best!.lines) {
      const k = size / 100
      const big = { ...line, atoms: line.atoms.map((a) => ({ ...a, x: a.x * k, w: a.w * k })), width: line.width * k }
      ops.push(...kit.lineOps(big, title, x, y, size * leading, size, kit.styler({ ...style, size }, { rich: false, color })))
      y += size * leading
    }
    return ops
  }
  return { h: best!.h, lines: best!.lines, draw }
}

/** The poster: a sheet of colour with the title filling it. Without a fixed
 *  height it is as tall as its words need. */
export function poster(kit: Kit, title: Run[], sub: Run[] | null, height?: number, room = 330 * U): { ops: Op[]; h: number } {
  const { X, W, T, s, measure } = kit
  const H = T.hero!
  const kf = fontString(H.kicker.font, H.kicker.size)
  const meta = scaled(H.meta, s)
  const foot = kit.place(sub ?? [{ text: readingTime(kit.input.blocks) }], meta, X, 0, sub ? W * 0.86 : W)
  const top = H.inset + H.kicker.size + 26 * U
  const gap = 40 * U
  const head = posterTitle(kit, title, T.headings[1], {
    w: W,
    h: height ? height - top - gap - foot.h - H.inset : room,
    max: T.headings[1].size * 2.15 * s,
  })
  const h = height ?? top + head.h + gap + foot.h + H.inset
  const ops: Op[] = [{ k: 'rect', x: 0, y: 0, w: PAGE_WIDTH, h, color: H.color }]
  const ky = H.inset + H.kicker.size * 0.8
  if (kit.name) ops.push({ k: 'text', x: X, y: ky, text: kit.name, font: kf, color: H.kicker.color })
  if (kit.date) ops.push({ k: 'text', x: X + W - measure.width(kit.date, kf), y: ky, text: kit.date, font: kf, color: H.kicker.color })
  ops.push(...head.draw(X, top, H.title))
  ops.push(...foot.ops.map((o) => ({ ...o, y: o.y + h - H.inset - foot.h })))
  return { ops, h }
}

export function coverPage(kit: Kit, title: Run[], sub: Run[] | null): Page {
  const { T, X, W, s, pageH: H } = kit
  const page = (ops: Op[]): Page => ({
    index: 0, total: 0, width: PAGE_WIDTH, height: H, ops, contentTop: 0, contentBottom: H, cover: true, num: 0, numTotal: 0,
  })
  if (T.hero) return page(poster(kit, title, sub, H).ops)

  const ts = scaled(T.cover.title, Math.min(1.15, s))
  const ss = scaled(T.cover.sub, s)
  const small = T.cover.small
  const top = T.cardPadding.top
  const bottom = H - T.cardPadding.bottom

  if (T.talk) return page(talkCover(kit, title, sub, top, bottom))
  if (T.collage) return page(collageCover(kit, title, sub, top, bottom))
  if (T.form) return page(formCover(kit, title, sub, top, bottom))

  if (T.cover.kind === 'titlepage') {
    // a book opens on its title and author, high on an empty page
    // sized so that a clause is never cut: "新 Mac 到手，/ 我会先做的 8 件事"
    const f = fontString(ts.font, ts.size)
    const widest = Math.max(...(textOf(title).match(/[^，：；、？！]+[，：；、？！]?/g) ?? ['']).map((c) => kit.measure.width(c, f)))
    const k = Math.max(0.7, Math.min(1, (W * 0.98) / widest))
    const head = kit.place(title, { ...ts, size: ts.size * k, align: 'center' }, X, H * 0.2, W, { balance: true })
    const ops = [...head.ops]
    if (kit.name) ops.push(...kit.place([{ text: kit.name }], { ...ss, align: 'center', color: T.body.color }, X, H * 0.2 + head.h + 22 * U, W).ops)
    if (kit.date) ops.push(...kit.place([{ text: kit.date }], { ...small, align: 'center' }, X, bottom - small.size, W).ops)
    return page(ops)
  }

  if (T.cover.kind === 'grid' && T.section) {
    // the title on top; below a heavy rule, who and when beside what it is about
    const S = T.section
    const col = X + S.inset + S.gap
    const text = sub ? kit.place(sub, { ...ss, align: 'left' }, col, 0, X + W - col, { rich: true }) : null
    const y = Math.max(H * 0.56, 0)
    const at = Math.min(y, bottom - (text?.h ?? 0) - 18 * U)
    const head = posterTitle(kit, title, ts, { w: W, h: at - top - 26 * U, max: ts.size })
    const ops: Op[] = [...head.draw(X, top - 6 * U, ts.color), { k: 'rect', x: X, y: at, w: W, h: S.rule, color: S.line }]
    let ry = at + 18 * U
    for (const line of [kit.name, kit.date].filter(Boolean)) {
      ops.push(...kit.place([{ text: line }], small, X, ry, S.inset).ops)
      ry += small.size * small.lineHeight
    }
    if (text) ops.push(...text.ops.map((o) => ({ ...o, y: o.y + at + 14 * U })))
    return page(ops)
  }

  if (T.cover.kind === 'contents' && T.section) {
    // the steps to come, listed at the foot
    const heads = kit.input.blocks.filter(isSection).map((b) => stripSectionNumber('runs' in b ? b.runs : []))
    const listed = heads.length >= 2 && heads.length <= 9 ? heads : []
    const row = Math.min(38 * U, (H * 0.5) / Math.max(1, listed.length))
    const item: TextStyle = { ...ss, size: Math.min(16 * U, row * 0.44), lineHeight: 1, color: T.ink }
    const nf = { ...T.section.number.font }
    const y0 = bottom - listed.length * row
    const ops: Op[] = []
    listed.forEach((runs, i) => {
      const y = y0 + i * row
      ops.push({ k: 'rect', x: X, y, w: W, h: 2, color: T.section!.line })
      ops.push(...kit.place([{ text: String(i + 1) }], { ...item, font: nf, color: T.section!.number.color }, X, y + (row - item.size) / 2, 30 * U).ops)
      // one line each: a long heading is cut, the card itself has it whole
      const x = X + 30 * U
      const f = fontString(item.font, item.size)
      let t = textOf(runs)
      if (kit.measure.width(t, f) > X + W - x) {
        while (t && kit.measure.width(t + '…', f) > X + W - x) t = Array.from(t).slice(0, -1).join('')
        t += '…'
      }
      ops.push(...kit.place([{ text: t }], item, x, y + (row - item.size) / 2, W).ops)
    })
    const text = sub ? kit.place(sub, ss, X, 0, W, { rich: true }) : null
    const room = y0 - top - (text ? text.h + 16 * U : 0) - 30 * U
    const head = posterTitle(kit, title, ts, { w: W, h: Math.max(60 * U, room), max: ts.size })
    ops.push(...head.draw(X, top - 6 * U, ts.color))
    if (text) ops.push(...text.ops.map((o) => ({ ...o, y: o.y + top + head.h + 10 * U })))
    if (!listed.length) {
      const by = [kit.name, kit.date].filter(Boolean).join('  ·  ')
      if (by) ops.push(...kit.place([{ text: by }], small, X, bottom - small.size, W).ops)
    }
    return page(ops)
  }

  const head = kit.place(title, ts, X, 0, W, { balance: true })
  const subW = W * 0.9
  const subX = ss.align === 'center' ? X + (W - subW) / 2 : X
  const text = sub ? kit.place(sub, ss, subX, 0, subW, { rich: true }) : null
  const gap = text ? ts.size * 0.8 : 0
  const total = head.h + gap + (text?.h ?? 0)
  const y = T.cover.valign === 'top' ? top + 40 : T.cover.valign === 'bottom' ? bottom - total - 40 : (top + bottom - total) / 2
  return page([
    ...head.ops.map((o) => ({ ...o, y: o.y + y })),
    ...(text?.ops ?? []).map((o) => ({ ...o, y: o.y + y + head.h + gap })),
  ])
}
