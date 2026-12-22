import type { Block, Run } from './types'

// Chinese text typed on an English keyboard often carries half-width
// punctuation ("叙事:好好学习,掌握知识") and stray spaces after a full stop
// ("白活。 这套"). Both look broken in a typeset page, so they are fixed before
// layout. Code and links are left alone.

const HAN = '\\u3400-\\u9fff\\uf900-\\ufaff'
const FULL: Record<string, string> = { ',': '，', ':': '：', ';': '；', '?': '？', '!': '！', '(': '（', ')': '）' }
const CJK_PUNCT = '，。、；：！？”’）》」』】…—'

const afterHan = new RegExp(`([${HAN}”’）》」』])([,:;?!])(?=[${HAN}“‘（《「『\\s]|$)`, 'g')
const beforeHan = new RegExp(`(^|[${HAN}，。、；：！？])([,:;?!])(?=[${HAN}])`, 'g')
const parens = new RegExp(`\\(([^()\\n]*[${HAN}][^()\\n]*)\\)`, 'g')
const dotAfterHan = new RegExp(`([${HAN}])\\.(?=[${HAN}“‘（《「]|\\s|$)`, 'g')
const spaceAfterPunct = new RegExp(`([${CJK_PUNCT}])[ \\t\\u00a0]+(?=[^\\s])`, 'g')
const spaceBeforePunct = new RegExp(`[ \\t\\u00a0]+(?=[${CJK_PUNCT}])`, 'g')

export function tidyText(s: string) {
  return s
    .replace(afterHan, (_, a, p) => a + FULL[p])
    .replace(beforeHan, (_, a, p) => a + FULL[p])
    .replace(parens, '（$1）')
    .replace(dotAfterHan, '$1。')
    .replace(spaceAfterPunct, '$1')
    .replace(spaceBeforePunct, '')
}

function tidyRuns(runs: Run[]): Run[] {
  return runs.map((r) => (r.code || r.link ? r : { ...r, text: tidyText(r.text) }))
}

export function tidyBlocks(blocks: Block[]): Block[] {
  return blocks.map((b) => {
    if ('runs' in b) return { ...b, runs: tidyRuns(b.runs) }
    if (b.type === 'table') return { ...b, head: b.head.map(tidyRuns), rows: b.rows.map((r) => r.map(tidyRuns)) }
    return b
  })
}
