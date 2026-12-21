import type { Block } from './types'

export type Suggestion = 'steps' | 'rail' | 'vertical' | 'quote' | 'book'

const HOW_TO = /教程|步骤|怎么|如何|指南|攻略|手把手|流程|做法|入门|how to|guide|tutorial|step/i
const STEP_HEAD = /^\s*(第?\s*[一二三四五六七八九十\d]+\s*步|step\s*\d+|\d{1,2}\s*[.、．)）])/i

const words = (b: Block) => ('runs' in b ? b.runs.map((r) => r.text).join('') : '')

/**
 * The kind of page a text asks for, from its shape alone. Null when nothing
 * stands out: a wrong hint is worse than none.
 */
export function suggestStyle(blocks: Block[]): Suggestion | null {
  const title = blocks[0]?.type === 'heading' && blocks[0].level === 1 ? words(blocks[0]) : ''
  const rest = title ? blocks.slice(1) : blocks
  const text = rest.map(words).join('')
  const size = Array.from(text).length
  if (size < 8) return null
  const han = (text.match(/[\u3400-\u9fff]/g) ?? []).length
  const chinese = han > size * 0.5
  const paras = rest.filter((b) => b.type === 'paragraph')
  const items = rest.filter((b) => b.type === 'listItem')
  const heads = rest.filter((b) => b.type === 'heading' && b.level === 2)
  const code = rest.some((b) => b.type === 'code')

  // verse: nearly everything is short lines, broken by hand
  const lines = paras.flatMap((b) => words(b).split('\n')).filter((l) => l.trim())
  const broken = paras.filter((b) => words(b).includes('\n')).length
  if (chinese && !items.length && !code && lines.length >= 4 && size <= 600 && broken * 2 > paras.length && lines.every((l) => Array.from(l.trim()).length <= 18)) return 'vertical'

  if (!heads.length && !items.length && !code && size <= 80 && rest.length <= 3) return 'quote'

  if (heads.length >= 3) {
    const numbered = heads.filter((h) => STEP_HEAD.test(words(h))).length
    if (HOW_TO.test(title) || numbered * 2 > heads.length && HOW_TO.test(text.slice(0, 200)) || heads.filter((h) => /步|step/i.test(words(h))).length >= 2) return 'steps'
    // notes: many short pieces under their headings
    if (items.length >= heads.length || size / heads.length < 160) return 'rail'
  }
  if (heads.length < 3 && !items.length && !code && size >= 300) return 'book'
  return null
}
