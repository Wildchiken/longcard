import type { Measurer, Run } from './types'

// Line breaking for mixed Chinese / Latin text.
// - any two CJK characters may break apart, Latin words stay whole
// - kinsoku: closing punctuation never starts a line, opening never ends one
// - a thin gap is added between CJK and Latin letters (no space typed)
// - optional full justification

const NO_START = new Set(
  Array.from(
    '，。、；：！？）」』》】〕〉’”…—～·,.;:!?)]}%‰ぁぃぅぇぉっゃゅょァィゥェォッャュョー々〜・％｜|',
  ),
)
const NO_END = new Set(Array.from('（「『《【〔〈‘“([{$￥'))
const OPENERS = new Set(Array.from('（「『《【〔〈‘“'))
// full-width closing punctuation keeps its ink in the left half: at the end of
// a line the blank right half may sit in the margin
const CLOSERS = new Set(Array.from('，。、；：！？）」』》】〕〉’”'))

// in a column ！？：； fill their cell; only these leave half of it blank
const CLOSERS_V = new Set(Array.from('，。、）」』》】〕〉'))
const closers = (opt: BreakOptions) => (opt.vertical ? CLOSERS_V : CLOSERS)

// curly quotes sit outside the CJK blocks, so go by the character and its width
const fullMark = (a: Atom | undefined, set: Set<string>, size: number) => !!a && set.has(a.text) && a.w > size * 0.8

/** How much of an atom's width may hang past the line end. */
function hang(a: Atom | undefined, opt: BreakOptions) {
  return a && fullMark(a, closers(opt), opt.size) ? a.w * 0.5 : 0
}

const CJK_RE =
  /[\u2E80-\u2FFF\u3000-\u303F\u3040-\u30FF\u3100-\u312F\u31A0-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF\u{20000}-\u{2FA1F}]/u
const CJK_PUNCT_RE = /[\u3000-\u303F\uFF00-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65\uFE30-\uFE4F]/
const ALNUM_RE = /[\p{L}\p{N}]/u
const SPACE_RE = /^[ \t\u00a0]+$/

const segmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null

function graphemes(s: string): string[] {
  if (segmenter) return Array.from(segmenter.segment(s), (x) => x.segment)
  return Array.from(s)
}

type Kind = 'cjk' | 'word' | 'space' | 'nl'

interface Atom {
  text: string
  kind: Kind
  run: number
  w: number
  glue: boolean // may not break before this atom
  gap: number // extra space before this atom (CJK/Latin spacing)
  squeezed?: boolean // drawn narrower than its glyph: the next atom must be placed on its own
}

export interface PlacedAtom {
  text: string
  x: number
  w: number
  run: number
}

export interface Line {
  atoms: PlacedAtom[]
  width: number
  /** line ended because of an explicit line break or end of paragraph */
  last: boolean
}

export interface BreakOptions {
  maxWidth: number
  /** left indent of line n (drop caps, first-line indent) */
  indent?: (line: number) => number
  justify?: boolean
  /** most extra space per gap a justified line may take, in ems (default 0.12) */
  stretch?: number
  /** font size of the base text, used for CJK/Latin spacing */
  size: number
  fontOf: (run: Run) => string
  measure: Measurer
  /** set in columns: widths are heights */
  vertical?: boolean
}

function classify(g: string): Kind {
  if (g === '\n') return 'nl'
  if (SPACE_RE.test(g)) return 'space'
  if (CJK_RE.test(g)) return 'cjk'
  return 'word'
}

/** The pieces a stretch of text is measured in: CJK characters, spaces, whole words. */
export function tokens(text: string): string[] {
  const out: string[] = []
  let word = ''
  for (const g of graphemes(text)) {
    if (classify(g) === 'word') {
      word += g
      continue
    }
    if (word) out.push(word)
    word = ''
    out.push(g)
  }
  if (word) out.push(word)
  return out
}

function atomize(runs: Run[], opt: BreakOptions): Atom[] {
  const atoms: Atom[] = []
  runs.forEach((run, ri) => {
    const font = opt.fontOf(run)
    let word = ''
    const flushWord = () => {
      if (!word) return
      atoms.push({ text: word, kind: 'word', run: ri, w: opt.measure.width(word, font), glue: false, gap: 0 })
      word = ''
    }
    for (const g of graphemes(run.text)) {
      const k = classify(g)
      // punctuation like "," or ")" stuck to a Latin word stays inside it
      if (k === 'word') {
        word += g
        continue
      }
      flushWord()
      atoms.push({ text: g, kind: k, run: ri, w: k === 'nl' ? 0 : opt.measure.width(g, font), glue: false, gap: 0 })
    }
    flushWord()
  })

  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i]
    const prev = atoms[i - 1]
    if (!prev || prev.kind === 'nl' || a.kind === 'nl') continue
    const firstChar = Array.from(a.text)[0]
    const prevLast = Array.from(prev.text).pop()!
    // a run boundary inside a Latin word ("**Long**card") must not break
    if (a.kind === 'word' && prev.kind === 'word') a.glue = true
    if (NO_START.has(firstChar) && a.kind !== 'space') a.glue = true
    if (NO_END.has(prevLast) && prev.kind !== 'space') a.glue = true
    // CJK ideograph next to a Latin letter or digit: add a little air
    const cjkLatin =
      (prev.kind === 'cjk' && !CJK_PUNCT_RE.test(prevLast) && a.kind === 'word' && ALNUM_RE.test(firstChar)) ||
      (a.kind === 'cjk' && !CJK_PUNCT_RE.test(firstChar) && prev.kind === 'word' && ALNUM_RE.test(prevLast))
    if (cjkLatin) a.gap = opt.size * 0.22
    // two marks side by side ("。”", "，“"): the first gives up its blank half
    if (fullMark(prev, closers(opt), opt.size) && (fullMark(a, closers(opt), opt.size) || fullMark(a, OPENERS, opt.size))) {
      prev.w *= 0.5
      prev.squeezed = true
    }
  }
  return atoms
}

/** Split a word that is wider than the line into pieces that fit. */
function splitLong(a: Atom, max: number, opt: BreakOptions, runs: Run[]): Atom[] {
  const font = opt.fontOf(runs[a.run])
  const out: Atom[] = []
  let cur = ''
  for (const g of graphemes(a.text)) {
    const next = cur + g
    if (cur && opt.measure.width(next, font) > max) {
      out.push({ ...a, text: cur, w: opt.measure.width(cur, font), glue: false, gap: 0 })
      cur = g
    } else cur = next
  }
  if (cur) out.push({ ...a, text: cur, w: opt.measure.width(cur, font), glue: false, gap: 0 })
  if (out.length) out[0] = { ...out[0], glue: a.glue, gap: a.gap }
  return out
}

const lineChars = (l: Line) => l.atoms.reduce((n, a) => n + graphemes(a.text).filter((g) => !NO_START.has(g) && !SPACE_RE.test(g)).length, 0)

/**
 * Break a paragraph into lines. A last line holding a single character looks
 * like a mistake, so the paragraph is re-wrapped a little narrower to pull a
 * second character down, when that keeps the same number of lines.
 */
export function breakLines(runs: Run[], opt: BreakOptions): Line[] {
  const lines = breakRaw(runs, opt, opt.maxWidth)
  const n = lines.length
  if (n < 2 || lines.slice(0, -1).some((l) => l.last) || lineChars(lines[n - 1]) > 1) return lines
  // narrow only the lines just before the end, so the rest of the paragraph keeps its breaks
  for (const back of [2, 3, n]) {
    for (const k of [1.05, 2.1]) {
      const from = Math.max(0, n - back)
      // a little more stretch is a fair price for not leaving one character alone
      const again = breakRaw(runs, { ...opt, stretch: 0.15 }, (i) => (i >= from ? opt.maxWidth - opt.size * k : opt.maxWidth))
      // only if every other line still fills the measure (no visible gap)
      const full = !opt.justify || again.slice(0, -1).every((l, i) => l.width >= opt.maxWidth - (opt.indent?.(i) ?? 0) - 0.5)
      if (again.length === n && lineChars(again[n - 1]) > 1 && full) return again
    }
    if (back >= n) break
  }
  return lines
}

function breakRaw(runs: Run[], opt: BreakOptions, fit: number | ((line: number) => number)): Line[] {
  const fitWidth = (line: number) => (typeof fit === 'number' ? fit : fit(line))
  const atoms = atomize(runs, opt)
  const lines: Line[] = []
  let cur: Atom[] = []
  let curW = 0
  const indentOf = (n: number) => opt.indent?.(n) ?? 0
  // lines are filled to fitWidth but justified to the full width
  let lineMax = fitWidth(0) - indentOf(0)

  const finish = (last: boolean) => {
    while (cur.length && cur[cur.length - 1].kind === 'space') {
      curW -= cur[cur.length - 1].w + cur[cur.length - 1].gap
      cur.pop()
    }
    lines.push(place(cur, curW, last, opt.maxWidth - indentOf(lines.length), indentOf(lines.length), opt))
    cur = []
    curW = 0
    lineMax = fitWidth(lines.length) - indentOf(lines.length)
  }

  let i = 0
  while (i < atoms.length) {
    const a = atoms[i]
    if (a.kind === 'nl') {
      finish(true)
      i++
      continue
    }
    // gather an unbreakable group
    let j = i + 1
    while (j < atoms.length && atoms[j].glue && atoms[j].kind !== 'nl') j++
    const group = atoms.slice(i, j)
    const groupW = (g: Atom[], atStart: boolean) =>
      g.reduce((s, x, k) => s + x.w + (k === 0 && atStart ? 0 : x.gap), 0)

    if (cur.length === 0 && group[0].kind === 'space') {
      i = j
      continue
    }
    let w = groupW(group, cur.length === 0)
    // "了。" may still fit when the full stop's blank half hangs in the margin
    if (cur.length && curW + w > lineMax && curW + w - hang(group[group.length - 1], opt) <= lineMax + 0.01) {
      for (const g of group) {
        curW += g.w + g.gap
        cur.push(g)
      }
      i = j
      // the line is full; an explicit break or the paragraph end will close it otherwise
      if (j < atoms.length && atoms[j].kind !== 'nl') finish(false)
      continue
    }
    if (cur.length && curW + w > lineMax) {
      finish(false)
      if (group[0].kind === 'space') {
        i = j
        continue
      }
      w = groupW(group, true)
    }
    if (cur.length === 0 && w > lineMax) {
      const splittable = group.length > 1 || (group[0].kind === 'word' && graphemes(group[0].text).length > 1)
      if (splittable) {
        // too wide even alone: drop the glue and break inside long words
        const pieces: Atom[] = []
        for (const g of group) {
          if (g.kind === 'word' && g.w > lineMax) pieces.push(...splitLong(g, lineMax, opt, runs))
          else pieces.push({ ...g })
        }
        pieces.forEach((p) => (p.glue = false))
        atoms.splice(i, j - i, ...pieces)
        continue
      }
    }
    for (let k = 0; k < group.length; k++) {
      const g = group[k]
      curW += g.w + (cur.length === 0 ? 0 : g.gap)
      cur.push(g)
    }
    i = j
  }
  if (cur.length || lines.length === 0) finish(true)
  return lines
}

function place(atoms: Atom[], fullWidth: number, last: boolean, max: number, indent: number, opt: BreakOptions): Line {
  // measure to the ink: a closing mark's blank half does not count
  const width = fullWidth - (last ? 0 : hang(atoms[atoms.length - 1], opt))
  // an opening bracket or quote at the start of a line keeps only its ink:
  // its blank half would make the line look indented
  const head = atoms[0]
  const cut = head && OPENERS.has(head.text) && head.w > opt.size * 0.8 ? head.w * 0.5 : 0
  let extra = 0
  if (opt.justify && !last && atoms.length > 1) {
    const slack = max - width + cut
    const gaps = atoms.length - 1
    const per = slack / gaps
    // past this the letters look scattered: leave the line ragged instead
    if (slack > 0 && per < opt.size * (opt.stretch ?? 0.12)) extra = per
  }
  const placed: PlacedAtom[] = []
  let x = indent - cut
  atoms.forEach((a, k) => {
    if (k > 0) x += a.gap + extra
    const prev = placed[placed.length - 1]
    if (extra === 0 && prev && prev.run === a.run && a.gap === 0 && !atoms[k - 1].squeezed) {
      prev.text += a.text
      prev.w += a.w
    } else placed.push({ text: a.text, x, w: a.w, run: a.run })
    x += a.w
  })
  return { atoms: placed, width: x - indent - (fullWidth - width), last }
}

const PAUSE = new Set(Array.from('，。、；：！？）」』》】—｜|:;!?,·'))
const PHRASE_START = new Set(Array.from('（「『《【“'))
/** particles lean on the word before them: fine at a line end, wrong at a line start */
const PARTICLE = new Set(Array.from('的地得了着过吗呢吧啊们之上下里中内外完掉住到'))
/** characters that are words by themselves, so a line may well start or end with one */
const FUNCTION = new Set(Array.from('的地得了着过吗呢吧啊们之和与或跟同在从到向往对把被让给是有没不也都就才又再很最更太只还要会能可想去来做看说我你他她它这那哪每各某几两一二三四五六七八九十第老新小大'))
/** "一顿", "这本": a number stays with what it counts by */
const NUMERAL = '一二两三四五六七八九十百千几半每这那哪'
const OF_THINGS = '个只条张本件顿位种些片家座部篇句段封杯碗口块双把份间辆台支朵棵首套盒瓶桌'
const COUNTER = OF_THINGS + '次天年月日场点分秒号楼层米斤元步遍回节课页版代届类倍岁周季站招趟阵样'
/** "一个", "三本": what is counted follows */
const COUNTED = new RegExp(`^[${NUMERAL}]+[${OF_THINGS}]$`)
/** little words that lean on the word after them */
const LEANS_ON_NEXT = /^(a|an|the|of|to|in|on|at|for|and|or|with|my|your|is)$/i

const words =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh', { granularity: 'word' }) : null

const HAN_ONLY = /^[\u4e00-\u9fff]+$/

/** Split runs into two parts at character offset `at`. */
function splitRuns(runs: Run[], at: number): [Run[], Run[]] {
  const head: Run[] = []
  const tail: Run[] = []
  let pos = 0
  for (const r of runs) {
    const len = r.text.length
    if (pos + len <= at) head.push(r)
    else if (pos >= at) tail.push(r)
    else {
      head.push({ ...r, text: r.text.slice(0, at - pos) })
      tail.push({ ...r, text: r.text.slice(at - pos) })
    }
    pos += len
  }
  const trim = (rs: Run[], end: boolean) => {
    const r = end ? rs[rs.length - 1] : rs[0]
    if (r) {
      const t = end ? r.text.replace(/ +$/, '') : r.text.replace(/^ +/, '')
      rs[end ? rs.length - 1 : 0] = { ...r, text: t }
    }
  }
  trim(head, true)
  trim(tail, false)
  return [head, tail]
}

/** from here on a break is a mistake (a split word, "8 / 件事"), not a matter of taste */
const BAD = 0.8

/** Every place a title may break, with how much it hurts to break there. */
function titleBreaks(runs: Run[], opt: BreakOptions): { at: number; cost: number }[] {
  const text = runs.map((r) => r.text).join('')
  const wordStart = new Set<number>()
  // a particle on its own ("的"), not the first half of a word ("的确", "下午")
  const particle = new Set<number>()
  // where the characters on both sides belong together all the same
  const leans = new Map<number, number>()
  if (words) {
    const segs = [...words.segment(text)]
    const han = (i: number) => (HAN_ONLY.test(segs[i]?.segment ?? '') ? segs[i].segment : '')
    segs.forEach((w, i) => {
      wordStart.add(w.index)
      if (PARTICLE.has(w.segment)) particle.add(w.index)
      const prev = han(i - 1)
      if (!prev || !han(i)) return
      if (NUMERAL.includes(prev.at(-1)!) && COUNTER.includes(w.segment[0])) leans.set(w.index, BAD)
      else if (COUNTED.test(prev)) leans.set(w.index, 0.5)
    })
    // A run of single characters is made of words the dictionary lacks. They go
    // in pairs ("腌|菜|坛|子"); an odd one ends the word before it ("咖啡|机|选|购")
    // or, after a little word, starts the next ("的|菜|市场").
    const lone = (i: number) => han(i).length === 1 && !FUNCTION.has(han(i)) && !leans.has(segs[i].index)
    for (let i = 0; i < segs.length; i++) {
      if (!lone(i)) continue
      let end = i
      while (lone(end)) end++
      let from = i
      if ((end - i) % 2 && han(i - 1).length > 1 && !/^[了着过得]/.test(han(end))) leans.set(segs[from++].index, 0.5)
      for (let k = from + 1; k < end; k++) if ((k - from) % 2 || k === end - 1) leans.set(segs[k].index, 0.5)
      if (end - from === 1 && han(end) && !FUNCTION.has(han(end)[0])) leans.set(segs[end].index, 0.5)
      i = end
    }
  }
  const atoms = atomize(runs, opt)
  const out: { at: number; cost: number }[] = []
  let at = 0
  let inTitle = false
  const mixed = CJK_RE.test(text)
  for (let i = 0; i < atoms.length - 1; i++) {
    at += atoms[i].text.length
    if (atoms[i].text === '《') inTitle = true
    if (atoms[i].text === '》') inTitle = false
    const next = atoms[i + 1]
    if (next.glue || next.kind === 'space') continue
    const spaced = atoms[i].kind === 'space'
    const prev = spaced ? atoms[i - 1] : atoms[i]
    if (!prev) continue
    const end = Array.from(prev.text).pop()!
    const start = Array.from(next.text)[0]
    const latin = prev.kind === 'word' && next.kind === 'word'
    let cost = 0.16
    if (inTitle) cost = BAD
    // the dot in a name ("卡尔·马克思"), not one between two parts
    else if (end === '·' && !spaced) cost = 0.5
    else if (PAUSE.has(end)) cost = -0.25
    else if (PHRASE_START.has(start)) cost = 0
    // inside a Chinese title, Latin words in a row are usually one name
    else if (latin) cost = mixed ? 0.4 : LEANS_ON_NEXT.test(prev.text) ? 0.2 : 0.05
    // "8 件事": a number stays with what it counts
    else if (/\d$/.test(prev.text) && next.kind === 'cjk') cost = BAD
    else if (particle.has(at)) cost = BAD
    // a space typed between Chinese words is a pause
    else if (spaced && prev.kind === 'cjk' && next.kind === 'cjk') cost = -0.2
    else if (words && !wordStart.has(at)) cost = 1
    // 好好, 慢慢: a doubled character is one word
    else if (end === start && next.kind === 'cjk') cost = BAD
    else if (leans.has(at)) cost = leans.get(at)!
    else if (PARTICLE.has(end)) cost = 0.04
    out.push({ at, cost })
  }
  return out
}

/** Past this a "title" is really a paragraph: even lines are enough. */
const TITLE_LINES = 6

/**
 * Wrap a title. Among all ways to set it in the fewest lines (or one more, if a
 * word would be split), take the one that keeps words whole, breaks at pauses, and has lines about equally long.
 */
export function breakBalanced(runs: Run[], opt: BreakOptions): Line[] {
  const lines = breakRaw(runs, opt, opt.maxWidth)
  const n = lines.length
  if (n < 2 || lines.some((l, i) => l.last && i < n - 1)) return lines
  if (n > TITLE_LINES) return breakEven(runs, opt, lines)
  const ways = titleWays(runs, opt, n + 1)
  const way = ways[n - 1]
  if (way && !way.bad) return way.lines
  // one more line is a fair price for not splitting a word
  const longer = ways[n]
  if (longer && !longer.bad) return longer.lines
  return way?.lines ?? breakEven(runs, opt, lines)
}

/** A bar or a dash between two parts of a title: at the end of a line the line end does its work. */
const SEPARATOR = /(?:\s*[｜|]|\s+[·•–-]|[—–]{1,2})\s*$/

/** A title in so many lines; `cost`: how much its breaks hurt, `bad`: one of them is a mistake. */
export type InLines = { lines: Line[]; bad: boolean; cost: number } | null

export const titleInLines = (runs: Run[], opt: BreakOptions, n: number): InLines => titleWays(runs, opt, n)[n - 1]

/** The best way to set a title in one line, in two, … up to `most`. */
export function titleWays(runs: Run[], opt: BreakOptions, most: number): InLines[] {
  const total = runs.reduce((s, r) => s + r.text.length, 0)
  const stops = [{ at: 0, cost: 0 }, ...titleBreaks(runs, opt), { at: total, cost: 0 }]
  const end = stops.length - 1
  const whole = breakRaw(runs, opt, Infinity)[0].width
  // every piece between two stops as a line. Measuring is the slow part, and it
  // is the same for any number of lines
  const pieces: (Line | undefined)[][] = stops.map(() => [])
  for (let i = 0; i < end; i++) {
    const rest = splitRuns(runs, stops[i].at)[1]
    // a piece counts its runs from its own start: give each atom back its run in the title
    let gone = 0
    for (let pos = 0; gone < runs.length && (pos += runs[gone].text.length) <= stops[i].at; ) gone++
    for (let j = i + 1; j <= end; j++) {
      const [piece] = splitRuns(rest, stops[j].at - stops[i].at)
      const tail = piece[piece.length - 1]
      if (j < end && tail) piece[piece.length - 1] = { ...tail, text: tail.text.replace(SEPARATOR, '') }
      const set = breakRaw(piece, opt, opt.maxWidth)
      if (set.length !== 1) break
      pieces[i][j] = { ...set[0], atoms: set[0].atoms.map((a) => ({ ...a, run: a.run + gone })) }
    }
  }
  return Array.from({ length: most }, (_, m) => {
    const n = m + 1
    const target = whole / n
    // best[k][i]: the cheapest way to set the text up to stop i in k lines
    const best = Array.from({ length: n + 1 }, () => stops.map(() => ({ cost: Infinity, from: -1 })))
    best[0][0].cost = 0
    for (let i = 0; i < end; i++)
      for (let j = i + 1; pieces[i][j]; j++) {
        const off = (pieces[i][j]!.width - target) / target
        const cost = off * off + stops[j].cost
        for (let k = 0; k < n; k++) {
          const c = best[k][i].cost + cost
          if (c < best[k + 1][j].cost - 1e-9) best[k + 1][j] = { cost: c, from: i }
        }
      }
    if (best[n][end].cost === Infinity) return null
    const lines: Line[] = []
    let bad = false
    let cost = 0
    for (let k = n, i = end; k > 0; k--) {
      const { from } = best[k][i]
      bad ||= stops[i].cost >= BAD
      cost += Math.max(0, stops[i].cost)
      lines.unshift({ ...pieces[from][i]!, last: k === n })
      i = from
    }
    return { lines, bad, cost }
  })
}

/** The narrowest measure that still gives the same number of lines. */
function breakEven(runs: Run[], opt: BreakOptions, lines: Line[]): Line[] {
  let lo = opt.maxWidth / lines.length
  let hi = opt.maxWidth
  let best = lines
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2
    const tryLines = breakRaw(runs, opt, mid)
    if (tryLines.length <= lines.length) {
      best = tryLines
      hi = mid
    } else lo = mid
  }
  return best
}

/** Lines of code: what they are indented by stays, and a line that goes on is set in a little further. */
export function codeLines(text: string, opt: BreakOptions): { line: Line; runs: Run[] }[] {
  const font = opt.fontOf({ text: '0' })
  const em = opt.measure.width('0', font)
  const rows = text.split('\n').map((raw) => {
    const lead = /^[ \t\u3000]*/.exec(raw)![0]
    return { words: raw.slice(lead.length) || ' ', deep: Array.from(lead).reduce((a, c) => a + (c === '\t' ? 4 : c === ' ' ? 1 : 2), 0) }
  })
  // four spaces a level is a lot on a phone: two, if the lines are too long
  const wide = rows.some((r) => r.deep * em + opt.measure.width(r.words, font) > opt.maxWidth)
  const step = wide && rows.every((r) => r.deep % 4 === 0) ? em / 2 : em
  return rows.flatMap(({ words, deep }) => {
    const runs: Run[] = [{ text: words }]
    // however deep, half of the measure is for the words
    const at = Math.min(deep * step, opt.maxWidth / 2)
    return breakLines(runs, { ...opt, indent: (k) => at + (k ? em * 2 : 0) }).map((line) => ({ line, runs }))
  })
}
