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

export function breakLines(runs: Run[], opt: BreakOptions): Line[] {
  const atoms = atomize(runs, opt)
  const lines: Line[] = []
  let cur: Atom[] = []
  let curW = 0
  const indentOf = (n: number) => opt.indent?.(n) ?? 0
  let lineMax = opt.maxWidth - indentOf(0)

  const finish = (last: boolean) => {
    while (cur.length && cur[cur.length - 1].kind === 'space') {
      curW -= cur[cur.length - 1].w + cur[cur.length - 1].gap
      cur.pop()
    }
    lines.push(place(cur, curW, last, lineMax, indentOf(lines.length), opt))
    cur = []
    curW = 0
    lineMax = opt.maxWidth - indentOf(lines.length)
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

function place(atoms: Atom[], width: number, last: boolean, max: number, indent: number, opt: BreakOptions): Line {
  let extra = 0
  if (opt.justify && !last && atoms.length > 1) {
    const slack = max - width
    const gaps = atoms.length - 1
    const per = slack / gaps
    // don't stretch lines that would look broken
    if (slack > 0 && per < opt.size * 0.5) extra = per
  }
  const placed: PlacedAtom[] = []
  let x = indent
  atoms.forEach((a, k) => {
    if (k > 0) x += a.gap + extra
    const prev = placed[placed.length - 1]
    if (extra === 0 && prev && prev.run === a.run && a.gap === 0) {
      prev.text += a.text
      prev.w += a.w
    } else placed.push({ text: a.text, x, w: a.w, run: a.run })
    x += a.w
  })
  return { atoms: placed, width: x - indent, last }
}

/**
 * Wrap a title so its lines come out about equally long, instead of leaving
 * one lonely character on the last line.
 */
export function breakBalanced(runs: Run[], opt: BreakOptions): Line[] {
  const lines = breakLines(runs, opt)
  if (lines.length < 2 || lines.some((l, i) => l.last && i < lines.length - 1)) return lines
  let lo = opt.maxWidth / lines.length
  let hi = opt.maxWidth
  let best = lines
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2
    const tryLines = breakLines(runs, { ...opt, maxWidth: mid })
    if (tryLines.length <= lines.length) {
      best = tryLines
      hi = mid
    } else lo = mid
  }
  return best
}
