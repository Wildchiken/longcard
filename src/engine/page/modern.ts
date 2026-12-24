import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { splitRuns } from '../structure'
import { PAGE_WIDTH, type Block, type ImageInfo, type Op, type Run } from '../types'
import { linesOf, type Made } from './handy'
import { HAN, U, baselineIn, scaled, shift, textOf, type Box, type Kit } from './kit'
import { isSpeaker } from './quotecard'

// Six pages of our own time: one strict left edge, large words against small
// ones, a photograph that runs off the sheet, flat colour. Each is read from the
// text as people type it: "夜车 - 小满", "老店照常：营业到晚上九点".

type Words = Extract<Block, { type: 'paragraph' }>
type Item = Extract<Block, { type: 'listItem' }>
type Photo = Extract<Block, { type: 'image' }>
type Place = { x: number; w: number }

const isTitle = (b: Block | undefined): b is Extract<Block, { type: 'heading' }> => b?.type === 'heading' && b.level === 1 && !b.quote
const isPlain = (b: Block | undefined): b is Words => b?.type === 'paragraph' && !b.quote && !b.say
/** in Chinese characters; two of others count as one */
export const long = (s: string) => Array.from(s).reduce((n, c) => n + (HAN.test(c) ? 1 : 0.5), 0)

/** How high one sheet is. */
const sheetOf = (kit: Kit) => (kit.cards ? kit.pageH : (PAGE_WIDTH * 4) / 3)
/** The edge of the page: small print and large words keep this far from it. */
const EDGE = 24 * U
const smallOf = (kit: Kit, color: string): TextStyle => ({ ...kit.T.modern!.small, color })

/** Large type is set a little closer than it comes. */
const TIGHT = 0.035
function large(kit: Kit, runs: Run[], style: TextStyle, x: number, y: number, w: number, balance = true) {
  const han = HAN.test(textOf(runs))
  const p = kit.place(runs, style, x, y, han ? w / (1 - TIGHT * 0.8) : w, { balance })
  if (!han) return p
  let line = NaN
  let taken = 0
  const ops = p.ops.map((op) => {
    if (op.k !== 'text') return op
    if (op.y !== line) taken = 0
    line = op.y
    const at = { ...op, x: op.x - taken * TIGHT * style.size }
    taken += Array.from(op.text).filter((c) => HAN.test(c) || /[，。、！？：；]/.test(c)).length
    return at
  })
  return { ...p, ops }
}

/** The size at which the longest word still has room on a line. */
function whole(kit: Kit, runs: Run[], style: TextStyle, w: number) {
  const font = fontString(style.font, 100)
  const widest = Math.max(0, ...(textOf(runs).match(/[^\s\u2e80-\u9fff\uff00-\uffef]+/g) ?? []).map((x) => kit.measure.width(x, font)))
  return widest ? Math.min(style.size, (w * 98) / widest) : style.size
}

/** The largest size, from `most` down to `least`, that takes no more than `lines` and stays within `h`. */
function fitted(kit: Kit, runs: Run[], style: TextStyle, x: number, w: number, o: { least: number; lines: number; h?: number }) {
  let size = whole(kit, runs, style, w)
  let p = large(kit, runs, { ...style, size }, x, 0, w)
  while ((p.lines > o.lines || p.h > (o.h ?? Infinity)) && size > o.least) {
    size = Math.max(o.least, size * 0.95)
    p = large(kit, runs, { ...style, size }, x, 0, w)
  }
  return { ...p, size }
}

/** Who at the left, when at the right, on one line. */
function topRow(kit: Kit, y: number, color: string): Op[] {
  const st = smallOf(kit, color)
  const { name, date } = kit
  return [
    ...(name ? kit.place([{ text: name }], st, EDGE, y, PAGE_WIDTH * 0.55).ops : []),
    ...(date ? kit.place([{ text: date }], { ...st, align: 'right' }, PAGE_WIDTH * 0.5, y, PAGE_WIDTH * 0.5 - EDGE).ops : []),
  ]
}

/** A photograph that fills a frame, cut at its edges as evenly as can be. */
function filled(src: string, info: ImageInfo, x: number, y: number, w: number, h: number): Op {
  const k = Math.max(w / info.width, h / info.height)
  const [iw, ih] = [info.width * k, info.height * k]
  return { k: 'image', x, y, w, h, src, cut: { from: (ih - h) * 0.5, h: ih, left: (iw - w) / 2, w: iw } }
}

/** The photograph near the beginning of a text, if it is large enough to open it. */
function opening(kit: Kit, blocks: Block[]) {
  const b = blocks.slice(0, 3).find((x): x is Photo => x.type === 'image' && !x.quote && (kit.input.image(x.src)?.width ?? 0) >= 500)
  return b ? { b, info: kit.input.image(b.src)! } : null
}

// ── one line ──

/** A sentence or two, with nothing else around them. */
export function isLine(blocks: Block[]) {
  const text = blocks.map((b) => ('runs' in b ? textOf(b.runs) : '')).join('')
  return blocks.length > 0 && blocks.length <= 4 && long(text) <= 80 && blocks.every((b, i) => b.type === 'paragraph' || (isTitle(b) && !i))
}

/** First what is said, then the rest of it, paler. */
function halves(blocks: Words[]): [Run[], Run[]] {
  const runs = blocks.flatMap((b, i) => (i ? [{ text: '\n' }, ...b.runs] : b.runs))
  const text = textOf(runs)
  const at = [/\n+/, /[。！？!?]["”’」』）)]*(?=\S)|[.!?]["”’)]*\s+/, /[，；：,;:]\s*(?=\S)/].map((r) => r.exec(text)).find((m) => m && m.index >= 2 && m.index < text.length - 2)
  if (!at) return [runs, []]
  const end = at.index + at[0].length
  const [a, z] = splitRuns(runs, end, 0)
  const trim = (r: Run[]) => r.map((x, i, all) => (i === all.length - 1 ? { ...x, text: x.text.replace(/\s+$/, '') } : x)).filter((x) => x.text)
  return [trim(a), z]
}

export function oneLine(kit: Kit, blocks: Block[]): Box[] {
  const { T, s, pad, W, X } = kit
  const M = T.modern!
  const head = isTitle(blocks[0]) ? blocks[0].runs : null
  const said = blocks.filter((b): b is Words => b.type === 'paragraph' && !isSpeaker(b, b.quote))
  const who = blocks.find((b): b is Words => isSpeaker(b, b.quote))
  const [dark, soft] = head ? [head, said.flatMap((b, i) => (i ? [{ text: '\n' }, ...b.runs] : b.runs))] : halves(said)
  const sheet = sheetOf(kit)
  const base = { ...T.headings[1], lineHeight: 1.2 }
  const from = who ? kit.place(who.runs.map((r, i) => (i ? r : { ...r, text: r.text.replace(/^\s*[—–-]{1,2}\s*/, '') })), { ...smallOf(kit, M.soft), size: 15 * U * Math.min(1.3, s) }, X, 0, W) : null
  const room = sheet - 130 * U - (from ? from.h + 18 * U : 0)
  let size = whole(kit, [...dark, { text: ' ' }, ...soft], { ...base, size: Math.min(84 * U, base.size * s) }, W)
  const set = () => {
    const a = large(kit, dark, { ...base, size, color: T.ink }, X - size * 0.03, 0, W)
    const b = soft.length ? large(kit, soft, { ...base, size, color: M.soft }, X - size * 0.03, a.h, W) : { ops: [], h: 0, lines: 0 }
    return { ops: [...a.ops, ...b.ops], h: a.h + b.h, lines: a.lines + b.lines }
  }
  let p = set()
  while ((p.h > room || p.lines > (size > 31 * U ? 5 : 9)) && size > 20 * U) {
    size *= 0.95
    p = set()
  }
  const end = sheet - pad.top - EDGE
  const low = end - (from ? from.h + 14 * U : 0) + size * 0.12
  return [{ h: sheet - pad.top - pad.bottom - 1, mt: 0, mb: 0, keep: false, quote: 0, at: blocks[0].at, ops: [...topRow(kit, EDGE - pad.top, T.ink), ...shift(p.ops, low - p.h), ...(from ? shift(from.ops, end - from.h) : [])] }]
}

// ── an essay ──

/** Beside the text, in the left column: who and when. */
function aside(kit: Kit, w: number, y = 0): Box {
  const { T, X } = kit
  const st = smallOf(kit, T.ink)
  const ops: Op[] = []
  let h = y
  for (const [text, color] of [[kit.name, T.ink], [kit.date, T.modern!.soft]]) {
    if (!text) continue
    const wide = kit.measure.width(text, fontString(st.font, st.size))
    const p = kit.place([{ text }], { ...st, color, size: text === kit.date ? st.size * Math.min(1, w / wide) : st.size }, X, h, w + 2 * U)
    ops.push(...p.ops)
    h += p.h
  }
  return { h: 0, mt: 0, mb: 0, keep: true, quote: 0, ops, reach: h }
}

export function essay(kit: Kit, blocks: Block[]): Made & { at: Place } {
  const { T, X, W, s } = kit
  const own: Made['own'] = new Map()
  const boxes: Box[] = []
  const title = isTitle(blocks[0]) ? blocks[0] : null
  const rest = title ? blocks.slice(1) : blocks
  const size = rest.reduce((n, b) => n + ('runs' in b ? long(textOf(b.runs)) : 40), 0)
  // a long text needs the room more than the page does
  const inset = (size > 700 ? 72 : 96) * U
  if (title) {
    const square = kit.cards && kit.settings.ratio === '1:1'
    const style = { ...T.headings[1], size: T.headings[1].size * Math.min(1.25, s) * (square ? 0.8 : 1), lineHeight: 1.12 }
    const n = long(textOf(title.runs))
    const p = fitted(kit, title.runs, style, X - 2 * U, W, { least: 30 * U, lines: n <= 10 ? 2 : 3 })
    boxes.push({ h: p.h, mt: 0, mb: T.headings[1].after * s, keep: true, quote: 0, ops: p.ops, at: title.at })
  }
  if (rest.length) boxes.push(aside(kit, inset - 12 * U, T.body.size * s * (T.body.lineHeight - 1.55) * 0.5))
  else if (kit.name || kit.date) boxes.push({ ...aside(kit, W), reach: undefined, h: 40 * U })
  return { boxes, rest, own, at: { x: X + inset, w: W - inset } }
}

// ── a photograph and a few words ──

export function captioned(kit: Kit, blocks: Block[]): Made & { at: Place } {
  const { T, X, s, pad, cards, pageH } = kit
  const M = T.modern!
  const own: Made['own'] = new Map()
  const col = 88 * U
  const at = { x: col, w: PAGE_WIDTH - col - EDGE }
  const title = isTitle(blocks[0]) ? blocks[0] : null
  let rest = title ? blocks.slice(1) : blocks
  const shot = opening(kit, rest)
  const boxes: Box[] = []
  const left = smallOf(kit, T.ink)
  const { name, date } = kit
  const dated = (y: number) => (date ? kit.place([{ text: date }], { ...left, color: M.soft, size: Math.min(left.size, (left.size * (col - EDGE - 12 * U)) / kit.measure.width(date, fontString(left.font, left.size))) }, X, y, col) .ops : [])
  const style = { ...T.headings[1], size: T.headings[1].size * Math.min(1.2, s), lineHeight: 1.16 }
  const head = title ? fitted(kit, title.runs, style, at.x - 1 * U, at.w, { least: 22 * U, lines: 2 }) : null
  if (shot) {
    rest = rest.filter((b) => b !== shot.b)
    const w = PAGE_WIDTH - col
    const whole = (w * shot.info.height) / shot.info.width
    const words = rest.reduce((n, b) => n + ('runs' in b ? long(textOf(b.runs)) : 60), 0)
    const sheet = sheetOf(kit)
    const want = sheet * (cards ? Math.max(0.4, (sheet < PAGE_WIDTH * 1.2 && words ? 0.5 : 0.68) - (head ? head.h / sheet - 0.08 : -0.1) - Math.max(0, words - 34) * 0.0024) : 0.66)
    // cut a little to suit the page, never by much
    const h = Math.round(Math.min(Math.max(want, whole * 0.72), whole * 1.42, cards ? pageH * 0.74 : Infinity))
    const ops: Op[] = [filled(shot.b.src, shot.info, col, -pad.top, w, h), ...(name ? kit.place([{ text: name }], left, X, EDGE - pad.top, col - EDGE - 8 * U).ops : [])]
    let y = h - pad.top + 18 * U
    if (shot.b.caption) {
      const p = kit.place([{ text: shot.b.caption }], { ...left, color: M.soft }, at.x, y - 8 * U, at.w)
      ops.push(...p.ops)
      y += p.h
    }
    if (head) {
      ops.push(...shift(head.ops, y), ...dated(y + (head.size * 1.16 - left.size * left.lineHeight) * 0.5 + 2 * U))
      y += head.h
    } else ops.push(...dated(y + 2 * U))
    boxes.push({ h: Math.max(1, y), mt: 0, mb: (head ? 8 : 0) * U * s, keep: rest.length > 0, quote: 0, ops, at: title?.at ?? shot.b.at })
  } else {
    // without one, the words keep to the same column
    const ops: Op[] = name ? kit.place([{ text: name }], left, X, 5 * U, col - EDGE - 8 * U).ops : []
    const h = name ? left.size * left.lineHeight * Math.ceil(kit.measure.width(name, fontString(left.font, left.size)) / (col - EDGE - 8 * U)) + 5 * U : 5 * U
    ops.push(...dated(h))
    if (head) boxes.push({ h: 0, mt: 0, mb: 0, keep: true, quote: 0, ops, reach: h + 20 * U }, { h: head.h, mt: 0, mb: 14 * U * s, keep: rest.length > 0, quote: 0, ops: head.ops, at: title!.at })
    else boxes.push({ h: 0, mt: 0, mb: 0, keep: true, quote: 0, ops, reach: h + 20 * U })
  }
  return { boxes, rest, own, at }
}

// ── songs, books, films ──

const PARTS = [/^(《[^》]+》|「[^」]+」|“[^”]+”)\s*[-—–·/|｜,，:：]*\s*(.*)$/, /^(.+?)(?:\s+[-—–/|｜·]{1,2}\s+|\s*[—–]{1,2}\s*|\s*[｜|]\s*|\t+| {2,}|　+)(.+)$/]

/** "夜车 - 小满", "《呼兰河传》萧红" → what it is called, and whose it is */
export function namedIn(line: string): { name: string; by: string } | null {
  const s = line.trim()
  for (const r of PARTS) {
    const m = r.exec(s)
    if (m && m[2].trim() && long(m[1]) <= 24 && long(m[2]) <= 18 && !/[。！？!?]$/.test(s)) return { name: m[1].replace(/^[《「“](.+)[》」”]$/, '$1').trim(), by: m[2].trim() }
  }
  return null
}

const rowsIn = (b: Block): Run[][] => {
  if (b.type === 'listItem' && !b.quote && !b.depth) return linesOf(b.runs).slice(0, 1)
  if (!isPlain(b)) return []
  const lines = linesOf(b.runs)
  return lines.length && lines.every((l) => namedIn(textOf(l))) ? lines : []
}
/** How many lines of a text name a song, a book, a film. */
export const countNamed = (blocks: Block[]) => blocks.reduce((n, b) => n + rowsIn(b).filter((l) => namedIn(textOf(l))).length, 0)
/** Names and little else: an article with a list in it is something else. */
export function isRoll(blocks: Block[]) {
  const rows = blocks.flatMap(rowsIn)
  const others = blocks.filter((b) => b.type !== 'heading' && b.type !== 'hr' && !rowsIn(b).length)
  return rows.length >= 2 && others.length <= rows.length && rows.every((r) => long(textOf(r)) <= 36) && others.every((b) => 'runs' in b && !b.quote && long(textOf(b.runs)) <= 60)
}

export function roll(kit: Kit, blocks: Block[]): Made {
  const { T, X, W, s, measure } = kit
  const M = T.modern!
  const own: Made['own'] = new Map()
  const title = isTitle(blocks[0]) ? blocks[0] : null
  const rest = title ? blocks.slice(1) : blocks
  const rows = rest.flatMap((b) => rowsIn(b).map((l) => namedIn(textOf(l)) ?? { name: textOf(l).trim().replace(/^《([^《》]+)》$/, '$1'), by: '' }))
  const small = smallOf(kit, M.soft)
  const boxes: Box[] = []
  // at the top, in small print: what this is, and how many
  const t = title ? kit.place(title.runs, { ...small, color: T.ink, size: small.size * 1.16 }, X, 0, W * 0.8) : null
  const count = kit.place([{ text: String(rows.length) }], { ...small, size: small.size * 1.16, align: 'right' }, X, 0, W)
  const who = [kit.name, kit.date].filter(Boolean).join('　')
  const w = who ? kit.place([{ text: who }], small, X, t?.h ?? 0, W * 0.8) : null
  boxes.push({ h: Math.max(count.h, (t?.h ?? 0) + (w?.h ?? 0)), mt: 0, mb: 26 * U, keep: true, quote: 0, ops: [...(t?.ops ?? []), ...count.ops, ...(w?.ops ?? [])], at: title?.at })

  const by = { ...T.body, size: 13 * U * Math.min(1.25, s), lineHeight: 1.4, color: M.soft }
  const byFont = fontString(by.font, by.size)
  const beside = (x: string) => (x ? Math.min(W * 0.42, measure.width(x, byFont)) + 14 * U : 0)
  const name = { ...T.headings[1], lineHeight: 1.34 }
  const widest = Math.max(...rows.map((r) => measure.width(r.name, fontString(name.font, 100)) / 100 / (W - beside(r.by))))
  // all of one size: the longest name still has a line to itself, unless it is a sentence
  const most = T.headings[1].size * s * Math.min(1, Math.max(0.62, (((kit.cards ? kit.pageH : PAGE_WIDTH * 1.6) - 150 * U) / rows.length) / (T.headings[1].size * s * 1.34)))
  const size = Math.max(Math.min(most, 21 * U * Math.min(1, s)), Math.min(most, 1 / widest))
  let first = true
  let seen = 0
  for (const b of rest) {
    const lines = rowsIn(b)
    if (!lines.length) {
      if (b.type === 'heading') {
        const st = { ...small, size: small.size * 1.08 }
        const set = kit.textBoxes(b.runs, st, { x: X, w: W, st: kit.styler(st, { rich: false }), mt: seen ? 24 * U * s : 0, mb: 5 * U * s, keepAll: true, quote: 0 })
        if (first) {
          set[0].foot = true
          first = false
        }
        own.set(b, set)
      } else if (seen && 'runs' in b && !b.quote && (b.type === 'listItem' || isPlain(b)) && long(textOf(b.runs)) <= 60) {
        // a word about the one above
        const st = { ...by, lineHeight: 1.6 }
        own.set(b, kit.textBoxes(b.runs, st, { x: X, w: W * 0.86, st: kit.styler(st, { rich: false }), mt: 0, mb: 8 * U * s, quote: 0 }))
      }
      continue
    }
    own.set(b, lines.map(() => {
      const row = rows[seen++]
      const p = large(kit, [{ text: row.name }], { ...name, size }, X - size * 0.03, 0, W - beside(row.by) + size * 0.04, false)
      const ops = [...p.ops]
      if (row.by) {
        const q = kit.place([{ text: row.by }], { ...by, align: 'right' }, X + W * 0.56, 0, W * 0.44)
        // on the line of the name
        ops.push(...shift(q.ops, baselineIn(0, size * 1.34, size) - baselineIn(0, by.size * 1.4, by.size)))
      }
      const box: Box = { h: p.h, mt: 0, mb: 0, keep: false, quote: 0, ops, foot: first || undefined }
      first = false
      return box
    }))
  }
  return { boxes, rest, own }
}

// ── a photograph as a cover ──

export function film(kit: Kit, blocks: Block[]): Made {
  const { T, X, W, s, pad, cards } = kit
  const own: Made['own'] = new Map()
  const title = isTitle(blocks[0]) ? blocks[0] : null
  let rest = title ? blocks.slice(1) : blocks
  const shot = opening(kit, rest)
  if (shot) rest = rest.filter((b) => b !== shot.b)
  if (!shot && !title) return { boxes: [], rest, own }
  // a few words go on the picture, or none
  let n = 0
  let used = 0
  while (isPlain(rest[used]) && (n += long(textOf((rest[used] as Words).runs))) <= 64) used++
  const words = rest.slice(0, used) as Words[]
  rest = rest.slice(used)
  const ratio = shot ? shot.info.height / shot.info.width : 4 / 3
  const sheet = cards ? sheetOf(kit) : Math.round(PAGE_WIDTH * Math.min(1.6, Math.max(4 / 3, ratio)))
  const ink = shot ? '#FFFFFF' : T.ink
  const small: TextStyle = { ...T.body, size: 14.5 * U * Math.min(1.25, s), lineHeight: 1.62, color: shot ? 'rgba(255,255,255,0.9)' : T.body.color, justify: false }
  const text = words.length ? kit.place(words.flatMap((b, i) => (i ? [{ text: '\n' }, ...b.runs] : b.runs)), small, X, 0, W, { balance: true }) : null
  const len = title ? long(textOf(title.runs)) : 0
  const style = { ...T.headings[1], size: T.headings[1].size * Math.min(1.2, s) * (sheet < PAGE_WIDTH * 1.2 ? 0.76 : 1), lineHeight: 1.12, color: ink }
  const at = (lines: number) => fitted(kit, title!.runs, style, X - 4 * U, W + 6 * U, { least: 30 * U, lines, h: sheet * 0.5 })
  // on one line if that costs little of its size
  const line = title ? at(1) : null
  const head = line && (line.lines > 1 || line.size < style.size * 0.6) ? at(len <= 10 ? 2 : 3) : line
  const end = sheet - pad.top - EDGE - (cards && rest.length ? 8 * U : 0)
  const textAt = end - (text?.h ?? 0)
  const headAt = textAt - (text ? 10 * U : -6 * U) - (head?.h ?? 0)
  const ops: Op[] = []
  if (shot) {
    const from = Math.max(sheet * 0.3, headAt + pad.top - 70 * U)
    ops.push(filled(shot.b.src, shot.info, 0, -pad.top, PAGE_WIDTH, sheet), {
      k: 'fn', x: 0, y: -pad.top, h: sheet,
      fn: (ctx) => {
        const shade = (y0: number, y1: number, a: number, b: number) => {
          const g = ctx.createLinearGradient(0, y0, 0, y1)
          g.addColorStop(0, `rgba(4,10,18,${a})`)
          g.addColorStop(1, `rgba(4,10,18,${b})`)
          ctx.fillStyle = g
          ctx.fillRect(0, y0, PAGE_WIDTH, y1 - y0)
        }
        shade(0, sheet * 0.24, 0.46, 0)
        shade(from, sheet, 0, 0.74)
      },
    })
  }
  ops.push(...topRow(kit, EDGE - pad.top, ink), ...(head ? shift(head.ops, headAt) : []), ...(text ? shift(text.ops, textAt) : []))
  const over = !cards && rest.length > 0
  return { boxes: [{ h: sheet - pad.top - (over ? 0 : pad.bottom + 1), mt: 0, mb: over ? 30 * U : 0, keep: false, quote: 0, ops, bare: true, at: title?.at ?? shot?.b.at, full: cards }], rest, own }
}

// ── a few things ──

interface Thing {
  head: Run[]
  text: Run[][]
  at?: string
}

const COLON = /^([^：:]{2,36})(?:：|:(?=\s))\s*(?=\S)/

/** What a page of a few things holds: sections of a few words each, or a list. */
export function thingsOf(blocks: Block[]): { intro: Block[]; things: Thing[]; rest: Block[] } | null {
  const heads = blocks.filter((b) => b.type === 'heading' && b.level === 2 && !b.quote).length
  const intro: Block[] = []
  const things: Thing[] = []
  let i = isTitle(blocks[0]) ? 1 : 0
  if (heads >= 2) {
    for (; blocks[i].type !== 'heading'; i++) intro.push(blocks[i])
    for (; i < blocks.length && blocks[i].type !== 'hr' && blocks[i].type !== 'pagebreak'; i++) {
      const b = blocks[i]
      if (b.type === 'heading' && b.level === 2) things.push({ head: b.runs, text: [], at: b.at })
      else if ((isPlain(b) || (b.type === 'listItem' && !b.quote)) && things.length) things[things.length - 1].text.push(b.runs)
      else return null
    }
  } else {
    for (; i < blocks.length && isPlain(blocks[i]); i++) intro.push(blocks[i])
    for (; blocks[i]?.type === 'listItem' && !blocks[i].quote; i++) {
      const b = blocks[i] as Item
      if (b.depth) {
        if (!things.length) return null
        things[things.length - 1].text.push(b.runs)
        continue
      }
      const [first, ...more] = linesOf(b.runs)
      if (!first) return null
      const m = COLON.exec(textOf(first))
      const colon = m && long(m[1]) <= 16 ? m : null
      const [head, tail] = colon ? splitRuns(first, colon[0].length, 0) : [first, []]
      things.push({ head: colon ? [{ text: colon[1] }] : head, text: [...(tail.length ? [tail] : []), ...more], at: b.at })
    }
  }
  if (blocks[i]?.type === 'hr') i++
  const small = things.every((t) => long(textOf(t.head)) <= 24 && t.text.reduce((n, r) => n + long(textOf(r)), 0) <= 96)
  return things.length >= 2 && things.length <= 12 && small && intro.every((b) => isPlain(b)) ? { intro, things, rest: blocks.slice(i) } : null
}

export function tiles(kit: Kit, blocks: Block[]): Made {
  const { T, X, W, s, cards, pageH, pad } = kit
  const M = T.modern!
  const own: Made['own'] = new Map()
  const found = thingsOf(blocks)!
  const boxes: Box[] = []
  const title = isTitle(blocks[0]) ? blocks[0] : null
  const square = cards && kit.settings.ratio === '1:1'
  let top = 0
  if (title) {
    const style = { ...T.headings[1], size: T.headings[1].size * Math.min(1.2, s) * (square ? 0.8 : 1), lineHeight: 1.14 }
    const p = fitted(kit, title.runs, style, X - 1 * U, W, { least: 24 * U, lines: 2 })
    top = p.h + 16 * U
    boxes.push({ h: p.h, mt: 0, mb: 16 * U, keep: true, quote: 0, ops: p.ops, at: title.at })
  }
  for (const b of found.intro as Words[]) {
    const body = { ...scaled(T.body, s), color: T.body.color }
    const set = kit.textBoxes(b.runs, body, { x: X, w: W, st: kit.styler(body, { rich: true }), mt: 0, mb: 14 * U, keepAll: true, quote: 0 })
    top += set.reduce((h, x) => h + x.h, 0) + 14 * U
    boxes.push(...set)
  }
  // the first across the page, then two by two; one that is left over goes across
  const GAP = 8 * U
  const half = (W - GAP) / 2
  const { things } = found
  const rows: Thing[][] = [[things[0]]]
  for (let i = 1; i < things.length; i += rows[rows.length - 1].length) rows.push(i + 1 < things.length && things.length !== 2 ? [things[i], things[i + 1]] : [things[i]])
  const px = 14 * U
  const num = smallOf(kit, T.ink)
  const headStyle = { ...T.headings[1], size: 20 * U * s, lineHeight: 1.26 }
  const textStyle = { ...T.body, size: 13.5 * U * s, lineHeight: 1.55, justify: false }
  let index = 0
  const made = rows.map((row, r) => {
    const w = row.length > 1 ? half : W
    const inks = r ? { ink: T.ink, soft: T.body.color, fill: M.fill } : { ink: M.onAccent, soft: M.onAccent, fill: M.accent }
    const set = row.map((t) => {
      const h = large(kit, t.head, { ...headStyle, size: whole(kit, t.head, headStyle, w - px * 2), color: inks.ink }, 0, 0, w - px * 2)
      const parts = t.text.map((x) => kit.place(x, { ...textStyle, color: inks.soft }, 0, 0, w - px * 2, { balance: false }))
      return { t, h, parts, n: ++index, size: h.h + (parts.length ? 4 * U : 0) + parts.reduce((a, p) => a + p.h, 0) }
    })
    const least = Math.max(...set.map((x) => x.size)) + 14 * U + num.size * 1.5 + 14 * U + 13 * U
    return { w, inks, set, least, want: Math.max(least, (row.length > 1 ? 132 : r ? 112 : 160) * U * Math.min(1, s)) }
  })
  // on a card they share what room there is
  const sum = (k: 'least' | 'want') => made.reduce((a, m) => a + m[k], 0) + GAP * (made.length - 1)
  const room = pageH - pad.top - pad.bottom - top - 1
  const one = cards && !found.rest.length && sum('least') <= room
  const heights = made.map((m) => (!cards ? m.want : one ? (sum('want') <= room ? m.want + Math.min((room - sum('want')) / made.length, m.want * 0.9) : m.least + ((room - sum('least')) * m.least) / (sum('least') - GAP * (made.length - 1))) : Math.min(m.want, Math.max(m.least, (pageH - pad.top - pad.bottom) * 0.4))))
  made.forEach((m, r) => {
    const h = heights[r]
    const ops: Op[] = []
    m.set.forEach((x, k) => {
      const at = X + k * (half + GAP)
      ops.push({ k: 'rect', x: at, y: 0, w: m.w, h, color: m.inks.fill, r: 4 * U })
      ops.push(...kit.place([{ text: String(x.n) }], { ...num, color: m.inks.soft }, at + px, 11 * U, m.w).ops)
      let y = h - 13 * U - x.size
      const put = (list: Op[], dy: number) => ops.push(...list.map((o) => ({ ...o, x: o.x + at + px, y: o.y + dy })))
      put(x.h.ops, y)
      y += x.h.h + (x.parts.length ? 4 * U : 0)
      for (const p of x.parts) {
        put(p.ops, y)
        y += p.h
      }
    })
    boxes.push({ h, mt: r ? GAP : 0, mb: r === made.length - 1 && found.rest.length ? 24 * U : 0, keep: false, quote: 0, ops, at: m.set[0].t.at })
  })
  return { boxes, rest: found.rest, own }
}
