import { isSpeaker } from './page/quotecard'
import { speakers } from './page/talk'
import { wordsOf } from './parse'
import { FACT, SAYS } from './structure'
import type { Block } from './types'

export type Suggestion = 'steps' | 'rail' | 'vertical' | 'quote' | 'book' | 'talk' | 'list' | 'collage' | 'excerpt' | 'marked' | 'note'

const HOW_TO = /教程|步骤|怎么|如何|指南|攻略|手把手|流程|做法|入门|how to|guide|tutorial|step/i
const STEP_HEAD = /^\s*(第?\s*[一二三四五六七八九十\d]+\s*步|step\s*\d+|\d{1,2}\s*[.、．)）])/i

const TO_DO = /清单|待办|要带|必备|购物|采购|准备什么|打包|checklist|to-?do|packing|shopping/i

/**
 * The kind of page a text asks for, from its shape alone. Null when nothing
 * stands out: a wrong hint is worse than none.
 */
export function suggestStyle(blocks: Block[]): Suggestion | null {
  const title = blocks[0]?.type === 'heading' && blocks[0].level === 1 ? wordsOf(blocks[0]) : ''
  const rest = title ? blocks.slice(1) : blocks
  const text = rest.map(wordsOf).join('')
  const size = Array.from(text).length
  const photos = rest.filter((b) => b.type === 'image').length
  // more to look at than to read
  if (photos >= 2 && size / photos <= 110 && !rest.some((b) => b.type === 'code')) return 'collage'
  if (size < 8) return null
  const han = (text.match(/[\u3400-\u9fff]/g) ?? []).length
  const chinese = han > size * 0.5
  const paras = rest.filter((b) => b.type === 'paragraph')
  const items = rest.filter((b) => b.type === 'listItem')
  const heads = rest.filter((b) => b.type === 'heading' && b.level === 2)
  // nothing with code or a table in it is a poem, a quote or a shopping list
  const code = rest.some((b) => b.type === 'code' || b.type === 'table')

  const lines = paras.flatMap((b) => wordsOf(b).split('\n')).filter((l) => l.trim())
  // prices, times, things: lines to look something up in, not to recite
  const facts = lines.length > 2 && lines.filter((l) => /\d|^\p{Extended_Pictographic}/u.test(l)).length * 3 > lines.length

  // people talking: at least two of them, one more than once
  const who = speakers(rest)
  const turns = lines.map((l) => SAYS.exec(l)?.[1]).filter((name) => name && !FACT.test(name)).length
  if (who.length > 1 && !heads.length && lines.length >= 3 && turns > who.length) return 'talk'

  // things to tick off
  const short = items.filter((b) => Array.from(wordsOf(b)).length <= 30).length
  const tasks = items.filter((b) => b.type === 'listItem' && b.task !== null).length
  if (!code && items.length >= 3 && short * 4 >= items.length * 3 && paras.length * 2 <= items.length && (tasks * 2 > items.length || TO_DO.test(title) || (items.length >= 5 && heads.length < 3))) return 'list'

  // verse: nearly everything is short lines, broken by hand; the poet may stand alone
  const broken = paras.filter((b) => wordsOf(b).includes('\n')).length
  if (chinese && !items.length && !code && !facts && !who.length && lines.length >= 4 && size <= 600 && broken * 2 >= paras.length && lines.every((l) => Array.from(l.trim()).length <= 18)) return 'vertical'

  // from a book: the words and where they are from, and perhaps what one thinks of them
  if (!heads.length && !items.length && !code && !photos) {
    const from = rest.findIndex((b) => isSpeaker(b, b.quote))
    const said = rest[0]?.quote ? rest.findIndex((b) => !b.quote) : -1
    const own = from > 0 ? from + 1 : said
    if (own > 0 && own <= 8 && own < rest.length && size <= 800) return 'note'
    if (from > 0 && from === rest.length - 1) {
      if (size > 60 && paras.some((b) => b.type === 'paragraph' && b.runs.some((r) => r.mark))) return 'marked'
      if (size <= 180 && /[《“"]/.test(wordsOf(rest[from]))) return 'excerpt'
    }
  }

  if (!heads.length && !items.length && !code && !facts && size <= 80 && rest.length <= 3) return 'quote'

  if (heads.length >= 3) {
    const numbered = heads.filter((h) => STEP_HEAD.test(wordsOf(h))).length
    if (HOW_TO.test(title) || numbered * 2 > heads.length && HOW_TO.test(text.slice(0, 200)) || heads.filter((h) => /步|step/i.test(wordsOf(h))).length >= 2) return 'steps'
    // notes: many short pieces under their headings
    if (items.length >= heads.length || size / heads.length < 160) return 'rail'
  }
  if (heads.length < 3 && !items.length && !code && size >= 300) return 'book'
  return null
}
