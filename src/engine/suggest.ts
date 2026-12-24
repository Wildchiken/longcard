import { isSpeaker } from './page/quotecard'
import { dayIn, isGreeting, scoreAfter, scoreIn } from './page/everyday'
import { amountIn, countStops, factsIn, soundIn } from './page/handy'
import { countNamed, thingsOf } from './page/modern'
import { talliesOf, WHEN } from './page/occasions'
import { speakers } from './page/talk'
import { wordsOf } from './parse'
import { FACT, SAYS } from './structure'
import type { Block } from './types'

export type Suggestion = 'steps' | 'rail' | 'vertical' | 'quote' | 'book' | 'talk' | 'list' | 'collage' | 'excerpt' | 'marked' | 'note' | 'letter' | 'diary' | 'review' | 'year' | 'invite' | 'recipe' | 'entry' | 'trip' | 'caption' | 'roll' | 'film' | 'tiles'

const HOW_TO = /教程|步骤|怎么|如何|指南|攻略|手把手|流程|做法|入门|how to|guide|tutorial|step/i
const STEP_HEAD = /^\s*(第?\s*[一二三四五六七八九十\d]+\s*步|step\s*\d+|\d{1,2}\s*[.、．)）])/i

const YEAR = /(?:19|20)\d\d|年|月|小结|总结|回顾|盘点|数字|\b(?:year|month|recap|review|numbers)\b/i
const ASKS = /邀请|请柬|请帖|诚邀|敬邀|恭请|恭候|请你来|请大家来|想请你|想请大家|光临|喜宴|喜酒|满月酒|乔迁|(?:我们|要)结婚|婚礼|生日(?:会|派对|宴)|\binvit(?:e|ed|ation)\b|\bjoin us\b/i

const DISH = /菜谱|食谱|做法|配方|\brecipe\b/i

const NAMES = /歌单|书单|片单|影单|节目单|曲目|剧单|听的歌|的歌$|读的书|看的(?:书|电影|剧|片)|playlist|reading list|watch ?list|songs|albums/i
const NEWS = /周报|日报|月报|[本这上下]周|今日|几件事|[二两三四五六七八九十\d]件事|要点|速览|简报|公告|通知|更新|\b(?:weekly|updates?|news|highlights|this week|release notes)\b/i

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
  const line = (b: Block | undefined) => (b && 'runs' in b && !b.quote ? wordsOf(b).trim() : '')
  const prose = rest.some((b) => b.type === 'paragraph' && Array.from(wordsOf(b)).length > 14) && !rest.some((b) => b.type === 'code' || b.type === 'table' || (b.type === 'heading' && b.level === 2))
  const coded = rest.some((b) => b.type === 'code' || b.type === 'table')
  // a word, and how it sounds
  if (title && !coded && size <= 500 && Array.from(title).length <= (/[\u3400-\u9fff]/.test(title) ? 8 : 22) && rest[0]?.type === 'paragraph' && soundIn(line(rest[0]).split('\n')[0])) return 'entry'
  const every = rest.filter((b) => (b.type === 'paragraph' || b.type === 'listItem') && !b.quote).flatMap((b) => wordsOf(b).split('\n')).filter((l) => l.trim())
  // how much of what, and what to do with it
  if (title && !coded) {
    const parts = every.filter((l) => amountIn(l)).length
    const steps = rest.filter((b) => b.type === 'listItem' && b.ordered && !b.depth).length
    if (parts >= 2 && (steps >= 2 || DISH.test(title) || rest.slice(0, 2).some((b) => b.type === 'paragraph' && factsIn(line(b))))) return 'recipe'
  }
  // hour after hour
  if (!coded && countStops(rest) >= 3 && countStops(rest) * 3 >= every.length) return 'trip'
  // names, one to a line, and whose they are
  if (title && !coded && !photos) {
    const named = countNamed(rest)
    if (named >= 3 && (NAMES.test(title) || named * 4 >= every.length * 3)) return 'roll'
    if (NAMES.test(title) && rest.filter((b) => b.type === 'listItem' && !b.depth && Array.from(wordsOf(b)).length <= 20).length >= 3) return 'roll'
    if (NEWS.test(title) && size <= 500 && thingsOf(blocks)) return 'tiles'
  }
  // "31 本书读完了", under "我的 2026"
  if (title && size <= 600 && !photos && YEAR.test(title)) {
    const parts = talliesOf(rest)
    const n = parts.filter((p) => 'tally' in p).length
    if (n >= 2 && n * 2 >= parts.length) return 'year'
  }
  // when and where, and somebody asked to come
  if (size <= 260 && !photos && WHEN.test(text) && ASKS.test(title + '\n' + text)) return 'invite'
  if (prose && size <= 1200) {
    // a film or a book, and what it was worth
    if (title && (scoreAfter(title) || [...rest.slice(0, 3), rest[rest.length - 1]].some((b) => b.type === 'paragraph' && scoreIn(line(b))))) return 'review'
    // "12月24日 小雪"
    if (photos < 2 && dayIn((title || line(rest[0])).split('\n')[0]) && Array.from(title || line(rest[0]).split('\n')[0]).length <= 24) return 'diary'
  }
  // "外婆：", and then somebody is spoken to
  if (prose && isGreeting(rest[0]) && rest[1]?.type === 'paragraph' && !SAYS.test(line(rest[1])) && /[你您]|\byour?\b/i.test(text) && (/^(?:亲爱的|敬爱的|尊敬的|dear\b)/i.test(line(rest[0])) || Array.from(line(rest[0])).length <= 6)) return 'letter'
  // one photograph, and a few words with it
  if (title && photos === 1 && !coded && size <= 160 && rest.slice(0, 2).some((b) => b.type === 'image') && rest.every((b) => b.type === 'image' || (b.type === 'paragraph' && !b.quote))) return size <= 36 ? 'film' : 'caption'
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
