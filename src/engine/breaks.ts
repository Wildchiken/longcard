import type { Token, Tokens } from 'marked'
import { markdown, source } from './markdown'

// Card breaks, set from the preview. Every block a break can go in front of
// has an address: "4" is the fourth thing in the text, "4.2" the third item of
// a list there. The parser hands addresses out, these functions find them
// again in the text.

/** A line holding only `+++` forces a new card; in code it is a line of the code. */
const BREAK = /^[ \t>]*(`{3,}|~{3,})[^`\n]*\n[\s\S]*?(?:^[ \t>]*\1[ \t]*$|$(?![\s\S]))|^[ \t]*\+\+\+[ \t]*$/gm
const PAGEBREAK_HTML = '<!--longcard:pagebreak-->'

/** The text with something in place of its breaks that Markdown can see. */
export const showBreaks = (src: string, html: string) => source(src).replace(BREAK, (found, fence?: string) => (fence ? found : `\n${html}\n`))

export const isBreak = (t: Token) => t.type === 'html' && (t as Tokens.HTML).text.includes('longcard:pagebreak')

export function lexDocument(src: string): { text: string; tokens: Token[] } {
  const text = showBreaks(src, PAGEBREAK_HTML)
  // blank lines are tokens too, but come and go with the title's "# "
  return { text, tokens: markdown.lexer(text).filter((t) => t.type !== 'space') }
}

const restore = (text: string) => text.replace(/\n*<!--longcard:pagebreak-->\n*/g, '\n\n+++\n\n').replace(/^\n+/, '')

/** Where the block with this address starts and ends in `text`. */
function locate(text: string, tokens: Token[], at: string): [number, number] | null {
  const [ti, li] = at.split('.').map(Number)
  let pos = 0
  for (let i = 0; i < tokens.length; i++) {
    const start = text.indexOf(tokens[i].raw, pos)
    if (start < 0) return null
    if (i < ti) {
      pos = start + tokens[i].raw.length
      continue
    }
    if (!li) return [start, start + tokens[i].raw.length]
    let p = start
    const items = (tokens[i] as Tokens.List).items ?? []
    for (let k = 0; k < items.length; k++) {
      const s = text.indexOf(items[k].raw, p)
      if (s < 0) return null
      if (k === li) return [s, s + items[k].raw.length]
      p = s + items[k].raw.length
    }
    return null
  }
  return null
}

/** Start a new card at this block. */
export function addBreak(src: string, at: string): string {
  const { text, tokens } = lexDocument(src)
  const where = locate(text, tokens, at)
  if (!where) return src
  return restore(text.slice(0, where[0]).trimEnd() + PAGEBREAK_HTML + text.slice(where[0]))
}

/** What the items of a list begin with: 1. and 1) are two lists, and so are - and *. */
const markOf = (list: Tokens.List) => /[.)*+-]/.exec(list.raw)?.[0]

/** Take a break out again. */
export function removeBreak(src: string, at: string): string {
  const { text, tokens } = lexDocument(src)
  const where = locate(text, tokens, at)
  if (!where || !isBreak(tokens[Number(at)])) return src
  // the two halves of a list grow back together without a gap
  const i = Number(at)
  const [a, b] = [tokens[i - 1], tokens[i + 1]] as (Tokens.List | undefined)[]
  const joined = a?.type === 'list' && b?.type === 'list' && markOf(a) === markOf(b) && !a.loose && !b.loose
  return restore(`${text.slice(0, where[0]).trimEnd()}${joined ? '\n' : '\n\n'}${text.slice(where[1]).replace(/^(?:[ \t]*\n)+/, '')}`)
}
