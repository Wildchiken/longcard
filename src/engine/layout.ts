import type { Theme, TextStyle, FontSpec } from '../themes/types'
import { fontString } from './fonts'
import { breakBalanced, breakLines, type Line } from './linebreak'
import { drawOps } from './paint'
import { layoutVertical, suitsVertical } from './vertical'
import {
  PAGE_WIDTH,
  RATIO_HEIGHT,
  type Block,
  type DocSettings,
  type ImageInfo,
  type Measurer,
  type Op,
  type Page,
  type Run,
} from './types'

export interface LayoutInput {
  blocks: Block[]
  theme: Theme
  settings: DocSettings
  measure: Measurer
  image: (src: string) => ImageInfo | undefined
  /** formatted date for the line under the title */
  date?: string
}

const CJK = /[\u3400-\u9fff]/g

/** "约 3 分钟" for Chinese text, "3 min read" otherwise. */
export function readingTime(blocks: Block[]) {
  const text = blocks.map((b) => ('runs' in b ? b.runs.map((r) => r.text).join('') : b.type === 'code' ? b.text : '')).join('')
  const cjk = (text.match(CJK) ?? []).length
  const words = text.replace(CJK, ' ').split(/\s+/).filter((w) => /\w/.test(w)).length
  const min = Math.max(1, Math.round(cjk / 400 + words / 220))
  return cjk > words ? `约 ${min} 分钟` : `${min} min read`
}

interface Box {
  h: number
  mt: number
  mb: number
  keep: boolean
  quote: number
  ops: Op[]
  brk?: boolean
  /** the first box of a block: its place in the text */
  at?: string
  /** shrink to fit a page (images) */
  fit?: (maxH: number) => Box
  /** the column this box sits in, for quote marks that span boxes */
  cx?: number
  cw?: number
  /** a rail heading: how far down its rail content reaches */
  reach?: number
  /** drawn only when the box is not the first on its page */
  topRule?: Op[]
  /** a step heading: the node's centre, from the top of the box */
  step?: number
  /** ends the sections: starts below the rail, and the step line stops above it */
  clear?: boolean
  /** a divider: a card break already divides, so it is dropped at the top of a card */
  divider?: boolean
}

// "一、系统设置", "（二）", "3. ", "第四部分 " → the heading without its number,
// since the rail and the nodes show the number themselves
const SECTION_NUM = /^\s*(?:day\s*\d{1,2}\s*[·・:：\-–—]?|第?[一二三四五六七八九十]{1,3}(?:章|节|部分|步)?[、．.：:\s]|[（(](?:[一二三四五六七八九十]{1,3}|\d{1,2})[）)]|(?:step\s*)?\d{1,2}(?:[、．:：)）]|\.(?!\d))|第?\d{1,2}(?:章|节|部分|步))\s*/i

export function stripSectionNumber(runs: Run[]): Run[] {
  if (!runs.length) return runs
  const t = runs[0].text.replace(SECTION_NUM, '')
  if (t === runs[0].text) return runs
  const out = [{ ...runs[0], text: t }, ...runs.slice(1)].filter((r) => r.text)
  return out.length ? out : runs
}

const pad2 = (n: number) => (n < 10 ? '0' + n : String(n))

interface Styler {
  font(run: Run): string
  color(run: Run): string
}

/** Vertical position of the baseline inside a line box. */
export function baselineIn(top: number, adv: number, size: number) {
  return top + adv / 2 + size * 0.36
}

function scaled(t: TextStyle, s: number): TextStyle {
  return { ...t, size: t.size * s }
}

function shift(ops: Op[], dy: number): Op[] {
  return ops.map((o) => ({ ...o, y: o.y + dy }))
}

export function layout(input: LayoutInput): Page[] {
  if (input.theme.vertical && suitsVertical(input.blocks)) return layoutVertical(input)
  const pages = layoutOnce(input)
  const { theme: T, settings } = input
  // a quote card is one page: longer text is set smaller until it fits
  if (!T.quoteCard || settings.mode !== 'cards' || pages.length < 2) return pages
  // but no smaller than ordinary body text; past that it runs on to more cards
  const floor = Math.min(1, (15 * 3) / T.body.size)
  let best = pages
  for (let k = 0.9; k >= floor - 0.001; k -= 0.05) {
    const tryPages = layoutOnce({ ...input, settings: { ...settings, fontScale: settings.fontScale * k } })
    if (tryPages.length < best.length) best = tryPages
    if (best.length === 1) break
  }
  return best
}

function layoutOnce(input: LayoutInput): Page[] {
  const { theme: T, settings, measure } = input
  const s = settings.fontScale
  const cards = settings.mode === 'cards'
  const pad = cards ? T.cardPadding : T.padding
  const X = pad.x
  const W = PAGE_WIDTH - pad.x * 2
  const body = scaled(T.body, s)
  const paraGap = T.body.paraGap * s

  const makeStyler = (base: TextStyle, opts: { rich: boolean; font?: FontSpec; color?: string }): Styler => {
    const baseFont = opts.font ?? base.font
    return {
      font(run) {
        if (run.code) return fontString(T.code.font, base.size * 0.86)
        let f: FontSpec = baseFont
        if (opts.rich && run.bold) f = { ...T.bold.font, italic: f.italic || run.italic }
        else if (run.italic) f = opts.rich ? T.italic.font : { ...f, italic: true }
        else if (run.bold) f = { ...f, weight: Math.max(f.weight, 700) }
        return fontString(f, base.size)
      },
      color(run) {
        if (run.mark && T.mark.kind === 'invert') return T.mark.text ?? '#fff'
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
    align: 'left' | 'center' | 'right',
    maxW: number,
  ): Op[] => {
    const ops: Op[] = []
    const under: Op[] = []
    const off = align === 'center' ? (maxW - line.width) / 2 : align === 'right' ? maxW - line.width : 0
    const base = baselineIn(top, adv, size)
    let markRun = -1
    let markPad = 0
    for (const a of line.atoms) {
      const run = runs[a.run]
      const ax = x0 + off + a.x
      if (run.code) {
        markRun = -1
        under.push({ k: 'rect', x: ax - size * 0.12, y: base - size * 0.8, w: a.w + size * 0.24, h: size * 1.06, color: T.code.inlineBg, r: size * 0.16 })
      }
      if (run.mark) {
        // one continuous mark per run on this line, even across justified gaps
        const prev = under[under.length - 1]
        if (prev && prev.k === 'rect' && markRun === a.run) {
          prev.w = ax + a.w + markPad - prev.x
        } else {
          const m = T.mark
          markRun = a.run
          if (m.kind === 'band') {
            markPad = 2
            under.push({ k: 'rect', x: ax - 2, y: base - size * 0.42, w: a.w + 4, h: size * 0.52, color: m.color })
          } else if (m.kind === 'under') {
            markPad = 0
            under.push({ k: 'rect', x: ax, y: base + size * 0.1, w: a.w, h: Math.max(3, size * 0.16), color: m.color })
          } else if (m.kind === 'box') {
            markPad = size * 0.15
            under.push({ k: 'rect', x: ax - markPad, y: base - size * 0.9, w: a.w + markPad * 2, h: size * 1.2, color: m.color, r: size * 0.1 })
          } else {
            markPad = size * 0.1
            under.push({ k: 'rect', x: ax - markPad, y: base - size * 0.92, w: a.w + markPad * 2, h: size * 1.18, color: m.color })
          }
        }
      } else markRun = -1
      const color = st.color(run)
      ops.push({ k: 'text', x: ax, y: base, text: a.text, font: st.font(run), color })
      if (run.strike) ops.push({ k: 'rect', x: ax, y: base - size * 0.32, w: a.w, h: Math.max(2, size * 0.06), color })
      if (run.link) ops.push({ k: 'rect', x: ax, y: base + size * 0.14, w: a.w, h: Math.max(2, size * 0.05), color })
    }
    return [...under, ...ops]
  }

  const boxes: Box[] = []
  // ── sections: after the first heading, text moves into a column ──
  const SEC = T.section
  let col = { x: X, w: W }
  const inner = SEC ? { x: X + SEC.inset + SEC.gap, w: W - SEC.inset - SEC.gap } : col
  let dropCapPending = true
  let metaDone = false
  let leadPending = false
  const headingCount = { 1: 0, 2: 0, 3: 0 }

  const textBlock = (
    runs: Run[],
    style: TextStyle,
    opts: {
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
    },
  ) => {
    const adv = style.size * style.lineHeight
    const lines = (opts.balance ? breakBalanced : breakLines)(runs, {
      maxWidth: opts.w,
      justify: style.justify,
      size: style.size,
      fontOf: (r) => opts.st.font(r),
      measure,
      indent: opts.indent,
    })
    const perLine = lines.map((line) => lineOps(line, runs, opts.x, 0, adv, style.size, opts.st, style.align ?? 'left', opts.w))
    lines.forEach((_line, i) => {
      const ops = perLine[i]
      if (i === 0 && opts.firstExtra) ops.unshift(...opts.firstExtra(lines, adv, perLine))
      boxes.push({
        h: adv + (i === lines.length - 1 ? opts.lastExtraH ?? 0 : 0),
        mt: i === 0 ? opts.mt : 0,
        mb: i === lines.length - 1 ? opts.mb : 0,
        // keep the first two and the last two lines of a paragraph together,
        // so a card never starts or ends with one stray line
        keep: !!opts.keepAll || (lines.length > 1 && (i === 0 || i === lines.length - 2)),
        quote: opts.quote,
        ops,
      })
    })
    return lines
  }

  /** The cover block: colour from the top edge, signature and date on top,
   *  the title at its foot with a short rule and the reading time (or a subtitle) under it. */
  const heroOps = (title: Run[], blockH: number, sub: Run[] | null): Op[] => {
    const H = T.hero!
    let runs = title
    let hs = scaled(T.headings[1], s)
    let st = makeStyler(hs, { rich: false, color: H.title })
    let target = 2
    const plain = runs.map((r) => r.text).join('')
    const clauses = plain.match(/[^，：；？！,:;?!]+[，：；？！,:;?!]?/g) ?? []
    if (runs.length === 1 && clauses.length >= 2 && clauses.length <= 3) {
      // "新 Mac 到手，我会先做的 8 件事": one clause per line, sized to the longest
      const f = st.font(runs[0])
      const widest = Math.max(...clauses.map((c) => measure.width(c.replace(/[，,]$/, ''), f)))
      const k = Math.min(1, (W * 0.98) / widest)
      if (k >= 0.55) {
        hs = scaled(T.headings[1], s * k)
        st = makeStyler(hs, { rich: false, color: H.title })
        runs = [{ ...runs[0], text: clauses.join('\n') }]
        target = clauses.length
      }
    }
    // long titles step down in size until they fit
    let lines = breakBalanced(runs, { maxWidth: W, size: hs.size, fontOf: st.font, measure })
    for (let k = 0.92; lines.length > target && k > 0.55; k -= 0.08) {
      hs = scaled(T.headings[1], s * k)
      st = makeStyler(hs, { rich: false, color: H.title })
      lines = breakBalanced(runs, { maxWidth: W, size: hs.size, fontOf: st.font, measure })
    }
    const adv = hs.size * hs.lineHeight
    const ops: Op[] = [{ k: 'rect', x: 0, y: 0, w: PAGE_WIDTH, h: blockH, color: H.color }]
    const kick = H.kicker
    const kf = fontString(kick.font, kick.size)
    const ky = H.inset + kick.size
    const name = settings.showSignature ? settings.signature.trim() : ''
    const date = settings.showDate ? input.date ?? '' : ''
    if (name) ops.push({ k: 'text', x: X, y: ky, text: name, font: kf, color: kick.color })
    if (date) ops.push({ k: 'text', x: X + W - measure.width(date, kf), y: ky, text: date, font: kf, color: kick.color })
    // from the bottom up
    const meta = scaled(H.meta, s)
    const mst = makeStyler(meta, { rich: false, color: H.meta.color })
    const madv = meta.size * meta.lineHeight
    const below = sub ?? [{ text: readingTime(input.blocks) }]
    const subLines = breakLines(below, { maxWidth: W * 0.92, size: meta.size, fontOf: mst.font, measure })
    let y = blockH - H.inset - subLines.length * madv
    const subTop = y
    for (const l of subLines) {
      ops.push(...lineOps(l, below, X, y, madv, meta.size, mst, 'left', W))
      y += madv
    }
    const ruleY = subTop - meta.size * 0.9
    ops.push({ k: 'rect', x: X, y: ruleY, w: H.inset * 1.1, h: Math.max(3, H.inset * 0.09), color: H.rule })
    let ty = ruleY - meta.size * 1.4 - lines.length * adv
    for (const l of lines) {
      ops.push(...lineOps(l, runs, X, ty, adv, hs.size, st, 'left', W))
      ty += adv
    }
    return ops
  }
  const heroBox = (title: Run[]) => {
    const blockH = cards ? RATIO_HEIGHT[settings.ratio] * 0.56 : T.hero!.height
    boxes.push({ h: blockH - pad.top, mt: 0, mb: paraGap * 1.6 + body.size, keep: true, quote: 0, ops: shift(heroOps(title, blockH, null), -pad.top) })
  }

  function sectionHeading(runs0: Run[], index: number) {
    const S = SEC!
    const runs = stripSectionNumber(runs0)
    const h2 = T.headings[2]
    if (S.kind === 'rail') {
      // the rail: a big number with the heading under it; the text starts level with the number
      const nf = fontString(S.number.font, S.number.size * s)
      const nSize = S.number.size * s
      const hs = scaled(S.heading, s)
      const st = makeStyler(hs, { rich: false })
      const hAdv = hs.size * hs.lineHeight
      const bo = { maxWidth: S.inset, size: hs.size, fontOf: st.font, measure }
      let lines = breakBalanced(runs, bo)
      // balancing may split a Latin word ("Home / brew"); a plain break never does
      const latin = /[A-Za-z0-9]/
      const cut = lines.some((l, i) => {
        const next = lines[i + 1]
        if (!next) return false
        const a = l.atoms[l.atoms.length - 1]?.text ?? ''
        const b = next.atoms[0]?.text ?? ''
        return latin.test(a.slice(-1)) && latin.test(b[0] ?? '')
      })
      if (cut) lines = breakLines(runs, bo)
      const ops: Op[] = [{ k: 'text', x: X, y: nSize * 0.8, text: pad2(index), font: nf, color: S.number.color }]
      let y = nSize * 1.05
      for (const l of lines) {
        ops.push(...lineOps(l, runs, X, y, hAdv, hs.size, st, 'left', S.inset))
        y += hAdv
      }
      const before = h2.before * s
      boxes.push({
        h: 0,
        mt: before,
        mb: 0,
        keep: true,
        quote: 0,
        ops,
        reach: y,
        topRule: [{ k: 'rect', x: X, y: -before / 2, w: W, h: Math.max(2, 0.6 * 3), color: S.line }],
      })
      return
    }
    // steps: the heading in the column, a numbered node on the line to its left
    const hs = scaled(h2, s)
    const st = makeStyler(hs, { rich: false })
    const adv = hs.size * hs.lineHeight
    const node = S.node!
    const r = (node.size * Math.min(1.15, s)) / 2
    const cy = adv / 2
    const nf = fontString(S.number.font, S.number.size * Math.min(1.15, s))
    const label = String(index)
    const nw = measure.width(label, nf)
    const start = boxes.length
    textBlock(runs, hs, {
      x: inner.x,
      w: inner.w,
      st,
      mt: h2.before * s,
      mb: h2.after * s,
      keepAll: true,
      balance: true,
      quote: 0,
      firstExtra: () => [
        {
          k: 'fn',
          x: X + node.size / 2,
          y: cy,
          h: r * 2,
          fn: (ctx) => {
            ctx.fillStyle = node.color
            ctx.beginPath()
            ctx.arc(0, 0, r, 0, Math.PI * 2)
            ctx.fill()
          },
        },
        { k: 'text', x: X + node.size / 2 - nw / 2, y: cy + S.number.size * Math.min(1.15, s) * 0.36, text: label, font: nf, color: S.number.color },
      ],
    })
    // the first line of the heading carries the node
    boxes[start].step = cy
  }

  // ── cover ──
  let blocks = input.blocks
  let coverPage: Page | null = null
  if (cards && settings.cover && !T.quoteCard && blocks[0]?.type === 'heading' && blocks[0].level === 1) {
    const title = blocks[0].runs
    let sub: Run[] | null = null
    const next = blocks[1]
    if (next?.type === 'paragraph' && next.runs.map((r) => r.text).join('').length <= 120) sub = next.runs
    blocks = blocks.slice(sub ? 2 : 1)
    coverPage = buildCover(title, sub)
  }

  function buildCover(title: Run[], sub: Run[] | null): Page {
    const H = RATIO_HEIGHT[settings.ratio]
    if (T.hero) {
      const ops = heroOps(title, H, sub)
      return { index: 0, total: 0, width: PAGE_WIDTH, height: H, ops, contentTop: 0, contentBottom: H, cover: true, num: 0, numTotal: 0 }
    }
    const ts = scaled(T.cover.title, Math.min(1.15, s))
    const ss = scaled(T.cover.sub, s)
    const tRuns = T.cover.upper ? title.map((r) => ({ ...r, text: r.text.toUpperCase() })) : title
    const tSt = makeStyler(ts, { rich: false })
    const sSt = makeStyler(ss, { rich: true })
    const tAdv = ts.size * ts.lineHeight
    const sAdv = ss.size * ss.lineHeight
    const tLines = breakBalanced(tRuns, { maxWidth: W, size: ts.size, fontOf: tSt.font, measure })
    const sLines = sub ? breakLines(sub, { maxWidth: W * 0.9, size: ss.size, fontOf: sSt.font, measure }) : []
    const gap = sub ? ts.size * 0.8 : 0
    const total = tLines.length * tAdv + gap + sLines.length * sAdv
    const top = T.cardPadding.top
    const bottom = H - T.cardPadding.bottom
    let y =
      T.cover.valign === 'top' ? top + 40 : T.cover.valign === 'bottom' ? bottom - total - 40 : (top + bottom - total) / 2
    const ops: Op[] = []
    for (const l of tLines) {
      ops.push(...lineOps(l, tRuns, X, y, tAdv, ts.size, tSt, ts.align ?? 'left', W))
      y += tAdv
    }
    y += gap
    const subW = W * 0.9
    const subX = (ss.align ?? 'left') === 'center' ? X + (W - subW) / 2 : (ss.align ?? 'left') === 'right' ? X + W - subW : X
    for (const l of sLines) {
      ops.push(...lineOps(l, sub!, subX, y, sAdv, ss.size, sSt, ss.align ?? 'left', subW))
      y += sAdv
    }
    return { index: 0, total: 0, width: PAGE_WIDTH, height: H, ops, contentTop: top, contentBottom: bottom, cover: true, num: 0, numTotal: 0 }
  }

  // ── quote card: the title becomes the source line at the end ──
  const Q = T.quoteCard
  let quoteTitle = ''
  if (Q) {
    if (blocks[0]?.type === 'heading' && blocks[0].level === 1) {
      quoteTitle = blocks[0].runs.map((r) => r.text).join('')
      blocks = blocks.slice(1)
    }
    const size = Q.mark.size * Math.min(1, s)
    const font = fontString(Q.mark.font, size)
    const h = size * 0.5
    // centred when drawn, so a late-loading face cannot shift it
    const mark = (ctx: CanvasRenderingContext2D) => {
      ctx.font = font
      ctx.textAlign = 'left'
      ctx.fillStyle = Q.mark.color
      // centre the ink, not the advance: a CJK fallback sets “ on the right of a full-width box
      const m = ctx.measureText('“')
      ctx.fillText('“', -(m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, size * 0.72)
    }
    boxes.push({ h, mt: 0, mb: Q.space * 0.4 * Math.min(1, s), keep: true, quote: 0, ops: [{ k: 'fn', x: X + W / 2, y: 0, h, fn: mark }] })
  }

  // ── cover block: colour from the top edge, title at its foot ──
  // ── blocks → boxes ──
  // a divider after the last section starts the closing words: they belong to
  // no section, so they go back to the full width
  const isSection = (b: Block) => b.type === 'heading' && b.level === 2 && b.quote === 0
  const lastSection = SEC ? blocks.findLastIndex(isSection) : -1
  const closing = lastSection < 0 ? -1 : blocks.findIndex((b, i) => i > lastSection && b.type === 'hr' && b.quote === 0)
  for (const [bi, b] of blocks.entries()) {
    const qi = b.quote * T.quote.indent
    if (bi === closing) col = { x: X, w: W }
    if (SEC && b.type === 'heading' && b.level === 2 && b.quote === 0) col = inner
    const x = col.x + qi
    const w = col.w - qi
    const inQuote = b.quote > 0
    const from = boxes.length
    switch (b.type) {
      case 'heading': {
        if (SEC && b.level === 2 && !inQuote) {
          const index = ++headingCount[2]
          sectionHeading(b.runs, index)
          break
        }
        if (T.hero && b.level === 1 && boxes.length === 0 && !inQuote) {
          heroBox(b.runs)
          metaDone = true
          dropCapPending = true
          break
        }
        const hs = scaled(T.headings[b.level], s)
        const runs = T.headings[b.level].upper ? b.runs.map((r) => ({ ...r, text: r.text.toUpperCase() })) : b.runs
        const st = makeStyler(hs, { rich: false, color: inQuote ? T.quote.color : undefined })
        const paint = T.headings[b.level].paint
        const first = boxes.length === 0
        const index = ++headingCount[b.level]
        textBlock(runs, hs, {
          x,
          w,
          st,
          mt: T.headings[b.level].before * s,
          mb: T.headings[b.level].after * s,
          keepAll: true,
          balance: true,
          quote: b.quote,
          firstExtra: paint
            ? (lines, adv, perLine) => [
                {
                  k: 'fn',
                  x,
                  y: 0,
                  h: lines.length * adv,
                  fn: (ctx) =>
                    paint(ctx, {
                      x: 0,
                      y: 0,
                      w,
                      h: lines.length * adv,
                      lineWidths: lines.map((l) => l.width),
                      lineHeight: adv,
                      align: hs.align ?? 'left',
                      first,
                      index,
                      redraw: (ctx, dx, dy, color) => {
                        // text ops only, relative to the heading's top-left
                        const texts = perLine.flatMap((ops, li) =>
                          ops.filter((o) => o.k === 'text').map((o) => ({ ...o, x: o.x - x + dx, y: o.y + li * adv + dy, color })),
                        )
                        drawOps(ctx, texts)
                      },
                    }),
                },
              ]
            : undefined,
        })
        if (b.level === 1) {
          dropCapPending = true
          if (T.meta && !metaDone && !inQuote) {
            metaDone = true
            const meta = scaled(T.meta, s)
            const byline = T.meta.timeOnly ? [] : [settings.showSignature ? settings.signature.trim() : '', settings.showDate ? input.date ?? '' : '']
            const parts = [...byline, readingTime(input.blocks)]
            const mst = makeStyler(meta, { rich: false })
            textBlock([{ text: parts.filter(Boolean).join('  ·  ') }], meta, { x, w, st: mst, mt: 0, mb: T.meta.after * s, keepAll: true, quote: 0 })
          }
          leadPending = !!T.lead
        }
        break
      }
      case 'paragraph': {
        if (leadPending && T.lead && !inQuote) {
          leadPending = false
          const lead = scaled(T.lead, s)
          textBlock(b.runs, lead, { x, w, st: makeStyler(lead, { rich: true }), mt: paraGap, mb: paraGap * 1.4 + lead.size * 0.4, quote: 0 })
          break
        }
        leadPending = false
        if (Q && !inQuote && /^\s*[—–-]{1,2}/.test(b.runs[0]?.text ?? '')) {
          const a = scaled(Q.attribution, s)
          // "——外婆" → "——  外婆"
          const runs = [{ ...b.runs[0], text: b.runs[0].text.replace(/^\s*([—–-]{1,2})\s*/, '$1\u3000') }, ...b.runs.slice(1)]
          textBlock(runs, a, { x, w, st: makeStyler(a, { rich: true }), mt: paraGap * 1.6, mb: paraGap, quote: 0 })
          break
        }
        const st = makeStyler(body, {
          rich: true,
          font: inQuote ? T.quote.font : undefined,
          color: inQuote ? T.quote.color : undefined,
        })
        const adv = body.size * body.lineHeight
        const firstChar = b.runs[0]?.text ? Array.from(b.runs[0].text)[0] : ''
        const dc = T.dropCap
        const plain = b.runs.map((r) => r.text).join('')
        // poems and one-liners: a drop cap needs a real paragraph beside it
        const useDrop =
          dc &&
          dropCapPending &&
          !inQuote &&
          !!firstChar &&
          /[\p{L}\p{N}]/u.test(firstChar) &&
          !b.runs[0].code &&
          !plain.includes('\n') &&
          Array.from(plain).length >= 36
        dropCapPending = false
        if (useDrop) {
          const n = dc.lines
          const capSize = (n - 1) * adv + body.size * 1.02
          const capFont = fontString(dc.font, capSize)
          const capW = measure.width(firstChar, capFont) + body.size * 0.3
          const runs = [{ ...b.runs[0], text: b.runs[0].text.slice(firstChar.length) }, ...b.runs.slice(1)]
          const lines = breakLines(runs, {
            maxWidth: w,
            justify: body.justify,
            size: body.size,
            fontOf: st.font,
            measure,
            indent: (k) => (k < n ? capW : 0),
          })
          const missing = Math.max(0, n - lines.length)
          // re-run through textBlock so boxes are produced consistently
          textBlock(runs, body, {
            x,
            w,
            st,
            mt: paraGap,
            mb: paraGap,
            quote: 0,
            indent: (k) => (k < n ? capW : 0),
            lastExtraH: missing * adv,
            firstExtra: () => [
              {
                k: 'text',
                x,
                y: baselineIn((n - 1) * adv, adv, body.size),
                text: firstChar,
                font: capFont,
                color: dc.color,
              },
            ],
          })
          // the first n lines stay together so the cap is never cut
          const start = boxes.length - lines.length
          for (let k = start; k < Math.min(boxes.length - 1, start + n - 1); k++) boxes[k].keep = true
          break
        }
        const ind = T.body.indent && !inQuote ? T.body.indent * body.size : 0
        let pruns = b.runs
        if (Q && !inQuote && b.runs.length === 1 && !plain.includes('\n')) {
          // a quote card fills each line with whole clauses: break after a comma
          const clauses = plain.match(/[^，。；！？,;!?]+[，。；！？,;!?”」』]*/g) ?? [plain]
          const f = st.font(b.runs[0])
          const out: string[] = []
          for (const c of clauses) {
            const last = out[out.length - 1]
            if (last !== undefined && measure.width(last + c, f) <= w) out[out.length - 1] = last + c
            else out.push(c)
          }
          pruns = [{ ...b.runs[0], text: out.join('\n') }]
        }
        textBlock(pruns, body, {
          x,
          w,
          st,
          mt: paraGap,
          mb: paraGap,
          quote: b.quote,
          indent: ind ? (k) => (k === 0 ? ind : 0) : undefined,
        })
        break
      }
      case 'listItem': {
        const mfont = fontString(T.list.font ?? T.body.font, body.size)
        const marker = T.list.marker(b.ordered, b.index, b.depth)
        // wide markers like "一、" or "10." must still sit inside the margin
        const li = Math.max(T.list.indent * s, measure.width(T.list.marker(b.ordered, 1, b.depth), mfont) + body.size * 0.5)
        const lx = x + li * (b.depth + 1)
        const lw = w - li * (b.depth + 1)
        const st = makeStyler(body, { rich: true, color: inQuote ? T.quote.color : undefined })
        const adv = body.size * body.lineHeight
        const task = b.task
        const taskPaint = T.list.task
        textBlock(b.runs.length ? b.runs : [{ text: ' ' }], body, {
          x: lx,
          w: lw,
          st,
          mt: paraGap * 0.3,
          mb: paraGap * 0.3,
          quote: b.quote,
          firstExtra: () => {
            if (task !== null && taskPaint) {
              const size = body.size * 0.78
              return [
                {
                  k: 'fn',
                  x: lx - li / 2 - size * 0.1,
                  y: adv / 2,
                  h: size,
                  fn: (ctx) => taskPaint(ctx, 0, 0, size, task),
                },
              ]
            }
            const mw = measure.width(marker, mfont)
            return [{ k: 'text', x: lx - mw - body.size * 0.45, y: baselineIn(0, adv, body.size), text: marker, font: mfont, color: T.list.color }]
          },
        })
        break
      }
      case 'code': {
        const size = (T.code.size ?? T.body.size * 0.8) * s
        const adv = size * 1.6
        const padX = size * 1.1
        const padY = size * 0.9
        const font = fontString(T.code.font, size)
        const st: Styler = { font: () => font, color: () => T.code.color }
        const all: Line[] = []
        const srcLines = b.text.split('\n')
        const lineRuns = srcLines.map((t) => [{ text: t || ' ' }])
        const owner: number[] = []
        srcLines.forEach((_, i) => {
          const ls = breakLines(lineRuns[i], { maxWidth: w - padX * 2, size, fontOf: () => font, measure })
          ls.forEach((l) => {
            all.push(l)
            owner.push(i)
          })
        })
        all.forEach((l, i) => {
          const first = i === 0
          const last = i === all.length - 1
          const top = first ? padY : 0
          const h = adv + top + (last ? padY : 0)
          boxes.push({
            h,
            mt: first ? paraGap : 0,
            mb: last ? paraGap : 0,
            keep: first,
            quote: b.quote,
            ops: [
              { k: 'rect', x, y: 0, w, h: h + (last ? 0 : 1), color: T.code.bg },
              ...lineOps(l, lineRuns[owner[i]], x + padX, top, adv, size, st, 'left', w - padX * 2),
            ],
          })
        })
        break
      }
      case 'hr': {
        const h = T.hr.height
        const paint = T.hr.paint
        boxes.push({
          h,
          mt: paraGap * 1.4,
          mb: paraGap * 1.4,
          keep: false,
          divider: true,
          quote: b.quote,
          ops: [{ k: 'fn', x, y: 0, h, fn: (ctx) => paint(ctx, 0, h / 2, w) }],
        })
        break
      }
      case 'image': {
        const info = input.image(b.src)
        const share = (b.size ?? 100) / 100
        // the line under a picture belongs to it: one box, never split
        const small = T.body.size * 0.8 * s
        const capSt: Styler = { font: () => fontString(T.body.font, small), color: () => T.footer.color }
        const capRuns = b.caption ? [{ text: b.caption }] : []
        const capLines = b.caption ? breakBalanced(capRuns, { maxWidth: w * 0.86, size: small, fontOf: capSt.font, measure }) : []
        const capAdv = small * 1.6
        const capGap = capLines.length ? small * 0.7 + (T.image.space ?? 0) : 0
        const capH = capGap + capLines.length * capAdv
        const make = (maxH: number): Box => {
          const ratio = info ? info.height / info.width : 0.6
          let iw = info ? Math.min(w, Math.max(info.width, w * 0.6)) : w
          iw *= share
          let ih = iw * ratio
          if (ih > maxH - capH) {
            ih = Math.max(1, maxH - capH)
            iw = ih / ratio
          }
          const ix = x + (w - iw) / 2
          const r = T.image.radius
          const seed = b.src.length
          const pre = T.image.paint
          const post = T.image.after
          const ops: Op[] = []
          if (pre) ops.push({ k: 'fn', x: ix, y: 0, h: ih, fn: (ctx) => pre(ctx, 0, 0, iw, ih, seed) })
          ops.push(
            info
              ? { k: 'image', x: ix, y: 0, w: iw, h: ih, src: b.src, r }
              : { k: 'rect', x: ix, y: 0, w: iw, h: ih, color: 'rgba(127,127,127,0.15)', r },
          )
          if (post) ops.push({ k: 'fn', x: ix, y: 0, h: ih, fn: (ctx) => post(ctx, 0, 0, iw, ih, seed) })
          const sp = T.image.space ?? 0
          capLines.forEach((l, i) => ops.push(...lineOps(l, capRuns, x + w * 0.07, ih + capGap + i * capAdv, capAdv, small, capSt, 'center', w * 0.86)))
          return { h: ih + capH, mt: paraGap * 1.3 + sp, mb: paraGap * 1.3 + sp, keep: false, quote: b.quote, ops, fit: make }
        }
        boxes.push(make(Infinity))
        break
      }
      case 'pagebreak':
        boxes.push({ h: 0, mt: 0, mb: 0, keep: false, quote: 0, ops: [], brk: true })
        break
    }
    if (b.type !== 'paragraph' && b.type !== 'heading') {
      dropCapPending = false
      leadPending = false
    }
    for (let k = from; k < boxes.length; k++) {
      boxes[k].cx ??= col.x
      boxes[k].cw ??= col.w
    }
    if (bi === closing && boxes[from]) boxes[from].clear = true
    if (b.at && boxes[from]) boxes[from].at = b.at
  }

  if (Q) {
    const src = scaled(Q.source, s)
    const sf = fontString(src.font, src.size)
    const adv = src.size * src.lineHeight
    const rw = Q.space * 0.5
    boxes.push({ h: Math.max(2, src.size * 0.08), mt: Q.space, mb: src.size, keep: true, quote: 0, ops: [{ k: 'rect', x: X + (W - rw) / 2, y: 0, w: rw, h: Math.max(2, src.size * 0.08), color: Q.rule }] })
    const zh = /[\u3400-\u9fff]/.test(quoteTitle + settings.signature)
    const lines = [
      quoteTitle ? (zh ? `摘自《${quoteTitle}》` : `From “${quoteTitle}”`) : '',
      [settings.showSignature ? settings.signature.trim() : '', settings.showDate ? input.date ?? '' : ''].filter(Boolean).join(' · '),
    ].filter(Boolean)
    for (const text of lines) {
      const tw = measure.width(text, sf)
      boxes.push({ h: adv, mt: 0, mb: 0, keep: true, quote: 0, ops: [{ k: 'text', x: X + (W - tw) / 2, y: baselineIn(0, adv, src.size), text, font: sf, color: src.color }] })
    }
  }

  // ── boxes → pages ──
  const pageH = cards ? RATIO_HEIGHT[settings.ratio] : 0
  const top = pad.top
  const limit = cards ? pageH - pad.bottom : Infinity
  // ── end mark ──
  if (T.endMark) {
    const em = T.endMark
    let last = -1
    for (let i = boxes.length - 1; i >= 0; i--) if (boxes[i].ops.some((o) => o.k === 'text')) { last = i; break }
    if (em.kind === 'square' && last >= 0 && boxes[last].quote === 0) {
      const texts = boxes[last].ops.filter((o): o is Extract<Op, { k: 'text' }> => o.k === 'text')
      const t = texts[texts.length - 1]
      const end = t.x + measure.width(t.text, t.font)
      const sz = body.size * 0.62
      if (end + body.size * 1.2 <= X + W) boxes[last].ops.push({ k: 'rect', x: end + body.size * 0.35, y: t.y - sz * 1.05, w: sz, h: sz, color: em.color })
    } else if (em.kind === 'fin' && last >= 0) {
      const font = fontString(em.font, body.size * 0.86)
      const zh = /[\u3400-\u9fff]/.test(input.blocks.map((b) => ('runs' in b ? b.runs.map((r) => r.text).join('') : '')).join(''))
      const text = zh ? '— 完 —' : '— End —'
      const tw = measure.width(text, font)
      const adv = body.size * body.lineHeight
      boxes.push({ h: adv, mt: paraGap * 1.6 + body.size, mb: 0, keep: false, quote: 0, ops: [{ k: 'text', x: X + (W - tw) / 2, y: baselineIn(0, adv, body.size * 0.86), text, font, color: em.color }] })
    }
  }

  interface Sheet {
    ops: Op[]
    under: Op[]
    bottom: number
    marks: { at: string; pos: number }[]
    manual?: string
  }
  const pages: Sheet[] = []
  let cur: Sheet = { ops: [], under: [], bottom: top, marks: [] }
  let y = top
  let prevMb = 0
  let prevQuote = 0
  let empty = true
  let spans: { start: number; end: number; x: number; w: number }[] = []
  let railEnd = 0
  // steps: where the line picks up again (just under the last node, or the top of a page)
  let stepFrom: number | null = null
  const stepLine = (a: number, b: number) => {
    if (!SEC || SEC.kind !== 'steps' || b - a < 4) return
    const lx = X + SEC.node!.size / 2
    const lw = Math.max(2, 0.8 * 3)
    const color = SEC.line
    cur.under.push({
      k: 'fn',
      x: lx,
      y: a,
      h: b - a,
      fn: (ctx) => {
        ctx.strokeStyle = color
        ctx.lineWidth = lw
        ctx.setLineDash([6 * 3 * 0.6, 4 * 3 * 0.6])
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(0, b - a)
        ctx.stroke()
      },
    })
  }

  const closeSpans = (from: number) => {
    for (let d = spans.length; d > from; d--) {
      const sp = spans[d - 1]
      const qx = sp.x + (d - 1) * T.quote.indent
      const qw = sp.w - (d - 1) * T.quote.indent
      const h = sp.end - sp.start
      const paint = T.quote.paint
      cur.under.push({ k: 'fn', x: qx, y: sp.start, h, fn: (ctx) => paint(ctx, 0, 0, qw, h) })
    }
    spans = spans.slice(0, from)
  }
  const newPage = () => {
    closeSpans(0)
    y = Math.max(y, railEnd)
    if (stepFrom !== null) {
      stepLine(stepFrom, y)
      stepFrom = top
    }
    railEnd = 0
    cur.bottom = y
    pages.push(cur)
    cur = { ops: [], under: [], bottom: top, marks: [] }
    y = top
    prevMb = 0
    empty = true
  }

  for (let i = 0; i < boxes.length; i++) {
    let box = boxes[i]
    if (box.brk) {
      if (cards && !empty) newPage()
      if (cards) cur.manual = box.at
      continue
    }
    // the text beside a rail starts level with its number
    let gap = empty || (i > 0 && boxes[i - 1].reach !== undefined && box.reach === undefined) ? 0 : Math.max(prevMb, box.mt)
    // stepping into or out of a quote: give its box or marks some air
    if (!empty && (box.quote > 0) !== (prevQuote > 0)) gap += T.quote.space ?? 0
    prevQuote = box.quote
    if (cards) {
      // keep chains (headings, first lines) together with what follows
      if (!empty && (i === 0 || !boxes[i - 1].keep)) {
        let need = gap + box.h
        let j = i
        let pm = box.mb
        while (boxes[j].keep && j + 1 < boxes.length && !boxes[j + 1].brk) {
          j++
          need += Math.max(pm, boxes[j].mt) + boxes[j].h
          pm = boxes[j].mb
        }
        need = Math.max(need, gap + (box.reach ?? 0))
        if (y + need > limit && need <= limit - top) {
          newPage()
          gap = 0
        }
      }
      if (!empty && y + gap + box.h > limit) {
        newPage()
        gap = 0
      }
      if (box.h > limit - top && box.fit) box = box.fit(limit - top)
    }
    if (box.divider && cards && empty) {
      if (box.clear) stepFrom = null
      continue
    }
    y += gap
    if (box.clear) {
      if (stepFrom !== null) stepLine(stepFrom, y - gap)
      stepFrom = null
      if (!empty) y = Math.max(y, railEnd + box.mt)
    }
    // a new rail section never starts beside the last one's rail
    if (box.reach !== undefined) {
      if (!empty) y = Math.max(y, railEnd + box.mt)
      railEnd = y + box.reach
    }
    if (box.step !== undefined) {
      const ny = y + box.step
      const r = SEC!.node!.size / 2 + 8
      if (stepFrom !== null) stepLine(stepFrom, ny - r)
      stepFrom = ny + r
    }
    if (box.topRule && !empty) cur.under.push(...shift(box.topRule, y))
    // quote spans
    if (box.quote < spans.length) closeSpans(box.quote)
    for (let d = 0; d < box.quote; d++) {
      if (spans[d]) spans[d].end = y + box.h
      else spans[d] = { start: y, end: y + box.h, x: box.cx ?? X, w: box.cw ?? W }
    }
    // not between a heading and its text
    const at = boxes[i].at
    if (cards && at && !empty && !boxes[i - 1].keep) cur.marks.push({ at, pos: y - gap / 2 })
    cur.ops.push(...shift(box.ops, y))
    y += box.h
    prevMb = box.mb
    empty = false
  }
  closeSpans(0)
  y = Math.max(y, railEnd)
  if (stepFrom !== null) stepLine(stepFrom, y - body.size)
  cur.bottom = y
  if (!empty || pages.length === 0) pages.push(cur)

  let longH = Math.max(Math.ceil(y + pad.bottom), 600)
  if (!cards && T.minAspect && longH < PAGE_WIDTH * T.minAspect && pages.length === 1) {
    const full = Math.round(PAGE_WIDTH * T.minAspect)
    const dy = (full - longH) / 2
    pages[0].ops = shift(pages[0].ops, dy)
    pages[0].under = shift(pages[0].under, dy)
    y += dy
    longH = full
  }
  if (cards && T.quoteCard) {
    // a quote card sits in the middle of its page
    for (const p of pages) {
      const dy = Math.max(0, (limit - p.bottom) / 2)
      p.ops = shift(p.ops, dy)
      p.under = shift(p.under, dy)
      p.marks = p.marks.map((m) => ({ ...m, pos: m.pos + dy }))
    }
  }
  const out: Page[] = []
  if (coverPage) out.push(coverPage)
  const n = pages.length + out.length
  pages.forEach((p) => {
    out.push({
      index: out.length,
      total: n,
      width: PAGE_WIDTH,
      height: cards ? pageH : longH,
      ops: [...p.under, ...p.ops],
      contentTop: top,
      contentBottom: cards ? limit : y,
      cover: false,
      marks: p.marks,
      manual: p.manual,
      num: out.length + 1 - (coverPage ? 1 : 0),
      numTotal: pages.length,
    })
  })
  out.forEach((p, i) => {
    p.index = i
    p.total = n
  })
  return out
}
