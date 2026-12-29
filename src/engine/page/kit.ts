import type { FontSpec, TextStyle, Theme } from '../../themes/types'
import { fontString } from '../fonts'
import { balanceTitle, breakBalanced, breakLines, type Line } from '../linebreak'
import { wordsOf } from '../parse'
import { PAGE_WIDTH, pageHeight, type Block, type DocSettings, type ImageInfo, type Measurer, type Op, type Run } from '../types'

// What every part of a page is made with: the measures of this page, and the
// way a line of text becomes drawing instructions.

export interface LayoutInput {
  blocks: Block[]
  theme: Theme
  settings: DocSettings
  measure: Measurer
  image: (src: string) => ImageInfo | undefined
  /** formatted date for the line under the title */
  date?: string
}

/** CSS pixels on a 360 px phone → page units */
export const U = PAGE_WIDTH / 360

/** One piece of the page that is never split, stacked from top to bottom. */
export interface Box {
  h: number
  mt: number
  mb: number
  /** stays on the same card as the next box */
  keep: boolean
  quote: number
  ops: Op[]
  brk?: boolean
  /** where a page has room left, this and what follows go down towards its foot */
  foot?: boolean
  /** no page number on this card */
  bare?: boolean
  /** takes a whole card */
  full?: boolean
  /** drawn at the foot of the page it is on, `y` counted from there; a sheet longer than `least` has it that far down */
  base?: { ops: Op[]; least: number }
  /** the first box of a block: its place in the text */
  at?: string
  /** which block it is part of, which box of that block, and of how many */
  blk?: number
  k?: number
  n?: number
  /** a heading of this level ends here */
  head?: 2 | 3
  /** part of a list: 1 for its first item and its last */
  item?: 1 | 2
  /** the line ends with a full stop */
  stop?: boolean
  /** belongs with the next box, but not at any price */
  tie?: number
  /** the same, no higher than this (pictures); `least` is how small it may get, as a share */
  fit?: (maxH: number) => Box
  least?: number
  /** the number of a step, larger where its card has room */
  grow?: (maxH: number, picture: boolean) => Box
  /** room inside a cell that may open up */
  pads?: number
  /** the column this box sits in, for quote marks that span boxes */
  cx?: number
  cw?: number
  /** something in the rail beside the text: how far down it reaches */
  reach?: number
  /** goes across the rail too, so it starts below whatever is in it */
  span?: boolean
  /** drawn only when the box is not the first on its page */
  topRule?: Op[]
  /** comes again above the box when it is the first on its card: the head of a table */
  again?: { h: number; ops: Op[] }
  /** drawn only when the box is the last on its card and its block goes on overleaf */
  closes?: Op[]
  /** starts a band of its own: which one, from 1 */
  band?: number
  /** ends the sections: below the rail, and on plain paper again */
  clear?: boolean
  /** drawn behind the boxes that share it, as one shape: a speech bubble, a form.
   *  Cut inside a turn or a cell, it reaches `bleed` past the text on either side,
   *  and `lead` (the space above this part) is dropped where a card begins. */
  panel?: { id: number; inside: boolean; x: number; w: number; bleed: number; lead?: number; paint: (ctx: CanvasRenderingContext2D, h: number, cutAbove: boolean, cutBelow: boolean) => void }
  /** a divider: a card break already divides, so it is dropped at the top of a card */
  divider?: boolean
}

export interface Styler {
  font(run: Run): string
  color(run: Run): string
}

export const HAN = /[\u3400-\u9fff]/
const STOP = /[。！？!?.…]["”’」』）)]*$/
export const pad2 = (n: number) => (n < 10 ? '0' + n : String(n))
export const textOf = (runs: Run[]) => runs.map((r) => r.text).join('')
export const scaled = (t: TextStyle, s: number): TextStyle => ({ ...t, size: t.size * s })
export const shift = (ops: Op[], dy: number): Op[] => ops.map((o) => ({ ...o, y: o.y + dy }))

/** Vertical position of the baseline inside a line box. */
export const baselineIn = (top: number, adv: number, size: number) => top + adv / 2 + size * 0.36

/** "约 3 分钟" for Chinese text, "3 min read" otherwise; nothing worth saying below two. */
export function readingTime(blocks: Block[]) {
  const text = blocks.map(wordsOf).join('')
  const cjk = (text.match(/[\u3400-\u9fff]/g) ?? []).length
  const words = text.replace(/[\u3400-\u9fff]/g, ' ').split(/\s+/).filter((w) => /\w/.test(w)).length
  const min = Math.round(cjk / 400 + words / 220)
  if (min < 2) return ''
  return cjk > words ? `约 ${min} 分钟` : `${min} min read`
}

// "一、系统设置", "（二）", "3. ", "第四部分 " → the heading without its number,
// for pages that show the number themselves
const SECTION_NUM = /^\s*(?:day\s*\d{1,2}\s*[·・:：\-–—]?|第?[一二三四五六七八九十]{1,3}(?:章|节|部分|步)?[、．.：:\s]|[（(](?:[一二三四五六七八九十]{1,3}|\d{1,2})[）)]|(?:step\s*)?\d{1,2}(?:[、．:：)）]|\.(?!\d))|第?\d{1,2}(?:章|节|部分|步))\s*/i

export function stripSectionNumber(runs: Run[]): Run[] {
  if (!runs.length) return runs
  const t = runs[0].text.replace(SECTION_NUM, '')
  if (t === runs[0].text) return runs
  const out = [{ ...runs[0], text: t }, ...runs.slice(1)].filter((r) => r.text)
  return out.length ? out : runs
}

export const isSection = (b: Block) => b.type === 'heading' && b.level === 2 && b.quote === 0

const mostlyLatin = (runs: Run[]) => {
  const t = textOf(runs)
  return (t.match(/[A-Za-z]/g)?.length ?? 0) > 3 * (t.match(/[\u3400-\u9fff]/g)?.length ?? 0)
}

export interface TextOptions {
  x: number
  w: number
  st: Styler
  mt: number
  mb: number
  keepAll?: boolean
  indent?: (n: number) => number
  quote: number
  firstExtra?: (lines: Line[], adv: number, perLine: Op[][]) => Op[]
  lastExtraH?: number
  balance?: boolean
}

export type Kit = ReturnType<typeof makeKit>

/** Portrait cards can use spare height without moving the grid of a book. */
export const tallCard = (kit: Kit) => kit.settings.mode === 'cards' && kit.pageH > PAGE_WIDTH

/** The two ends of a single credit line. Size the name against the actual
 * date, so turning the date off releases the entire measure to the name. */
export function byline(kit: Kit, st: TextStyle, x: number, baseline: number, w: number): Op[] {
  const { measure, name, date } = kit
  const { color } = st
  const font = fontString(st.font, st.size)
  const right = date ? measure.width(date, font) : 0
  const ops: Op[] = []
  if (name) {
    const room = w - (date ? right + st.size : 0)
    const size = st.size * Math.max(0.84, Math.min(1, room / measure.width(name, font)))
    const face = fontString(st.font, size)
    const text = fitLabel(kit, name, face, room)
    ops.push({ k: 'text', text, font: face, color, x, y: baseline })
  }
  if (date) ops.push({ k: 'text', text: date, font, color, x: x + w - right, y: baseline })
  return ops
}

/** Only for single-line labels, never for the article itself. */
export function fitLabel({ measure }: Kit, text: string, font: string, w: number) {
  if (measure.width(text, font) <= w) return text
  const chars = Array.from(text)
  let lo = 0
  let hi = chars.length
  while (hi - lo > 1) {
    const mid = (hi + lo) >> 1
    if (measure.width(chars.slice(0, mid).join('') + '…', font) <= w) lo = mid
    else hi = mid
  }
  return chars.slice(0, lo).join('') + '…'
}

export function makeKit(input: LayoutInput) {
  const { theme: T, settings, measure } = input
  const cards = settings.mode !== 'long'
  const given = cards ? T.cardPadding : T.padding
  // on a square card there is little room inside the lines of an invitation
  const pad = T.invite && settings.mode === 'cards' && settings.ratio === '1:1' ? { ...given, top: given.top * 0.74, bottom: given.bottom * 0.72 } : given

  const styler = (base: TextStyle, opts: { rich: boolean; font?: FontSpec; color?: string }): Styler => {
    const baseFont = opts.font ?? base.font
    return {
      font(run) {
        if (run.code) return fontString(T.code.font, base.size * 0.86)
        let f: FontSpec = baseFont
        if (opts.rich && (run.bold || (run.mark && T.mark.ink))) f = { ...T.bold.font, italic: f.italic || run.italic }
        else if (run.italic) f = opts.rich ? T.italic.font : { ...f, italic: true }
        else if (run.bold) f = { ...f, weight: Math.max(f.weight, 700) }
        return fontString(f, base.size)
      },
      color(run) {
        if (run.mark && T.mark.kind === 'invert') return T.mark.text ?? '#fff'
        // titles and labels are of one colour
        if (!opts.rich) return opts.color ?? base.color
        if (run.mark && T.mark.ink) return T.mark.ink
        if (run.code) return T.code.color
        if (run.link) return T.link.color
        if (opts.rich && run.bold && T.bold.color) return T.bold.color
        if (opts.rich && run.italic && T.italic.color) return T.italic.color
        return opts.color ?? base.color
      },
    }
  }

  const lineOps = (
    line: Line,
    runs: Run[],
    x0: number,
    top: number,
    adv: number,
    size: number,
    st: Styler,
    align: 'left' | 'center' | 'right' = 'left',
    maxW = 0,
  ): Op[] => {
    const under: Op[] = []
    const ops: Op[] = []
    const over: Op[] = []
    const off = align === 'center' ? (maxW - line.width) / 2 : align === 'right' ? maxW - line.width : 0
    const base = baselineIn(top, adv, size)
    // a mark, an underline, the ground of a piece of code: one shape for all of
    // a run that is on this line, even across justified gaps
    const drawn = new Map<string, Extract<Op, { k: 'rect' }>>()
    const along = (list: Op[], what: string, a: Line['atoms'][number], x: number, pad: number, up: number, h: number, color: string, r = 0) => {
      const had = drawn.get(what + a.run)
      if (had) return void (had.w = x + a.w + pad - had.x)
      const rect = { k: 'rect' as const, x: x - pad, y: base - size * up, w: a.w + pad * 2, h, color, r }
      drawn.set(what + a.run, rect)
      list.push(rect)
    }
    for (const a of line.atoms) {
      const run = runs[a.run]
      const ax = x0 + off + a.x
      if (run.code) along(under, 'code', a, ax, size * 0.12, 0.8, size * 1.06, T.code.inlineBg, size * 0.16)
      if (run.mark) {
        const { kind, color } = T.mark
        if (kind === 'band') along(under, 'mark', a, ax, 2, 0.42, size * 0.52, color)
        else if (kind === 'under') along(under, 'mark', a, ax, 0, -0.1, Math.max(3, size * 0.16), color)
        else if (kind === 'line') along(under, 'mark', a, ax, 0, -0.24, Math.max(3, size * 0.06), color)
        else if (kind === 'box') along(under, 'mark', a, ax, size * 0.15, 0.9, size * 1.2, color, size * 0.1)
        else along(under, 'mark', a, ax, size * 0.1, 0.92, size * 1.18, color)
      }
      const color = st.color(run)
      ops.push({ k: 'text', x: ax + (a.shift ?? 0) * size, y: base, text: a.text, font: st.font(run), color })
      if (run.strike) along(over, 'strike', a, ax, 0, 0.32, Math.max(2, size * 0.06), color)
      if (run.link) along(over, 'link', a, ax, 0, -0.14, Math.max(2, size * 0.05), color)
    }
    return [...under, ...ops, ...over]
  }

  /** A stretch of text as one box per line. */
  const textBoxes = (runs: Run[], style: TextStyle, o: TextOptions): Box[] => {
    const adv = style.size * style.lineHeight
    const lines = (o.balance ? breakBalanced : breakLines)(runs, {
      maxWidth: o.w,
      // Latin words are too long to be spread over so short a line: ragged right
      justify: style.justify && !mostlyLatin(runs),
      size: style.size,
      fontOf: o.st.font,
      measure,
      indent: o.indent,
    })
    const perLine = lines.map((line) => lineOps(line, runs, o.x, 0, adv, style.size, o.st, style.align, o.w))
    const end = lines.length - 1
    return perLine.map((ops, i) => {
      if (i === 0 && o.firstExtra) ops.unshift(...o.firstExtra(lines, adv, perLine))
      return {
        h: adv + (i === end ? o.lastExtraH ?? 0 : 0),
        mt: i === 0 ? o.mt : 0,
        mb: i === end ? o.mb : 0,
        // keep the first two and the last two lines of a paragraph together,
        // so a card never starts or ends with one stray line
        keep: !!o.keepAll || (end > 0 && (i === 0 || i === end - 1)),
        stop: STOP.test(lines[i].atoms.at(-1)?.text ?? ''),
        quote: o.quote,
        ops,
      }
    })
  }

  /** Text at a fixed place, for covers and side notes. */
  const place = (runs: Run[], style: TextStyle, x: number, y: number, w: number, o: { balance?: boolean; rich?: boolean } = {}) => {
    const st = styler(style, { rich: !!o.rich })
    const adv = style.size * style.lineHeight
    const options = { maxWidth: w, size: style.size, fontOf: st.font, measure }
    const { lines, bad } = o.balance ? balanceTitle(runs, options) : { lines: breakLines(runs, options), bad: false }
    const ops = lines.flatMap((l, i) => lineOps(l, runs, x, y + i * adv, adv, style.size, st, style.align, w))
    // A single short word between two long lines is worth trying at a
    // smaller size. Never move a line break the writer chose.
    const narrowMiddle = o.balance && lines.length === 3 && !lines[0].last && !lines[1].last &&
      lines[1].width < 0.56 * Math.min(lines[0].width, lines[2].width) &&
      /^[\p{Script=Latin}’'-]+$/u.test(lines[1].atoms.map(a => a.text).join(''))
    return { ops, h: lines.length * adv, lines: lines.length, bad, narrowMiddle }
  }

  const who = settings.showSignature ? settings.signature.trim() : ''
  const when = settings.showDate ? input.date ?? '' : ''
  /** what somebody has asked for, and so written on the page: the foot leaves it out */
  const said = { name: false, date: false }

  return {
    input,
    T,
    settings,
    measure,
    s: settings.fontScale,
    cards,
    pad,
    X: pad.x,
    W: PAGE_WIDTH - pad.x * 2,
    pageH: pageHeight(settings),
    said,
    get name() {
      said.name = true
      return who
    },
    get date() {
      said.date = true
      return when
    },
    styler,
    lineOps,
    textBoxes,
    place,
  }
}
