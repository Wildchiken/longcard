import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { breakBalanced, breakLines, codeLines, titleInLines, titleWays, type Line } from '../linebreak'
import { splitRuns } from '../structure'
import type { Block, Op, Run, Say } from '../types'
import { U, baselineIn, byline, readingTime, scaled, shift, textOf, type Box, type Kit, type Styler } from './kit'
import { SIGNS } from './marks'
import { table } from './table'

// A conversation: who is speaking is read from the text ("老板：十一年。"), and
// every turn becomes a speech bubble, the first speaker on the left and
// everybody else on the right.

const WORD = '\\s：:，。,.!?！？、；;“”"（）()《》'
const SPEAKER = new RegExp(`^\\s*([^\\d#${WORD}][^${WORD}]{0,11}(?: [A-Z][\\w-]{0,11})?)\\s*[：:](?!//)\\s*`)
/** "问" and "Q" say which side it is, not who: the bubble shows that already */
const ASK = /^(?:问|q|question)\d*$/i
const ANSWER = /^(?:答|a|answer)\d*$/i

/** labels of a fact sheet, not people */
const FIELD = /^(?:时间|地点|日期|地址|电话|费用|价格|作者|来源|注意|提示|备注|注|例如|比如|总结|结论|原因|优点|缺点|主题|标题|关键词|time|date|place|price|author|source|note|notes|tip|ps|summary)$/i

const nameOf = (line: string) => {
  const m = SPEAKER.exec(line)
  if (!m || FIELD.test(m[1])) return null
  const name = ASK.test(m[1]) ? '问' : ANSWER.test(m[1]) ? '答' : m[1]
  return { name, cut: m[0].length }
}

/** The people talking, in order of appearance; empty when it is no conversation. */
export function speakers(blocks: Block[]): string[] {
  const count = new Map<string, number>()
  let lines = 0
  for (const b of blocks) {
    if (b.type !== 'paragraph' || b.quote) continue
    for (const line of textOf(b.runs).split('\n')) {
      if (!line.trim()) continue
      lines++
      const n = nameOf(line)
      if (n) count.set(n.name, (count.get(n.name) ?? 0) + 1)
    }
  }
  const all = [...count.keys()]
  const turns = [...count.values()].reduce((a, n) => a + n, 0)
  // two people with a line each is a talk when there is little else
  if (all.length >= 2 && turns * 2 >= lines) return all
  const often = all.filter((n) => count.get(n)! >= 2)
  return often.length >= 2 || often[0] === '问' ? often : []
}

type Item = Extract<Block, { type: 'listItem' }>

/**
 * Mark every block with who says it. Without names, headings are the questions
 * and what follows is the answer; without headings, one person does the talking.
 */
export function turns(blocks: Block[]): Block[] {
  const who = speakers(blocks)
  const asks = !who.length && blocks.some((b) => b.type === 'heading' && b.level > 1)
  const out: Block[] = []
  const shown = new Set<string>()
  let now: string | null = who.length || asks ? null : '答'
  let fresh = true

  const turn = (name: string) => {
    const left = who.length ? name === who[0] : name === '问'
    const label = !/^[问答]$/.test(name) && fresh && (who.length > 2 || !shown.has(name))
    if (label) shown.add(name)
    const said = { left, name: label ? name : '', fresh }
    fresh = false
    return said
  }
  const say = (name: string, runs: Run[], at?: string, more?: Pick<Say, 'items' | 'quoted'>) => {
    if (textOf(runs).trim()) out.push({ type: 'paragraph', runs, quote: 0, ...(at ? { at } : {}), say: { ...turn(name), ...more } })
  }

  blocks.forEach((b, i) => {
    if (asks && b.type === 'heading' && b.level > 1) {
      fresh = true
      say('问', b.runs, b.at)
      now = '答'
      fresh = true
      return
    }
    if (b.type === 'hr' || (b.type === 'heading' && who.length)) now = who.length || asks ? null : now
    if (b.type === 'listItem' && now && !b.quote) {
      // the items of a list are said in one breath
      const prev = blocks[i - 1]
      const last = out[out.length - 1]
      if (prev?.type === 'listItem' && last?.type === 'paragraph' && last.say?.items) {
        last.runs = [...last.runs, { text: '\n' }, ...b.runs]
        last.say.items.push(b)
      } else say(now, b.runs, b.at, { items: [b] })
      return
    }
    // what someone quotes, a piece of code, a table: part of what they say
    if (b.type === 'paragraph' && b.quote && now) return say(now, b.runs, b.at, { quoted: true })
    if (b.type === 'code' || b.type === 'table') return void out.push({ ...b, say: turn(now ?? (who.length ? '' : '答')) })
    if (b.type !== 'paragraph' || b.quote) return void out.push(b)

    // one paragraph can hold several turns, a line each
    let rest = b.runs
    let at = b.at
    while (rest.length) {
      const text = textOf(rest)
      const head = who.length ? nameOf(text) : null
      if (head && who.includes(head.name)) {
        now = head.name
        fresh = true
        rest = splitRuns(rest, 0, head.cut)[1]
        // the asker's name stands alone in front: what is not theirs is an answer
      } else if (who.length === 1 && now) {
        now = '答'
        fresh = true
      }
      const body = textOf(rest)
      let end = -1
      if (who.length)
        for (let p = body.indexOf('\n'); p >= 0 && end < 0; p = body.indexOf('\n', p + 1)) {
          const n = nameOf(body.slice(p + 1))
          if (n && who.includes(n.name)) end = p
        }
      const [here, next] = end < 0 ? [rest, []] : splitRuns(rest, end, 1)
      if (now) say(now, here, at)
      else if (here.length) out.push({ ...b, runs: here, at })
      at = undefined
      rest = next
    }
  })
  return out
}

const PAD_X = 17 * U
const PAD_Y = 11 * U
const ROUND = 19 * U
const TAIL = 3 * U

const outline = (ctx: CanvasRenderingContext2D, w: number, h: number, r: number, left: boolean, fill: string, whole = true) => {
  ctx.fillStyle = fill
  ctx.beginPath()
  const tail = whole ? TAIL : r
  ctx.roundRect(0, 0, w, h, left ? [r, r, r, tail] : [r, r, tail, r])
  ctx.fill()
}

let ids = 0

/** How far the ink of a line reaches: half of a closing mark is blank. */
const inkOf = (line: Line, size: number) => line.width - (/[，。、；：！？”’」』）》]$/.test(line.atoms[line.atoms.length - 1]?.text ?? '') ? size * 0.46 : 0)

/** Boxes in one bubble, with the name of the speaker over it. */
function bubbled(kit: Kit, say: Say, w: number, set: { h: number; ops: Op[]; keep?: boolean; again?: Box['again']; closes?: Op[] }[]): Box[] {
  const { T, s, X, W } = kit
  const { left, name, fresh } = say
  const side = left ? T.talk!.left : T.talk!.right
  const x = left ? X : X + W - w
  const gap = Math.max(T.body.paraGap, 6 * U) * s
  const mt = !fresh ? gap * 0.6 : left ? gap * 1.8 : gap * 0.95
  const id = ++ids
  const out: Box[] = []
  if (name) {
    const label: TextStyle = { font: { ...T.body.font, weight: 700 }, size: 12 * U * s, lineHeight: 1.5, color: T.talk!.name, align: left ? 'left' : 'right' }
    const p = kit.place([{ text: name }], label, X + 3 * U, 0, W - 6 * U)
    out.push({ h: p.h + 4 * U, mt: gap * 1.6, mb: 0, keep: true, quote: 0, ops: p.ops })
  }
  const end = set.length - 1
  const whole = set.reduce((a, b) => a + b.h, 0) < (kit.pageH - kit.pad.top - kit.pad.bottom) * 0.5
  set.forEach((row, i) => {
    const top = i ? 0 : PAD_Y
    out.push({
      ...row,
      h: top + row.h + (i === end ? PAD_Y : 0),
      mt: i || name ? 0 : mt,
      mb: 0,
      // a turn stays in one piece, unless it is half a card long
      keep: i < end && (!!row.keep || whole || i === 0 || i === end - 1),
      quote: 0,
      ops: shift(row.ops, top),
      panel: { id, inside: i > 0, x, w, bleed: PAD_Y, paint: (ctx, h, _above, below) => outline(ctx, w, h, Math.min(ROUND, h / 2), left, side.fill, !below) },
    })
  })
  return out
}

export function bubble(kit: Kit, b: Extract<Block, { type: 'paragraph' }>, markerOf: (b: Item) => string): Box[] {
  const { T, s, X, W, measure } = kit
  const { left, items, quoted } = b.say!
  const side = left ? T.talk!.left : T.talk!.right
  const body = scaled(T.body, s)
  const adv = body.size * body.lineHeight
  const rich = kit.styler(body, { rich: true })
  // questions are bold; a long speech in bold would shout
  const loud = Array.from(textOf(b.runs)).length <= 48
  const plain = left ? () => side.ink : (r: Run) => (r.bold ? side.ink : rich.color(r))
  // words set off in reverse: the ink of the bubble is their ground
  const reverse = T.mark.kind === 'invert'
  const st: Styler = { font: (r) => rich.font(left && loud ? { ...r, bold: true } : r), color: (r) => (r.mark && reverse ? side.fill : plain(r)) }
  const lead = quoted ? 13 * U * s : 0
  const opt = { maxWidth: W * (left ? 0.84 : 0.9) - PAD_X * 2 - lead, size: body.size, fontOf: st.font, measure }
  type Row = { line: Line; runs: Run[]; dx: number; mark?: string; mx: number }
  const dot = (mark?: string) => mark === '·' || mark === '•'
  let rows: Row[] = []
  if (items) {
    // the text of an item lines up after its mark, whatever is nested in it further in
    const markW = (mark: string) => (SIGNS[mark] ? body.size * (dot(mark) ? 0.8 : 1.15) : measure.width(mark, st.font({ text: mark })) + body.size * 0.35)
    const marks = items.map((i) => (i.task === null ? markerOf(i) : i.task ? '✓' : '□'))
    const at: number[] = []
    for (const [n, { depth, runs }] of items.entries()) {
      const mark = marks[n]
      const mx = depth ? at[depth - 1] ?? body.size * 1.2 * depth : 0
      const dx = mx + Math.max(...marks.filter((m, i) => items[i].depth === depth && !SIGNS[m] === !SIGNS[mark]).map(markW))
      at[depth] = dx
      breakLines(runs.length ? runs : [{ text: ' ' }], { ...opt, maxWidth: opt.maxWidth - dx }).forEach((line, i) => rows.push({ line, runs, dx, mx, mark: i ? undefined : mark }))
    }
  } else {
    let lines = breakLines(b.runs, opt)
    if (lines.length <= 3) lines = breakBalanced(b.runs, opt)
    rows = lines.map((line) => ({ line, runs: b.runs, dx: 0, mx: 0 }))
  }
  const w = Math.max(ROUND * 2, Math.max(...rows.map((r) => inkOf(r.line, body.size) + r.dx)) + PAD_X * 2 + lead)
  const x = left ? X : X + W - w
  // marks and code have a colour of their own in each bubble
  const own = (o: Op): Op =>
    o.k !== 'rect' ? o : o.color === T.mark.color ? { ...o, color: reverse ? side.ink : side.mark, y: o.y - body.size * 0.1, h: o.h + body.size * 0.14 } : o.color === T.code.inlineBg ? { ...o, color: side.code } : o
  return bubbled(kit, b.say!, w, rows.map(({ line, runs, dx, mx, mark }, i) => {
    const ops = kit.lineOps(line, runs, x + PAD_X + lead + dx, 0, adv, body.size, st).map(own)
    const ink = st.color({ text: mark ?? '' })
    const sign = mark && SIGNS[mark]
    if (sign) ops.push({ k: 'fn', x: x + PAD_X + lead + mx + body.size * (dot(mark) ? 0.25 : 0.38), y: adv / 2, h: body.size, fn: (ctx) => sign(ctx, body.size * (mark === '·' ? 1.3 : 1), ink) })
    else if (mark) ops.push({ k: 'text', x: x + PAD_X + lead + mx, y: baselineIn(0, adv, body.size), text: mark, font: st.font({ text: mark }), color: ink })
    // quoted words stand beside a bar
    if (quoted) ops.unshift({ k: 'rect', x: x + PAD_X, y: i ? 0 : adv * 0.14, w: 3 * U * s, h: adv - (i ? 0 : adv * 0.14) - (i === rows.length - 1 ? adv * 0.14 : -1), color: left ? side.mark : T.talk!.left.fill })
    return { h: adv, ops }
  }))
}

export function codeBubble(kit: Kit, b: Extract<Block, { type: 'code' }>): Box[] {
  const { T, s, X, W, measure } = kit
  const side = b.say!.left ? T.talk!.left : T.talk!.right
  const size = (T.code.size ?? T.body.size * 0.8) * s
  const font = fontString(T.code.font, size)
  const adv = size * 1.6
  const st: Styler = { font: () => font, color: () => side.ink }
  const lines = codeLines(b.text, { maxWidth: W * 0.94 - PAD_X * 2, size, fontOf: () => font, measure })
  const w = Math.max(...lines.map(({ line }) => (line.atoms[0]?.x ?? 0) + line.width)) + PAD_X * 2
  const x = b.say!.left ? X : X + W - w
  return bubbled(kit, b.say!, w, lines.map(({ line, runs }) => ({ h: adv, ops: kit.lineOps(line, runs, x + PAD_X, 0, adv, size, st) })))
}

/** A table is a turn of its own, as wide as the page. */
export function tableBubble(kit: Kit, b: Extract<Block, { type: 'table' }>): Box[] {
  const { X, W } = kit
  return bubbled(kit, { ...b.say!, left: false }, W, table(kit, b, { x: X + PAD_X * 0.9, w: W - PAD_X * 1.8 }))
}

/** What nobody says: a line in the middle, as chats show the time. */
export function narration(kit: Kit, runs: Run[]): Box[] {
  const { T, s, X, W } = kit
  const style: TextStyle = { ...scaled(T.body, s * 0.86), lineHeight: 1.6, color: T.talk!.name, align: 'center', justify: false }
  const gap = Math.max(T.body.paraGap, 6 * U) * s
  return kit.textBoxes(runs, style, { x: X + W * 0.07, w: W * 0.86, st: kit.styler(style, { rich: true, color: style.color }), mt: gap * 1.4, mb: gap * 0.6, quote: 0, balance: true })
}

/** The title, said by two people: as large as `most` and `room` allow. */
function saidBy(kit: Kit, title: Run[], room: number, most: number): { h: number; draw: (y: number) => Op[] } {
  const { T, X, W, measure } = kit
  const style = T.cover.title
  const text = textOf(title)
  const probe = kit.styler({ ...style, size: 100 }, { rich: false })
  const whole = { maxWidth: Infinity, size: 100, fontOf: probe.font, measure }

  // at a comma if there is one, else where the title breaks best
  let parts: Run[][] = [title]
  const comma = /[，,：:；;？?！!—|｜]+\s*/.exec(text)
  if (comma && comma.index >= 2 && comma.index + comma[0].length < text.length - 1) {
    const mark = /[？?！!]/.test(comma[0]) ? comma[0].length : 0
    parts = splitRuns(title, comma.index + mark, comma[0].length - mark)
  } else if (Array.from(text).length > 5) {
    const two = titleInLines(title, whole, 2)
    if (two && !two.bad) {
      const cut = two.lines[0].atoms.map((a) => a.text).join('')
      const at = text.startsWith(cut) ? cut.length : text.replace(/\s/g, '').startsWith(cut.replace(/\s/g, '')) ? spaced(text, cut) : 0
      if (at) parts = splitRuns(title, at, 0)
    }
  }

  // the largest size at which every part sits in its bubble without breaking a word
  const ways = parts.map((runs) => titleWays(runs, whole, 4))
  const set = (size: number) => {
    const px = size * 0.5
    const py = size * 0.42
    const inner = W * 0.92 - px * 2
    const adv = size * 1.24
    const z = size / 100
    const said = parts.map((runs, i) => {
      const way = ways[i].find((w) => w && !w.bad && w.lines.every((l) => l.width * z <= inner))
      return { runs, lines: way ? way.lines.map((l) => ({ ...l, width: l.width * z, atoms: l.atoms.map((a) => ({ ...a, x: a.x * z, w: a.w * z })) })) : null }
    })
    const h = said.reduce((a, p) => a + (p.lines?.length ?? 0) * adv + py * 2, 0) + (parts.length - 1) * 12 * U
    return { size, px, py, adv, said, h, ok: h <= room && said.every((p) => p.lines) }
  }
  // a line each, as people speak, unless that makes the words small
  let one: ReturnType<typeof set> | null = null
  for (let size = most; !one && size >= 33 * U; size -= U) {
    const z = set(size)
    if (z.ok && z.said.every((p) => p.lines!.length === 1)) one = z
  }
  let k = set(most)
  for (let size = most; !k.ok && size > 22 * U; size -= U) k = set(size)
  if (one && k.size < one.size * 1.35) k = one

  return {
    h: k.h,
    draw: (y) =>
      k.said.flatMap(({ runs, lines }, i) => {
        const left = i === 0
        const side = left ? T.talk!.left : T.talk!.right
        const st = kit.styler({ ...style, size: k.size }, { rich: false, color: side.ink })
        const set = lines ?? breakLines(runs, { maxWidth: W * 0.92 - k.px * 2, size: k.size, fontOf: st.font, measure })
        const w = Math.max(...set.map((l) => inkOf(l, k.size))) + k.px * 2
        const h = set.length * k.adv + k.py * 2
        const x = left ? X : X + W - w
        const at = y
        y += h + 12 * U
        return [
          { k: 'fn' as const, x, y: at, h, fn: (ctx: CanvasRenderingContext2D) => outline(ctx, w, h, Math.min(30 * U, h / 2), left, side.fill) },
          ...set.flatMap((l, n) => kit.lineOps(l, runs, x + k.px, at + k.py + n * k.adv, k.adv, k.size, st)),
        ]
      }),
  }
}

/** The opening of a page without a cover: who and when, then the title. */
export function talkOpener(kit: Kit, title: Run[]): Box {
  const { T, s, X, W } = kit
  const by = [kit.name, kit.date, readingTime(kit.input.blocks)].filter(Boolean).join('　')
  const small: TextStyle = { ...scaled(T.cover.small, s), align: 'center', color: T.talk!.name }
  const line = by ? kit.place([{ text: by }], small, X, 0, W) : { h: 0, ops: [] }
  const top = by ? line.h + 13 * U : 0
  const said = saidBy(kit, title, 330 * U, T.headings[1].size * 1.35 * s)
  return { h: top + said.h, mt: 0, mb: 26 * U * s, keep: true, quote: 0, ops: [...line.ops, ...said.draw(top)] }
}

/** The first card: the title itself, said by two people. */
export function talkCover(kit: Kit, title: Run[], sub: Run[] | null, top: number, bottom: number): Op[] {
  const { T, X, W } = kit
  const small = T.cover.small
  const h = small.size * small.lineHeight
  const credit = byline(kit, small, X, baselineIn(bottom - h, h, small.size), W)
  const text = sub ? kit.place(sub, T.cover.sub, X, 0, W * 0.92) : null
  const footH = (text ? text.h + 8 * U : 0) + (credit.length ? h + 8 * U : 0)
  const room = bottom - top - footH - 20 * U
  const said = saidBy(kit, title, room, T.cover.title.size)
  const ops = said.draw(top + Math.max(0, (room - said.h) * 0.4))
  if (text) ops.push(...shift(text.ops, bottom - footH + 8 * U))
  return [...ops, ...credit]
}

/** Where `cut`, which lost its spaces in typesetting, ends in the title. */
function spaced(text: string, cut: string) {
  let left = cut.replace(/\s/g, '').length
  let i = 0
  while (left && i < text.length) if (/\S/.test(text[i++])) left--
  return i
}
