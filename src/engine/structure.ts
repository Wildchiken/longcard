import type { Block, Run } from './types'

// People number their sections in plain text: "一、为什么", "（二）怎么做",
// "3、小结", "第四部分 结语", and list things with "1、" or "•". Markdown does
// not know these, so without help the whole article comes out as one even grey.
// This step finds paragraphs and lines that carry such marks and says what they
// are, when they clearly are:
//
//   - at least two of the same kind, counting up (一、 then 二、)
//   - headings, when they are short and stand above some text
//   - otherwise, for 1、 and （1） and •, the items of a list
//
// The words themselves are never changed; only how they are laid out. The
// editor reads pasted text with the same rules (editor/read.ts).

/** What a line begins with. `n` is 0 for a bullet, `len` the characters it takes. */
export interface Mark {
  kind: string
  n: number
  len: number
  /** a box to tick, and whether it is */
  done?: boolean
}

const CN = '零一二三四五六七八九十'
function value(s: string): number {
  if (/^\d+$/.test(s)) return Number(s)
  const [a, b] = s.split('十')
  return b === undefined ? CN.indexOf(s) : (a ? CN.indexOf(a) : 1) * 10 + (b ? CN.indexOf(b) : 0)
}

const N = '[一二三四五六七八九十]{1,3}'
const STOP = '(?=[\\s、：:．.|｜·—–-]|$)'
const GAP = '[\\s、：:．.|｜·]*'
/** The kinds of number; `of` names what is counted, and is part of the kind. */
const MARKS: [string, RegExp][] = [
  ['第', new RegExp(`^第(?<n>${N}|\\d{1,3})(?:(?<of>[章节讲篇课幕回卷辑]|部分|单元)|(?<at>[步天周条期站集招关点]|阶段)${STOP})${GAP}`)],
  ['en', new RegExp(`^(?<of>day|step|part|chapter|section|lesson|unit|week|module|phase|stage|rule|tip|article|act|top|no\\.?|d|§) ?(?<n>\\d{1,3})${STOP}[)）—–-]*${GAP}`, 'i')],
  ['名', new RegExp(`^(?<of>步骤|方法|技巧|原因|理由|建议|方案|案例|误区|问题|阶段|要点|议题|任务|例) ?(?<n>${N}|\\d{1,3})${STOP}${GAP}`)],
  ['一、', new RegExp(`^(?<n>${N})(?:[、．.]\\s*|\\s+(?=\\S))`)],
  ['（一）', new RegExp(`^[（(](?<n>${N})[）)]、?\\s*`)],
  ['（1）', /^[（(](?<n>\d{1,3})[）)]、?\s*/],
  ['1.1', /^(?<of>(?:\d{1,2}\.)+)(?<n>\d{1,2})(?=[\s、])[\s、]*/],
  ['01', /^(?<n>0\d)(?:\s*[.、．:：|｜/](?!\d)\s*|\s+|$)/],
  ['1)', /^(?<n>\d{1,3})[)）]\s*/],
  ['1.', /^(?<n>\d{1,3})(?:[、．]|\.(?!\d))\s*/],
  ['1⃣', /^(?:(?<n>\d)\ufe0f?\u20e3|🔟)\s*/],
  // "1 杯水，2 勺糖" counts something else
  ['1 ', /^(?<n>\d{1,2})\s+(?=[^\s\d个只条张块片根把碗袋盒瓶包颗粒勺克斤杯元角分秒点年月日天周次遍人名件套双对台部本页层楼号岁种项米升位小-])/],
]
/** Those that can be the marks of a list. 1.1 cannot: a list would number it 1. */
const LISTED = /^(?:（1）|1\)|1\.$|1⃣|1 |01|ring)/
/** ① ⑴ ⒈ ❶ ➀ ➊: where each set begins, and how many there are */
const RINGS = [[0x2460, 20], [0x2474, 20], [0x2488, 20], [0x2776, 10], [0x2780, 10], [0x278a, 10]]
// Word's own bullets come through as private characters, or as a letter and a tab
const BULLET = /^(?:([•●○◦▪▫■□◆◇▶►➤➢‣∙・·\uf000-\uf0ff])\ufe0f?(?!\1)\s*(?=\S)|([-–*+o])\s+(?=\S)|(-)(?=[^\s\d-])|([lnuØ§ü])\t\s*)/
const BOX = /^([□☐▢☑☒✓✔✅])\ufe0f?(?!\1)\s*(?=\S)/
/** Bullets that people also put in front of headings. */
const SOLID = /^[■◆▶►]/

/** "一、二年级", "1、2号楼": the number goes on, it does not number anything. */
const goesOn = new RegExp(`^(${N}|\\d{1,3})(?:年级|[月日号楼班层、，,])`)

export function markOf(s: string): Mark | null {
  const c = s.charCodeAt(0)
  for (const [from, many] of RINGS) if (c >= from && c < from + many) return { kind: 'ring' + from, n: c - from + 1, len: /^.[\s.、．]*/.exec(s)![0].length }
  const box = BOX.exec(s)
  if (box) return { kind: '□', n: 0, len: box[0].length, done: !/[□☐▢]/.test(box[1]) }
  const dot = BULLET.exec(s)
  if (dot) return { kind: dot[1] ?? dot[2] ?? dot[3] ?? dot[4], n: 0, len: dot[0].length }
  for (const [kind, re] of MARKS) {
    const m = re.exec(s)
    if (!m) continue
    const g = m.groups!
    const n = value(g.n ?? '10')
    const next = goesOn.exec(s.slice(m[0].length))
    if (n < 1 || (next && value(next[1]) === n + 1)) return null
    // 2.1 is of the same kind as 1.1, and 1.1.1 is not
    return { kind: kind === '1.1' ? g.of.replace(/\d+/g, '1') + '1' : kind + (g.of ?? g.at ?? '').toLowerCase(), n, len: m[0].length }
  }
  return null
}

/** How wide a text is, in Chinese characters. */
export const ems = (s: string) => Array.from(s).reduce((n, c) => n + (c > '\u2e7f' ? 1 : 0.5), 0)

const CLOSE = '[”"’」』）)]*'
/** a sentence ends here, and another one follows */
const INSIDE = new RegExp(`[。！？!?；;](?!${CLOSE}$)|\\.\\s+[A-Z]`)
const ENDED = new RegExp(`[。！？!?；;]${CLOSE}$`)
/** "停水期间请关好水龙头。", "有下列情形之一的，可以解除合同：" are sentences; a heading that ends like one is short */
const SENTENCE = new RegExp(`[。；;.]${CLOSE}$|[，,].*[：:]$`)
/** the end of a first clause, but not the colon of 9:00 or https:// */
const STOPS = /[。：！？!?]|(?<!\d):(?!\/)|:(?![\d/])/
/** Longest heading we accept. */
const MAX = 32

/** How much of a text is its heading: the first line, or a short first clause; 0 if it has none. */
function headingIn(text: string, m: Mark, inside: boolean): number {
  const line = text.split('\n', 1)[0]
  const words = line.slice(m.len)
  if (!words.trim()) return /^(?:第|en|名|01)/.test(m.kind) ? line.length : 0
  // what follows 第八条 is as often the clause itself as its name
  const isSentence = (s: string) => ems(s) > (m.kind === '第条' ? 6 : 12) && SENTENCE.test(s)
  if (ems(words) <= MAX && !INSIDE.test(words) && !isSentence(words) && !(/[：:]./.test(words) && ENDED.test(words))) return line.length
  if (!inside) return 0
  // "一、拥有身体。这是我认为……"; after 1、 only a few words with a lot behind them
  const listed = LISTED.test(m.kind)
  const stop = (listed ? /[。！？!?]/ : STOPS).exec(words)
  if (!stop || !stop.index || stop.index > (listed ? 12 : 20) || (listed && words.length - stop.index < 20) || isSentence(words.slice(0, stop.index + 1))) return 0
  return m.len + stop.index + 1
}

/** A line or a paragraph, and what it turns out to be. */
export interface Line {
  /** its words; none for a picture, a table, a heading that is one already */
  text: string
  /** an empty line in front of it */
  gap: boolean
  /** spaces in front of it */
  indent: number
  as?: 'title' | 'head' | 'item'
  mark?: Mark
  /** headings of one kind are of one level; the mark says it, if there is one */
  kind?: string
  /** the characters that make the heading */
  cut?: number
  /** lists in lists */
  depth?: number
}

/** The lines of each kind of mark, as long as their numbers count up. */
function runsOf(lines: Line[]): Line[][] {
  const runs: Line[][] = []
  const open = new Map<string, Line[]>()
  for (const l of lines) {
    if (!l.mark) continue
    // after 09 comes 10
    if (l.mark.n > 9 && /^1[. )]$/.test(l.mark.kind) && open.get('01')?.at(-1)!.mark!.n === l.mark.n - 1) l.mark.kind = '01'
    const { kind, n } = l.mark
    const run = open.get(kind)
    if (run && (!n || n === run[run.length - 1].mark!.n + 1)) {
      run.push(l)
      continue
    }
    const fresh = [l]
    runs.push(fresh)
    open.set(kind, fresh)
  }
  return runs
}

/**
 * Find the headings and list items among lines by the marks they carry.
 * `inside`: a heading may also be the beginning of a longer paragraph.
 */
export function findMarks(lines: Line[], inside: boolean) {
  lines.forEach((l, i) => {
    l.mark = (l.text && markOf(l.text)) || undefined
    // "4 小火20分钟" and "2 把面揉匀" count nothing under a line that begins with 3, or 1
    const before = lines[i - 1]?.mark
    if (!l.mark && before?.kind === '1 ' && l.text.startsWith(before.n + 1 + ' ')) l.mark = { kind: '1 ', n: before.n + 1, len: /^\d+\s+/.exec(l.text)![0].length }
  })
  const runs = runsOf(lines)
  if (!runs.some((r) => r.length > 1)) return
  const at = new Map(lines.map((l, i) => [l, i]))
  const known = new Map<string, 'head' | 'item'>()
  const set = (l: Line, as: 'head' | 'item') => {
    if (as === 'head' && !(l.cut = headingIn(l.text, l.mark!, inside))) return
    l.as = as
  }
  for (const run of runs) {
    if (run.length < 2) continue
    const { kind, n } = run[0].mark!
    const bullet = !n
    const listed = bullet || LISTED.test(kind)
    const cuts = run.map((l) => headingIn(l.text, l.mark!, inside))
    // those with something under them; a list under a number is a list in a list, but 1.1 is a part of 1.
    const above = run.filter((l, k) => {
      if (cuts[k] && cuts[k] < l.text.length) return true
      const between = k + 1 < run.length ? lines.slice(at.get(l)! + 1, at.get(run[k + 1])) : []
      return between.some((x) => !listed || !x.mark || x.mark.kind.startsWith('1.1'))
    }).length
    const fit = cuts.filter(Boolean).length
    const heads =
      above > 0 &&
      above * 2 >= run.length - 1 &&
      (listed ? fit === run.length && !run.some((l, k) => /[。；;，,.]$/.test(l.text.slice(0, cuts[k]))) : fit * 3 >= run.length * 2) &&
      // 一、带身份证； 二、带外套；: one sentence, in parts
      !run.some((l) => /[；;]$/.test(l.text)) &&
      (!bullet || SOLID.test(kind)) &&
      // 十一、去北京 十二、去上海: a holiday and a month
      (kind !== '一、' || n <= 10)
    if (!heads) {
      if (!listed || (kind === '1 ' && (n > 1 || run.length < 3)) || (kind === '□' && run.every((l) => l.mark!.done))) continue
    }
    const as = heads ? 'head' : 'item'
    if (!known.has(kind)) known.set(kind, as)
    for (const l of run) set(l, as)
  }
  // one alone is what the others of its kind are
  for (const run of runs) {
    const as = run.length < 2 && known.get(run[0].mark!.kind)
    if (as) set(run[0], as)
  }
}

/** Items under items: by their indent, or because another kind of mark begins inside the first. */
export function nest(lines: Line[]) {
  let open: { kind: string; indent: number }[] = []
  lines.forEach((l, i) => {
    if (l.as !== 'item') {
      if (l.as) open = []
      return
    }
    const { kind, n } = l.mark!
    while (open.length > 1 && l.indent < open[open.length - 1].indent - 1) open.pop()
    const back = open.findIndex((o) => o.kind === kind && l.indent < o.indent + 2)
    if (back >= 0) open.length = back + 1
    else {
      const top = open[open.length - 1]
      const before = lines[i - 1]
      const end = lines.findIndex((x, j) => j > i && x.as && x.as !== 'item')
      const returns = top && lines.slice(i, end < 0 ? undefined : end).some((x) => x.as === 'item' && x.mark!.kind === top.kind)
      const inner = top && before.as === 'item' ? l.indent > top.indent + 1 || returns || (!l.gap && !n) : returns && /\d|ring/.test(top?.kind ?? '')
      if (!inner) open = []
      open.push({ kind, indent: l.indent })
    }
    l.depth = Math.min(3, open.length - 1)
  })
}

const major = (kind: string) => kind[0] === '第' || kind === '一、'

/**
 * Which headings stand above the others: 第一章, then 一、, then what came
 * first. Next to headings that were typed, 一、 are sections, 1、 go under those.
 */
export function depthsOf(lines: Line[], typed: { level: number; kind?: string }[]): number[] {
  const heads = lines.flatMap((l, i) => (l.as === 'head' ? [{ kind: l.mark?.kind ?? l.kind ?? 'label', bare: lines[i - 1]?.as === 'head' }] : []))
  const kinds = heads.map((h) => h.kind)
  const weight = (k: string) => (k[0] === '第' ? 0 : major(k) ? 1 : 2)
  const top = [...new Set(kinds)].sort((a, b) => weight(a) - weight(b))[0]
  const [first, last] = [kinds.indexOf(top), kinds.lastIndexOf(top)]
  // an appendix after the last chapter is not a part of it; steps right under their heading are
  const under = (k: string) => kinds.some((x, i) => x === k && i > first && i < last) || (kinds.slice(last).filter((x) => x === k).length > 1 && (weight(top) < 2 || heads[last + 1].bare))
  const base = !typed.length || (kinds.some(major) && !typed.some((t) => t.kind && major(t.kind))) ? 0 : Math.min(...typed.map((t) => t.level)) - 1
  return kinds.map((k, i) => (k === top || i < first || !under(k) ? 2 : 3) + base)
}

// ── titles ─────────────────────────────────────────────────────

const GREETING = /^(?:(?:亲爱的|尊敬的|敬爱的|各位)[^，,。：:！!]{0,10}|[^，,。]{0,8}(?:大家|[你您们早]|早上|上午|中午|下午|晚上)好[呀啊]?(?:[，,]我[是叫].*)?|[^，,。\s]{0,2}[^，,。\s我他她它]们|(?:hi|hello|hey|dear|good (?:morning|afternoon|evening))\b[^.:?]{0,24})[！!~～]*$/i
/** "老板：早", "时间：周六": somebody speaks, or a fact with its label */
export const SAYS = /^([^\s：:，。！？]{1,12})\s*[：:](?!\/\/)\s*/
export const FACT = /^(?:时间|地点|日期|作者|来源|姓名|电话|地址|原文|转自|编辑|记者|[甲乙丙]方|参会人?员?|联系人|(?:收|发)件人|抄送|from|to|cc|re|subject|date)$/i
/** "小林 12:03", "Anna, [22.12.26 12:03]", "2026-12-22 12:03 小林", "[22/12/2026, 12:03:05] Tom: Yes!" */
export const STAMP = /^\D[^:：]*\s\d{1,2}:\d{2}(?::\d{2})?(?: ?[ap]m)?\]?$|^\[?\d{1,4}[-/.年]\d{1,2}[-/.月]\d{1,4}日?,? +\d{1,2}:\d{2}/i
/** marks that a title may begin with: 第三章 雨夜, Day 1, 3.5 元一斤 */
const NAMED = /^(?:第|en|1\.1|1 $)/

/** Does this line look like a title? */
export function titleLike(s: string): boolean {
  const m = markOf(s)
  return (
    ems(s) <= 40 &&
    !(m && !NAMED.test(m.kind)) &&
    !/[。，,；;：:、….]$|^[“"「『].*[”"」』]$|^(?:https?:|www\.|[#@—])/i.test(s) &&
    !GREETING.test(s) &&
    !STAMP.test(s) &&
    // the head of a table
    (s.match(/\S(?:\t|\u3000| {3,})(?=\S)/g) ?? []).length < 2
  )
}

/** Is this line the first of several like it: 第一章 with a 第二章 after it, or "老板：早" with an answer? */
export function oneOfMany(line: string, lines: string[]): boolean {
  const m = markOf(line)
  if (m && lines.some((l) => ((x) => x?.kind === m.kind && x.n === m.n + 1)(markOf(l)))) return true
  const who = SAYS.exec(line)?.[1]
  const others = who ? lines.map((l) => SAYS.exec(l)?.[1]) : []
  return !!who && (FACT.test(who) || (!!others[0] && !FACT.test(others[0])) || others.includes(who))
}

/** Is this line, with an empty one after it, the title of the rest? Few words need a reason: two short lines may be one quote. */
export function isTitle(line: string, rest: string): boolean {
  // a card break says nothing about it
  const lines = rest.split('\n').map((l) => l.trim()).filter((l) => l && l !== '+++')
  if (!lines.length || !titleLike(line) || oneOfMany(line, lines)) return false
  const asks = /[？！?!]$/.test(line)
  if (rest.replace(/\s/g, '').length >= (asks ? 80 : 40)) return true
  if (lines.some((l) => /^(?:#{1,6} |[-*+] |\d+[.)] |\||!\[|```)/.test(l)) || lines.filter(markOf).length > 1) return true
  if (asks) return false
  // verse: short lines, broken by hand
  if (lines.length > 2 && lines.every((l) => ems(l) <= 20) && /\S\n *\S/.test(rest)) return true
  // or one to a paragraph, under the name of the poet
  const verses = lines.slice(ems(lines[0]) <= 5 && !/\p{P}$/u.test(lines[0]) ? 1 : 0)
  if (lines.length > verses.length && verses.length > 1 && verses.every((l) => ems(l) <= 20 && /[，。！？；,.!?;][”"’」』）)]*$/.test(l))) return true
  // "外婆的坛子 / 开一次，酸一次，急什么。": only the rest is written as a sentence
  const said = lines.filter((l) => !/^[—–]/.test(l))
  return ems(line) >= 4 && said.length > 0 && said.every((l) => /[。！？.!?][”"’」』）)]*$/.test(l)) && !/^(?:[而但却也就才又再还]|所以|因为|不过|可是|然后|只是|直到)/.test(said[0])
}

const textOf = (runs: Run[]) => runs.map((r) => r.text).join('')

/** Cut runs in two after `at` characters, dropping `drop` in between. */
export function splitRuns(runs: Run[], at: number, drop: number): [Run[], Run[]] {
  const head: Run[] = []
  const tail: Run[] = []
  let pos = 0
  for (const r of runs) {
    const a = pos
    const b = pos + r.text.length
    pos = b
    if (b <= at) head.push(r)
    else if (a >= at + drop) tail.push(r)
    else {
      if (at > a) head.push({ ...r, text: r.text.slice(0, at - a) })
      const from = Math.max(0, at + drop - a)
      if (from < r.text.length) tail.push({ ...r, text: r.text.slice(from) })
    }
  }
  const trim = (rs: Run[], i: number, re: RegExp) => rs[i] && (rs[i] = { ...rs[i], text: rs[i].text.replace(re, '') })
  trim(tail, 0, /^\s+/)
  trim(head, head.length - 1, /\s+$/)
  return [head.filter((r) => r.text), tail.filter((r) => r.text)]
}

type Heading = Extract<Block, { type: 'heading' }>
const isHeading = (b: Block): b is Heading => b.type === 'heading' && !b.quote
const kindOf = (b: Heading) => markOf(textOf(b.runs))?.kind

/** The first # is the title, unless it is only the first of several numbered ones. */
function titleOf(blocks: Block[]): Heading | undefined {
  const heads = blocks.filter(isHeading)
  const ones = heads.filter((b) => b.level === 1)
  const first = ones[0]
  if (!first || first !== heads[0] || ones.length === 1) return first === heads[0] ? first : undefined
  const opens = blocks.slice(0, blocks.indexOf(first)).every((b) => b.type === 'image')
  const kind = kindOf(first)
  return opens && !(kind && ones.some((b) => b !== first && kindOf(b) === kind)) ? first : undefined
}

export function autoHeadings(blocks: Block[]): Block[] {
  const lines = blocks.map((b): Line => ({ text: b.type === 'paragraph' && !b.quote ? textOf(b.runs) : '', gap: true, indent: 0 }))
  findMarks(lines, true)
  nest(lines)
  const title = titleOf(blocks)
  const typed = blocks.filter((b): b is Heading => isHeading(b) && b !== title)
  if (!typed.length && !lines.some((l) => l.as)) return blocks
  const depths = depthsOf(lines, typed.map((b) => ({ level: b.level, kind: kindOf(b) })))
  const depth = new Map<Block, number>(typed.map((b) => [b, b.level]))

  const out: Block[] = []
  blocks.forEach((b, i) => {
    const l = lines[i]
    if (!l.as || b.type !== 'paragraph') return void out.push(b)
    const at = b.at ? { at: b.at } : {}
    if (l.as === 'item') {
      const { n, len, done } = l.mark!
      return void out.push({ type: 'listItem', ordered: n > 0, index: n || 1, depth: l.depth!, task: done ?? null, runs: splitRuns(b.runs, 0, len)[1], quote: 0, ...at })
    }
    const [head, tail] = splitRuns(b.runs, l.cut!, 0)
    const made: Heading = { type: 'heading', level: 2, runs: head.map((r) => ({ ...r, bold: false, italic: false })), quote: 0, ...at }
    depth.set(made, depths.shift()!)
    out.push(made)
    if (tail.length) {
      const { at: _, ...body } = b
      out.push({ ...body, runs: tail })
    }
  })

  // a page has a title, sections, and headings under those, whatever was typed:
  // answers from a chat begin at ###, exports use # throughout
  const top = Math.min(...depth.values())
  return out.map((b) => {
    const d = depth.get(b)
    const level = d === top ? 2 : 3
    return d === undefined || (b as Heading).level === level ? b : ({ ...b, level } as Heading)
  })
}
