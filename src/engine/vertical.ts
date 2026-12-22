import type { FontSpec, TextStyle } from '../themes/types'
import { fontString } from './fonts'
import { breakBalanced, breakLines, codeLines, tokens, type Line } from './linebreak'
import type { LayoutInput } from './layout'
import { makeKit, shift, type Box } from './page/kit'
import { table } from './page/table'
import { PAGE_WIDTH, RATIO_HEIGHT, type Block, type Measurer, type Op, type Page, type Run } from './types'

// Vertical setting: characters run down, columns run from right to left.
// Every page is a grid of equal columns, as on ruled letter paper; everything
// (titles, pictures, code) takes a whole number of them.

/** four digits before 年 are stacked one by one; marked with private-use characters */
const STACK = 0xe010
const STACKED = /^[\ue010-\ue019]+$/
const EMOJI = /\p{Extended_Pictographic}/u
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
const cnNumber = (n: number) => (n <= 10 ? (n === 10 ? '十' : CN[n]) : n < 20 ? '十' + CN[n - 10] : CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : ''))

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
  /** no column rules inside */
  open?: boolean
  brk?: boolean
  /** the first columns of a block: its place in the text */
  at?: string
  /** a divider: pointless at the start or end of a page */
  divider?: boolean
  /** the same content in fewer columns, when that is all the page has left */
  fit?: (n: number) => VBox | null
  /** the signature: moves in close rather than onto a page of its own */
  signature?: boolean
  /** how far down the text of this column reaches */
  reach?: number
  draw: (right: number, top: number) => Op[]
}

export function layoutVertical(input: LayoutInput): Page[] {
  if (input.settings.mode === 'cards') {
    // a last card with only a column or two on it: set the columns a little
    // closer if that saves the card
    const first = build(input, 0)
    if (first.leaves < 2 || first.last > 0.5) return first.pages
    for (const extra of [1, 2]) {
      const r = build(input, 0, extra)
      if (r.leaves < first.leaves) return r.pages
    }
    return first.pages
  }
  // a long image is a stack of pages. Try column heights and keep the one that
  // leaves the fewest empty columns on the last page
  let best: { pages: Page[]; score: number } | null = null
  for (let rows = 14; rows <= 24; rows++) {
    const r = build(input, rows)
    const score = r.empty + Math.abs(rows - 20) * 0.03 + (r.leaves === 1 ? 0 : rows < 18 ? 0.3 : 0)
    if (!best || score < best.score - 1e-9) best = { pages: r.pages, score }
  }
  return best!.pages
}

interface Built {
  pages: Page[]
  /** columns left empty, in pages */
  empty: number
  leaves: number
  /** how much of the last page is used */
  last: number
}

function build(input: LayoutInput, rows: number, extra = 0): Built {
  const { theme: T, settings, image } = input
  const V = T.vertical!
  const s = settings.fontScale
  const cards = settings.mode === 'cards'
  const pad = cards ? T.cardPadding : T.padding
  const measure = verticalMeasure(input.measure)
  const em = T.body.size * s
  const W = PAGE_WIDTH - pad.x * 2
  const N = Math.max(3, Math.min(Math.floor(W / (em * T.body.lineHeight)) + extra, Math.max(3, Math.floor(W / (em * 1.6)))))
  /** column pitch */
  const P = W / N
  const right = pad.x + W
  // the frame, and the text area inside it: a whole number of characters high
  const avail = cards ? RATIO_HEIGHT[settings.ratio] - pad.top - pad.bottom : 0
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
    const paused = (ls: Line[]) => ls.slice(0, -1).every((l) => /[，。、；：！？」』》】）｜]$/.test(l.atoms[l.atoms.length - 1]?.text ?? ''))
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

  // ── cover ──
  let blocks = input.blocks
  let cover: Page | null = null
  const signature = settings.showSignature ? settings.signature.trim() : ''
  const date = settings.showDate && input.date ? verticalDate(input.date) : ''
  if (cards && settings.cover && blocks[0]?.type === 'heading' && blocks[0].level === 1) {
    cover = coverPage(blocks[0].runs)
    blocks = blocks.slice(1)
  }

  /** The cover of a stitched book: coloured paper, a title slip, thread on the right. */
  function coverPage(runs0: Run[]): Page {
    const PH = RATIO_HEIGHT[settings.ratio]
    const runs = map(runs0)
    const tall = PH * 0.62
    let base = scaled(T.cover.title)
    let lines: Line[] = []
    for (let k = 1; k > 0.5; k -= 0.07) {
      const r = titleLines(runs, { ...T.cover.title, size: T.cover.title.size * Math.min(1.1, s) * k }, tall)
      base = r.st
      lines = r.lines
      if (lines.length <= 2) break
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
      { k: 'rect', ...slip, color: V.slip },
      {
        k: 'fn',
        x: slip.x,
        y: slip.y,
        h: slip.h,
        fn: (ctx) => {
          ctx.strokeStyle = V.slipInk
          ctx.lineWidth = line * 1.8
          ctx.strokeRect(edge, edge, slip.w - edge * 2, slip.h - edge * 2)
          ctx.lineWidth = line * 0.7
          ctx.strokeRect(edge * 1.8, edge * 1.8, slip.w - edge * 3.6, slip.h - edge * 3.6)
        },
      },
    ]
    lines.forEach((l, i) => ops.push(...columnOps(l, runs, slip.x + slip.w - base.size * 0.35 - adv * (i + 0.5), slip.y + base.size * 0.75, base, font, V.slipInk, false)))
    if (signature) {
      const small: TextStyle = { ...T.cover.sub, size: em * 0.92, color: V.thread }
      const r = map([{ text: signature }])
      const f = fontOf(small, false)
      const l = breakLines(r, { maxWidth: PH * 0.5, size: small.size, fontOf: f, measure, vertical: true })[0]
      ops.push(...columnOps(l, r, slip.x + small.size * 0.6, PH * 0.91 - l.width, small, f, small.color, false))
    }
    return { index: 0, total: 0, width: PAGE_WIDTH, height: PH, ops, contentTop: 0, contentBottom: PH, cover: true, num: 0, numTotal: 0 }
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
          top: drop + (verse || label ? em * 2 : 0),
          indent: verse || inQuote || label ? 0 : em * 2,
          font: quoteFont,
          color,
        })
        if (label) boxes[boxes.length - 1].keep = true
        if (stanza) for (let k = from; k < boxes.length - 1; k++) boxes[k].keep = true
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
          let w = Math.min(W, P * columns - em * 0.4)
          let h = w * ratio
          if (h > H * 0.86) {
            h = H * 0.86
            w = h / ratio
          }
          w *= share
          h *= share
          const n = Math.min(columns, Math.ceil((w + em * 0.4) / P - 0.01))
          return {
            n: n + capN,
            gap: 0,
            keep: false,
            open: true,
            draw: (r, top) => {
              const cap = capLines.flatMap((l, i) =>
                columnOps(l, capRuns, r - n * P - capAdv * (i + 0.5), top + (H - Math.max(h, capLines[0].width)) / 2, note, capFont, note.color, false),
              )
              const at = { x: r - (n * P + w) / 2, y: top + (H - h) / 2, w, h, r: T.image.radius }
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
    const f = fontOf(small, false)
    // a seal holds up to four Chinese characters; other names are written out
    const seal = /^[\u3400-\u9fff]{1,4}$/.test(signature)
    const r = map([{ text: seal ? date : [date, signature].filter(Boolean).join('　') }])
    const box = seal ? em * (signature.length === 1 ? 1.1 : signature.length === 2 ? 1.6 : 1.7) : 0
    const l = r[0].text ? breakLines(r, { maxWidth: H - box - em * 2, size: small.size, fontOf: f, measure, vertical: true })[0] : null
    boxes.push({
      n: 1,
      gap: 1,
      keep: false,
      signature: true,
      reach: (l?.width ?? 0) + box + em * 2,
      draw: (x, top) => {
        const cx = x - P / 2
        const end = top + H - em * 0.5
        const ops: Op[] = l ? columnOps(l, r, cx, end - box - (seal ? em * 0.5 : 0) - l.width, small, f, small.color, false) : []
        if (seal) ops.push({ k: 'fn', x: cx, y: end - box, h: box, fn: (ctx) => stamp(ctx, signature, box, fontString({ ...T.headings[1].font, weight: 700 }, 10), V.seal) })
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
    manual?: string
  }
  const leaves: Leaf[] = []
  let cur: Leaf = { ops: [], open: new Set(), used: 0, marks: [] }
  const next = () => {
    leaves.push(cur)
    cur = { ops: [], open: new Set(), used: 0, marks: [] }
  }
  for (let i = 0; i < boxes.length; i++) {
    let b = boxes[i]
    if (b.brk) {
      if (cur.used) next()
      cur.manual = b.at
      continue
    }
    let need = b.n
    for (let j = i; boxes[j].keep && j + 1 < boxes.length && !boxes[j + 1].brk; j++) need += boxes[j + 1].n + boxes[j + 1].gap
    let gap = cur.used ? b.gap : 0
    if (b.signature && cur.used + gap + 1 > N) {
      // no room for a column to spare: the next column, or the foot of the last
      gap = 0
      const before = boxes[i - 1]
      if (cur.used === N && before?.reach && before.reach + b.reach! <= H) {
        const r = right - (N - 1) * P
        const draw = b.draw
        cur.ops.push((top) => draw(r, top + textTop))
        continue
      }
    }
    const room = N - cur.used - gap
    if (b.fit && cur.used && room < b.n) b = b.fit(room) ?? b
    need = Math.max(need === boxes[i].n ? b.n : need, b.n)
    if (cur.used && (cur.used + gap + b.n > N || (need <= N && cur.used + gap + need > N))) {
      next()
      gap = 0
    }
    if (b.divider && (!cur.used || cur.used === N - 1)) continue
    const from = cur.used + gap
    const r = right - from * P
    const at = boxes[i].at
    if (at && cur.used && !boxes[i - 1].keep) cur.marks.push({ at, pos: r + (gap * P) / 2 })
    cur.ops.push((top) => b.draw(r, top + textTop))
    if (b.open) for (let k = 1; k < b.n; k++) cur.open.add(from + k)
    cur.used = from + b.n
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
      ctx.strokeStyle = V.line
      ctx.lineWidth = 5
      ctx.strokeRect(0, 0, W, frameH)
      if (V.frame === 'double') {
        ctx.lineWidth = 2
        ctx.strokeRect(-10, -10, W + 20, frameH + 20)
      }
    },
  })

  const pages: Page[] = []
  if (cover) pages.push(cover)
  if (cards) {
    const PH = RATIO_HEIGHT[settings.ratio]
    leaves.forEach((l, i) =>
      pages.push({
        index: 0, total: 0, width: PAGE_WIDTH, height: PH,
        ops: [rules(pad.top, l.open), ...l.ops.flatMap((f) => f(pad.top))],
        contentTop: pad.top, contentBottom: PH - pad.bottom, cover: false, num: i + 1, numTotal: leaves.length,
        marks: l.marks, manual: l.manual, vertical: true,
      }),
    )
  } else {
    const between = em * 1.4
    const h = Math.round(pad.top + leaves.length * frameH + (leaves.length - 1) * between + pad.bottom)
    pages.push({
      index: 0, total: 0, width: PAGE_WIDTH, height: h,
      ops: leaves.flatMap((l, i) => {
        const top = pad.top + i * (frameH + between)
        return [rules(top, l.open), ...l.ops.flatMap((f) => f(top))]
      }),
      contentTop: pad.top, contentBottom: h - pad.bottom, cover: false, num: 1, numTotal: 1,
    })
  }
  pages.forEach((p, i) => {
    p.index = i
    p.total = pages.length
  })
  return {
    pages,
    empty: leaves.reduce((sum, l) => sum + (N - l.used) / N, 0),
    leaves: leaves.length,
    last: leaves[leaves.length - 1].used / N,
  }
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

/** A square seal with the name cut out of it, read down and then left. */
function stamp(ctx: CanvasRenderingContext2D, name: string, size: number, font: string, color: string) {
  const chars = Array.from(name)
  const cols = chars.length > 2 ? 2 : 1
  const w = cols === 1 && chars.length === 2 ? size * 0.62 : size
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(-w / 2, 0, w, size, size * 0.07)
  ctx.fill()
  const rows = Math.min(2, chars.length)
  const cell = size * 0.86 / rows
  const fs = Math.min(cell, (w * 0.88) / cols) * 0.94
  ctx.font = font.replace(/[\d.]+px/, `${fs}px`)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#FBF6EC'
  chars.forEach((c, i) => {
    const col = Math.floor(i / 2)
    // a third character has the left column to itself
    const alone = chars.length === 3 && i === 2
    const x = cols === 1 ? 0 : (0.5 - col) * w * 0.46
    const y = alone ? size / 2 : size * 0.07 + cell * ((i % 2) + 0.5)
    ctx.fillText(c, x, y + fs * 0.37)
  })
}

/** Four-hole binding along the right edge. */
function stitching(ctx: CanvasRenderingContext2D, w: number, h: number, color: string) {
  const x = w - 84
  ctx.strokeStyle = color
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(x, 0)
  ctx.lineTo(x, h)
  for (const t of [0.06, 0.35, 0.65, 0.94]) {
    ctx.moveTo(x, h * t)
    ctx.lineTo(w, h * t)
  }
  ctx.stroke()
}
