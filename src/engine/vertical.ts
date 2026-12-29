import { rng } from '../themes/kit'
import type { FontSpec, TextStyle, Theme } from '../themes/types'
import { fontString } from './fonts'
import { breakBalanced, breakLines, codeLines, EMOJI, tokens, type Line } from './linebreak'
import type { LayoutInput } from './layout'
import { posterTitle } from './page/bigtitle'
import { makeKit, shift, type Box, type Kit } from './page/kit'
import { isSpeaker } from './page/quotecard'
import { table } from './page/table'
import { PAGE_WIDTH, pageHeight, type Block, type Measurer, type Op, type Page, type Run } from './types'

// Vertical setting: characters run down, columns run from right to left.
// Every page is a grid of equal columns, as on ruled letter paper; everything
// (titles, pictures, code) takes a whole number of them.

/** four digits before 年 are stacked one by one; marked with private-use characters */
const STACK = 0xe010
const STACKED = /^[\ue010-\ue019]+$/
const SIDEWAYS = new Set(Array.from('（）「」『』《》〈〉【】〔〕—…～｜〜ー'))
const CORNER = new Set(Array.from('，。、'))
const MIDDLE = new Set(Array.from('！？：；·・'))

const ASCII_MARKS: Record<string, string> = { ',': '，', '!': '！', '?': '？', ':': '：', ';': '；' }

/** The characters a vertical page uses for a run of ordinary text. */
export function verticalText(s: string): string {
  return s
    .replace(/“/g, '「')
    .replace(/”/g, '」')
    .replace(/‘/g, '『')
    .replace(/([A-Za-z])’([A-Za-z])/g, "$1'$2")
    .replace(/’/g, '』')
    .replace(/([\u4e00-\u9fff」』》）])([,!?:;])/g, (_, a: string, m: string) => a + ASCII_MARKS[m])
    .replace(/(^|\D)(\d{4})\s?年/g, (_, a: string, y: string) => a + Array.from(y, (d) => String.fromCharCode(STACK + Number(d))).join('') + '年')
}

const CN = '〇一二三四五六七八九'
export const cnNumber = (n: number) => (n <= 10 ? (n === 10 ? '十' : CN[n]) : n < 20 ? '十' + CN[n - 10] : CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : ''))

/** "2026.12.21" → "二〇二六年十二月二十一日" */
export function verticalDate(date: string): string {
  const m = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(date)
  if (!m) return date
  return `${Array.from(m[1], (d) => CN[Number(d)]).join('')}年${cnNumber(Number(m[2]))}月${cnNumber(Number(m[3]))}日`
}

/** Vertical pages are for Chinese; a mostly Latin text would lie on its side. */
export function suitsVertical(blocks: Block[]): boolean {
  const text = blocks.map((b) => ('runs' in b ? b.runs.map((r) => r.text).join('') : '')).join('')
  const cjk = (text.match(/[\u3040-\u30ff\u3400-\u9fff]/g) ?? []).length
  const words = (text.match(/[A-Za-z]+/g) ?? []).length
  return cjk >= words
}

const sizeOf = (font: string) => Number(/([\d.]+)px/.exec(font)?.[1] ?? 16)

/** How far down the column a piece of text reaches. */
function verticalMeasure(m: Measurer): Measurer {
  return {
    width(text, font) {
      if (STACKED.test(text)) return text.length * sizeOf(font) * 0.86
      // one or two digits stand upright in a single cell
      if (/^\d{1,2}$/.test(text) || EMOJI.test(text)) return sizeOf(font)
      return m.width(text, font)
    },
  }
}

interface VBox {
  /** columns taken */
  n: number
  /** empty columns before it, dropped at the start of a page */
  gap: number
  /** stay on the same page as the next box */
  keep: boolean
  /** what parting them costs, where that is not a rule */
  hold?: number
  /** which block it is part of */
  blk?: number
  /** the first columns of a heading */
  head?: boolean
  /** the column ends with a full stop */
  stop?: boolean
  /** no column rules inside */
  open?: boolean
  brk?: boolean
  /** the first columns of a block: its place in the text */
  at?: string
  /** a divider: pointless at the start or end of a page */
  divider?: boolean
  /** the same content in fewer columns, when that is all the page has left, or in more */
  fit?: (n: number) => VBox | null
  /** the fewest columns `fit` can do with */
  least?: number
  /** the signature: moves in close rather than onto a page of its own */
  signature?: boolean
  /** how far down the text of this column reaches */
  reach?: number
  draw: (right: number, top: number) => Op[]
}

/** Lines that end where the poet ended them: how long the longest is, or 0 for prose. */
function verseIn(blocks: Block[]): number {
  let longest = 0
  let broken = false
  for (const b of blocks) {
    if (b.type === 'listItem' || b.type === 'code' || b.type === 'table' || b.type === 'image') return 0
    if (b.type !== 'paragraph') continue
    const lines = b.runs.map((r) => r.text).join('').split('\n')
    broken ||= lines.length > 1
    longest = Math.max(longest, ...lines.map((l) => Array.from(l).length))
  }
  return broken && longest <= 14 ? longest : 0
}

export function layoutVertical(input: LayoutInput): Page[] {
  const { settings, blocks } = input
  const verse = verseIn(blocks)
  if (settings.mode !== 'long') {
    const at = (k: number, cover = settings.cover, extra = 0) => build({ ...input, settings: { ...settings, cover, fontScale: settings.fontScale * k } }, 0, extra, verse)
    let best = at(1)
    if (best.leaves === 1 && best.last <= 0.56) {
      // a letter of a few lines: the title on the page itself, and larger characters
      const title = settings.cover && blocks[0]?.type === 'heading' && blocks[0].level === 1
      if (title && blocks.length > 1 && !blocks.some((b) => b.type === 'pagebreak')) {
        const whole = at(1, false)
        if (whole.leaves === 1) best = whole
      }
      for (const k of [1.6, 1.45, 1.3, 1.15]) {
        const r = at(k, best.covered)
        if (r.leaves === 1 && r.last <= 0.9) return r.pages
      }
      return best.pages
    }
    // short lines leave the foot of the page empty: as large as they can be on as many cards
    if (verse)
      for (const k of [1.6, 1.5, 1.4, 1.3, 1.2, 1.1]) {
        const r = at(k)
        if (r.leaves <= best.leaves) return r.pages
      }
    // columns set a little closer, if that comes out better
    let { cost } = best
    if (best.leaves > 1)
      for (const extra of [1, 2]) {
        const r = at(1, settings.cover, extra)
        if (r.cost + extra * 0.05 >= cost - 0.02) continue
        best = r
        cost = r.cost + extra * 0.05
      }
    return best.pages
  }
  // the pages of a poem are as deep as its longest line needs
  if (verse) return build(input, Math.max(verse + 4, 13), 0, verse).pages
  // a long image is a stack of pages. Try column heights and keep the one that
  // leaves the fewest empty columns on the last page
  let best: { set: Built; score: number } | null = null
  for (let rows = 14; rows <= 24; rows++) {
    const set = build(input, rows)
    const score = set.empty + Math.abs(rows - 20) * 0.03 + (set.leaves === 1 ? 0 : rows < 18 ? 0.3 : 0)
    if (!best || score < best.score - 1e-9) best = { set, score }
  }
  return best!.set.pages
}

interface Built {
  /** drawn when they are asked for */
  readonly pages: Page[]
  /** the title is on a cover */
  covered: boolean
  /** columns left empty, in pages */
  empty: number
  leaves: number
  /** how much of the last page is used */
  last: number
  /** the price of the cuts */
  cost: number
}

function build(input: LayoutInput, rows: number, extra = 0, poem = 0): Built {
  const { theme: T, settings, image } = input
  const V = T.vertical!
  const s = settings.fontScale
  const cards = settings.mode !== 'long'
  const pad = cards ? T.cardPadding : T.padding
  const measure = verticalMeasure(input.measure)
  const em = T.body.size * s
  const W = PAGE_WIDTH - pad.x * 2
  const N = Math.max(3, Math.min(Math.floor(W / (em * T.body.lineHeight)) + extra, Math.max(3, Math.floor(W / (em * 1.6)))))
  /** column pitch */
  const P = W / N
  const right = pad.x + W
  // the frame, and the text area inside it: a whole number of characters high
  const avail = cards ? pageHeight(settings) - pad.top - pad.bottom : 0
  const inset = em * 0.55
  const cells = cards ? Math.floor((avail - inset * 2) / em) : rows
  const H = cells * em
  const frameH = cards ? avail : H + inset * 2
  const textTop = (frameH - H) / 2

  // ── text ──
  const map = (runs: Run[]) => runs.map((r) => (r.code ? r : { ...r, text: verticalText(r.text) }))
  const fontOf = (base: TextStyle, rich: boolean, font?: FontSpec) => (run: Run) => {
    if (run.code) return fontString(T.code.font, base.size * 0.86)
    let f = font ?? base.font
    if (rich && run.bold) f = T.bold.font
    else if (rich && run.italic) f = T.italic.font
    else if (run.bold) f = { ...f, weight: Math.max(f.weight, 700) }
    return fontString(f, base.size)
  }

  /** One column of text, hanging from `top`, centred on `cx`. */
  const columnOps = (line: Line, runs: Run[], cx: number, top: number, base: TextStyle, font: (r: Run) => string, color: string, rich: boolean): Op[] => {
    const size = base.size
    const under: Op[] = []
    const ops: Op[] = []
    let marked = -1
    for (const a of line.atoms) {
      const run = runs[a.run]
      const y = top + a.x
      const f = font(run)
      let c = color
      if (run.mark && T.mark.kind === 'invert') c = T.mark.text ?? '#fff'
      else if (run.code) c = T.code.color
      else if (run.link) c = T.link.color
      else if (rich && run.bold && T.bold.color) c = T.bold.color
      if (run.code) under.push({ k: 'rect', x: cx - size * 0.55, y: y - size * 0.1, w: size * 1.1, h: a.w + size * 0.2, color: T.code.inlineBg, r: size * 0.16 })
      if (run.mark) {
        const prev = under[under.length - 1]
        if (prev?.k === 'rect' && marked === a.run) prev.h = y + a.w - prev.y
        else {
          // what runs under a horizontal line runs down the right of a column
          const kind = T.mark.kind
          const [x, w] =
            kind === 'under' ? [cx + size * 0.6, Math.max(3, size * 0.1)] : kind === 'band' ? [cx, size * 0.58] : [cx - size * 0.58, size * 1.16]
          under.push({ k: 'rect', x, y, w, h: a.w, color: T.mark.color })
        }
        marked = a.run
      } else marked = -1
      if (run.strike) ops.push({ k: 'rect', x: cx - 1.5, y, w: 3, h: a.w, color: c })
      if (run.link) ops.push({ k: 'rect', x: cx + size * 0.6, y, w: 2, h: a.w, color: c })
      let at = y
      for (const t of tokens(a.text)) {
        const w = measure.width(t, f)
        if (t.trim()) ops.push(...glyphs(t, cx, at, w, sizeOf(f), f, c))
        at += w
      }
    }
    return [...under, ...ops]
  }

  const boxes: VBox[] = []

  /** A block of text: its columns one after another. */
  const text = (
    runs0: Run[],
    base: TextStyle,
    o: { gap?: number; top?: number; indent?: number; font?: FontSpec; color?: string; rich?: boolean; keepAll?: boolean; head?: (cx: number, top: number) => Op[] },
  ) => {
    const runs = map(runs0)
    const rich = o.rich ?? true
    const font = fontOf(base, rich, o.font)
    const drop = o.top ?? 0
    const lines = breakLines(runs, {
      maxWidth: H - drop,
      justify: true,
      size: base.size,
      fontOf: font,
      measure,
      vertical: true,
      indent: o.indent ? (k) => (k === 0 ? o.indent! : 0) : undefined,
    })
    lines.forEach((l, i) =>
      boxes.push({
        n: 1,
        gap: i === 0 ? o.gap ?? 0 : 0,
        keep: !!o.keepAll || (lines.length > 1 && (i === 0 || i === lines.length - 2)),
        hold: o.keepAll ? undefined : 1,
        stop: /[。！？!?…]["”’」』）)]*$/.test(l.atoms.at(-1)?.text ?? ''),
        reach: drop + l.width + (l.atoms[0]?.x ?? 0),
        draw: (r, top) => [
          ...(i === 0 && o.head ? o.head(r - P / 2, top) : []),
          ...columnOps(l, runs, r - P / 2, top + drop, base, font, o.color ?? base.color, rich),
        ],
      }),
    )
  }

  /** Break a title; a slightly smaller size is a fair price for breaking at its pauses. */
  const titleLines = (runs: Run[], base: TextStyle, maxWidth: number) => {
    const at = (k: number) => {
      const st = { ...base, size: base.size * k }
      return { st, lines: breakBalanced(runs, { maxWidth, size: st.size, fontOf: fontOf(st, false), measure, vertical: true }) }
    }
    const paused = (ls: Line[]) => ls.slice(0, -1).every((l) => l.paused || /[」』》】）]$/.test(l.atoms[l.atoms.length - 1]?.text ?? ''))
    const full = at(1)
    if (full.lines.length < 2 || paused(full.lines)) return full
    let fewer: typeof full | null = null
    for (let k = 0.95; k > 0.68; k -= 0.05) {
      const r = at(k)
      if (r.lines.length <= full.lines.length && paused(r.lines)) return r
      if (!fewer && r.lines.length < full.lines.length) fewer = r
    }
    return fewer ?? full
  }

  /** A title: its own size, set over as many columns as it needs. */
  const title = (runs0: Run[], base0: TextStyle, o: { gap: number; top: number; pitch: number }) => {
    const runs = map(runs0)
    const { st: base, lines } = titleLines(runs, base0, H - o.top)
    const font = fontOf(base, false)
    const adv = base.size * o.pitch
    const n = Math.ceil((lines.length * adv) / P - 0.15)
    boxes.push({
      n,
      gap: o.gap,
      keep: true,
      open: n > 1,
      draw: (r, top) => {
        const x0 = r - (n * P - lines.length * adv) / 2 - adv / 2
        return lines.flatMap((l, i) => columnOps(l, runs, x0 - i * adv, top + o.top, base, font, base.color, false))
      },
    })
  }

  const scaled = (t: TextStyle): TextStyle => ({ ...t, size: t.size * s })
  const body = scaled(T.body)

  /** A short credit stays in one column. Give a longer one two or three
   *  balanced columns before making the characters much smaller. */
  function credit(value: string, base: TextStyle, height: number, room = Infinity) {
    const text = value.replace(/[\r\n]+/g, '　')
    const span = (columns: number) => 1.35 * columns + 0.5
    const at = (size: number, content = text) => {
      const runs = map([{ text: content }])
      const st = { ...base, size }
      const font = fontOf(st, false)
      const lines = breakBalanced(runs, { maxWidth: height, size, fontOf: font, measure, vertical: true })
      const fits = lines.length <= 3 && size * span(lines.length) <= room && lines.every((l) => l.width <= height + 0.01)
      return { lines, runs, st, font, fits }
    }
    let set = at(base.size)
    if (!set.fits || set.lines.length > 1) {
      const smaller = at(base.size * 0.82)
      if (!set.fits || smaller.lines.length < set.lines.length) set = smaller
    }
    for (const k of [0.7, 0.6, 0.5, 0.4]) {
      if (set.fits) break
      set = at(base.size * k)
    }
    // If an entire paragraph was pasted as a signature, mark the cut.
    if (!set.fits) {
      const chars = Array.from(text)
      let end = chars.length
      while (!set.fits && end) {
        end = Math.floor(end * Math.min(0.9, 3 / set.lines.length))
        set = at(Math.min(set.st.size, room / span(3)), chars.slice(0, end).join('') + '…')
      }
    }
    return {
      n: set.lines.length,
      reach: Math.max(...set.lines.map((l) => l.width)),
      pitch: set.st.size * 1.35,
      draw: (x: number, end: number, pitch: number) => set.lines.flatMap((l, i) =>
        columnOps(l, set.runs, x - i * pitch, end - l.width, set.st, set.font, base.color, false)),
    }
  }

  // ── cover ──
  let blocks = input.blocks
  let cover: (() => Page) | null = null
  const signature = settings.showSignature ? settings.signature.trim() : ''
  const date = settings.showDate && input.date ? verticalDate(input.date) : ''
  if (cards && settings.cover && blocks[0]?.type === 'heading' && blocks[0].level === 1) {
    const title = blocks[0].runs
    blocks = blocks.slice(1)
    // With only a title, the cover is the whole work. Sign it here, without
    // adding an empty sheet of ruled paper or a page just for the date.
    if (!blocks.length) {
      return { pages: [{ ...coverPage(title, true), total: 1 }], covered: true, empty: 0, leaves: 0, last: 1, cost: 0 }
    }
    cover = () => coverPage(title)
  }

  /** The cover of a stitched book: coloured paper, a title slip, thread on the right. */
  function coverPage(runs0: Run[], alone = false): Page {
    const PH = pageHeight(settings)
    const runs = map(runs0)
    const tall = PH * 0.64
    let base = scaled(T.cover.title)
    let lines: Line[] = []
    // in one column or two; a long title in three before it gets small
    for (const k of [1.06, 0.95, 0.85, 0.76, 0.68, 0.61, 0.54, 0.47, 0.4]) {
      const r = titleLines(runs, { ...T.cover.title, size: T.cover.title.size * k }, tall)
      base = r.st
      lines = r.lines
      const large = k > 0.71
      if (lines.length <= (k > 0.67 ? 2 : 3) && (!large || lines.length === 1 || Math.max(...lines.map((l) => l.width)) < tall * 0.8)) break
    }
    // Even an unusually long title must leave space between the slip and the binding.
    const across = PAGE_WIDTH * 0.54 / (lines.length * 1.35 + 0.7)
    if (base.size > across) {
      base = { ...base, size: across }
      lines = breakLines(runs, { maxWidth: tall, size: across, fontOf: fontOf(base, false), measure, vertical: true })
    }
    const font = fontOf(base, false)
    const adv = base.size * 1.35
    const longest = Math.max(...lines.map((l) => l.width))
    const slip = { x: PAGE_WIDTH * 0.12, y: PH * 0.09, w: lines.length * adv + base.size * 0.7, h: longest + base.size * 1.5 }
    const line = Math.max(2, em * 0.05)
    const edge = em * 0.2
    const ops: Op[] = [
      { k: 'rect', x: 0, y: 0, w: PAGE_WIDTH, h: PH, color: V.cover },
      { k: 'fn', x: 0, y: 0, h: PH, fn: (ctx) => stitching(ctx, PAGE_WIDTH, PH, V.thread) },
      { k: 'fn', x: slip.x, y: slip.y, h: slip.h, fn: (ctx) => pasted(ctx, slip.w, slip.h, V.slip, V.slipInk, edge, line) },
    ]
    lines.forEach((l, i) => ops.push(...columnOps(l, runs, slip.x + slip.w - base.size * 0.35 - adv * (i + 0.5), slip.y + base.size * 0.75, base, font, V.slipInk, false)))
    const signed = [alone && date, signature].filter(Boolean).join('　')
    if (signed) {
      const small: TextStyle = { ...T.cover.sub, size: em * 0.92, color: V.thread }
      // To the right of the slip, clear of the stitching.
      const left = slip.x + slip.w
      const by = credit(signed, small, PH * 0.74, PAGE_WIDTH - 144 - left)
      ops.push(...by.draw(left + by.pitch * by.n, slip.y + Math.max(slip.h, by.reach), by.pitch))
    }
    return { index: 0, total: 0, width: PAGE_WIDTH, height: PH, ops, contentTop: 0, contentBottom: PH, cover: true, num: 0, numTotal: 0, starts: [{ at: input.blocks[0].at ?? '0', y: 0 }] }
  }

  // ── blocks → columns ──
  for (const b of blocks) {
    const start = boxes.length
    const inQuote = b.quote > 0
    const drop = inQuote ? em * 2 * b.quote : 0
    const quoteFont = inQuote ? T.quote.font : undefined
    const color = inQuote ? T.quote.color : undefined
    switch (b.type) {
      case 'heading':
        if (b.level === 1) title(b.runs, scaled(T.headings[1]), { gap: boxes.length ? 1 : 0, top: em, pitch: 1.4 })
        else if (b.level === 2) title(b.runs, scaled(T.headings[2]), { gap: 1, top: em * 2, pitch: 1.4 })
        else text(b.runs, { ...scaled(T.headings[3]), size: em }, { top: em * 2, rich: false, keepAll: true })
        // a title breathes before the text starts
        if (b.level === 1) boxes.push({ n: 1, gap: 0, keep: true, draw: () => [] })
        break
      case 'paragraph': {
        const verse = b.runs.some((r) => r.text.includes('\n'))
        const plain = b.runs.map((r) => r.text).join('')
        // "**其二**" on its own is a small heading: it stays with what follows,
        // and a stanza stays in one piece
        const label = b.runs.every((r) => r.bold || !r.text.trim()) && plain.length <= 16
        const stanza = verse && plain.split('\n').length <= N * 0.7
        const from = boxes.length
        text(b.runs, body, {
          top: drop + (verse || label ? Math.max(em * 2, poem ? (H - poem * em) * 0.42 : 0) : 0),
          indent: verse || inQuote || label ? 0 : em * 2,
          font: quoteFont,
          color,
        })
        // so do words and who said them
        const next = blocks[blocks.indexOf(b) + 1]
        if (label || (next && isSpeaker(next, b.quote))) boxes[boxes.length - 1].keep = true
        if (stanza)
          for (let k = from; k < boxes.length - 1; k++) {
            boxes[k].keep = true
            boxes[k].hold = 0.5
          }
        break
      }
      case 'listItem': {
        const hang = em * (1.5 + b.depth)
        const mf = fontString(T.list.font ?? T.body.font, em)
        const marker = b.ordered ? cnNumber(Math.min(b.index, 99)) + '、' : b.depth ? '·' : '○'
        text(b.runs.length ? b.runs : [{ text: ' ' }], body, {
          top: drop + hang + (b.ordered ? em * (Array.from(marker).length - 1.5) : 0),
          color,
          head: (cx, top) => {
            const y = top + drop + em * b.depth
            if (b.task !== null && T.list.task) {
              const paint = T.list.task
              const done = b.task
              const size = em * 0.72
              return [{ k: 'fn', x: cx, y: y + em / 2, h: size, fn: (ctx) => paint(ctx, 0, 0, size, done) }]
            }
            if (!b.ordered) return [{ k: 'fn', x: cx, y: y + em / 2, h: em, fn: (ctx) => bullet(ctx, em, b.depth, T.list.color) }]
            return Array.from(marker).flatMap((ch, i) => glyphs(ch, cx, y + i * em, em, em, mf, T.list.color))
          },
        })
        break
      }
      case 'hr':
        boxes.push({
          n: 1,
          gap: 0,
          keep: false,
          divider: true,
          draw: (r, top) => [{ k: 'fn', x: r - P / 2, y: top + H / 2, h: em, fn: (ctx) => diamond(ctx, em, T.link.color) }],
        })
        break
      case 'code':
        codeBlock(b.text)
        break
      case 'table':
        tableBlock(b)
        break
      case 'image': {
        const info = image(b.src)
        const ratio = info ? info.height / info.width : 0.6
        const share = (b.size ?? 100) / 100
        // its caption is read after it: small columns on its left
        const note: TextStyle = { ...body, size: em * 0.8, color: T.footer.color }
        const capRuns = b.caption ? map([{ text: b.caption }]) : []
        const capFont = fontOf(note, false)
        const capLines = b.caption ? breakLines(capRuns, { maxWidth: H * 0.86, size: note.size, fontOf: capFont, measure, vertical: true }) : []
        const capAdv = note.size * 1.5
        const capN = capLines.length ? Math.ceil((capLines.length * capAdv) / P - 0.05) : 0
        // a picture keeps its shape and stands in the flow with text beside it
        const picture = (total: number): VBox => {
          const columns = Math.max(1, total - capN)
          let w = Math.min(W, P * columns - em * 0.7)
          let h = w * ratio
          if (h > H * 0.86) {
            h = H * 0.86
            w = h / ratio
          }
          w *= share
          h *= share
          const n = Math.min(columns, Math.ceil((w + em * 0.7) / P - 0.01))
          return {
            n: n + capN,
            gap: 0,
            keep: false,
            open: true,
            draw: (r, top) => {
              // it hangs from the top, like the text
              const at = { x: r - (n * P + w) / 2, y: top + Math.min(em * 0.9, (H - h) / 2), w, h }
              const cap = capLines.flatMap((l, i) =>
                columnOps(l, capRuns, r - n * P - capAdv * (i + 0.5), Math.min(at.y, top + H - l.width), note, capFont, note.color, false),
              )
              return [info ? { k: 'image', ...at, src: b.src } : { k: 'rect', ...at, color: 'rgba(127,127,127,0.15)' }, ...cap]
            },
          }
        }
        // a little smaller rather than leaving the rest of a page empty
        boxes.push({ ...picture(Math.min(N, Math.max(3, Math.round(N * 0.67)) + capN)), fit: (n) => (n >= N * 0.4 ? picture(n) : null) })
        break
      }
      case 'pagebreak':
        boxes.push({ n: 0, gap: 0, keep: false, brk: true, draw: () => [] })
        break
    }
    if (b.at && boxes[start]) boxes[start].at = b.at
    if (b.type === 'heading' && boxes[start]) boxes[start].head = true
    for (const x of boxes.slice(start)) x.blk = blocks.indexOf(b)
  }

  /** A table stays horizontal too: as many columns wide as its words need. */
  function tableBlock(b: Extract<Block, { type: 'table' }>) {
    const kit = makeKit({ ...input, settings: { ...settings, mode: 'long' } })
    const high = (rows: Box[]) => rows.reduce((a, x) => a + x.h, 0)
    const pad = em * 0.4
    let n = Math.min(N, 3)
    let rows: Box[] = []
    let least = Infinity
    // the narrowest that costs no row a second line it would not have on the full page
    const whole = high(table(kit, b, { x: 0, w: N * P - pad * 2 }))
    for (let k = n; k <= N; k++) {
      const set = table(kit, b, { x: 0, w: k * P - pad * 2 })
      const h = high(set)
      if (h < least - 1) {
        least = h
        n = k
        rows = set
      }
      if (h <= whole + 1) break
    }
    const sheet = (part: Op[], n: number): VBox => ({ n, gap: 0, keep: false, open: true, draw: (r, top) => part.map((o) => ({ ...o, x: o.x + r - n * P + pad, y: o.y + top })) })
    const stack = (set: Box[]) => {
      let h = 0
      return set.flatMap((x) => shift(x.ops, (h += x.h) - x.h))
    }
    if (high(rows) <= H) {
      // a little closer rather than on a page of its own
      const least = Math.max(3, Math.ceil(n * 0.6))
      const fit = (k: number) => {
        const set = k < least ? [] : table(kit, b, { x: 0, w: k * P - pad * 2 })
        return set.length && high(set) <= H ? sheet(stack(set), k) : null
      }
      return void boxes.push({ ...sheet(stack(rows), n), fit })
    }
    for (let from = 0; from < rows.length; ) {
      const part: Op[] = []
      let h = 0
      const add = (r: { h: number; ops: Op[] }) => {
        part.push(...shift(r.ops, h))
        h += r.h
      }
      if (from && rows[from].again) add(rows[from].again!)
      let to = from
      while (to < rows.length && (to === from || h + rows[to].h <= H)) add(rows[to++])
      if (to < rows.length && rows[to - 1].closes) part.push(...shift(rows[to - 1].closes!, h - rows[to - 1].h))
      boxes.push(sheet(part, n))
      from = to
    }
  }

  /** Code stays horizontal, in a panel as wide as it needs. */
  function codeBlock(src: string) {
    const size = (T.code.size ?? T.body.size * 0.8) * s
    const adv = size * 1.6
    const pd = size
    const font = fontString(T.code.font, size)
    const bo = { size, fontOf: () => font, measure: input.measure }
    const natural = Math.max(...codeLines(src, { ...bo, maxWidth: 1e6 }).map(({ line }) => (line.atoms[0]?.x ?? 0) + line.width))
    const wide = Math.min(N, Math.max(3, Math.ceil((natural + pd * 2 + 1) / P)))
    const per = Math.max(1, Math.floor((H - pd * 2) / adv))
    const set = (n: number) => codeLines(src, { ...bo, maxWidth: n * P - pd * 2 }).map((l) => l.line)
    const panel = (part: Line[], n: number): VBox => ({
      n,
      gap: 0,
      keep: false,
      open: true,
      draw: (r, top) => {
        const x = r - n * P
        const h = part.length * adv + pd * 2
        return [
          { k: 'rect', x: x + pd * 0.3, y: top, w: n * P - pd * 0.6, h, color: T.code.bg, r: size * 0.2 },
          ...part.flatMap((l, li): Op[] =>
            l.atoms.map((a) => ({ k: 'text', x: x + pd + a.x, y: top + pd + li * adv + adv / 2 + size * 0.36, text: a.text, font, color: T.code.color })),
          ),
        ]
      },
    })
    const lines = set(wide)
    for (let i = 0; i < lines.length; i += per) boxes.push(panel(lines.slice(i, i + per), wide))
    if (lines.length <= per)
      boxes[boxes.length - 1].fit = (n) => {
        // never by cutting a word in two
        const word = Math.max(...src.split(/\s+/).map((t) => input.measure.width(t, font)))
        if (word > n * P - pd * 2) return null
        const narrow = set(n)
        return narrow.length <= per ? panel(narrow, n) : null
      }
  }

  // ── signed at the end, like a letter: the date, then a seal ──
  if (signature || date) {
    const small: TextStyle = { ...body, size: em * 0.86, color: T.footer.color }
    // a seal holds up to nine Chinese characters; other names are written out
    const seal = /^[\u3400-\u9fff]{1,9}$/.test(signature)
    const signed = seal ? date : [date, signature].filter(Boolean).join('　')
    const gap = Math.min(em, H * 0.12)
    const box = seal ? Math.min(H / 3, em * [0, 1.5, 2.3, 1.95, 1.95, 2.6, 2.6, 2.7, 2.7, 2.7][signature.length]) : 0
    const by = signed ? credit(signed, small, H - box - gap * 2) : null
    boxes.push({
      n: by?.n ?? 1,
      gap: 1,
      keep: false,
      signature: true,
      reach: (by?.reach ?? 0) + box + gap * 2,
      draw: (x, top) => {
        const cx = x - P / 2
        const end = top + H - gap * 0.5
        const ops = by?.draw(cx, end - box - (seal ? gap * 0.5 : 0), P) ?? []
        // a large seal is wider than its column, but stays inside the frame
        const sx = Math.max(cx, right - W + sealWidth(signature.length, box) / 2 + em * 0.3)
        if (seal) ops.push({ k: 'fn', x: sx, y: end - box, h: box, fn: (ctx) => stamp(ctx, signature, box, fontString({ ...T.headings[1].font, weight: 900 }, 10), V.seal, T.swatch[0]) })
        return ops
      },
    })
  }

  // ── columns → pages ──
  interface Leaf {
    ops: ((top: number) => Op[])[]
    open: Set<number>
    used: number
    marks: { at: string; pos: number }[]
    starts: { at: string; x: number }[]
    manual?: string
  }
  const leaves: Leaf[] = []
  const blank = (): Leaf => ({ ops: [], open: new Set(), used: 0, marks: [], starts: [] })
  let cur = blank()
  const next = () => {
    leaves.push(cur)
    cur = blank()
  }
  const cut = planColumns(boxes, N, H, cards)
  for (const c of cut.leaves) {
    if (cur.used) next()
    if (c.manual) cur.manual = c.manual
    for (let i = c.from; i < c.to; i++) {
      const b = c.sizes.get(i) ?? boxes[i]
      if (b.brk || (b.divider && (!cur.used || i === c.to - 1))) continue
      let gap = cur.used ? b.gap : 0
      if (b.signature && cur.used + gap + b.n > N) {
        // no room for a column to spare: the next column, or the foot of the last
        gap = 0
        if (b.n === 1 && cur.used >= N) {
          const r = right - (N - 1) * P
          cur.ops.push((top) => b.draw(r, top + textTop))
          continue
        }
      }
      const from = cur.used + gap
      const r = right - from * P
      const { at } = boxes[i]
      if (at) cur.starts.push({ at, x: r })
      if (at && cur.used && !boxes[i - 1].keep) cur.marks.push({ at, pos: r + (gap * P) / 2 })
      cur.ops.push((top) => b.draw(r, top + textTop))
      if (b.open) for (let k = 1; k < b.n; k++) cur.open.add(from + k)
      cur.used = from + b.n
    }
  }
  if (cur.used || !leaves.length) leaves.push(cur)

  const rules = (top: number, open: Set<number>): Op => ({
    k: 'fn',
    x: pad.x,
    y: top,
    h: frameH,
    fn: (ctx) => {
      ctx.fillStyle = V.line
      if (V.ruled) for (let k = 1; k < N; k++) if (!open.has(k)) ctx.fillRect(W - k * P - 1, 0, 2, frameH)
      if (!V.frame) return
      border(ctx, W, frameH, V.edge, V.frame === 'double')
    },
  })

  const draw = () => {
    const pages: Page[] = cover ? [cover()] : []
    if (cards) {
      const PH = pageHeight(settings)
      leaves.forEach((l, i) =>
        pages.push({
          index: 0, total: 0, width: PAGE_WIDTH, height: PH,
          ops: [rules(pad.top, l.open), ...l.ops.flatMap((f) => f(pad.top))],
          contentTop: pad.top, contentBottom: PH - pad.bottom, cover: false, num: i + 1, numTotal: leaves.length,
          marks: l.marks, manual: l.manual, vertical: true, starts: l.starts.map((s) => ({ ...s, y: pad.top })),
        }),
      )
    } else {
      const between = em * 1.4
      const h = Math.round(pad.top + leaves.length * frameH + (leaves.length - 1) * between + pad.bottom)
      const topOf = (i: number) => pad.top + i * (frameH + between)
      pages.push({
        index: 0, total: 0, width: PAGE_WIDTH, height: h,
        ops: leaves.flatMap((l, i) => [rules(topOf(i), l.open), ...l.ops.flatMap((f) => f(topOf(i)))]),
        starts: leaves.flatMap((l, i) => l.starts.map((s) => ({ ...s, y: topOf(i) }))),
        contentTop: pad.top, contentBottom: h - pad.bottom, cover: false, num: 1, numTotal: 1,
      })
    }
    return pages.map((p, index) => ({ ...p, index, total: pages.length }))
  }
  let drawn: Page[] | null = null
  return {
    get pages() {
      return (drawn ??= draw())
    },
    covered: !!cover,
    empty: leaves.reduce((sum, l) => sum + (N - l.used) / N, 0),
    leaves: leaves.length,
    last: leaves[leaves.length - 1].used / N,
    cost: cut.cost,
  }
}

// ── where the pages end ──

interface Cut {
  from: number
  to: number
  /** pictures that take fewer columns here, or more */
  sizes: Map<number, VBox>
  manual?: string
}

/** All cuts are chosen together, as for pages read across (page/plan.ts): every
 *  way to end a page has a price, and the cheapest set of cuts wins. */
function planColumns(boxes: VBox[], N: number, H: number, cards: boolean): { leaves: Cut[]; cost: number } {
  const n = boxes.length
  const best = Array.from({ length: n + 1 }, () => ({ cost: Infinity, from: -1, used: 0 }))
  best[0].cost = 0
  for (const b of boxes)
    if (b.fit && b.least === undefined) {
      b.least = b.n
      for (let k = Math.ceil(N * 0.4); k < b.n; k++) {
        const small = b.fit(k)
        if (!small) continue
        b.least = small.n
        break
      }
    }
  const ends = (j: number) => j === n || !!boxes[j].brk
  for (let i = 0; i < n; i++) {
    if (best[i].cost === Infinity) continue
    let used = 0
    let flex = 0
    for (let j = i; j < n; j++) {
      const b = boxes[j]
      if (j > i && ends(j)) break
      // at the start and at the end of a page a divider is left out
      const foot = b.divider && used ? b.n : 0
      if (!b.brk && !b.divider) {
        let take = b.n + (used ? b.gap : 0)
        if (b.signature && used + take > N + flex) {
          const before = boxes[j - 1]
          take = b.n
          if (used + take > N + flex && b.n === 1 && before?.reach && before.reach + b.reach! <= H) take = 0
        }
        used += take
        if (b.fit) flex += b.n - b.least!
      }
      const over = used - N
      if (over > flex && j > i) break
      const end = j + 1
      const last = ends(end)
      const e = Math.max(0, N - used) / N
      const full = 1 - e
      // ruled paper left blank at the end of a letter is nothing to hide
      let c = 0.12 + 1.5 * e * e * (last ? 0.35 : 1) + (full < 0.34 ? (0.6 * (0.34 - full)) / 0.34 : 0)
      if (over > 0 && flex) c += 0.05 + 0.4 * (over / flex) ** 2
      if (!last) {
        const next = boxes[end]
        if (b.keep) c += b.hold ?? 4
        else if (b.blk !== undefined && b.blk === next.blk) c += b.stop ? 0.03 : 0.05
        else if (next.head) c -= 0.1
        else if (next.divider) c -= 0.06
        if (next.signature) c += 1
      }
      if (best[i].cost + c < best[end].cost - 1e-9) best[end] = { cost: best[i].cost + c, from: i, used }
      used += foot
      if (used > N + flex) break
    }
  }
  const leaves: Cut[] = []
  for (let j = n; j > 0 && best[j].from >= 0; j = best[j].from) {
    const { from, used } = best[j]
    const c: Cut = { from, to: j, sizes: new Map(), manual: boxes[from].brk ? boxes[from].at : undefined }
    const now = (i: number) => c.sizes.get(i) ?? boxes[i]
    const pictures = boxes.slice(from, j).flatMap((b, k) => (b.fit ? [from + k] : []))
    // pictures give way evenly
    for (let over = used - N; over > 0; ) {
      const [i] = pictures.filter((x) => now(x).n > boxes[x].least!).sort((x, y) => now(y).n - now(x).n)
      const was = i === undefined ? 0 : now(i).n
      const small = was ? boxes[i].fit!(was - 1) : null
      if (!small || small.n >= was) break
      c.sizes.set(i, small)
      over -= was - small.n
    }
    // or one takes the columns that nothing else wants
    if (cards && used < N && pictures.length === 1) {
      const [i] = pictures
      const more = boxes[i].fit!(boxes[i].n + N - used)
      if (more && more.n > boxes[i].n) c.sizes.set(i, more)
    }
    leaves.unshift(c)
  }
  return { leaves, cost: best[n].cost }
}

// ── the same book, for a text that reads across ──

/** The frame stands where it does around columns, and the words keep clear of it. */
export function across(T: Theme): Theme {
  const inside = (p: Theme['padding']) => ({ x: SIDE + INSIDE, top: p.top + INSIDE, bottom: p.bottom + INSIDE })
  return { ...T, padding: inside(T.padding), cardPadding: inside(T.cardPadding) }
}
const SIDE = 56
const INSIDE = 50

/** A page of it: the frame around the words. */
export function framed(kit: Kit, page: Page): Page {
  const { X, W, T, cards, pageH } = kit
  const V = T.vertical!
  if (V.frame === 'none' || page.cover) return page
  const y = kit.pad.top - INSIDE
  const h = (cards ? pageH - kit.pad.bottom : page.contentBottom) + INSIDE - y
  return { ...page, ops: [{ k: 'fn', x: X - INSIDE, y, h, fn: (ctx) => border(ctx, W + INSIDE * 2, h, V.edge, V.frame === 'double') }, ...page.ops] }
}

/** Its cover, with the slip lying across. */
export function coverAcross(kit: Kit, title: Run[]): Op[] {
  const { X, T, pageH: H } = kit
  const signed = [kit.name, kit.date].filter(Boolean).join('　')
  const V = T.vertical!
  const color = V.slipInk
  // the spine is on the left
  const x = X + 74
  const w = PAGE_WIDTH - X * 0.9 - x
  const head = posterTitle(kit, title, { ...T.cover.title, color }, { w: w - 120, h: H * 0.44, max: T.cover.title.size * 1.1 })
  const h = head.h + 124
  const y = H * 0.13
  const by: TextStyle = { ...T.cover.sub, color: V.thread, align: 'left' }
  return [
    { k: 'rect', x: 0, y: 0, w: PAGE_WIDTH, h: H, color: V.cover },
    { k: 'fn', x: 0, y: 0, h: H, fn: (ctx) => {
      ctx.translate(PAGE_WIDTH, 0)
      ctx.scale(-1, 1)
      stitching(ctx, PAGE_WIDTH, H, V.thread)
    } },
    { k: 'fn', x, y, h, fn: (ctx) => pasted(ctx, w, h, V.slip, color, 10, 2.6) },
    ...head.draw(x + 60, y + 58, color),
    ...(signed ? kit.place([{ text: signed }], by, x, y + h + by.size * 0.9, w).ops : []),
  ]
}

/** The frame of a page: one line, or a heavy and a fine one. */
function border(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, double: boolean) {
  ctx.strokeStyle = color
  ctx.lineWidth = 6
  ctx.strokeRect(0, 0, w, h)
  if (!double) return
  ctx.lineWidth = 2
  ctx.strokeRect(-10, -10, w + 20, h + 20)
}

/** A slip of paper pasted on the cover, with a double line around it. */
function pasted(ctx: CanvasRenderingContext2D, w: number, h: number, paper: string, ink: string, edge: number, line: number) {
  const m = ctx.getTransform()
  // canvas shadows ignore the scale of the drawing
  const k = Math.hypot(m.a, m.b)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.32)'
  ctx.shadowBlur = 9 * k
  ctx.shadowOffsetY = 3 * k
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
  ctx.strokeStyle = ink
  ctx.lineWidth = line * 1.8
  ctx.strokeRect(edge, edge, w - edge * 2, h - edge * 2)
  ctx.lineWidth = line * 0.7
  ctx.strokeRect(edge * 1.8, edge * 1.8, w - edge * 3.6, h - edge * 3.6)
}

/** Place one token in a column; `y` is its top, `w` how far down it reaches. */
function glyphs(t: string, cx: number, y: number, w: number, size: number, font: string, color: string): Op[] {
  const op = (text: string, at: number, as: Extract<Op, { k: 'glyph' }>['as']): Op => ({ k: 'glyph', x: cx, y: at, text, font, size, color, as })
  if (STACKED.test(t)) return Array.from(t, (c, i) => op(String(c.charCodeAt(0) - STACK), y + size * 0.86 * (i + 0.5), 'up'))
  const text = t.replace(/[\ue010-\ue019]/g, (c) => String(c.charCodeAt(0) - STACK))
  // half-width marks still sit in a full cell: the blank half is what was cut
  const mid = y + size / 2
  if (CORNER.has(text)) return [op(text, mid, 'corner')]
  if (MIDDLE.has(text)) return [op(text, y + w / 2, 'mid')]
  if (/^\d{1,2}$/.test(text) || EMOJI.test(text)) return [op(text, mid, 'up')]
  if (SIDEWAYS.has(text)) return [op(text, mid, 'side')]
  // a CJK character stands; anything else (Latin words, —— and ……) lies along the column
  if (Array.from(text).length === 1 && /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u{20000}-\u{2fa1f}]/u.test(text)) return [op(text, mid, 'up')]
  return [op(text, y + w / 2, 'side')]
}

function bullet(ctx: CanvasRenderingContext2D, em: number, depth: number, color: string) {
  ctx.beginPath()
  ctx.arc(0, 0, em * (depth ? 0.09 : 0.17), 0, Math.PI * 2)
  ctx.lineWidth = em * 0.045
  ctx.strokeStyle = ctx.fillStyle = color
  if (depth) ctx.fill()
  else ctx.stroke()
}

function diamond(ctx: CanvasRenderingContext2D, em: number, color: string) {
  ctx.rotate(Math.PI / 4)
  ctx.fillStyle = color
  ctx.fillRect(-em * 0.14, -em * 0.14, em * 0.28, em * 0.28)
}

/** One column for two characters, two up to six, three up to nine. */
const sealWidth = (n: number, size: number) => size * (n === 2 ? 0.6 : n === 5 || n === 6 ? 0.72 : 1)

/** A seal with the name cut out of it, read down and then left: the edge uneven,
 *  the corners worn, bare spots where the ink did not take. */
function stamp(ctx: CanvasRenderingContext2D, name: string, size: number, font: string, color: string, paper: string) {
  const chars = Array.from(name)
  const n = chars.length
  const cols = n <= 2 ? 1 : n <= 6 ? 2 : 3
  const rows = Math.ceil(n / cols)
  const w = sealWidth(n, size)
  const em = Math.min((size * 0.9) / rows, (w * 0.92) / cols) * 0.96
  ctx.font = font.replace(/[\d.]+px/, `${em}px`)
  const r = rng(chars.reduce((a, c) => a * 31 + c.codePointAt(0)!, 7) >>> 0)
  const off = (d: number) => (r() - 0.5) * 2 * d
  ctx.translate(0, size / 2)
  ctx.rotate((off(2.2) * Math.PI) / 180)
  ctx.translate(-w / 2, -size / 2)

  // the stone
  const edge: [number, number][] = []
  const worn = size * 0.045
  const side = (ax: number, ay: number, bx: number, by: number) => {
    const len = Math.hypot(bx - ax, by - ay)
    const steps = Math.max(3, Math.round(len / (size / 9)))
    const [ux, uy] = [(bx - ax) / len, (by - ay) / len]
    for (let i = 0; i < steps; i++) {
      const t = i ? (i / steps) * len : worn * 0.6
      const d = off(size * 0.012) - (i ? 0 : worn * 0.6)
      edge.push([ax + ux * t + uy * d, ay + uy * t - ux * d])
    }
  }
  side(0, 0, w, 0)
  side(w, 0, w, size)
  side(w, size, 0, size)
  side(0, size, 0, 0)
  ctx.fillStyle = color
  ctx.beginPath()
  edge.forEach(([x, y], i) => {
    const [nx, ny] = edge[(i + 1) % edge.length]
    const mid = [(x + nx) / 2, (y + ny) / 2] as const
    if (i) ctx.quadraticCurveTo(x, y, ...mid)
    else ctx.moveTo(...mid)
  })
  const [a, b] = edge
  ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
  ctx.fill()

  // the name: a column with fewer characters has taller ones
  ctx.fillStyle = ctx.strokeStyle = paper
  ctx.textAlign = 'center'
  ctx.lineWidth = em * 0.02
  let at = 0
  for (let c = 0; c < cols; c++) {
    const m = Math.floor(n / cols) + (c < n % cols ? 1 : 0)
    const cell = (size * 0.9) / m
    for (let i = 0; i < m; i++) {
      ctx.save()
      ctx.translate(w * (0.04 + (0.92 * (cols - c - 0.5)) / cols) + off(size * 0.008), size * 0.05 + cell * (i + 0.5))
      ctx.rotate(off(0.02))
      ctx.scale(1, Math.min(1.6, (cell * rows) / (size * 0.9)))
      ctx.fillText(chars[at], 0, em * 0.37)
      ctx.strokeText(chars[at++], 0, em * 0.37)
      ctx.restore()
    }
  }

  // where the ink did not take: mostly along the edge
  for (let i = 0; i < 60; i++) {
    const rim = i < 26
    const x = rim && r() < 0.6 ? (r() < 0.5 ? 0 : w) + off(size * 0.05) : r() * w
    const y = rim && x > size * 0.06 && x < w - size * 0.06 ? (r() < 0.5 ? 0 : size) + off(size * 0.05) : r() * size
    const d = size * (rim ? 0.004 + r() * 0.014 : 0.002 + r() * 0.007)
    ctx.globalAlpha = rim ? 0.35 + r() * 0.6 : 0.25 + r() * 0.5
    ctx.beginPath()
    ctx.ellipse(x, y, d, d * (0.6 + r() * 0.4), r() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

/** Four-hole binding along the right edge: two threads side by side, a hole at every turn. */
function stitching(ctx: CanvasRenderingContext2D, w: number, h: number, color: string) {
  const x = w - 96
  // the board bends where it is sewn
  const bend = ctx.createLinearGradient(x - 40, 0, x + 26, 0)
  bend.addColorStop(0, 'rgba(0,0,0,0)')
  bend.addColorStop(0.55, 'rgba(0,0,0,0.16)')
  bend.addColorStop(0.7, 'rgba(255,255,255,0.07)')
  bend.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = bend
  ctx.fillRect(x - 40, 0, 66, h)
  ctx.lineCap = 'round'
  const stroke = (style: string, width: number, draw: () => void) => {
    ctx.strokeStyle = style
    ctx.lineWidth = width
    ctx.beginPath()
    draw()
    ctx.stroke()
  }
  /** along the edge (from, to on y) or across it (from x to the edge, at y) */
  const thread = (along: boolean, from: number, to: number, y: number) => {
    for (const d of [-3.4, 3.4]) {
      const point = (t: number): [number, number] => (along ? [x + d, t] : [t, y + d])
      const line = (dx: number, dy: number) => () => {
        const [ax, ay] = point(from)
        const [bx, by] = point(to)
        ctx.moveTo(ax + dx, ay + dy)
        ctx.lineTo(bx + dx, by + dy)
      }
      stroke('rgba(0,0,0,0.3)', 5, line(1.5, 3))
      stroke(color, 4.6, line(0, 0))
      stroke('rgba(0,0,0,0.16)', 1.2, () => {
        for (let t = from + 6; t < to; t += 9) {
          const [px, py] = point(t)
          ctx.moveTo(px - 2.4, py - (along ? 2.4 : -2.4))
          ctx.lineTo(px + 2.4, py + (along ? 2.4 : -2.4))
        }
      })
    }
  }
  const holes = [0.06, 0.353, 0.647, 0.94].map((t) => h * t)
  thread(true, -10, h + 10, 0)
  for (const y of holes) thread(false, x, w + 10, y)
  ctx.fillStyle = 'rgba(0,0,0,0.42)'
  for (const y of holes) {
    ctx.beginPath()
    ctx.arc(x, y, 6.5, 0, Math.PI * 2)
    ctx.fill()
  }
}
