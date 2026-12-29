import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { splitRuns } from '../structure'
import type { Block, Op, Run } from '../types'
import { HAN, U, baselineIn, scaled, shift, textOf, type Box, type Kit } from './kit'

// Two pages for an occasion: a year told in numbers, and an invitation. Both are
// read from plain lines: "31 本书读完了", "一月二日 晚六点".

type Words = Extract<Block, { type: 'paragraph' }>

const isTitle = (b: Block | undefined): b is Extract<Block, { type: 'heading' }> => b?.type === 'heading' && b.level === 1 && !b.quote
const isPlain = (b: Block | undefined): b is Words => b?.type === 'paragraph' && !b.quote
const long = (s: string) => Array.from(s).reduce((n, c) => n + (HAN.test(c) ? 1 : 0.5), 0)

// ── a year in numbers ──

export interface Tally {
  /** "读了", "Read" */
  pre: string
  n: string
  /** "本书", "books" */
  post: string
}

/** "31 本书读完了", "读了 31 本书", "跑步：420 公里": one number, and a few words on what it counts. */
export function tallyIn(line: string): Tally | null {
  const s = line.trim().replace(/[。.]$/, '')
  const m = /^(\D*?)(\d+(?:,\d{3})*(?:\.\d+)?\s?[%+]?)(\D*)$/.exec(s)
  if (!m) return null
  const [pre, n, post] = [m[1].trim().replace(/\s*[：:]$/, ''), m[2].trim(), m[3].trim()]
  if ((!pre && !post) || long(pre) > 9 || long(post) > 13) return null
  // a sentence, a range, an amount of something else
  if (/[，,；;。！？!?：:（()）/~～\-–—、=]/.test(pre + post) || /(?:第|No\.?|#|\$|¥|￥)$/i.test(pre)) return null
  // a year, a date, an hour, a floor: numbers that count nothing
  if (/^(?:19|20)\d\d$/.test(n) && (!post || /^年/.test(post))) return null
  if (/^(?:[月日号点时楼室路]|[ap]m\b|o.clock|st\b|nd\b|rd\b|th\b)/i.test(post)) return null
  return { pre, n, post }
}

type Row = { tally: Tally; at?: string }
export type Part = Row | Block

const isRow = (p: Part): p is Row => 'tally' in p

/** The text with its counting lines taken out, each on a row of its own. */
export function talliesOf(blocks: Block[]): Part[] {
  const out = blocks.flatMap((b, i): Part[] => {
    if (b.type === 'listItem' && !b.quote && !b.depth && b.task === null) {
      const tally = tallyIn(textOf(b.runs))
      return [tally ? { tally, at: b.at } : b]
    }
    if (!isPlain(b)) return [b]
    const parts: Part[] = []
    let rest: Run[] = b.runs
    let open: Run[] | null = null
    const lines: Run[][] = []
    for (let br = textOf(rest).indexOf('\n'); br >= 0; br = textOf(rest).indexOf('\n')) {
      const [a, z] = splitRuns(rest, br, 1)
      lines.push(a)
      rest = z
    }
    lines.push(rest)
    const rows = lines.map((l) => tallyIn(textOf(l)))
    if (!rows.some(Boolean)) return [b]
    lines.forEach((l, k) => {
      const tally = rows[k]
      if (tally) {
        parts.push({ tally })
        open = null
      } else if (!i && !k && lines.length > 2 && long(textOf(l)) <= 14) parts.push({ type: 'heading', level: 1, runs: l, quote: 0 })
      else if (open) open.push({ text: '\n' }, ...l)
      else parts.push({ ...b, at: undefined, runs: (open = [...l]) })
    })
    if (parts[0]) parts[0] = { ...parts[0], at: b.at }
    return parts
  })
  // "我的一年", and the first number right under it
  const [head, next] = out
  if (head && next && !isRow(head) && isRow(next) && isPlain(head) && long(textOf(head.runs)) <= 14) out[0] = { type: 'heading', level: 1, runs: head.runs, quote: 0, at: head.at }
  return out
}

/** The title small over the numbers, a rule above each, the numbers as large as there is room. */
export function yearRows(kit: Kit, blocks: Block[]): { boxes: Box[]; rest: Block[] } | null {
  const { T, X, W, s, cards, measure, settings, pad, pageH } = kit
  const Y = T.year!
  const parts = talliesOf(blocks)
  const count = parts.filter(isRow).length
  if (!count) return null
  // what follows the last number goes on as text; what stands between them belongs to the one above
  const end = parts.findLastIndex(isRow) + 1
  const first = parts.findIndex(isRow)
  // an article that names a number now and then is no list of them
  if (first > 3 || parts.slice(first, end).some((p) => !isRow(p) && !isPlain(p)) || parts.slice(first, end).length > count * 2) return null

  const square = cards && settings.ratio === '1:1'
  const usual = (count <= 3 ? 96 : count === 4 ? 80 : count === 5 ? 66 : 56) * U * (square ? 0.68 : 1) * (cards ? 1 : Math.min(1.3, s))
  const label = scaled(Y.label, Math.min(1.2, s) * (square ? 0.92 : 1))
  const small = scaled(T.body, s)
  const tail = parts.slice(end) as Block[]
  const under = tail.reduce((h, b) => h + ('runs' in b ? kit.place(b.runs, small, X, 0, W).h + small.size * 0.6 : pageH), 0)
  // on a card, as large as leaves all of it there
  const most = pageH - pad.top - pad.bottom - under - (tail.length ? 14 * U : 0)
  const sum = (set: Box[]) => set.reduce((h, b) => h + b.h + b.mt + b.mb, 0)
  const named = parts.some((p) => isRow(p) && !!p.tally.pre)
  let boxes = rows(usual, false)
  if (cards) {
    const fit = (least: number, beside: boolean) => {
      for (let size = Math.min(128 * U, usual * 1.5); size >= least; size *= 0.96) {
        const set = rows(size, beside)
        if (sum(set) <= most) return set
      }
      return null
    }
    // where "读了" has no room over its number it stands at the other end of the line
    boxes = fit(named ? 54 * U : 32 * U, false) ?? (named ? fit(30 * U, true) : null) ?? boxes
  }
  return { boxes, rest: tail }

  function rows(size: number, beside: boolean): Box[] {
    const boxes: Box[] = []
    const title = parts[0]
    if (!isRow(title) && isTitle(title)) {
      const style = scaled(Y.title, Math.min(1.25, s))
      boxes.push(...kit.textBoxes(title.runs, style, { x: X, w: W, st: kit.styler(style, { rich: false }), mt: 0, mb: 14 * U, keepAll: true, balance: true, quote: 0 }))
      if (title.at && boxes[0]) boxes[0].at = title.at
    }
    const line = (): Op => ({ k: 'rect', x: X, y: 0, w: W, h: 1 * U, color: Y.line })
    // the text between the numbers, and that after the last, is about the number above it
    const notes = parts.slice(first, end).some((p) => !isRow(p))
    // one size for all, unless one of them is very long
    const step = (c: string, em: number) => measure.width(c, fontString(kit.T.figures, em)) - em * 0.04
    const fits = ({ n: figures, post }: Tally) => {
      const least = Math.min(W * 0.5, measure.width(post, fontString(label.font, label.size)) + 2)
      const width = Array.from(figures).reduce((a, c) => a + step(c, size), size * 0.04)
      return Math.min(1, (W - 16 * U - least) / width)
    }
    const all = Math.max(0.66, Math.min(...parts.filter(isRow).map((p) => fits(p.tally))))
    // the units under each other, and the numbers up to them
    const units = Math.max(...parts.filter(isRow).map((p) => measure.width(p.tally.post, fontString(label.font, label.size))))
    let n = 0
    parts.slice(0, end).forEach((p, i) => {
      if (!isRow(p)) {
        if (i || !isTitle(p)) {
          const set = kit.textBoxes((p as Words).runs, small, { x: X, w: W, st: kit.styler(small, { rich: true }), mt: i > first ? 0 : 4 * U, mb: 16 * U, quote: 0 })
          if (p.at && set[0]) set[0].at = p.at
          boxes.push(...set)
        }
        return
      }
      const { pre, n: figures, post } = p.tally
      const em = size * Math.min(all, fits(p.tally))
      const font = fontString(kit.T.figures, em)
      const head = pre && !beside ? label.size * 1.5 : 0
      const air = size * all * 0.25
      const ops: Op[] = [line()]
      const color = Y.colors[n % Y.colors.length]
      const bold = fontString(label.font, label.size)
      const wide = Array.from(figures).reduce((a, c) => a + step(c, em), 0)
      let x = beside ? X + W - units - 8 * U - wide : X - em * 0.03
      // no room on one line
      if (beside && x < X + (pre ? measure.width(pre, bold) + 10 * U : 0)) boxes.push({ h: pageH, mt: 0, mb: 0, keep: false, quote: 0, ops: [] })
      // The unit ends level with the digits, but its first line must clear the rule.
      const start = x + wide + 14 * U
      const unit = post && !beside ? kit.place([{ text: post }], { ...label, align: 'right' }, start, 0, X + W - start, { balance: true }) : null
      const adv = label.size * label.lineHeight
      const last = unit ? baselineIn(unit.h - adv, adv, label.size) : 0
      const base = air + head + Math.max(size * all * 0.7, last)
      const word = (text: string, at: number) => text && ops.push({ k: 'text', x: at, y: base, text, font: bold, color: label.color })
      if (beside) {
        word(pre, X)
        word(post, X + W - units)
      } else if (pre) ops.push({ k: 'text', x: X, y: air + label.size * 0.62, text: pre, font: fontString(label.font, label.size * 0.88), color: Y.small })
      for (const c of figures) {
        ops.push({ k: 'text', x, y: base, text: c, font, color })
        x += step(c, em)
      }
      if (unit) ops.push(...shift(unit.ops, base - last))
      const next = parts[i + 1]
      const noted = !!next && isPlain(next as Block) && (i + 1 < end || notes)
      boxes.push({ h: base + (noted ? 14 * U : air), mt: 0, mb: 0, keep: noted, quote: 0, ops, at: p.at })
      n++
    })
    // the last rule, unless the text below is about the last number only
    boxes.push({ h: 1 * U, mt: 0, mb: tail.length && !notes ? 12 * U : 0, keep: tail.length > 0, quote: 0, ops: notes && tail.length ? [] : [line()] })
    boxes[boxes.length - 2].keep = true
    return boxes
  }
}

// ── an invitation ──

const NAME_OF = '[\\p{L}·]'
const PAIR = new RegExp(`^${NAME_OF}{1,4}\\s*(?:和|与|&|＆|、)\\s*${NAME_OF}{1,4}$|^\\p{Lu}[\\p{L}.]*(?:\\s\\p{Lu}[\\p{L}.]*)?\\s(?:and|&)\\s\\p{Lu}[\\p{L}.]*(?:\\s\\p{Lu}[\\p{L}.]*)?$`, 'u')
const HOSTS = /(?:敬邀|敬上|敬约|恭候|恭请|诚邀|全家|夫妇|一家)$/

/** A day or an hour: what an invitation is about. */
export const WHEN = /\d{1,2}\s*[月日号]|[一二三四五六七八九十]月|星期[一二三四五六日天]|周[一二三四五六日末]|(?:早上|上午|中午|下午|傍晚|晚上?|今晚|明晚)\s*[\d一二三四五六七八九十]|\d{1,2}[:：]\d\d|\d\s*(?:am|pm)\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d/i

export interface Invitation {
  boxes: Box[]
  rest: Block[]
  host: Run[] | null
}

/** Han letters set apart, as over the door of a hall. */
function spaced(kit: Kit, text: string, style: TextStyle): { ops: Op[]; h: number } {
  const chars = Array.from(text)
  const adv = style.size * style.lineHeight
  if (!HAN.test(text) || chars.length > 10) return kit.place([{ text }], { ...style, align: 'center' }, kit.X, 0, kit.W, { balance: true })
  const font = fontString(style.font, style.size)
  const gap = style.size * 0.3
  const w = chars.reduce((a, c) => a + kit.measure.width(c, font) + gap, -gap)
  let x = kit.X + (kit.W - w) / 2
  const ops = chars.map((c): Op => {
    const op: Op = { k: 'text', x, y: baselineIn(0, adv, style.size), text: c, font, color: style.color }
    x += kit.measure.width(c, font) + gap
    return op
  })
  return { ops, h: adv }
}

export function invitation(kit: Kit, blocks: Block[]): Invitation {
  const { T, X, W, s, measure } = kit
  const I = T.invite!
  const boxes: Box[] = []
  let rest = blocks
  // "请你来" over the title
  let over = ''
  if (isPlain(rest[0]) && isTitle(rest[1]) && long(textOf(rest[0].runs)) <= 14 && !textOf(rest[0].runs).includes('\n')) {
    over = textOf(rest[0].runs).trim()
    rest = rest.slice(1)
  }
  let title: { runs: Run[]; at?: string } | null = null
  if (isTitle(rest[0])) {
    title = rest[0]
    rest = rest.slice(1)
  } else if (isPlain(rest[0]) && rest.length > 1 && !textOf(rest[0].runs).includes('\n') && long(textOf(rest[0].runs)) <= 14 && !WHEN.test(textOf(rest[0].runs))) {
    title = rest[0]
    rest = rest.slice(1)
  } else if (isPlain(rest[0])) {
    // all of it typed line under line: the first is what it is about
    const br = textOf(rest[0].runs).indexOf('\n')
    if (br > 0 && long(textOf(rest[0].runs).slice(0, br)) <= 14) {
      const [a, z] = splitRuns(rest[0].runs, br, 1)
      title = { runs: a, at: rest[0].at }
      rest = [{ ...rest[0], runs: z, at: undefined }, ...rest.slice(1)]
    }
  }
  const text = rest.map((b) => ('runs' in b ? textOf(b.runs) : '')).join('\n')
  // the day of the feast is on the page: the day this was typed would be taken for it
  if (WHEN.test(text + '\n' + (title ? textOf(title.runs) : ''))) void kit.date

  // who asks: the last line, if it is a name, or else the name in the settings
  let host: Run[] | null = null
  const last = rest[rest.length - 1]
  if (isPlain(last)) {
    const whole = textOf(last.runs)
    const br = whole.lastIndexOf('\n')
    const line = whole.slice(br + 1).trim()
    const signature = kit.settings.signature.trim()
    const named = (!!signature && long(line) <= 14 && line.includes(signature)) || PAIR.test(line) || (HOSTS.test(line) && long(line) <= 14)
    const alone = br < 0 && rest.length > 1 && !signature && long(line) <= 8 && !/[\d。，,.！!？?：:；;]/.test(line)
    if ((named || alone) && (rest.length > 1 || br >= 0)) {
      host = br < 0 ? last.runs : splitRuns(last.runs, br, 1)[1]
      rest = br < 0 ? rest.slice(0, -1) : [...rest.slice(0, -1), { ...last, runs: splitRuns(last.runs, br, 1)[0] }]
      void kit.name
    }
  }
  if (!host && kit.name) host = [{ text: kit.name }]

  if (over) {
    const p = spaced(kit, over, scaled(I.over, Math.min(1.25, s)))
    boxes.push({ h: p.h, mt: 0, mb: 14 * U * Math.min(1, s), keep: true, quote: 0, ops: p.ops, at: blocks[0].at })
  }
  if (title) {
    const flat = textOf(title.runs).trim()
    // "搬新家 吃火锅": a line for each
    const parts = HAN.test(flat) ? flat.split(/\s+|(?<=[，、；])/).filter(Boolean) : []
    const lines = parts.length > 1 && parts.length <= 4 && parts.every((x) => long(x) <= 8) ? parts : null
    const runs: Run[] = lines ? [{ text: lines.map((x) => x.replace(/[，、；]$/, '')).join('\n') }] : title.runs
    const style: TextStyle = { ...T.headings[1], size: T.headings[1].size * Math.min(1.3, s) * (kit.cards && kit.settings.ratio === '1:1' ? 0.84 : 1), align: 'center' }
    const font = fontString(style.font, style.size)
    const widest = Math.max(1, ...textOf(runs).split('\n').map((x) => measure.width(x, font)))
    const least = lines ? 0.4 : HAN.test(flat) ? 0.62 : 0.66
    let k = Math.max(least, Math.min(1, (W * 0.98) / widest))
    let head = kit.place(runs, { ...style, size: style.size * k }, X, 0, W, { balance: true })
    for (; k > 0.42 && head.lines > 4; k -= 0.06) head = kit.place(runs, { ...style, size: style.size * k }, X, 0, W, { balance: true })
    boxes.push({ h: head.h, mt: 0, mb: T.headings[1].after * s, keep: rest.length > 0, quote: 0, ops: head.ops, at: title.at })
    if (rest.length) {
      const w = Math.round(W * 0.42)
      boxes.push({ h: 1 * U, mt: 0, mb: 20 * U * Math.min(1, s), keep: true, quote: 0, ops: [{ k: 'rect', x: X + (W - w) / 2, y: 0, w, h: 1 * U, color: I.line }] })
    }
  }
  // "- 时间：…" is a line like the others here
  rest = rest.map((b) => (b.type === 'listItem' && !b.quote && b.task === null && long(textOf(b.runs)) <= 24 ? { type: 'paragraph', runs: b.runs, quote: 0, at: b.at } : b))
  return { boxes, rest, host }
}

export function hostLine(kit: Kit, host: Run[]): Box[] {
  const style = scaled(kit.T.invite!.host, Math.min(1.25, kit.s))
  const set = kit.textBoxes(host, style, { x: kit.X, w: kit.W, st: kit.styler(style, { rich: false }), mt: 26 * U * Math.min(1, kit.s), mb: 0, keepAll: true, balance: true, quote: 0 })
  if (set[0]) set[0].foot = true
  return set
}
