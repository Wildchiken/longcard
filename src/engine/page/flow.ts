import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { breakBalanced, breakLines, type Line } from '../linebreak'
import { drawOps } from '../paint'
import { RATIO_HEIGHT, type Block, type Op, type Run } from '../types'
import { poster } from './cover'
import { collage } from './collage'
import { CELL, cell, formGroup, formHead, formItem } from './form'
import { HAN, U, baselineIn, isSection, readingTime, scaled, shift, textOf, type Box, type Kit, type Styler } from './kit'
import { clauses, closingBracket, isSpeaker, openingBracket, speaker } from './quotecard'
import { bubble } from './talk'
import { railClosing, railOpener, sectionHeading } from './section'

type Of<K extends Block['type']> = Extract<Block, { type: K }>

/** The marks of a list, drawn around (0, 0): as characters they come from another font on every device. */
const SIGNS: Record<string, (ctx: CanvasRenderingContext2D, em: number, color: string) => void> = {
  '•': (ctx, em, color) => disc(ctx, em * 0.115, color),
  '·': (ctx, em, color) => disc(ctx, em * 0.075, color),
  '○': (ctx, em, color) => {
    ctx.strokeStyle = color
    ctx.lineWidth = em * 0.055
    ctx.beginPath()
    ctx.arc(0, 0, em * 0.155, 0, Math.PI * 2)
    ctx.stroke()
  },
  '▪': (ctx, em, color) => {
    ctx.fillStyle = color
    ctx.fillRect(em * -0.13, em * -0.13, em * 0.26, em * 0.26)
  },
  '—': (ctx, em, color) => {
    ctx.fillStyle = color
    ctx.fillRect(em * -0.28, em * -0.035, em * 0.56, em * 0.07)
  },
}
function disc(ctx: CanvasRenderingContext2D, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
}

/** Where a block goes: its column, less the indent of the quote it is in. */
interface Place {
  x: number
  w: number
}

/** The blocks of a text, one after another, as a stack of boxes. */
export function flow(kit: Kit, blocks: Block[]): Box[] {
  const { T, s, X, W, measure, input } = kit
  const boxes: Box[] = []
  const body = scaled(T.body, s)
  const adv = body.size * body.lineHeight
  const paraGap = T.body.paraGap * s
  const SEC = T.section
  const rail = SEC?.kind === 'rail'
  const full: Place = { x: X, w: W }
  const beside: Place = SEC ? { x: X + SEC.inset + SEC.gap, w: W - SEC.inset - SEC.gap } : full
  let col = rail ? beside : T.form ? { x: X + CELL, w: W - CELL * 2 } : full

  let dropCapPending = true
  let leadPending = false
  let titled = !!T.collage
  const count = { 1: 0, 2: 0, 3: 0 }

  // ── one function per kind of block ──

  function heading(b: Of<'heading'>, at: Place) {
    const inQuote = b.quote > 0
    if (SEC && isSection(b)) {
      boxes.push(...sectionHeading(kit, b.runs, ++count[2]))
      return
    }
    const isTitle = b.level === 1 && !inQuote && !titled
    if (T.form && isTitle && !boxes.length) {
      titled = true
      boxes.push(...formHead(kit, b.runs, blocks))
      return
    }
    if (T.form && isSection(b)) {
      boxes.push(...formGroup(kit, b.runs))
      return
    }
    if (isTitle) titled = true
    if (T.hero && isTitle && !boxes.length) {
      const room = kit.cards ? RATIO_HEIGHT[kit.settings.ratio] * 0.34 : undefined
      const p = poster(kit, b.runs, null, undefined, room)
      boxes.push({ h: p.h - kit.pad.top, mt: 0, mb: paraGap + 20 * U, keep: true, quote: 0, ops: shift(p.ops, -kit.pad.top) })
      leadPending = !!T.lead
      return
    }
    const place = b.level === 1 && !inQuote && !T.form && !T.collage ? full : at
    // a chapter opens some way down the page
    if (isTitle && !boxes.length && T.sink) boxes.push({ h: T.sink, mt: 0, mb: 0, keep: true, quote: 0, ops: [] })
    const style = T.headings[b.level]
    const hs = scaled(style, s)
    const first = boxes.length === 0
    const index = ++count[b.level]
    boxes.push(
      ...kit.textBoxes(b.runs, hs, {
        ...place,
        st: kit.styler(hs, { rich: false, color: inQuote ? T.quote.color : undefined }),
        mt: style.before * s,
        mb: style.after * s,
        keepAll: true,
        balance: true,
        quote: b.quote,
        firstExtra: style.paint
          ? (lines, lineH, perLine) => [
              {
                k: 'fn',
                x: place.x,
                y: 0,
                h: lines.length * lineH,
                fn: (ctx) =>
                  style.paint!(ctx, {
                    x: 0,
                    y: 0,
                    w: place.w,
                    h: lines.length * lineH,
                    lineWidths: lines.map((l) => l.width),
                    lineHeight: lineH,
                    align: hs.align ?? 'left',
                    first,
                    index,
                    redraw: (ctx, dx, dy, color) =>
                      // text ops only, relative to the heading's top-left
                      drawOps(ctx, perLine.flatMap((ops, li) => ops.filter((o) => o.k === 'text').map((o) => ({ ...o, x: o.x - place.x + dx, y: o.y + li * lineH + dy, color })))),
                  }),
              },
            ]
          : undefined,
      }),
    )
    if (b.level !== 1) return
    leadPending = !!T.lead
    if (!isTitle) return
    if (rail && SEC!.meta) boxes.push(railOpener(kit))
    else if (T.meta) {
      const meta = scaled(T.meta, s)
      const byline = T.meta.timeOnly ? [] : [kit.name, kit.date]
      const text = [...byline, readingTime(input.blocks)].filter(Boolean).join('  ·  ')
      boxes.push(...kit.textBoxes([{ text }], meta, { ...full, st: kit.styler(meta, { rich: false }), mt: 0, mb: T.meta.after * s, keepAll: true, quote: 0 }))
    }
  }

  function dropCap(b: Of<'paragraph'>, at: Place, st: Styler) {
    const dc = T.dropCap!
    const n = dc.lines
    const letter = Array.from(b.runs[0].text)[0]
    const size = (n - 1) * adv + body.size * 1.02
    const font = fontString(dc.font, size)
    const room = measure.width(letter, font) + body.size * 0.3
    const runs = [{ ...b.runs[0], text: b.runs[0].text.slice(letter.length) }, ...b.runs.slice(1)]
    const indent = (k: number) => (k < n ? room : 0)
    const set = kit.textBoxes(runs, body, {
      ...at, st, mt: paraGap, mb: paraGap, quote: 0, indent,
      firstExtra: () => [{ k: 'text', x: at.x, y: baselineIn((n - 1) * adv, adv, body.size), text: letter, font, color: dc.color }],
    })
    // a short paragraph still leaves room for its cap, and the cap is never cut
    set[set.length - 1].h += Math.max(0, n - set.length) * adv
    set.slice(0, Math.min(set.length - 1, n - 1)).forEach((box) => (box.keep = true))
    boxes.push(...set)
  }

  function paragraph(b: Of<'paragraph'>, at: Place) {
    if (T.talk && b.say) {
      boxes.push(...bubble(kit, b))
      return
    }
    const inQuote = b.quote > 0
    const isLead = leadPending && T.lead && !inQuote
    const wantsCap = dropCapPending && !inQuote
    leadPending = false
    dropCapPending = false
    if (isLead) {
      const lead = scaled(T.lead!, s)
      boxes.push(...kit.textBoxes(b.runs, lead, { ...at, st: kit.styler(lead, { rich: true }), mt: paraGap, mb: paraGap * 1.4 + lead.size * 0.4, quote: 0 }))
      return
    }
    if (T.quoteCard && isSpeaker(b)) {
      boxes.push(...speaker(kit, b.runs, at.x, at.w))
      return
    }
    const st = kit.styler(body, {
      rich: true,
      font: inQuote ? T.quote.font : undefined,
      color: inQuote ? T.quote.color : undefined,
    })
    const plain = textOf(b.runs)
    // poems and one-liners: a drop cap needs a real paragraph beside it
    if (T.dropCap && wantsCap && /^[\p{L}\p{N}]/u.test(plain) && !b.runs[0].code && !plain.includes('\n') && Array.from(plain).length >= 36) {
      dropCap(b, at, st)
      return
    }
    const indent = T.body.indent && !inQuote ? T.body.indent * body.size : 0
    // verse: every line starts at the same place, and stanzas stand apart
    const verse = plain.includes('\n')
    const gap = verse ? Math.max(paraGap, adv * 0.5) : paraGap
    // a short line in bold is a heading in all but name
    const headlike = b.runs.every((r) => r.bold) && Array.from(plain).length <= 24
    const runs = T.quoteCard && !inQuote ? clauses(kit, b.runs, st.font(b.runs[0] ?? { text: '' }), at.w) : b.runs
    boxes.push(
      ...kit.textBoxes(runs, body, {
        ...at, st, mt: headlike ? Math.max(gap, adv * 0.5) : gap, mb: gap, quote: b.quote, keepAll: headlike,
        indent: indent ? (k) => (k === 0 || verse ? indent : 0) : undefined,
      }),
    )
  }

  function listItem(b: Of<'listItem'>, at: Place) {
    if (T.form && !b.quote) {
      boxes.push(...formItem(kit, b))
      return
    }
    const font = fontString(T.list.font ?? T.body.font, body.size)
    const marker = T.list.marker(b.ordered, b.index, b.depth)
    const sign = b.ordered ? undefined : SIGNS[marker]
    // wide markers like "一、" or "10." must still sit inside the margin
    const step = Math.max(T.list.indent * s, sign ? 0 : measure.width(T.list.marker(b.ordered, 1, b.depth), font) + body.size * 0.5)
    const x = at.x + step * (b.depth + 1)
    const { task: paintTask } = T.list
    const task = b.task
    boxes.push(
      ...kit.textBoxes(b.runs.length ? b.runs : [{ text: ' ' }], body, {
        x,
        w: at.w - step * (b.depth + 1),
        st: kit.styler(body, { rich: true, color: b.quote > 0 ? T.quote.color : undefined }),
        mt: T.list.gap * s,
        mb: T.list.gap * s,
        quote: b.quote,
        firstExtra: () => {
          if (task !== null && paintTask) {
            const size = body.size * 0.78
            return [{ k: 'fn', x: x - step / 2 - size * 0.1, y: adv / 2, h: size, fn: (ctx) => paintTask(ctx, 0, 0, size, task) }]
          }
          if (sign) return [{ k: 'fn', x: x - body.size * 0.66, y: adv / 2, h: body.size, fn: (ctx) => sign(ctx, body.size, T.list.color) }]
          return [{ k: 'text', x: x - measure.width(marker, font) - body.size * 0.45, y: baselineIn(0, adv, body.size), text: marker, font, color: T.list.color }]
        },
      }),
    )
  }

  function code(b: Of<'code'>, at: Place) {
    const size = (T.code.size ?? T.body.size * 0.8) * s
    const lineH = size * 1.6
    const padX = size * 1.1
    const padY = size * 0.9
    const font = fontString(T.code.font, size)
    const st: Styler = { font: () => font, color: () => T.code.color }
    const lines = b.text.split('\n').flatMap((text) => {
      const runs: Run[] = [{ text: text || ' ' }]
      return breakLines(runs, { maxWidth: at.w - padX * 2, size, fontOf: () => font, measure }).map((line) => ({ line, runs }))
    })
    lines.forEach(({ line, runs }, i) => {
      const last = i === lines.length - 1
      const top = i === 0 ? padY : 0
      const h = lineH + top + (last ? padY : 0)
      boxes.push({
        h,
        mt: i === 0 ? paraGap + 4 * U : 0,
        mb: last ? paraGap + 4 * U : 0,
        // a short piece of code stays whole; a long one keeps two lines together
        keep: !last && (lines.length <= 8 || i === 0 || i === lines.length - 2),
        quote: b.quote,
        ops: [{ k: 'rect', x: at.x, y: 0, w: at.w, h: h + (last ? 0 : 1), color: T.code.bg }, ...kit.lineOps(line, runs, at.x + padX, top, lineH, size, st)],
      })
    })
  }

  function image(b: Of<'image'>, at: Place) {
    const { x, w } = at
    const info = input.image(b.src)
    const share = (b.size ?? 100) / 100
    // the line under a picture belongs to it: one box, never split
    const cap: TextStyle = { font: T.body.font, size: T.body.size * 0.8 * s, lineHeight: 1.6, color: T.footer.color, align: 'center' }
    const capSt = kit.styler(cap, { rich: false })
    const capRuns = b.caption ? [{ text: b.caption }] : []
    const capLines: Line[] = b.caption ? breakBalanced(capRuns, { maxWidth: w * 0.86, size: cap.size, fontOf: capSt.font, measure }) : []
    const capAdv = cap.size * cap.lineHeight
    const sp = T.image.space ?? 0
    const capGap = capLines.length ? cap.size * 0.7 + sp : 0
    const capH = capGap + capLines.length * capAdv
    const make = (maxH: number): Box => {
      const ratio = info ? info.height / info.width : 0.6
      let iw = (info ? Math.min(w, Math.max(info.width, w * 0.6)) : w) * share
      let ih = iw * ratio
      if (ih > maxH - capH) {
        ih = Math.max(1, maxH - capH)
        iw = ih / ratio
      }
      const ix = x + (w - iw) / 2
      const r = T.image.radius
      const seed = b.src.length
      const { paint, after } = T.image
      const ops: Op[] = []
      if (paint) ops.push({ k: 'fn', x: ix, y: 0, h: ih, fn: (ctx) => paint(ctx, 0, 0, iw, ih, seed) })
      ops.push(info ? { k: 'image', x: ix, y: 0, w: iw, h: ih, src: b.src, r } : { k: 'rect', x: ix, y: 0, w: iw, h: ih, color: 'rgba(127,127,127,0.15)', r })
      if (after) ops.push({ k: 'fn', x: ix, y: 0, h: ih, fn: (ctx) => after(ctx, 0, 0, iw, ih, seed) })
      capLines.forEach((l, i) => ops.push(...kit.lineOps(l, capRuns, x + w * 0.07, ih + capGap + i * capAdv, capAdv, cap.size, capSt, 'center', w * 0.86)))
      const m = Math.max(paraGap * 1.3, 12 * U) + sp
      return { h: ih + capH, mt: m, mb: m, keep: false, quote: b.quote, ops, fit: make }
    }
    boxes.push(make(Infinity))
  }

  function divider(b: Of<'hr'>, at: Place) {
    const { height: h, paint } = T.hr
    const m = Math.max(paraGap * 1.4, 14 * U)
    boxes.push({ h, mt: m, mb: m, keep: false, divider: true, quote: b.quote, ops: [{ k: 'fn', x: at.x, y: 0, h, fn: (ctx) => paint(ctx, 0, h / 2, at.w) }] })
  }

  // ── walk through the text ──

  if (T.collage)
    return collage(kit, blocks, (b, place) => {
      const from = boxes.length
      const indent = b.quote * T.quote.indent
      const at = { x: place.x + indent, w: place.w - indent }
      if (b.type === 'heading') heading(b, at)
      else if (b.type === 'paragraph') paragraph(b, at)
      else if (b.type === 'listItem') listItem(b, at)
      else if (b.type === 'code') code(b, at)
      else if (b.type === 'image') image(b, at)
      return boxes.splice(from).map((x) => ({ ...x, cx: place.x, cw: place.w }))
    })

  let source = ''
  if (T.quoteCard) {
    if (blocks[0]?.type === 'heading' && blocks[0].level === 1) {
      source = textOf(blocks[0].runs)
      blocks = blocks.slice(1)
    }
    boxes.push(openingBracket(kit))
  }

  // a divider after the last section starts the closing words, which belong to none
  const lastSection = SEC ? blocks.findLastIndex(isSection) : -1
  const closing = lastSection < 0 ? -1 : blocks.findIndex((b, i) => i > lastSection && b.type === 'hr' && b.quote === 0)

  blocks.forEach((b, i) => {
    const from = boxes.length
    const indent = b.quote * T.quote.indent
    const at = { x: col.x + indent, w: col.w - indent }
    if (i === closing) boxes.push(rail ? railClosing(kit) : { h: 0, mt: 0, mb: 0, keep: true, quote: 0, ops: [], clear: true })
    else if (b.type === 'heading') heading(b, at)
    else if (b.type === 'paragraph') paragraph(b, at)
    else if (b.type === 'listItem') listItem(b, at)
    else if (b.type === 'code') code(b, at)
    else if (b.type === 'hr') {
      // the cells of a form are divided already
      if (!T.form) divider(b, at)
    }
    else if (b.type === 'image') image(b, at)
    else boxes.push({ h: 0, mt: 0, mb: 0, keep: false, quote: 0, ops: [], brk: true })
    if (b.type !== 'paragraph' && b.type !== 'heading') dropCapPending = leadPending = false
    // whatever else is in a form gets a cell of its own
    if (T.form && boxes.length > from && !boxes[from].panel && !boxes[from].brk) boxes.push(...cell(kit, boxes.splice(from)))
    for (const box of boxes.slice(from)) {
      box.cx = col.x
      box.cw = col.w
    }
    if (b.at && boxes[from]) boxes[from].at = b.at
  })

  if (T.quoteCard) {
    if (boxes.length) boxes[boxes.length - 1].keep = true
    boxes.push(closingBracket(kit, source))
  }
  if (T.endMark) endMark(kit, boxes, body)
  return boxes
}

function endMark(kit: Kit, boxes: Box[], body: TextStyle) {
  const { T, X, W, measure, input } = kit
  const em = T.endMark!
  const last = boxes.findLast((b) => b.ops.some((o) => o.k === 'text'))
  if (!last) return
  if (em.kind === 'square') {
    if (last.quote) return
    const t = last.ops.filter((o): o is Extract<Op, { k: 'text' }> => o.k === 'text').at(-1)!
    const end = t.x + measure.width(t.text, t.font)
    const size = body.size * 0.62
    if (end + body.size * 1.2 <= X + W) last.ops.push({ k: 'rect', x: end + body.size * 0.35, y: t.y - size * 1.05, w: size, h: size, color: em.color })
    return
  }
  const zh = input.blocks.some((b) => 'runs' in b && HAN.test(textOf(b.runs)))
  const style: TextStyle = { font: em.font, size: body.size * 0.86, lineHeight: 2, color: em.color, align: 'center' }
  const p = kit.place([{ text: zh ? '— 完 —' : '— End —' }], style, X, 0, W)
  boxes.push({ h: p.h, mt: T.body.paraGap * kit.s * 1.6 + body.size, mb: 0, keep: false, quote: 0, ops: p.ops })
}
