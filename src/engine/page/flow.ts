import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { breakLines, codeLines } from '../linebreak'
import { drawOps } from '../paint'
import { wordsOf } from '../parse'
import { PAGE_WIDTH, RATIO_HEIGHT, type Block, type Op, type Run } from '../types'
import { poster } from './cover'
import { collage } from './collage'
import { CELL, cell, formGroup, formHead, formItem, formQuote, itemAt } from './form'
import { HAN, U, baselineIn, isSection, readingTime, scaled, shift, textOf, type Box, type Kit, type Styler } from './kit'
import { SIGNS } from './marks'
import { photo, photos } from './photos'
import { noteHead } from './note'
import { diaryHead, letterEnd, letterOf, reviewHead, verdictOf, type Letter } from './everyday'
import { besideBand, entry, lineOf, recipe, trip, type Made } from './handy'
import { captioned, essay, film, oneLine, roll, tiles } from './modern'
import { hostLine, invitation, yearRows } from './occasions'
import { clauses, closingBracket, closingMark, isSpeaker, openingBracket, speaker } from './quotecard'
import { bubble, codeBubble, narration, tableBubble, talkOpener } from './talk'
import { railClosing, railOpener, sectionHeading } from './section'
import { table } from './table'

type Of<K extends Block['type']> = Extract<Block, { type: K }>

/** Where a block goes: its column, less the indent of the quote it is in. */
interface Place {
  x: number
  w: number
}

const isTitle = (b: Block | undefined) => b?.type === 'heading' && b.level === 1 && !b.quote

/** The blocks of a text, one after another, as a stack of boxes. `covered`: the
 *  title, who and when are on a card of their own. */
export function flow(kit: Kit, blocks: Block[], covered = false): Box[] {
  const { T, s, X, W, measure, input } = kit
  const boxes: Box[] = []
  const body = scaled(T.body, s)
  const adv = body.size * body.lineHeight
  const paraGap = T.body.paraGap * s
  const SEC = T.section
  const rail = SEC?.kind === 'rail'
  const margin = T.modern?.kind === 'essay'
  const full: Place = { x: X, w: W }
  const beside: Place = SEC ? { x: X + SEC.inset + SEC.gap, w: W - SEC.inset - SEC.gap } : full
  let col = rail ? beside : T.form ? { x: X + CELL, w: W - CELL * 2 } : full
  /** no title to put who and when under */
  const untitled = !covered && !blocks.some(isTitle)

  let dropCapPending = true
  let leadPending = false
  let titled = !!T.collage
  /** a quote that ends with a mark has it */
  let shut = false
  let letter: Letter | null = null
  let verdict: Block | null = null
  let host: Run[] | null = null
  /** blocks set by the page itself, and those beside the line of a day */
  let own: Made['own'] = new Map()
  let alongside: { blocks: Set<Block>; at: Place } | null = null
  /** sheets of code so far, numbered apart from bubbles and slips */
  let sheets = 9000
  const count = { 1: 0, 2: 0, 3: 0 }
  /** the next block still to be set */
  let done = 0

  // verse stands on one left edge, with its longest line in the middle of the page
  const isVerse = (b: Block) => b.type === 'paragraph' && !b.quote && textOf(b.runs).includes('\n')
  let longest = -1
  const verseEdge = (w: number) => {
    if (longest < 0) {
      const { font } = kit.styler(body, { rich: true })
      longest = 0
      for (const b of blocks)
        if (b.type === 'paragraph' && isVerse(b)) for (const l of breakLines(b.runs, { maxWidth: w, size: body.size, fontOf: font, measure })) longest = Math.max(longest, l.width)
    }
    return Math.max(0, (w - longest) / 2)
  }

  // lists are numbered "一、二、" where that is what a reader expects: in Chinese,
  // up to ten, and not under headings that count the same way
  const words = blocks.map(wordsOf).join('')
  const han = (words.match(/[\u3400-\u9fff]/g)?.length ?? 0) > (words.match(/[A-Za-z]+/g)?.length ?? 0)
  const counted = han && blocks.every((b) => (b.type === 'heading' ? !/^\s*(?:第?[一二三四五六七八九十]+[、．.章节部]|[（(][一二三四五六七八九十]+[）)])/.test(textOf(b.runs)) : b.type !== 'listItem' || !b.ordered || b.depth > 0 || b.index <= 10))
  const markerOf = (b: Of<'listItem'>, index = b.index) => T.list.marker(b.ordered, index, b.depth, counted && !b.depth)
  /** the last number of the list an item is in: all its items make room for that one */
  const lastIndex = (i: number, b: Of<'listItem'>) => {
    let last = b.index
    for (let k = i + 1; k < blocks.length; k++) {
      const c = blocks[k]
      if (c.type !== 'listItem' || c.depth < b.depth) break
      if (c.depth === b.depth) {
        if (!c.ordered || c.index < last) break
        last = c.index
      }
    }
    return last
  }
  /** how far in the text of each level of a list stands */
  const listAt: number[] = []
  let listStep: number[] = []

  // ── one function per kind of block ──

  function heading(b: Of<'heading'>, at: Place) {
    const inQuote = b.quote > 0
    if (SEC && isSection(b)) {
      boxes.push(...sectionHeading(kit, b.runs, ++count[2]))
      return
    }
    const opens = b.level === 1 && !inQuote && !titled
    if (T.form && opens && !boxes.length) {
      titled = true
      boxes.push(...formHead(kit, b.runs, blocks))
      return
    }
    if (T.form && isSection(b)) {
      boxes.push(...formGroup(kit, b.runs))
      return
    }
    if (opens) titled = true
    if (T.hero && opens && !boxes.length) {
      const room = kit.cards ? RATIO_HEIGHT[kit.settings.ratio] * 0.34 : undefined
      const p = poster(kit, b.runs, null, undefined, room)
      const set: Box = { h: p.h - kit.pad.top, mt: 0, mb: paraGap + 20 * U, keep: true, quote: 0, ops: shift(p.ops, -kit.pad.top) }
      // a photograph that opens a long poster joins the ink, out to both edges
      const next = blocks[1]
      const info = !kit.cards && next?.type === 'image' && !next.quote && !next.caption && input.image(next.src)
      if (info && info.width >= 500 && info.height <= info.width * 1.4) {
        const h = Math.round((PAGE_WIDTH * info.height) / info.width)
        set.ops.push({ k: 'image', x: 0, y: set.h, w: PAGE_WIDTH, h, src: next.src })
        set.h += h
        done = 2
      }
      boxes.push(set)
      leadPending = !!T.lead
      return
    }
    if (T.talk && opens && !boxes.length) {
      boxes.push(talkOpener(kit, b.runs))
      return
    }
    if (T.brackets && opens && !boxes.length) {
      const title = scaled(T.headings[1], s)
      const { at: _, ...end } = closingBracket(kit, '')
      boxes.push(
        openingBracket(kit),
        ...kit.textBoxes(b.runs, title, { ...full, st: kit.styler(title, { rich: false }), mt: 0, mb: 0, keepAll: true, balance: true, quote: 0 }),
        { ...end, mb: 32 * U },
      )
      return
    }
    const place = b.level === 1 && !inQuote && !T.form && !T.collage ? full : at
    // a chapter opens some way down the page
    if (opens && !boxes.length && T.sink) boxes.push({ h: T.sink, mt: 0, mb: 0, keep: true, quote: 0, ops: [] })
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
    if (!opens) return
    if (rail && SEC!.meta) boxes.push(railOpener(kit))
    else if (T.meta) {
      const meta = scaled(T.meta, s)
      const { only } = T.meta
      const text = [only === 'time' ? '' : kit.name, only ? '' : kit.date, only === 'name' ? '' : readingTime(input.blocks)].filter(Boolean).join('  ·  ')
      if (text) boxes.push(...kit.textBoxes([{ text }], meta, { ...full, st: kit.styler(meta, { rich: false }), mt: 0, mb: T.meta.after * s, keepAll: true, quote: 0 }))
      else boxes[boxes.length - 1].mb = Math.max(style.after, T.meta.after) * s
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
      boxes.push(...bubble(kit, b, markerOf))
      return
    }
    const inQuote = b.quote > 0
    if (T.talk && !inQuote && Array.from(textOf(b.runs)).length <= 60) {
      boxes.push(...narration(kit, b.runs))
      return
    }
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
      const mark = shut ? null : closingMark(kit)
      if (mark) boxes.push(mark)
      shut = true
      boxes.push(...speaker(kit, b.runs, at.x, at.w))
      return
    }
    // where the words are from, in small print
    if (T.faded && isSpeaker(b, b.quote)) {
      const small: TextStyle = { font: T.footer.font, size: 13.5 * U * s, lineHeight: 1.7, color: T.footer.color }
      const who = [{ ...b.runs[0], text: b.runs[0].text.replace(/^\s*([—–-]{1,2})\s*/, '$1 ') }, ...b.runs.slice(1)]
      boxes.push(...kit.textBoxes(who, small, { ...at, st: kit.styler(small, { rich: false }), mt: body.size * 1.3, mb: Math.max(paraGap, body.size * 1.5), quote: b.quote }))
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
    if (b === verdict) {
      const style: TextStyle = { ...body, font: T.bold.font, size: body.size * 0.92, color: T.review!.color }
      const set = kit.textBoxes(b.runs, style, { ...at, st: kit.styler(style, { rich: false }), mt: body.size * 1.4, mb: 0, keepAll: true, quote: 0 })
      if (set[0]) set[0].foot = true
      boxes.push(...set)
      return
    }
    const first = T.body.indent && !inQuote && b !== letter?.greeting ? T.body.indent * body.size : 0
    // 此致 is indented, 敬礼 is not
    const wish = !!letter && /^此致\s*\n/.test(plain)
    // verse: every line starts at the same place, and stanzas stand apart
    const verse = plain.includes('\n')
    const gap = verse ? Math.max(paraGap, adv * 0.5) : paraGap
    // a short line in bold is a heading in all but name
    const headlike = b.runs.every((r) => r.bold) && Array.from(plain).length <= 24
    // in a book verse stands in the middle, and so do the headings between its stanzas
    const edge = T.colophon && !inQuote && (verse || (headlike && blocks.some(isVerse))) ? Math.max(first, verseEdge(at.w)) : null
    const short = !!T.quoteCard && !inQuote && !verse && Array.from(plain).length <= 90
    const runs = short ? clauses(kit, b.runs, st.font(b.runs[0] ?? { text: '' }), at.w) : b.runs
    // a few lines stand in the middle; more than that is read from the left
    const style: TextStyle = T.invite && Array.from(plain).length > 60 && !verse ? { ...body, align: 'left', justify: true } : body
    boxes.push(
      ...kit.textBoxes(runs, style, {
        ...at, st, mt: headlike ? Math.max(gap, adv * 0.5) : gap, mb: gap, quote: b.quote, keepAll: headlike, balance: short || (!!T.invite && style === body),
        indent: edge !== null ? () => edge : first ? (k) => (k === 0 || (verse && !wish) ? first : 0) : undefined,
      }),
    )
  }

  function listItem(b: Of<'listItem'>, at: Place, i: number) {
    if (T.form && !b.quote) {
      boxes.push(...formItem(kit, b))
      return
    }
    const font = fontString(T.list.font ?? T.body.font, body.size)
    const marker = markerOf(b)
    const sign = b.ordered ? undefined : SIGNS[marker]
    // wide markers like "一、" or "10." must still sit inside the margin, and all
    // items of a list line up
    const before = blocks[i - 1]
    if (before?.type !== 'listItem') listStep = []
    else listStep.length = Math.min(listStep.length, b.depth + 1)
    const wide = sign || !b.ordered ? 0 : measure.width(markerOf(b, lastIndex(i, b)), font) + body.size * 0.5
    listStep[b.depth] = Math.max(T.list.indent * s, wide, listStep[b.depth] ?? 0)
    // a nested item starts where the text of its parent does
    listAt[b.depth] = (b.depth ? listAt[b.depth - 1] ?? T.list.indent * s : 0) + listStep[b.depth]
    const step = listStep[b.depth]
    const x = at.x + listAt[b.depth]
    const { task: paintTask } = T.list
    const task = b.task
    boxes.push(
      ...kit.textBoxes(b.runs.length ? b.runs : [{ text: ' ' }], body, {
        x,
        w: at.w - listAt[b.depth],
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
    if (T.talk && b.say) {
      boxes.push(...codeBubble(kit, b))
      return
    }
    const size = (T.code.size ?? T.body.size * 0.8) * s
    const lineH = size * 1.6
    const padX = size * 1.1
    const padY = size * 0.9
    const font = fontString(T.code.font, size)
    const st: Styler = { font: () => font, color: () => T.code.color }
    const lines = codeLines(b.text, { maxWidth: at.w - padX * 2, size, fontOf: () => font, measure })
    const id = ++sheets
    lines.forEach(({ line, runs }, i) => {
      const last = i === lines.length - 1
      const top = i === 0 ? padY : 0
      const h = lineH + top + (last ? padY : 0)
      const words = kit.lineOps(line, runs, at.x + padX, top, lineH, size, st)
      boxes.push({
        h,
        mt: i === 0 ? paraGap + 4 * U : 0,
        mb: last ? paraGap + 4 * U : 0,
        // a short piece of code stays whole; a long one keeps two lines together
        keep: !last && (lines.length <= 8 || i === 0 || i === lines.length - 2),
        quote: b.quote,
        // one sheet behind all of it, also where a card cuts it in two; a cell or a
        // slip of paper is a sheet already, there every line brings its own ground
        ...(T.form || T.collage
          ? { ops: [{ k: 'rect' as const, x: at.x, y: 0, w: at.w, h: h + (last ? 0 : 2), color: T.code.bg }, ...words] }
          : { ops: words, panel: { id, inside: i > 0, x: at.x, w: at.w, bleed: padY, paint: (ctx, h) => {
              ctx.fillStyle = T.code.bg
              ctx.fillRect(0, 0, at.w, h)
            } } }),
      })
    })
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
      else if (b.type === 'listItem') listItem(b, at, blocks.indexOf(b))
      else if (b.type === 'code') code(b, at)
      else if (b.type === 'table') boxes.push(...table(kit, b, at))
      else if (b.type === 'image') boxes.push(photo(kit, b, at))
      const set = boxes.splice(from).map((x) => ({ ...x, cx: place.x, cw: place.w }))
      label(input.blocks, input.blocks.indexOf(b), set)
      return set
    })

  if (T.note) {
    const head = noteHead(kit, blocks)
    if (head) {
      boxes.push(head.box)
      blocks = head.rest
      if (head.titled) titled = true
    }
  }

  if (T.diary) {
    const head = diaryHead(kit, blocks)
    if (head) {
      boxes.push(...head.boxes)
      blocks = head.rest
      titled = true
    }
  }
  if (T.review) {
    const head = reviewHead(kit, blocks)
    if (head) {
      boxes.push(head.box)
      blocks = head.rest
      titled = true
    }
    verdict = verdictOf(blocks)
  }
  if (T.year) {
    const head = yearRows(kit, blocks)
    if (head) {
      boxes.push(...head.boxes)
      blocks = head.rest
      titled = true
    }
  }
  if (T.recipe) {
    const head = recipe(kit, blocks)
    boxes.push(...head.boxes)
    blocks = head.rest
    own = head.own
    titled = true
    col = besideBand(kit)
  }
  if (T.entry || T.trip) {
    const head = T.entry ? entry(kit, blocks) : null
    const plan = T.trip ? trip(kit, blocks) : null
    const made = (head ?? plan)!
    boxes.push(...made.boxes)
    blocks = made.rest
    own = made.own
    if (made.boxes.length) titled = true
    if (plan) alongside = { blocks: plan.beside, at: plan.at }
  }
  if (T.modern?.kind === 'line') return blocks.length ? oneLine(kit, blocks) : []
  if (T.modern) {
    const { kind } = T.modern
    const wide = kind === 'essay' ? essay(kit, blocks) : kind === 'caption' ? captioned(kit, blocks) : null
    const made = wide ?? (kind === 'roll' ? roll : kind === 'film' ? film : tiles)(kit, blocks)
    boxes.push(...made.boxes)
    blocks = made.rest
    own = made.own
    titled = true
    if (wide) col = wide.at
  }
  if (T.invite) {
    const head = invitation(kit, blocks)
    boxes.push(...head.boxes)
    blocks = head.rest
    host = head.host
    titled = true
  }
  if (T.letter) {
    letter = letterOf(kit, blocks)
    blocks = letter.body
  }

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

  // a text without a title is signed all the same
  if (blocks.length && untitled && rail && SEC!.meta && !isSection(blocks[0]) && !kit.cards) boxes.push(railOpener(kit))

  blocks.forEach((b, i) => {
    if (i < done) return
    const from = boxes.length
    const indent = b.quote * (T.form ? itemAt(s) : T.quote.indent)
    const on = alongside?.blocks.has(b) ? alongside.at : col
    const at = { x: on.x + indent, w: on.w - indent }
    // on a grid, tables and photographs run across the rail too
    const wide = (rail || margin) && !b.quote ? full : at
    // photographs that do not fill the measure hang from the left edge of the text, in a book from its middle
    const hang = T.colophon || T.form || T.quoteCard ? undefined : at.x
    if (i === closing) boxes.push(rail ? railClosing(kit) : { h: 0, mt: 0, mb: 0, keep: true, quote: 0, ops: [], clear: true })
    else if (own.has(b)) boxes.push(...own.get(b)!)
    else if (b.type === 'heading') {
      // back to the left edge of the page
      heading(b, margin ? wide : at)
      if (margin && wide !== at && boxes[from]) boxes[from].span = true
    }
    else if (b.type === 'paragraph') paragraph(b, at)
    else if (b.type === 'listItem') listItem(b, at, i)
    else if (b.type === 'code') code(b, at)
    else if (b.type === 'hr') {
      // the cells of a form are divided already
      if (!T.form) divider(b, at)
    }
    else if (b.type === 'table' && T.talk) boxes.push(...tableBubble(kit, b))
    else if (b.type === 'table') {
      const rows = table(kit, b, wide)
      if (rows[0] && wide !== at) rows[0].span = true
      boxes.push(...rows)
    } else if (b.type === 'image') {
      // pictures one after another stand together
      done = i + 1
      while (done < blocks.length && done - i < 6 && blocks[done].type === 'image' && blocks[done].quote === b.quote) done++
      const set = blocks.slice(i, done) as Of<'image'>[]
      const large = set.length > 1 || (input.image(b.src)?.width ?? 0) >= at.w * 0.7
      const place = { ...(large ? wide : at), hang }
      const across = (box: Box): Box => ({ ...box, span: large && wide !== at, fit: box.fit && ((h) => across(box.fit!(h))) })
      boxes.push(across(set.length > 1 ? photos(kit, set, place) : photo(kit, b, place)))
    } else boxes.push({ h: 0, mt: 0, mb: 0, keep: false, quote: 0, ops: [], brk: true })
    if (b.type === 'heading') for (const box of boxes.slice(from)) for (const op of box.ops) if (op.k === 'text') op.head = true
    if (b.type !== 'paragraph' && b.type !== 'heading') dropCapPending = leadPending = false
    // whatever else is in a form gets a cell of its own
    if (T.form && boxes.length > from && !boxes[from].panel && !boxes[from].brk) {
      const own = boxes.splice(from)
      boxes.push(...(b.quote ? formQuote(kit, own, (blocks[i - 1]?.quote ?? 0) > 0) : cell(kit, own)))
    }
    const set = boxes.slice(from)
    for (const box of set) {
      box.cx = on.x
      box.cw = on.w
      box.panel ??= lineOf.get(b)
    }
    if (b.at && set[0]) set[0].at = b.at
    label(blocks, i, set)
  })

  // beside the name of a dish the text begins level with it
  if (T.recipe && boxes[1]) boxes[1].mt = 0
  if (T.quoteCard) {
    if (boxes.length) boxes[boxes.length - 1].keep = true
    const mark = shut ? null : closingMark(kit)
    if (mark) boxes.push(mark)
    boxes.push(closingBracket(kit, source))
  }
  if (letter) {
    if (boxes.length && letter.sign.length) boxes[boxes.length - 1].keep = true
    boxes.push(...letterEnd(kit, letter.sign, body))
  }
  if (host) {
    if (boxes.length) boxes[boxes.length - 1].keep = true
    boxes.push(...hostLine(kit, host))
  }
  if (T.endMark) endMark(kit, boxes, body)
  // the date closes an essay; without a title, so does the name
  const sign = T.colophon && !covered ? [untitled ? kit.name : '', kit.date].filter(Boolean).join('　') : ''
  if (T.colophon && sign) {
    const style = scaled(T.colophon, s)
    if (boxes.length) boxes[boxes.length - 1].keep = true
    boxes.push(...kit.textBoxes([{ text: sign }], style, { ...full, st: kit.styler(style, { rich: false }), mt: adv * 0.9, mb: 0, quote: 0 }))
  }
  return boxes
}

/** What the cut into cards has to know about the boxes of one block. */
function label(blocks: Block[], i: number, set: Box[]) {
  set.forEach((x, k) => Object.assign(x, { blk: i, k, n: set.length }))
  const last = set[set.length - 1]
  if (!last) return
  const b = blocks[i]
  const next = blocks[i + 1]
  if (b.type === 'heading' && b.level > 1) last.head = b.level as 2 | 3
  if (b.type === 'listItem') for (const x of set) x.item = blocks[i - 1]?.type === 'listItem' && next?.type === 'listItem' ? 2 : 1
  if (!next) return
  const size = (x: Block) => (x.type === 'paragraph' ? Array.from(textOf(x.runs)).length : Infinity)
  if (b.type === 'paragraph') {
    const text = textOf(b.runs).trim()
    // "**其二**" on a line of its own is a small heading, whatever it was typed as
    if (next.type !== 'heading' && size(b) <= 16 && b.runs.every((r) => r.bold || !r.text.trim())) last.tie = 0.8
    // a question and the start of its answer, unless both are short
    else if (b.say?.left && next.type === 'paragraph' && next.say && !next.say.left) last.tie = size(b) <= 24 && size(next) >= 36 ? 0.8 : 0.22
    // "要带的：" and the list
    else if (/[：:]$/.test(text) && next.type !== 'heading') last.tie = 0.35
    else if (next.type === 'image' && size(b) <= 48) last.tie = 0.1
  }
  // words and who said them, a photograph and the line about it
  if (isSpeaker(next, b.quote)) last.tie = 0.6
  else if (b.type === 'image' && size(next) <= 48) last.tie = 0.2
}

function endMark(kit: Kit, boxes: Box[], body: TextStyle) {
  const { T, X, W, measure, input } = kit
  const em = T.endMark!
  const last = boxes.findLast((b) => b.ops.some((o) => o.k === 'text'))
  if (!last) return
  if (em.kind === 'square') {
    const t = last.ops.filter((o): o is Extract<Op, { k: 'text' }> => o.k === 'text').at(-1)!
    // from the ink: half of a full stop is blank already
    const blank = /[。！？，；：”’」』）》]$/.test(t.text) ? body.size * 0.42 : 0
    const end = t.x + measure.width(t.text, t.font) - blank
    const size = body.size * 0.62
    const beside = last === boxes.at(-1) && !last.quote && !last.again && !last.panel
    if (beside && end + body.size * 0.3 + size <= X + W + 1) last.ops.push({ k: 'rect', x: end + body.size * 0.3, y: t.y - size * 1.05, w: size, h: size, color: em.color })
    else {
      // no room beside the last words, or a picture or a quote comes last: at the margin below
      boxes[boxes.length - 1].keep = true
      boxes.push({ h: size, mt: T.body.paraGap * kit.s + 4 * U, mb: 0, keep: false, quote: 0, ops: [{ k: 'rect', x: X + W - size, y: 0, w: size, h: size, color: em.color }] })
    }
    return
  }
  const zh = input.blocks.some((b) => 'runs' in b && HAN.test(textOf(b.runs)))
  const style: TextStyle = { font: em.font, size: body.size * 0.86, lineHeight: 2, color: em.color, align: 'center' }
  const p = kit.place([{ text: zh ? '— 完 —' : '— End —' }], style, X, 0, W)
  boxes.push({ h: p.h, mt: T.body.paraGap * kit.s * 1.6 + body.size, mb: 0, keep: false, quote: 0, ops: p.ops })
}
