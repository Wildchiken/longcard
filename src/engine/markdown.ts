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

export const markdown = new Marked({
  gfm: true,
  breaks: true,
  extensions: [
    highlight,
    span('cjkStrong', 'strong', /^\*\*(?![\s*])((?:\\.|[^*\n\\]|\*(?!\*))*?(?:\\.|[^\s*\\]))\*\*(?!\*)/, '**'),
    span('cjkEm', 'em', /^\*(?![\s*])((?:\\.|[^*\n\\])*?(?:\\.|[^\s*\\]))\*(?!\*)/, '*'),
    span('cjkDel', 'del', /^~~(?![\s~])((?:\\.|[^~\n\\])*?(?:\\.|[^\s~\\]))~~(?!~)/, '~~'),
  ],
})
