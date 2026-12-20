import type { Measurer, Run } from './types'

// Line breaking for mixed Chinese / Latin text.
// - any two CJK characters may break apart, Latin words stay whole
// - kinsoku: closing punctuation never starts a line, opening never ends one
// - a thin gap is added between CJK and Latin letters (no space typed)
// - optional full justification

const NO_START = new Set(
  Array.from(
    '，。、；：！？）」』》】〕〉’”…—～·,.;:!?)]}%‰ぁぃぅぇぉっゃゅょァィゥェォッャュョー々〜・％',
  ),
)
const NO_END = new Set(Array.from('（「『《【〔〈‘“([{$￥'))
const OPENERS = new Set(Array.from('（「『《【〔〈‘“'))
// full-width closing punctuation keeps its ink in the left half: at the end of
// a line the blank right half may sit in the margin
const CLOSERS = new Set(Array.from('，。、；：！？）」』》】〕〉’”'))

// curly quotes sit outside the CJK blocks, so go by the character and its width
const fullMark = (a: Atom | undefined, set: Set<string>, size: number) => !!a && set.has(a.text) && a.w > size * 0.8

/** How much of an atom's width may hang past the line end. */
function hang(a: Atom | undefined, size: number) {
  return a && fullMark(a, CLOSERS, size) ? a.w * 0.5 : 0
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
}

function classify(g: string): Kind {
  if (g === '\n') return 'nl'
  if (SPACE_RE.test(g)) return 'space'
  if (CJK_RE.test(g)) return 'cjk'
  return 'word'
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
    if (fullMark(prev, CLOSERS, opt.size) && (fullMark(a, CLOSERS, opt.size) || fullMark(a, OPENERS, opt.size))) {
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
    if (cur.length && curW + w > lineMax && curW + w - hang(group[group.length - 1], opt.size) <= lineMax + 0.01) {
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
  const width = fullWidth - (last ? 0 : hang(atoms[atoms.length - 1], opt.size))
  let extra = 0
  if (opt.justify && !last && atoms.length > 1) {
    const slack = max - width
    const gaps = atoms.length - 1
    const per = slack / gaps
    // past this the letters look scattered: leave the line ragged instead
    if (slack > 0 && per < opt.size * (opt.stretch ?? 0.12)) extra = per
  }
  const placed: PlacedAtom[] = []
  let x = indent
  // an opening bracket or quote at the start of a line keeps only its ink:
  // its blank half would make the line look indented
  const head = atoms[0]
  if (head && OPENERS.has(head.text) && head.w > opt.size * 0.8) {
    const cut = head.w * 0.5
    x -= cut
    if (extra === 0 && opt.justify && !last && atoms.length > 1 && max - width + cut > 0) {
      const per = (max - width + cut) / (atoms.length - 1)
      if (per < opt.size * (opt.stretch ?? 0.12)) extra = per
    }
  }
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

const BREAK_AFTER = new Set(Array.from('，。、；：！？）」』》】—｜|:;!?,·'))
const BREAK_BEFORE = new Set(Array.from('（「『《【“'))
/** particles that end a phrase: a soft place to break a short title */
const BREAK_SOFT = new Set(Array.from('的之与和及'))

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

const evenness = (ls: Line[]) => {
  const ws = ls.map((l) => l.width)
  return Math.min(...ws) / Math.max(...ws)
}

/**
 * Wrap a title so its lines come out about equally long, instead of leaving
 * one lonely character on the last line. Where a break after punctuation
 * ("……：" / "｜") gives the same number of fairly even lines, prefer it, so
 * words like “收缩” are not cut in half.
 */
export function breakBalanced(runs: Run[], opt: BreakOptions): Line[] {
  const lines = breakRaw(runs, opt, opt.maxWidth)
  if (lines.length < 2 || lines.some((l, i) => l.last && i < lines.length - 1)) return lines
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

  const text = runs.map((r) => r.text).join('')
  const chars = Array.from(text)
  let off = 0
  let pick: { lines: Line[]; score: number } | null = null
  for (let i = 0; i < chars.length - 1; i++) {
    off += chars[i].length
    const after = BREAK_AFTER.has(chars[i]) || chars[i] === ' '
    const before = BREAK_BEFORE.has(chars[i + 1]) && !BREAK_AFTER.has(chars[i]) && chars[i] !== ' '
    const soft = !after && !before && BREAK_SOFT.has(chars[i]) && i >= 2
    if (!after && !before && !soft) continue
    if (i < 1 || chars.length - i < 3) continue
    const [head, tail] = splitRuns(runs, off)
    const first = breakRaw(head, opt, opt.maxWidth)
    if (first.length !== 1) continue
    // the rest may wrap again: balance it on its own
    const ls = [{ ...first[0], last: false }, ...breakBalanced(tail, opt)]
    if (ls.length > lines.length) continue
    const e = evenness(ls)
    if (e < 0.4) continue
    // after "：" or "，" reads better than before an opening quote
    const score = e + (after ? 0.3 : soft ? 0.15 : 0)
    if (!pick || ls.length < pick.lines.length || (ls.length === pick.lines.length && score > pick.score)) pick = { lines: ls, score }
  }
  return pick?.lines ?? best
}
