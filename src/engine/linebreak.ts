import type { Measurer, Run } from './types'

// Line breaking for mixed Chinese / Latin text.
// - any two CJK characters may break apart, Latin words stay whole
// - kinsoku: closing punctuation never starts a line, opening never ends one
// - a thin gap is added between CJK and Latin letters (no space typed)
// - optional full justification, in which marks and gaps may also give a little
// - the lines of a paragraph are chosen together, not one after the other
// - titles break between phrases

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
const hang = (a: Atom | undefined, opt: BreakOptions) => (a && fullMark(a, closers(opt), opt.size) ? a.w * 0.5 : 0)
/** An opening bracket or quote at the start of a line keeps only its ink: its blank half would make the line look indented. */
const cut = (a: Atom | undefined, opt: BreakOptions) => (a && fullMark(a, OPENERS, opt.size) ? a.w * 0.5 : 0)

const CJK_RE =
  /[\u2E80-\u2FFF\u3000-\u303F\u3040-\u30FF\u3100-\u312F\u31A0-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF\u{20000}-\u{2FA1F}]/u
const CJK_PUNCT_RE = /[\u3000-\u303F\uFF00-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65\uFE30-\uFE4F“”‘’—…]/
const ALNUM_RE = /[\p{L}\p{N}]/u
const SPACE_RE = /^[ \t\u00a0]+$/
/** a picture, a flag, a keycap: a cell of its own, like a Chinese character */
export const EMOJI = /^(?![©®™])(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\d#*]\ufe0f?\u20e3)/u

const segmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null

/** Text in which every code unit is a character of its own; finding that out is much faster than asking the segmenter. */
const SIMPLE = /^[\t\n\u0020-\u02ff\u2010-\u2027\u3000-\u3029\u3030-\u3098\u309b-\u9fff\uff00-\uffef]*$/

function graphemes(s: string): string[] {
  if (SIMPLE.test(s)) return s.split('')
  if (segmenter) return Array.from(segmenter.segment(s), (x) => x.segment)
  return Array.from(s)
}

type Kind = 'cjk' | 'word' | 'space' | 'nl'

interface Atom {
  text: string
  kind: Kind
  run: number
  font: string
  w: number
  glue: boolean // may not break before this atom
  gap: number // extra space before this atom (CJK/Latin spacing)
  give: number // how much of the space before it can go when a line is a little too long
  tight?: boolean // goes on with the word before it: no space comes between when a line is spread
  hard?: boolean // a break before this atom cuts a word, or parts what belongs together
  shift?: number // drawn this many ems from its place, for the ink to be there
  squeezed?: boolean // not as wide as its glyph: the next atom must be placed on its own
}

export interface PlacedAtom {
  text: string
  x: number
  w: number
  run: number
  /** draw it this many ems to the right of x */
  shift?: number
}

export interface Line {
  atoms: PlacedAtom[]
  width: number
  /** line ended because of an explicit line break or end of paragraph */
  last: boolean
  /** a line of a title that ends where the text pauses; the mark itself may be left out */
  paused?: boolean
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
  /** set in columns: widths are heights */
  vertical?: boolean
  /** lines of code: only spaces and addresses break, and quotes stay as they are */
  code?: boolean
}

// ── from text to atoms ──

/** Marks that Chinese and English share: English between two Latin neighbours, Chinese anywhere else. */
const SHARED = /[“”‘’—…]/
/**
 * Most of our fonts give a quote a whole square, a hole in the middle of "don’t".
 * The ink is in this part of it, in ems: where it begins, how wide it is.
 * (Safari does not tell the ink of a glyph, or else we could ask for it.)
 */
const QUOTES: Record<string, [number, number]> = { '“': [0.5, 0.5], '”': [0, 0.5], '‘': [0.72, 0.28], '’': [0, 0.28] }
const QUOTE = /[“”‘’]/

function isChinese(text: string, at: number) {
  const latin = (step: number) => {
    let i = at + step
    while (text[i] === ' ' || SHARED.test(text[i] ?? '')) i += step
    return /[^\n]/.test(text[i] ?? '') && !CJK_RE.test(text[i])
  }
  return !(latin(-1) && latin(1))
}

/** "state-of-the-art" may break after a hyphen, "GPT-4", "2020—2026" and "e-mail" may not */
const AT_HYPHEN = /(?<=\p{L}{2}[-–—])(?=\p{L}{3})/u
/** an address breaks after its marks, with more than a letter or two for the next line */
const IN_ADDRESS = /(?<=[/?&=_@-]|\D\.)(?=[^/?&=_.@-]{3})/
const WEB = /^(?:https?:\/\/|www\.)/i
/** … and so do a mail address, the path of a file, a very_long_name */
const LIKE_IT = /^[^@]+@[^@]+\.|^(?=.*[a-z])(?=.{12})(?:.*[/_?&=]){2}/i

/** What a long word may be broken into. In code only a web address is. */
function partsOf(word: string, code?: boolean): string[] {
  if (WEB.test(word) || (!code && LIKE_IT.test(word))) return word.split(IN_ADDRESS)
  return code ? [word] : word.split(AT_HYPHEN)
}

interface Piece {
  text: string
  kind: Kind
  /** goes on with the word before it */
  tight?: boolean
}

/** What a stretch of text is measured in: CJK characters, spaces, words. `all` is the text it stands in, from `at` on. */
function pieces(text: string, all = text, at = 0, code?: boolean): Piece[] {
  const out: Piece[] = []
  const shared = SHARED.test(text) && CJK_RE.test(all)
  let word = ''
  const flush = () => {
    if (word) partsOf(word, code).forEach((t, i) => out.push({ text: t, kind: 'word', tight: i > 0 }))
    word = ''
  }
  for (const g of graphemes(text)) {
    const cjk = CJK_RE.test(g) || EMOJI.test(g) || (shared && SHARED.test(g) && isChinese(all, at))
    at += g.length
    if (!cjk && g !== '\n' && !SPACE_RE.test(g)) {
      word += g
      continue
    }
    flush()
    const prev = out[out.length - 1]
    // —— and …… are one mark
    if ((g === '—' || g === '…') && prev?.text === g) prev.text += g
    else out.push({ text: g, kind: cjk ? 'cjk' : g === '\n' ? 'nl' : 'space' })
  }
  flush()
  return out
}

/** The pieces a stretch of text is measured in. */
export const tokens = (text: string) => pieces(text).map((p) => p.text)

function atomize(runs: Run[], opt: BreakOptions): Atom[] {
  const { size, measure } = opt
  const all = runs.map((r) => r.text).join('')
  const atoms: Atom[] = []
  let at = 0
  runs.forEach((run, ri) => {
    const font = opt.fontOf(run)
    const square = (c: string) => QUOTES[c] && measure.width(c, font) > size * 0.8
    const code = opt.code || run.code
    for (const { text, kind, tight } of pieces(run.text, all, at, code)) {
      const atom = { text, kind, run: ri, font, w: 0, glue: false, gap: 0, give: 0, tight }
      const parts = kind === 'word' && !code && QUOTE.test(text) ? text.split(/(?<=[“”‘’])|(?=[“”‘’])/) : []
      if (parts.some(square))
        parts.forEach((t, i) => {
          const part = { ...atom, text: t, glue: i > 0, tight: tight || i > 0 }
          atoms.push(square(t) ? { ...part, w: QUOTES[t][1] * size, shift: -QUOTES[t][0], squeezed: true } : { ...part, w: measure.width(t, font) })
        })
      else atoms.push({ ...atom, w: kind === 'nl' ? 0 : measure.width(text, font) })
    }
    at += run.text.length
  })

  for (let i = 1; i < atoms.length; i++) {
    const a = atoms[i]
    const prev = atoms[i - 1]
    if (prev.kind === 'nl' || a.kind === 'nl') continue
    const firstChar = Array.from(a.text)[0]
    const prevLast = Array.from(prev.text).pop()!
    // a run boundary inside a Latin word ("**Long**card") must not break
    if (a.kind === 'word' && prev.kind === 'word' && !a.tight) a.glue = a.tight = true
    // but "’n’" and ".NET" do start one
    const begins = prev.kind === 'space' && (a.squeezed || ALNUM_RE.test(a.text))
    if (NO_START.has(firstChar) && a.kind !== 'space' && !begins) a.glue = true
    // 奶茶/咖啡: the mark stays with the word before it
    if (/^[-~/]$/.test(a.text) && prev.kind !== 'space') a.glue = true
    if (NO_END.has(prevLast) && prev.kind !== 'space') a.glue = true
    if (prev.kind === 'space') a.give = prev.w * 0.25
    // CJK ideograph next to a Latin letter or digit: add a little air
    const cjkLatin =
      (prev.kind === 'cjk' && !CJK_PUNCT_RE.test(prevLast) && a.kind === 'word' && ALNUM_RE.test(firstChar)) ||
      (a.kind === 'cjk' && !CJK_PUNCT_RE.test(firstChar) && prev.kind === 'word' && ALNUM_RE.test(prevLast))
    if (cjkLatin) {
      a.gap = size * 0.22
      a.give = size * 0.1
    }
    const closed = fullMark(prev, closers(opt), size)
    const opens = fullMark(a, OPENERS, size)
    if (closed && (opens || fullMark(a, closers(opt), size))) {
      // two marks side by side ("。”", "，“"): the first gives up its blank half
      prev.w *= 0.5
      prev.squeezed = true
    } else if (opens && fullMark(prev, OPENERS, size)) a.gap = -a.w * 0.5
    else if (closed) a.give = prev.w * 0.25
    else if (opens) a.give = a.w * 0.25
  }
  return atoms
}

const widthOf = (atoms: Atom[]) => atoms.reduce((s, a, i) => s + a.w + (i ? a.gap : 0), 0)

/** how many letters an atom counts for: a line should not have only one */
const lettersOf = (a: Atom) => (a.kind === 'word' ? a.text.length / 2 : a.kind === 'space' || CJK_PUNCT_RE.test(a.text) ? 0 : 1)

/** What is wider than a line and has no place to break may break anywhere, as a last resort. */
function openUp(atoms: Atom[], opt: BreakOptions, max: number): Atom[] {
  const out: Atom[] = []
  for (let i = 0, j; i < atoms.length; i = j) {
    for (j = i + 1; j < atoms.length && atoms[j].glue; ) j++
    const group = atoms.slice(i, j)
    if (widthOf(group) <= max) {
      out.push(...group)
      continue
    }
    group.forEach((a, k) => {
      const parts = a.kind === 'word' ? graphemes(a.text) : [a.text]
      parts.forEach((text, n) => {
        const part = { ...a, text, w: parts.length > 1 ? opt.measure.width(text, a.font) : a.w, hard: k + n > 0, glue: k + n ? false : a.glue }
        out.push(n ? { ...part, gap: 0, give: 0, tight: true } : part)
      })
    })
  }
  return out
}

/** Give every atom of a line its place. */
function place(atoms: Atom[], last: boolean, max: number, indent: number, opt: BreakOptions): Line {
  const head = cut(atoms[0], opt)
  // measure to the ink: a closing mark's blank half does not count
  const tail = hang(atoms[atoms.length - 1], opt)
  const left = max - (widthOf(atoms) - head - tail)
  let spread = 0
  let squeeze = 0
  if (opt.justify && left < -0.01) squeeze = Math.min(1, -left / atoms.reduce((s, a, k) => s + (k ? a.give : 0), 0))
  else if (opt.justify && !last) {
    const per = left / Math.max(1, atoms.filter((a, k) => k && !a.tight).length)
    if (per <= opt.size * LOOSE) spread = per
  }
  const placed: PlacedAtom[] = []
  let x = indent - head
  atoms.forEach((a, k) => {
    const gap = k ? a.gap - a.give * squeeze + (a.tight ? 0 : spread) : 0
    x += gap
    const prev = placed[placed.length - 1]
    if (prev && !gap && prev.run === a.run && !a.shift && !atoms[k - 1].squeezed) {
      prev.text += a.text
      prev.w += a.w
    } else placed.push({ text: a.text, x, w: a.w, run: a.run, shift: a.shift || undefined })
    x += a.w
  })
  // the last line counts whole, as long as it fits
  return { atoms: placed, width: x - indent - (last ? Math.min(tail, Math.max(0, x - indent - max)) : tail), last }
}

// ── paragraphs ──

/** With more space than this between its letters, in ems, a line falls apart: it is left ragged instead. */
const LOOSE = 0.14
/** What a line more costs, next to lines that are spread or squeezed. */
const LINE = 2

// A number with a unit reads as one word. A soft cost instead of a hard
// join keeps narrow columns usable, including notes and table cells.
const UNIT_COST = 4
const UNIT_PAIR = /^(?:公里|千米|厘米|毫米|公斤|千克|毫升|分钟|分鐘|小时|小時|个月|個月|万元|美元|欧元)$/
const UNIT_WORD = /^(?:kg|mg|ml|km|cm|mm|m|g|l|kb|mb|gb|tb|px|pt|°[cf]|min(?:ute)?s?|hours?|hrs?|days?|weeks?|months?|years?)\b/i
const QUANTITY = /^[+−-]?\d+(?:[.,]\d+)*$/

function readingPairs(atoms: Atom[]) {
  const penalties = new Float64Array(atoms.length + 1)
  for (let i = 0; i + 1 < atoms.length; i++) {
    const a = atoms[i]
    if (a.kind === 'space') continue
    let j = i + 1
    while (atoms[j]?.kind === 'space') j++
    const b = atoms[j]
    if (!b) break
    if (NUMERAL.includes(a.text) || QUANTITY.test(a.text)) {
      const pair = b.text + (atoms[j + 1]?.text ?? '')
      const unit = UNIT_PAIR.test(pair) ? 2 : COUNTER.includes(b.text) || UNIT_WORD.test(b.text) ? 1 : 0
      if (unit) {
        for (let k = 0; k < unit; k++) penalties[j + k] = UNIT_COST
        // 十一年, 二十二分钟
        for (let k = i; k && NUMERAL.includes(atoms[k].text) && NUMERAL.includes(atoms[k - 1].text); k--) penalties[k] = UNIT_COST
      }
    } else if (a.kind === 'word' && b.kind === 'word' && ARTICLES.test(a.text)) penalties[j] = 1.2
    else if (b.kind === 'cjk' && /^[不没别未勿莫沒別]$/.test(a.text)) penalties[j] = 1.5
  }
  return penalties
}

/** Break a paragraph into lines. */
export function breakLines(runs: Run[], opt: BreakOptions): Line[] {
  const atoms = atomize(runs, opt)
  const lines: Line[] = []
  let from = 0
  do {
    // an explicit line break ends a paragraph of its own
    let to = from
    while (to < atoms.length && atoms[to].kind !== 'nl') to++
    lines.push(...setLines(atoms.slice(from, to), opt, lines.length))
    from = to + 1
  } while (from < atoms.length)
  return lines
}

/** Running sums over atoms: whatever is asked about a stretch of them is one subtraction. */
function sums(atoms: Atom[], of: (a: Atom) => number) {
  const s = new Float64Array(atoms.length + 1)
  atoms.forEach((a, i) => (s[i + 1] = s[i] + of(a)))
  return (i: number, j: number) => s[j] - s[i]
}

/** One way to set the text up to a stop; `from`: without its last line. */
interface Way {
  stop: number
  cost: number
  from?: Way
}

/**
 * The lines of one paragraph, after `first` others. They are chosen together:
 * before a line is spread wide or stays short, it or one of its neighbours
 * takes a word more or less, and the last line is not left with one character.
 */
function setLines(raw: Atom[], opt: BreakOptions, first: number): Line[] {
  const { size, justify } = opt
  const indent = (line: number) => opt.indent?.(line) ?? 0
  while (raw[0]?.kind === 'space') raw.shift()
  const atoms = openUp(raw, opt, opt.maxWidth - Math.max(...[0, 1, 2, 3].map((k) => indent(first + k))))
  const n = atoms.length
  if (!n) return [place([], true, opt.maxWidth, indent(first), opt)]
  const pairs = opt.code || opt.vertical ? null : readingPairs(atoms)
  const wide = sums(atoms, (a) => a.gap + a.w)
  const give = sums(atoms, (a) => (justify ? a.give : 0))
  const gaps = sums(atoms, (a) => (a.tight ? 0 : 1))
  const letters = sums(atoms, lettersOf)
  const cuts = atoms.map((a) => cut(a, opt))
  const hangs = atoms.map((a) => hang(a, opt))
  // a line may start with these atoms, and spaces go with the line they end
  const starts = atoms.flatMap((a, i) => (i && (a.glue || a.kind === 'space') ? [] : i)).concat(n)
  const ends = starts.map((j) => {
    while (j && atoms[j - 1].kind === 'space') j--
    return j
  })
  const last = starts.length - 1
  /** the space left on a line from one stop to another */
  const left = (a: number, b: number, max: number) => {
    const i = starts[a]
    return max - wide(i, ends[b]) + atoms[i].gap + cuts[i] + (hangs[ends[b] - 1] ?? 0)
  }
  /** how bad such a line looks */
  const cost = (a: number, b: number, max: number) => {
    const rest = left(a, b, max)
    const some = give(starts[a] + 1, ends[b])
    let c = LINE + (atoms[starts[b]]?.hard ? 30 : 0) + (pairs?.[starts[b]] ?? 0)
    if (rest < -0.01) c += some > 0 && some + rest > -0.02 ? 0.2 + (rest / some) ** 2 : 100
    if (b === last) {
      if (a && letters(starts[a], n) <= 1) return c + 3
      // A short last word can often bring its neighbour with it at no
      // cost in lines. Leave code, addresses and words split by hand alone.
      const tail = atoms[starts[a]]
      const lone = pairs && a && starts[a] === n - 1 && tail.kind === 'word' && !tail.tight && rest > max * 0.67
      return c + (lone ? 1.75 : 0)
    }
    if (rest < 0) return c
    const ragged = 30 * (rest / max) ** 2
    if (!justify) return c + ragged
    const per = rest / size / Math.max(1, gaps(starts[a] + 1, ends[b]))
    if (per <= LOOSE) return c + (per / 0.1) ** 2
    // Do not stretch a line to avoid splitting a measurement. A small
    // amount of blank space at the right is preferable in that case.
    if (pairs?.[starts[b + 1]] === UNIT_COST && !pairs[starts[b]]) return c + ragged
    return c + 6 + (3 * rest) / size
  }

  let open: Way[] = [{ stop: 0, cost: 0 }]
  let done: Way | undefined
  for (let line = first; open.length; line++) {
    const max = opt.maxWidth - indent(line)
    const found = new Map<number, Way>()
    let far = 0
    for (const from of open) {
      const a = from.stop
      // on to the last stop that fits, and back from there while the line still looks full
      far = Math.max(far, a + 1)
      while (far < last && left(a, far + 1, max) + give(starts[a] + 1, ends[far + 1]) > -0.01) far++
      for (let b = far; b > a; b--) {
        if (b < far && left(a, b, max) > max * 0.25 && !pairs?.[starts[b + 1]]) break
        const way = { stop: b, cost: from.cost + cost(a, b, max), from }
        // of two ways as good as each other, the one whose early lines are fuller
        if (b === last) {
          if (!done || way.cost < done.cost + 1e-6) done = way
        } else if (way.cost < (found.get(b)?.cost ?? Infinity) + 1e-6) found.set(b, way)
      }
    }
    const ways = [...found.values()].filter((w) => !done || w.cost < done.cost)
    // in a long paragraph nearly every stop can be reached: the best few will do
    open = ways.sort((a, b) => a.cost - b.cost).slice(0, 12).filter((w, _, [best]) => w.cost < best.cost + 6).sort((a, b) => a.stop - b.stop)
  }

  // a width that is no number leaves no way at all; the words are kept even so
  if (!done) return [place(atoms, true, opt.maxWidth, 0, opt)]
  const lines: Atom[][] = []
  for (let w = done; w.from; w = w.from) lines.unshift(atoms.slice(starts[w.from.stop], ends[w.stop]))
  return lines.map((line, i) => place(line, i === lines.length - 1, opt.maxWidth - indent(first + i), indent(first + i), opt))
}

// ── titles ──
// A title reads well when every line is a phrase. The browser's dictionary finds
// the words, but not which of them belong together: that is what these lists are
// for. Traditional forms stand beside the simplified ones.

/** Little words about what comes next: a line never ends with one. */
const LEADS =
  '不没别未无勿莫沒別無' + // without it the next line says the opposite
  '很最更太越极挺好小老大新旧坏全舊' + // how, and of what kind
  '还都再就才也又只仅刚曾已将正终却并便則还還將' +
  '在把被给和与或及跟同从到对向往为让叫使由比按以用当如若而但且因替給與從對為讓當' +
  '这那哪每各某该本此第這該' +
  '想要会能可敢肯需应必是有像會應'
const LONG_LEADS = /^(?:越来越|越來越|非常|十分|特别|特別|更加|千万|千萬|反而)$/
/** Longer words that do so too, though not as strictly: also "写给", "变成", "到底有". */
const LINKS =
  /^(?:如何|怎[么样]|怎麼|为何|什么|什麼|[这那多]么|[這那]麼|如果|虽然|或者|关于|關於|有关|对于|为了|為了|除了|通过|根据|随着|必须|需要|能够|任何|[有这那]些|进一步|重新|自己|终于|已经|一直|永远|从来|经常|到底|究竟|其实|真的|一定|后来|.然|(?!现在|存在|实在|行为|国有|完成|迟到).+[是有在给到成为得])$/
/** They belong to what stands before them: a line never begins with one. */
const TAILS =
  /^(?:[的地了着過过吗嗎呢吧啊呀们們之]|之[后後前间間中一内外上下]|以[后後前来來内內外上下]|时候|期间|左右|[起下上出过回进][来來去]|来说|而[已言]|似的|一样|的话|人的)$/
/** So do these, but not after a comma. */
const PLACES = '上下里裡中内內外前后後时時'
/** What somebody does, in one character: "学 / Python" and "做 / 决定" are one thing. */
const DOING =
  '做看见說说读讀写寫学學教听聽讲講谈问問聊吃喝煮炒烤煎炖蒸腌泡包买買卖賣送借租换修补洗晾晒擦扫搬住睡坐走跑跳骑开開关停来來去回进拿带帶抱背' +
  '找放挂贴丢扔拍录画唱弹玩钓穿戴搭配养養种切挑戒追等接忘认信怕爱愛恨帮陪劝求请骂骗催挣赚攒囤花存省付交打拆装建改办选投抢发收寄抄考查算测靠留变待活休练剪逛避赶加提值'
const WHO = '我你您他她它谁'
const NUMERAL = '〇零一二两三四五六七八九十百千万亿几半兩萬億幾'
/** "一顿", "8 件": a number stays with what it counts by, and with these the thing itself follows … */
const OF_THINGS = '个只条张本件顿位种些片家座部篇句段封杯碗口块双把份间辆台支朵棵首套盒瓶盘碟袋桌场人個條張種盤'
/** … while these can do without. */
const COUNTER = OF_THINGS + '次天年月日点分秒号楼层米斤元步遍回节课页版代届类倍岁周季站招趟阵样度处公平小'
/** "月薪 8000", "凌晨三点", "高一": the number says how much, or when */
const HAS_NUMBER = /(?:[月年日时]薪|人均|均价|[年月]入|凌晨|[早晚]上|[上中下]午|[高初]) ?$/
/** Everyday words the dictionary lacks, as far as the rules below would split them. */
const LACKING = new RegExp(
  // not in "2026 年会更好", "三年会怎样"
  `(?:演唱|发布|音乐|运动|同学|读书|家长|分享|见面|招聘|展览|博览|交流|座谈|说明|委员|基金|学生|生日|(?<![\\d ${NUMERAL}今明后去前每来多])年)会|` +
    `(?<![最当])初[${NUMERAL}]|` +
    '内卷|内耗|内娱|外卖|外包|中考|中年|后端|团建|入住|熊孩子|双十一|科目二|分数线|节假日|过来人|自媒体|自驾游|短视频|长视频|笔记本|日记本|错题本|观后感|' +
    '性价比|公积金|首付|平替|预制菜|热干面|螺蛳粉|菜市场|急诊科|电动车|网约车|电饭煲|破壁机|路由器|普拉提|断舍离|异地恋|婚纱照|铲屎官|' +
    '云计算|元宇宙|人工智能|机器学习|深度学习|智能手机|产品经理|体检报告|年度总结|便利商店|原生家庭|思维导图|空气炸锅|自由职业|数字游民|' +
    '共享单车|垃圾分类|提前还贷',
  'g',
)
/** two words the dictionary takes for one: "我在", "了三", "一个人去" */
const TWO_IN_ONE = /^([我你您他她它了]|人(?=[去在来來说說]))([^们們的国國校家乡人解结].*)$/
/** English: "a / bakery", "10 / minutes" are worse than "from / a bakery" */
const ARTICLES = /^(?:an?|the|my|your|our|\d+)$/i
const PREPOSITIONS = /^(?:of|to|in|on|at|for|from|by|with|and|or|is)$/i
/** "Python 3", "week 12": the number is part of the name. Not in "read 30 books", "after 12 long years". */
const NAMED = /\b(?!(?:an?|the|my|your|our|of|to|in|on|at|for|from|by|with|and|or|is) )[a-z]+ \d+\b(?! (?:[a-z]+ )?[a-z]{3,}s\b)/gi

/** What a break costs. From here on it is a mistake ("8 / 件事", "体检 / 表"), not a matter of taste; */
const BAD = 0.8
/** this splits a word, or lets a line begin with 的; */
const WORSE = 1.5
/** and "年轻人开始不 / 愿意结婚" says the opposite. */
const NEVER = 5
/** neither good nor bad: between two ordinary words */
const PLAIN = 0.25

/** What it costs to begin a line with a word, and to end one with it. */
const COST = {
  lead: [0.1, BAD],
  link: [0.1, 0.35],
  tail: [WORSE, 0.04],
  /** 过成诗, 睡得好 */
  joint: [BAD, BAD],
  doing: [0.1, BAD],
  who: [0.1, 0.4],
  they: [0.1, PLAIN],
  one: [0.1, BAD],
  number: [0.1, PLAIN],
  counted: [0.1, 0.35],
  /** "大学四年" */
  time: [0.3, PLAIN],
  /** a single character on none of the lists */
  thing: [PLAIN, PLAIN],
  word: [PLAIN, PLAIN],
  latin: [PLAIN, PLAIN],
  mark: [0, 0],
}
type Role = keyof typeof COST

const dictionary =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh', { granularity: 'word' }) : null

/** The words of a text and where they begin. Without a dictionary every character is one: the lists still help. */
const cutWords = (text: string): [number, string][] =>
  dictionary
    ? Array.from(dictionary.segment(text), (x) => [x.index, x.segment])
    : Array.from(text.matchAll(/[\u3400-\u9fff]|[a-z\d]+|\S/gi), (m) => [m.index, m[0]])

const HAN = /^[\u3400-\u9fff]+$/
const isNumber = (s: string) => /^\d/.test(s) || Array.from(s).every((c) => NUMERAL.includes(c))
const endsInNumber = (s: string) => /\d$/.test(s) || NUMERAL.includes(s[s.length - 1])

function roleOf(s: string): Role {
  const one = s.length === 1
  if (/^\d/.test(s)) return 'number'
  if (!HAN.test(s)) return ALNUM_RE.test(s) ? 'latin' : 'mark'
  if (TAILS.test(s) || (one && PLACES.includes(s))) return 'tail'
  if (LINKS.test(s)) return 'link'
  if ((one && LEADS.includes(s)) || LONG_LEADS.test(s)) return 'lead'
  if (one && WHO.includes(s)) return 'who'
  if (one && '成得'.includes(s)) return 'joint'
  if (one && DOING.includes(s)) return 'doing'
  if (isNumber(s)) return one ? 'one' : 'number'
  if (one) return 'thing'
  // "不要", "还能"; "想做", "再去"
  if (Array.from(s).every((c) => LEADS.includes(c)) && !/^[对對]比$/.test(s)) return 'link'
  if (/^[不没想要会能就再都只]/.test(s) && DOING.includes(s.slice(1))) return 'doing'
  if (/[们們]$/.test(s)) return 'they'
  return NUMERAL.includes(s[0]) || '每第'.includes(s[0]) ? countedBy(s) : 'word'
}

function countedBy(s: string): Role {
  if (/(?:[年天周岁点]|月|小时|分钟)$/.test(s)) return 'time'
  return OF_THINGS.includes(s[s.length - 1]) ? 'counted' : 'word'
}

interface Word {
  at: number
  s: string
  role: Role
}

/** The words of a title and what each is there for. */
function wordsIn(text: string): Word[] {
  const out: Word[] = []
  const whole = [...text.matchAll(LACKING)].map((m) => [m.index, m.index + m[0].length])
  for (const [index, segment] of cutWords(text)) {
    if (!segment.trim()) continue
    const two = TWO_IN_ONE.exec(segment)
    let at = index
    for (const s of two ? two.slice(1) : [segment]) {
      const prev = out[out.length - 1]
      const before = prev?.role ?? 'mark'
      let role = roleOf(s)
      if (before === 'mark' && PLACES.includes(s)) role = 'thing'
      // 写好, 三年时间
      if ((s === '好' && (before === 'doing' || before === 'thing')) || (/^[时時][间間]$/.test(s) && before === 'time')) role = 'tail'
      // 整理好衣柜, 日子过成诗
      if ('好过'.includes(s) && before === 'word') role = 'joint'
      // 一封信, but 一个人去
      if (role === 'doing' && before === 'counted' && !prev.s.endsWith('人')) role = 'thing'
      // a number and what it counts by are one word, and so are 一个人 and 该不该
      const counts =
        prev && ((endsInNumber(prev.s) && (COUNTER.includes(s[0]) || isNumber(s)) && !/^年[终度底]/.test(s)) || (before === 'counted' && s === '人'))
      const within = whole.some(([a, b]) => at > a && at < b)
      if (prev && (within || counts || (s[0] === '不' && prev.s.endsWith(s[1])))) {
        prev.s = text.slice(prev.at, at + s.length)
        prev.role = within ? 'word' : !counts ? 'they' : isNumber(s) ? 'number' : countedBy(s)
      } else out.push({ at, s, role })
      at += s.length
    }
  }
  return out
}

/**
 * From one to another: "周一～周五", "3 月 - 5 月", "成都-重庆三日游". Without its
 * dash it says something else. After more than a word a dash is a pause: "年终总结 - 杭州".
 */
function rangesIn(w: Word[]): [number, number][] {
  const isWord = (x: Word) => HAN.test(x.s) && x.s.length <= 4 && /^(?:word|thing|time|number|counted)$/.test(x.role)
  return w.slice(2).flatMap((b, i): [number, number][] => {
    const a = w[i]
    const joined = (isNumber(a.s[0]) && isNumber(b.s[0])) || (isWord(a) && isWord(b) && (w[i - 1]?.role ?? 'mark') === 'mark')
    return joined && /^[-–—~～]$/.test(w[i + 1].s) ? [[a.at, b.at + b.s.length]] : []
  })
}

/** What it costs to end a line before each word of a title. */
function phraseCosts(text: string, w: Word[]): Map<number, number> {
  const role = (i: number): Role => w[i]?.role ?? 'mark'
  const plain = (i: number) => role(i) === 'word' || role(i) === 'latin'
  // Single characters are what is left of words the dictionary lacks. They go in
  // pairs ("腌|菜|坛|子"); an odd one ends the word before it ("咖啡|机") or, where
  // there is none, begins the next ("的|菜|市场")
  const leans = new Set<number>()
  for (let i = 0, end; i < w.length; i = end) {
    end = i + 1
    if (role(i) !== 'thing') continue
    while (role(end) === 'thing') end++
    let from = i
    const before = role(i - 1)
    const odd = (end - i) % 2 && !['mark', 'tail', 'lead', 'joint'].includes(before) && (before !== 'counted' || end - i === 1)
    if (odd || before === 'doing') leans.add(from++)
    for (let k = from + 1; k < end; k++) if ((k - from) % 2 || k === end - 1) leans.add(k)
    if (end - from === 1 && ['word', 'latin', 'number', 'doing'].includes(role(end))) leans.add(end)
  }
  const cost = (i: number): number => {
    const [a, b] = [w[i - 1], w[i]]
    const { at } = b
    const han = HAN.test(b.s)
    if (/^(?:别|別|.*[不没沒未勿莫])$/.test(a.s)) return NEVER
    if (leans.has(i)) return BAD
    if (isNumber(b.s[0]) && HAS_NUMBER.test(text.slice(0, at))) return BAD
    // 走着走着, 慢慢
    if (han && (text[at] === text[at - 1] || text.slice(at - 2, at) === text.slice(at, at + 2))) return BAD
    // a single character at the end has to lean on something: 告诉 / 你, 有趣的 / 人
    if (han && b.s.length === 1 && b.role !== 'tail' && (role(i + 1) === 'mark' || w[i + 1].s === '的')) return BAD
    // 给了你: here it is the person at the other end
    if (role(i - 2) === 'tail' && a.role === 'who') return 0.1
    if (a.role === 'tail' && b.role === 'who') return 0.5
    if (/[的了着]$/.test(a.s)) return Math.max(0.04, COST[b.role][0] < BAD ? 0 : COST[b.role][0])
    // 不要 / 轻易裸辞: not a word cut in two, but the next line still says the opposite
    if (a.role === 'link' && /[不没别沒別](?!是)/.test(a.s)) return 0.75
    if (/^[为為]什[么麼]$/.test(a.s)) return 0.1
    // 成为 / 一个有趣的人, 我们该如何 / 面对人口减少
    if (/[成为為]$/.test(a.s) && b.role === 'counted') return PLAIN
    if (role(i - 2) === 'lead' && /^(?:如何|怎[么样麼])$/.test(a.s)) return 0.2
    // two plain words on their own are mostly one thing ("通货膨胀"), more of them may part anywhere
    if (plain(i - 1) && plain(i) && !plain(i - 2) && !plain(i + 1)) return 0.4
    // the worse of two bad signs, or else the better of two good ones
    const signs = [COST[a.role][1], COST[b.role][0]]
    return Math.max(...signs) > PLAIN ? Math.max(...signs) : Math.min(...signs)
  }
  return new Map(w.slice(1).map((b, i) => [b.at, cost(i + 1)]))
}

interface Stop {
  /** the atom the next line begins with */
  at: number
  cost: number
}

/** Stays on one line if it can: the name of a book, a word or two in quotes. */
const QUOTED = /《[^》]*》|[“「][^”」]{1,6}[”」]/g

/** What it costs to end a line of an English title with a word; `name`: it is the number of one, "Python 3". */
const afterWord = (word: string, name: boolean) => (name ? 0.1 : ARTICLES.test(word) ? 0.5 : PREPOSITIONS.test(word) ? 0.3 : 0.1)

/** Every place a title may break, with how much it hurts to break there. */
function titleBreaks(atoms: Atom[]): Stop[] {
  // in a column the digits of a year have characters of their own (vertical.ts)
  const text = atoms.map((a) => a.text).join('').replace(/[\ue010-\ue019]/g, (c) => String(c.charCodeAt(0) - 0xe010))
  const mixed = CJK_RE.test(text)
  const words = wordsIn(text)
  const phrases = phraseCosts(text, words)
  const found = (what: RegExp) => [...text.matchAll(what)].map((m) => [m.index, m.index + m[0].length])
  const whole = [...rangesIn(words), ...found(QUOTED)]
  const names = found(NAMED)
  const out: Stop[] = []
  let pos = 0
  for (let i = 1; i < atoms.length; i++) {
    pos += atoms[i - 1].text.length
    const next = atoms[i]
    if (next.glue || next.kind === 'space') continue
    const spaced = atoms[i - 1].kind === 'space'
    const prev = spaced ? atoms[i - 2] : atoms[i - 1]
    if (!prev) continue
    const end = Array.from(prev.text).pop()!
    const named = names.some(([a, b]) => pos > a && pos < b)
    let cost = phrases.get(pos) ?? WORSE
    if (next.hard) cost = WORSE
    // "small- / town"
    else if (next.tight || whole.some(([a, b]) => pos > a && pos < b)) cost = Math.max(BAD, cost)
    // the dot in "卡尔·马克思" or "北京·上海", not one between two parts
    else if (end === '·' && !spaced) cost = 0.7
    else if (/[。；：！？—｜|:;!?·]/.test(end) || (spaced && /^[-–•]$/.test(prev.text))) cost = -0.5
    else if (/[，、,]/.test(end)) cost = -0.25
    // 奶茶/咖啡, 小米×徕卡
    else if (!spaced && /^[+&×]$/.test(next.text)) cost = BAD
    else if (!spaced && /[/+&×~～]/.test(end)) cost = 0.5
    // a quoted word is a word like any other, and 《 begins a phrase
    else if (CLOSERS.has(end)) cost = cost < BAD ? 0.08 : cost
    else if (OPENERS.has(next.text)) cost = cost < BAD ? 0 : cost
    else if (EMOJI.test(next.text)) cost = BAD
    else if (/^[\u3041-\u309f]/.test(next.text)) cost = BAD
    // Latin words in a row are one name in a Chinese title
    else if (prev.kind === 'word' && next.kind === 'word') cost = mixed ? (named ? WORSE : BAD) : named ? 0.5 : afterWord(prev.text, names.some(([, b]) => b === pos - 1))
    // a space typed between Chinese words is a pause
    else if (spaced && prev.kind === 'cjk' && next.kind === 'cjk') cost = -0.2
    out.push({ at: i, cost })
  }
  return out
}

/** A bar or a dash between two parts of a title: at the end of a line the line end does its work. */
const BAR = /^(?:[｜|]|[—–]{2})$/
/** So does it for these if they stand free ("周末 · 两天", not "北京·上海" or "西湖—九溪"), */
const DOT = /^[·•—–-]$/
/** and on a poster for these. A question or a cry stays one. */
const PAUSE = /[，,、：:]$/

/** Where a reader draws breath. */
const PAUSES = /[，,、。；：！？｜…—]$/

/** The atoms of a line, less what its end makes needless. */
function trimmed(atoms: Atom[], opt: BreakOptions, poster: boolean, paused: boolean): Atom[] {
  let n = atoms.length
  // only where the text pauses: the dash in "初一 - 初七" stays, even where the line is too short for it
  const is = (i: number, mark: RegExp) => paused && !!atoms[i] && mark.test(atoms[i].text)
  while (atoms[n - 1]?.kind === 'space' || is(n - 1, BAR) || (is(n - 1, DOT) && atoms[n - 2]?.kind === 'space')) n--
  const end = atoms[n - 1]
  if (!end || !poster || !paused || !PAUSE.test(end.text)) return atoms.slice(0, n)
  const text = end.text.replace(PAUSE, '')
  return [...atoms.slice(0, n - 1), ...(text ? [{ ...end, text, w: opt.measure.width(text, end.font) }] : [])]
}

/**
 * A title in so many lines. `cost`: how well its breaks read, pauses make up for
 * others; `hurt`: the same without the good ones; `bad`: one of them is a mistake.
 */
export type InLines = { lines: Line[]; bad: boolean; cost: number; hurt: number } | null

export const titleInLines = (runs: Run[], opt: BreakOptions, n: number): InLines => titleWays(runs, opt, n)[n - 1]

/**
 * The best way to set a title in one line, in two, … up to `most`. `poster`:
 * every line is going to fill the sheet, so all of them are measured to the ink.
 */
export function titleWays(runs: Run[], opt: BreakOptions, most: number, poster = false): InLines[] {
  const atoms = openUp(atomize(runs, opt), opt, opt.maxWidth)
  const stops = [{ at: 0, cost: 0 }, ...titleBreaks(atoms), { at: atoms.length, cost: 0 }]
  const end = stops.length - 1
  // every piece between two stops as a line, and what it costs to end it there:
  // the same for any number of lines
  const pieces: ({ line: Line; cost: number } | undefined)[][] = stops.map(() => [])
  for (let i = 0; i < end; i++)
    for (let j = i + 1; j <= end; j++) {
      const of = atoms.slice(stops[i].at, stops[j].at)
      const paused = stops[j].cost < 0
      const line = { ...place(j < end ? trimmed(of, opt, poster, paused) : of, j === end && !poster, opt.maxWidth, 0, opt), paused }
      if (line.width > opt.maxWidth + 0.01) break
      const letters = of.reduce((n, a) => n + lettersOf(a), 0)
      const since = of.reduce((n, a) => (PAUSES.test(a.text) ? 0 : n + lettersOf(a)), 0)
      // a line of one letter; one that goes on for a word after a pause: "…，我的 / 身体"
      const goesOn = j < end && !paused && since < letters
      // the end of one phrase and the beginning of another: "孩子不爱吃饭 / 怎么办？儿科医生 / 给出建议"
      const torn = goesOn && i > 0 && stops[i].cost >= 0
      const poor = letters <= 1 ? BAD : goesOn && since && (since <= 2 || torn) ? 0.5 : 0
      pieces[i][j] = { line, cost: stops[j].cost + poor }
    }
  const whole = widthOf(atoms)
  return Array.from({ length: most }, (_, m) => {
    const n = m + 1
    const target = whole / n
    // best[k][i]: the cheapest way to set the text up to stop i in k lines
    const best = Array.from({ length: n + 1 }, () => stops.map(() => ({ cost: Infinity, from: -1 })))
    best[0][0].cost = 0
    for (let i = 0; i < end; i++)
      for (let j = i + 1; pieces[i][j]; j++) {
        const off = (pieces[i][j]!.line.width - target) / target
        const cost = off * off + pieces[i][j]!.cost
        for (let k = 0; k < n; k++) {
          const c = best[k][i].cost + cost
          // of two ways as good as each other, the one with the longer first line
          if (c < best[k + 1][j].cost + 1e-9) best[k + 1][j] = { cost: c, from: i }
        }
      }
    if (best[n][end].cost === Infinity) return null
    const lines: Line[] = []
    let bad = false
    let cost = 0
    let hurt = 0
    for (let k = n, i = end; k > 0; k--) {
      const { from } = best[k][i]
      const piece = pieces[from][i]!
      bad ||= piece.cost >= BAD
      cost += piece.cost
      hurt += Math.max(0, piece.cost)
      lines.unshift(piece.line)
      i = from
    }
    return { lines, bad, cost, hurt }
  })
}

/** Past this a "title" is really a paragraph. */
const TITLE_LINES = 10
/** How much less its breaks have to hurt for a title to take one more line: a pause alone is no reason to. */
const ONE_MORE = 0.3

/**
 * Wrap a title: in the fewest lines, or in one or two more where that saves a
 * phrase from being split. Breaks fall between phrases, and lines are about equally long.
 */
export function breakBalanced(runs: Run[], opt: BreakOptions): Line[] {
  return balanceTitle(runs, opt).lines
}

/** A display face can trade a little size for a better break. Report cuts
 * through a word even when the text already fits the requested line count. */
export function balanceTitle(runs: Run[], opt: BreakOptions) {
  const lines = breakLines(runs, opt)
  const n = lines.length
  const plain = { lines, bad: false }
  if (n < 2 || n > TITLE_LINES || lines.some((l, i) => l.last && i < n - 1)) return plain
  const ways = titleWays(runs, opt, n + 2).filter((w) => w !== null)
  const loss = (w: (typeof ways)[number]) => w.hurt + w.lines.length * ONE_MORE
  return ways.length ? ways.reduce((a, b) => (loss(b) < loss(a) ? b : a)) : plain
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
    return breakLines(runs, { ...opt, code: true, indent: (k) => at + (k ? em * 2 : 0) }).map((line) => ({ line, runs }))
  })
}
