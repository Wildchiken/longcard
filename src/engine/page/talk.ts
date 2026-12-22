import type { TextStyle } from '../../themes/types'
import { breakBalanced, breakLines, titleInLines, type Line } from '../linebreak'
import { splitRuns } from '../structure'
import type { Block, Op, Run } from '../types'
import { U, baselineIn, scaled, shift, textOf, type Box, type Kit, type Styler } from './kit'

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

const asText = (b: Extract<Block, { type: 'listItem' }>): Run[] => [{ text: b.ordered ? `${b.index}. ` : b.task === null ? '· ' : b.task ? '✓ ' : '○ ' }, ...b.runs]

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

  const say = (name: string, runs: Run[], at?: string) => {
    if (!textOf(runs).trim()) return
    const left = who.length ? name === who[0] : name === '问'
    const label = !/^[问答]$/.test(name) && fresh && (who.length > 2 || !shown.has(name))
    if (label) shown.add(name)
    out.push({ type: 'paragraph', runs, quote: 0, ...(at ? { at } : {}), say: { left, name: label ? name : '', fresh } })
    fresh = false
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
      if (prev?.type === 'listItem' && last?.type === 'paragraph' && last.say?.items) last.runs = [...last.runs, { text: '\n' }, ...asText(b)]
      else {
        say(now, asText(b), b.at)
        const said = out[out.length - 1]
        if (said?.type === 'paragraph' && said.say) said.say.items = true
      }
      return
    }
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

export function bubble(kit: Kit, b: Extract<Block, { type: 'paragraph' }>): Box[] {
  const { T, s, X, W, measure } = kit
  const { left, name, fresh } = b.say!
  const side = left ? T.talk!.left : T.talk!.right
  const body = scaled(T.body, s)
  const adv = body.size * body.lineHeight
  const rich = kit.styler(body, { rich: true })
  // questions are bold; a long speech in bold would shout
  const loud = Array.from(textOf(b.runs)).length <= 48
  const st: Styler = left ? { font: (r) => rich.font(loud ? { ...r, bold: true } : r), color: () => side.ink } : { font: rich.font, color: (r) => (r.bold ? side.ink : rich.color(r)) }
  const opt = { maxWidth: W * (left ? 0.84 : 0.9) - PAD_X * 2, size: body.size, fontOf: st.font, measure }
  type Row = { line: Line; runs: Run[]; dx: number; mark?: string }
  let rows: Row[] = []
  if (b.say!.items) {
    // text of an item lines up after its mark
    for (let rest = b.runs; rest.length; ) {
      const nl = textOf(rest).indexOf('\n')
      const [item, next] = nl < 0 ? [rest, []] : splitRuns(rest, nl, 1)
      const mark = /^(?:\d+\.|[·✓○]) /.exec(textOf(item))?.[0] ?? ''
      const dx = measure.width(mark, st.font({ text: mark }))
      const runs = splitRuns(item, 0, mark.length)[1]
      breakLines(runs, { ...opt, maxWidth: opt.maxWidth - dx }).forEach((line, i) => rows.push({ line, runs, dx, mark: i ? undefined : mark }))
      rest = next
    }
  } else {
    let lines = breakLines(b.runs, opt)
    if (lines.length <= 3) lines = breakBalanced(b.runs, opt)
    rows = lines.map((line) => ({ line, runs: b.runs, dx: 0 }))
  }
  const w = Math.max(ROUND * 2, Math.max(...rows.map((r) => r.line.width + r.dx)) + PAD_X * 2)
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
  const end = rows.length - 1
  rows.forEach(({ line, runs, dx, mark }, i) => {
    const top = i ? 0 : PAD_Y
    const ops = kit.lineOps(line, runs, x + PAD_X + dx, top, adv, body.size, st)
    if (mark) ops.push({ k: 'text', x: x + PAD_X, y: baselineIn(top, adv, body.size), text: mark.trim(), font: st.font({ text: mark }), color: st.color({ text: mark }) })
    out.push({
      h: top + adv + (i === end ? PAD_Y : 0),
      mt: i || name ? 0 : mt,
      mb: 0,
      // a question stays with the start of its answer; short turns stay whole
      keep: i === end ? left : end < 7 || i === 0 || i === end - 1,
      quote: 0,
      ops,
      panel: { id, inside: i > 0, x, w, bleed: PAD_Y, paint: (ctx, h, _above, below) => outline(ctx, w, h, Math.min(ROUND, h / 2), left, side.fill, !below) },
    })
  })
  return out
}

/** The first card: the title itself, said by two people. */
export function talkCover(kit: Kit, title: Run[], sub: Run[] | null, top: number, bottom: number): Op[] {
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
      const cut = Array.from(two.lines[0].atoms.map((a) => a.text).join('')).join('')
      const at = text.startsWith(cut) ? cut.length : text.replace(/\s/g, '').startsWith(cut.replace(/\s/g, '')) ? spaced(text, cut) : 0
      if (at) parts = splitRuns(title, at, 0)
    }
  }

  const small = T.cover.small
  const by = [kit.name, kit.date].filter(Boolean).join('　')
  const foot = [
    ...(sub ? [kit.place(sub, T.cover.sub, X, 0, W * 0.92)] : []),
    ...(by ? [kit.place([{ text: by }], small, X, 0, W)] : []),
  ]
  const footH = foot.reduce((a, f) => a + f.h + 8 * U, 0)
  const room = bottom - top - footH - 20 * U

  // the largest size at which every part sits in its bubble without breaking a word
  const set = (size: number) => {
    const px = size * 0.5
    const py = size * 0.42
    const inner = W * 0.92 - px * 2
    const adv = size * 1.24
    const st = kit.styler({ ...style, size }, { rich: false })
    const said = parts.map((runs) => {
      let best = null
      for (let n = 1; n <= 4 && !best; n++) {
        const way = titleInLines(runs, { ...whole, size, fontOf: st.font }, n)
        if (way && !way.bad && way.lines.every((l) => l.width <= inner)) best = way.lines
      }
      return { runs, lines: best }
    })
    const h = said.reduce((a, p) => a + (p.lines?.length ?? 0) * adv + py * 2, 0) + (parts.length - 1) * 12 * U
    return { size, px, py, adv, said, h, ok: h <= room && said.every((p) => p.lines) }
  }
  // a line each, as people speak, unless that makes the words small
  let k = set(style.size)
  for (let size = style.size; size >= 33 * U; size -= U) {
    const one = set(size)
    if (one.ok && one.said.every((p) => p.lines!.length === 1)) {
      k = one
      break
    }
  }
  for (let size = style.size; !k.ok && size > 22 * U; size -= 2 * U) k = set(size)

  const ops: Op[] = []
  let y = top + Math.max(0, Math.min(24 * U, (room - k.h) / 2))
  k.said.forEach(({ runs, lines }, i) => {
    const left = i === 0
    const side = left ? T.talk!.left : T.talk!.right
    const st = kit.styler({ ...style, size: k.size }, { rich: false, color: side.ink })
    lines ??= breakLines(runs, { maxWidth: W * 0.92 - k.px * 2, size: k.size, fontOf: st.font, measure })
    const w = Math.max(...lines.map((l) => l.width)) + k.px * 2
    const h = lines.length * k.adv + k.py * 2
    const x = left ? X : X + W - w
    ops.push({ k: 'fn', x, y, h, fn: (ctx) => outline(ctx, w, h, Math.min(30 * U, h / 2), left, side.fill) })
    lines.forEach((l, n) => ops.push(...kit.lineOps(l, runs, x + k.px, y + k.py + n * k.adv, k.adv, k.size, st)))
    y += h + 12 * U
  })
  let fy = bottom - footH + 8 * U
  for (const f of foot) {
    ops.push(...shift(f.ops, fy))
    fy += f.h + 8 * U
  }
  return ops
}

/** Where `cut`, which lost its spaces in typesetting, ends in the title. */
function spaced(text: string, cut: string) {
  let left = cut.replace(/\s/g, '').length
  let i = 0
  while (left && i < text.length) if (/\S/.test(text[i++])) left--
  return i
}

