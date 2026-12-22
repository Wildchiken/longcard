import type { Block, Run } from './types'

// Chinese text typed on an English keyboard often carries half-width
// punctuation ("叙事:好好学习,掌握知识") and stray spaces after a full stop
// ("白活。 这套"). Both look broken in a typeset page, so they are fixed before
// layout. Code and links are left alone, and so is English: its quotes and
// dashes keep their spaces.

const HAN = '\\u3400-\\u9fff\\uf900-\\ufaff'
const OPEN = '（《「『【'
const CLOSE = '）》」』】'
/** marks that carry their own space */
const WIDE = `，。、；：！？${CLOSE}`
/** English has these quotes too: they count as Chinese next to a Chinese character */
const BEFORE = `(?=[${HAN}${OPEN}]|[“‘][${HAN}${OPEN}])`
const AFTER = `(?<=[${HAN}${CLOSE}]|[${HAN}${WIDE}…][”’])`
const FULL: Record<string, string> = { ',': '，', ':': '：', ';': '；', '?': '？', '!': '！' }

const re = (s: string) => new RegExp(s, 'g')
const chinese = new RegExp(`[${HAN}${OPEN}${WIDE}]`)
const han = new RegExp(`[${HAN}]`)
const quotes = /(?<!\d)"([^"\n]+)"/g
const parens = re(`\\(([^()\\n]*[${HAN}][^()\\n]*)\\)`)
// but not the one of a number: 一. 按摩仪
const dot = re(`(?<=[${HAN}])(?<!(?:^|\\n)[一二三四五六七八九十]{1,3})\\.(?=[${HAN}${OPEN}${CLOSE}“‘”’]|\\s|$)`)
// after Chinese, unless it is a face :) or an address; or before Chinese, behind
// a letter, a figure, a mark or a space
const marks = re(`${AFTER}[,:;?!]+(?![()/-]|[DPpo](?![a-z]))|(?<![^\\s${HAN}${WIDE}A-Za-z0-9%)"”’])[,:;?!]${BEFORE}`)
const dots = re(`(?:${AFTER}|(?<=[！？]))(?:\\.{3,}|。{3,})`)
// more than two are a gap that was meant: 甲方：      乙方：
const GAP = '(?<![ \\t\\u00a0])[ \\t\\u00a0]{1,2}(?![ \\t\\u00a0])'
const spaces = re(
  // （ ） is a blank to fill in
  `(?<=[${WIDE}])${GAP}(?=\\S)|(?<![${OPEN}\\s])${GAP}(?=[${WIDE}])|(?<=[${HAN}])${GAP}(?=[${OPEN}“‘])|` +
    // “less.” The team — all of it: only where Chinese is on the other side, of a dash on both
    `(?<=[”’…])${GAP}${BEFORE}|(?<=[${HAN}])${GAP}(?=[”’…])|(?<=(?:^|\\n|[${HAN}${WIDE}”’…]) {0,2}—+)${GAP}${BEFORE}|(?<=[${HAN}])${GAP}(?=—+ {0,2}(?:$|\\n|[${HAN}${OPEN}“‘]))`,
)

/** Marks for marks: the text stays as long as it is. */
const wide = (s: string) =>
  s
    .replace(parens, '（$1）')
    .replace(quotes, (m, inner: string, at: number) => (han.test(inner) || han.test(s[at - 1] ?? '') || han.test(s[at + m.length] ?? '') ? `“${inner}”` : m))
    .replace(dot, '。')
    .replace(marks, (m) => Array.from(m, (c) => FULL[c]).join(''))
const close = (s: string) => s.replace(dots, '……').replace(spaces, '')

export const tidyText = (s: string) => (chinese.test(s) ? close(wide(s)) : s)

function tidyRuns(runs: Run[]): Run[] {
  const own = (r?: Run) => (!r ? '' : r.code || r.link ? 'x'.repeat(r.text.length) : r.text)
  // a pair of quotes can begin in one run and end in another
  const all = runs.map(own).join('')
  if (!chinese.test(all)) return runs
  const text = wide(all)
  let pos = 0
  const out = runs.map((r) => {
    const from = pos
    pos += r.text.length
    if (r.code || r.link) return r
    const [a, b] = [text.slice(Math.max(0, from - 1), from), text.slice(pos, pos + 1)]
    const t = close(a + text.slice(from, pos) + b)
    return { ...r, text: t.slice(a.length, t.length - b.length) }
  })
  return out.filter((r) => r.text)
}

/** 　　 in front of a paragraph is the writer's indent; the page sets its own. */
function outdent(runs: Run[]): Run[] {
  const text = runs.map((r) => r.text).join('')
  if (!/^[ \u3000]*\u3000/.test(text) || /\n(?![ \u3000]*\u3000)/.test(text)) return runs
  let start = true
  return runs.map((r) => {
    const t = r.text.replace(/(^|\n)[ \u3000]+/g, (m, nl: string) => (nl || start ? nl : m))
    if (r.text) start = r.text.endsWith('\n')
    return { ...r, text: t }
  })
}

export function tidyBlocks(blocks: Block[]): Block[] {
  return blocks.map((b) => {
    if ('runs' in b) return { ...b, runs: tidyRuns(b.type === 'paragraph' ? outdent(b.runs) : b.runs) }
    if (b.type === 'table') return { ...b, head: b.head.map(tidyRuns), rows: b.rows.map((r) => r.map(tidyRuns)) }
    return b
  })
}
