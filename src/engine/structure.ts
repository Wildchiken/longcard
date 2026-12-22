import type { Block, Run } from './types'

// People number their sections in plain text: "一、为什么", "（二）怎么做",
// "3、小结", "第四部分 结语". Markdown does not know these, so without help the
// whole article comes out as one even grey. This step finds such numbered
// paragraphs and turns them into headings, when they clearly are headings:
//
//   - at least two of the same kind, counting up (一、 then 二、)
//   - the heading part is short and is not a full sentence
//   - numbers that follow each other with no text in between are a list, not
//     headings, and are left alone
//
// The text itself is never changed; only how it is laid out.

type Kind = 'chapter' | 'cn' | 'paren' | 'num'

const CN = '零一二三四五六七八九十'
function cnValue(s: string): number {
  if (/^\d+$/.test(s)) return Number(s)
  if (s === '十') return 10
  if (s.length === 2 && s[0] === '十') return 10 + CN.indexOf(s[1])
  if (s.length === 2 && s[1] === '十') return CN.indexOf(s[0]) * 10
  if (s.length === 3 && s[1] === '十') return CN.indexOf(s[0]) * 10 + CN.indexOf(s[2])
  return s.length === 1 ? CN.indexOf(s) : -1
}

const N = '[一二三四五六七八九十]{1,3}'
const MARKERS: { kind: Kind; re: RegExp }[] = [
  { kind: 'chapter', re: new RegExp(`^第(${N}|\\d{1,2})(?:章|节|部分|讲|篇|课|幕)[\\s、：:．.]*`) },
  { kind: 'paren', re: new RegExp(`^[（(](${N}|\\d{1,2})[）)]\\s*`) },
  { kind: 'cn', re: new RegExp(`^(${N})[、．.]\\s*`) },
  { kind: 'num', re: /^(\d{1,2})[、．]\s*/ },
]
const RANK: Kind[] = ['chapter', 'cn', 'paren', 'num']

/** Longest heading we accept, in characters. */
const MAX = 32
const SENTENCE_END = /[。！？!?]/

interface Hit {
  i: number
  kind: Kind
  n: number
  /** characters from the start that make the heading; the rest stays a paragraph */
  cut: number
  /** cut also drops this many characters (the punctuation ending the heading) */
  drop: number
}

const textOf = (runs: Run[]) => runs.map((r) => r.text).join('')

function findHit(text: string): Omit<Hit, 'i'> | null {
  for (const { kind, re } of MARKERS) {
    const m = re.exec(text)
    if (!m) continue
    const n = cnValue(m[1])
    if (n < 1) continue
    const rest = text.slice(m[0].length)
    if (!rest.trim()) return null
    // heading on its own line, body on the next
    const nl = text.indexOf('\n')
    if (nl > 0 && nl <= MAX + m[0].length && !SENTENCE_END.test(text.slice(m[0].length, nl).slice(0, -1))) {
      return { kind, n, cut: nl, drop: 1 }
    }
    // the whole paragraph is the heading
    if (Array.from(text).length <= MAX + m[0].length && !/[。：:！？!?]./.test(rest)) {
      const end = /[。：:，,；;]$/.test(text) ? 1 : 0
      return { kind, n, cut: text.length - end, drop: end }
    }
    // a short first clause, then the body: "一、拥有身体。这是我认为……"
    const stop = /[。：:！？!?]/.exec(rest)
    if (stop && stop.index > 0 && stop.index <= MAX) {
      const cut = m[0].length + stop.index
      return { kind, n, cut, drop: 1 }
    }
    return null
  }
  return null
}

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

export function autoHeadings(blocks: Block[]): Block[] {
  const hits: Hit[] = []
  blocks.forEach((b, i) => {
    if (b.type !== 'paragraph' || b.quote) return
    const h = findHit(textOf(b.runs))
    if (h) hits.push({ ...h, i })
  })
  if (hits.length < 2) return blocks

  // per kind: keep runs that count up, and that have text between them
  const accepted: Hit[] = []
  for (const kind of RANK) {
    const own = hits.filter((h) => h.kind === kind)
    if (own.length < 2) continue
    const counting = own.filter((h, k) => (k === 0 ? own[1].n === h.n + 1 || h.n === 1 : h.n === own[k - 1].n + 1 || h.n === 1))
    if (counting.length < 2) continue
    // 1、2、3、 one after another with nothing in between is a list
    const separated = counting.filter((h, k) => {
      const next = counting[k + 1]
      const hasBodyInside = h.cut + h.drop < textOf((blocks[h.i] as { runs: Run[] }).runs).length
      return hasBodyInside || !next || next.i - h.i > 1
    })
    if (separated.length * 2 < counting.length) continue
    accepted.push(...counting)
  }
  if (!accepted.length) return blocks

  // the highest kind in the document becomes ## and the next one ###
  const present = RANK.filter((k) => accepted.some((h) => h.kind === k))
  const level = (k: Kind) => (present.indexOf(k) === 0 ? 2 : 3) as 2 | 3
  const byIndex = new Map(accepted.map((h) => [h.i, h]))

  const out: Block[] = []
  blocks.forEach((b, i) => {
    const h = byIndex.get(i)
    if (!h || b.type !== 'paragraph') return void out.push(b)
    const [head, tail] = splitRuns(b.runs, h.cut, h.drop)
    out.push({ type: 'heading', level: level(h.kind), runs: head.map((r) => ({ ...r, bold: false, italic: false })), quote: 0, ...(b.at ? { at: b.at } : {}) })
    if (tail.length) {
      const { at: _, ...body } = b
      out.push({ ...body, runs: tail })
    }
  })
  return out
}
