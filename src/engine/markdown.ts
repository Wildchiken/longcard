import { Marked, type TokenizerAndRendererExtension, type Tokens } from 'marked'

// One Markdown reader for the editor and the picture.
//
// CommonMark's rule for closing marks does not suit Chinese: in
// "**重点：**正文" the closing ** follows punctuation and touches a letter, so
// it is taken as plain asterisks. Where a marked span starts or ends with
// punctuation, these rules read it as people mean it.

const PUNCT = /[\p{P}\p{S}]/u

function span(name: string, type: 'strong' | 'em' | 'del', re: RegExp, mark: string): TokenizerAndRendererExtension {
  return {
    name,
    level: 'inline',
    start: (src) => {
      const i = src.indexOf(mark)
      return i < 0 ? undefined : i
    },
    tokenizer(src) {
      const m = re.exec(src)
      if (!m) return undefined
      const chars = Array.from(m[1])
      if (!PUNCT.test(chars[0]) && !PUNCT.test(chars[chars.length - 1])) return undefined
      return { type, raw: m[0], text: m[1], tokens: this.lexer.inlineTokens(m[1]) }
    },
  }
}

/** ==highlight== is not CommonMark, but it is what people type. */
const highlight: TokenizerAndRendererExtension = {
  name: 'mark',
  level: 'inline',
  start: (src) => {
    const i = src.indexOf('==')
    return i < 0 ? undefined : i
  },
  tokenizer(src) {
    const m = /^==((?:\\.|[^=\n\\]|=(?!=))+?)==/.exec(src)
    if (!m) return undefined
    return { type: 'mark', raw: m[0], text: m[1], tokens: this.lexer.inlineTokens(m[1]) }
  },
  renderer(token) {
    return `<mark>${this.parser.parseInline((token as Tokens.Generic).tokens ?? [])}</mark>`
  },
}

/** The tags that mean something here. Anything else in < > is what somebody wrote: List<String>. */
const TAG = /^ {0,3}<(?:!--|\/?(?:a|b|big|blockquote|br|center|code|del|details|div|em|figcaption|figure|font|h[1-6]|hr|i|img|ins|kbd|li|mark|ol|p|pre|q|s|small|span|strike|strong|sub|summary|sup|table|tbody|td|tfoot|th|thead|tr|u|ul)(?=[\s/>]))/i

const unescape = (s: string) => s.replace(/\\([!-/:-@[-`{-~])/g, '$1')

/** One kind of line end. And "\\1. ", as an earlier version stored "1. ", put right: "1\\. ". */
export const source = (md: string) =>
  md
    .replace(/\r\n?/g, '\n')
    .replace(/^((?:[ \t]|>|[-*+][ \t]|\d+[.)][ \t])*)(#{1,6}[ \t]+)?\\(\d+)(?=[.)](?:\s|$))/gm, (_, a: string, h: string | undefined, n: string) => a + (h ? h + n : n + '\\'))

export const markdown = new Marked({
  gfm: true,
  breaks: true,
  // Where Markdown's own rules take something else than was meant. A rule that
  // returns undefined leaves the words alone, false asks the built-in rule.
  tokenizer: {
    /** "100~150 元，30~40 分钟": only two ~ strike out. */
    del(src) {
      const m = /^~~(?![\s~])((?:\\.|[^~\\]|~(?!~))*?(?:\\.|[^\s~\\]))~~(?!~)/.exec(src)
      return m ? { type: 'del', raw: m[0], text: m[1], tokens: this.lexer.inlineTokens(m[1]) } : undefined
    },
    /** An address ends where Chinese begins, or the next bold word: there is no space to end it. */
    url(src) {
      const m = /^(?:https?:\/\/|www\.)(?:\\[!-/:;=?@[-`{-~]|(?!\\<|\*\*|~~|`|==(?![\s=&])(?:\\.|[^=\n\\]|=(?!=))+?==(?!&)|\[(?:\\.|[^\]\\\n])*\]\()[!-;=?-~])+/i.exec(src)
      if (!m) return /^[\w.+-]+@/.test(src) ? false : undefined
      let raw = m[0]
      for (let cut = ''; cut !== raw; ) {
        cut = raw
        raw = raw.replace(/(?:\\?[.,;:!?'"*_~\]])+$/, '')
        if (raw.endsWith(')') && raw.split(')').length > raw.split('(').length) raw = raw.slice(0, -1)
      }
      const text = unescape(raw)
      return { type: 'link', raw, text, href: /^www/i.test(text) ? 'http://' + text : text, tokens: [{ type: 'text', raw, text }] }
    },
    /** Four spaces in front are an indent, not code. ``` still is. */
    code: () => undefined,
    /** A line of dashes makes a heading of a short line above it, not of a paragraph. */
    lheading: (src) => (/^[^\n]{0,31}[^\n，。；：、…]\n(?:={3,}|-{3,})[ \t]*(?:\n|$)/.test(src) ? false : undefined),
    tag: (src) => (src[0] === '<' && !TAG.test(src) ? undefined : false),
    html: (src) => (TAG.test(src) ? false : undefined),
    /** "[1]: https://…" at the end of an article is a line of it, unless some link asks for it. */
    def(src) {
      const label = /^ {0,3}\[((?:\\.|[^[\]\\])+)\]:/.exec(src)?.[1]
      if (!label) return undefined
      const all = this.lexer.tokens.map((t) => t.raw).join('') + src
      const note = /^(?:\d+$|\^)/.test(label)
      return all.includes(`][${label}]`) || (!note && all.split(`[${label}]`).length > 2) ? false : undefined
    },
  },
  extensions: [
    highlight,
    span('cjkStrong', 'strong', /^\*\*(?![\s*])((?:\\.|[^*\n\\]|\*(?!\*))*?(?:\\.|[^\s*\\]))\*\*(?!\*)/, '**'),
    span('cjkEm', 'em', /^\*(?![\s*])((?:\\.|[^*\n\\])*?(?:\\.|[^\s*\\]))\*(?!\*)/, '*'),
    span('cjkDel', 'del', /^~~(?![\s~])((?:\\.|[^~\n\\])*?(?:\\.|[^\s~\\]))~~(?!~)/, '~~'),
  ],
})
