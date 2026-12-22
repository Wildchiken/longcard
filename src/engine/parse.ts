import type { Token, Tokens } from 'marked'
import { parseImageRef } from './imageref'
import { isBreak, lexDocument } from './breaks'
import type { Block, Run } from './types'

type Style = Omit<Run, 'text'>

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', amp: '&', nbsp: ' ', copy: '©', middot: '·', mdash: '—', ndash: '–', hellip: '…', times: '×' }
const decode = (text: string) => text.replace(/&(?:#(\d{1,6})|(\w+));/g, (all, n?: string, name?: string) => (n ? String.fromCodePoint(Number(n)) : (ENTITIES[name!] ?? all)))

const HTML_STYLE: Record<string, keyof Style> = { b: 'bold', strong: 'bold', i: 'italic', em: 'italic', mark: 'mark', del: 'strike', s: 'strike' }

type InlineItem = Run | { image: { src: string; alt: string; size?: number; caption?: string } }

function inline(tokens: Token[] | undefined, style: Style, out: InlineItem[]) {
  if (!tokens) return
  // "snake\_case" comes in three pieces, but it is one word
  let open: Run | null = null
  for (const t of tokens) {
    const before: Run | null = open
    open = null
    switch (t.type) {
      case 'text':
      case 'escape': {
        const tt = t as Tokens.Text
        if (tt.tokens && tt.tokens.length) inline(tt.tokens, style, out)
        else if (before) (open = before).text += decode(tt.text)
        else if (tt.text) out.push((open = { ...style, text: decode(tt.text) }))
        break
      }
      case 'strong':
        inline((t as Tokens.Strong).tokens, { ...style, bold: true }, out)
        break
      case 'em':
        inline((t as Tokens.Em).tokens, { ...style, italic: true }, out)
        break
      case 'mark':
        inline((t as Tokens.Generic).tokens, { ...style, mark: true }, out)
        break
      case 'del':
        inline((t as Tokens.Del).tokens, { ...style, strike: true }, out)
        break
      case 'codespan':
        out.push({ ...style, code: true, text: decode((t as Tokens.Codespan).text) })
        break
      case 'link':
        inline((t as Tokens.Link).tokens, { ...style, link: true }, out)
        break
      case 'br':
        out.push({ ...style, text: '\n' })
        break
      case 'image': {
        const img = t as Tokens.Image
        const ref = parseImageRef(img.href)
        out.push({ image: ref ? { src: 'lc:' + ref.id, alt: img.text, size: ref.size, caption: ref.caption } : { src: img.href, alt: img.text } })
        break
      }
      case 'html': {
        const [, end, tag] = /^<(\/?)(\w+)/.exec(t.raw.toLowerCase()) ?? []
        if (tag === 'br') out.push({ ...style, text: '\n' })
        else if (HTML_STYLE[tag]) style = { ...style, [HTML_STYLE[tag]]: !end }
        break
      }
      default: {
        const raw = (t as { text?: string }).text
        if (raw) out.push({ ...style, text: decode(raw) })
      }
    }
  }
}

function trimRuns(runs: Run[]): Run[] {
  const r = runs.filter((x) => x.text.length > 0)
  while (r.length && !r[0].text.trim() && r[0].text !== '\n') r.shift()
  while (r.length && !r[r.length - 1].text.trim()) r.pop()
  if (r.length && /^[ \t]/.test(r[0].text)) r[0] = { ...r[0], text: r[0].text.replace(/^[ \t]+/, '') }
  return r
}

/** The words of a piece of HTML: the page cannot draw it, but it can say what it says. */
const htmlWords = (html: string) =>
  decode(
    html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<br\b[^>]*>|<\/(?:p|div|li|tr|h\d|summary)>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  )
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n')

/** Emit text blocks, splitting out images that sit inside a paragraph. */
function emitInline(
  tokens: Token[] | undefined,
  make: (runs: Run[]) => Block,
  quote: number,
  out: Block[],
) {
  const items: InlineItem[] = []
  inline(tokens, {}, items)
  let buf: Run[] = []
  const flush = () => {
    const runs = trimRuns(buf)
    if (runs.length) out.push(make(runs))
    buf = []
  }
  for (const it of items) {
    if ('image' in it) {
      flush()
      out.push({ type: 'image', ...it.image, quote })
    } else buf.push(it)
  }
  flush()
}

/** Which of the three levels each depth of heading gets. "###" with "####" under it are 2 and 3. */
export function levels(depths: number[]): (depth: number) => 1 | 2 | 3 {
  const under = [...new Set(depths)].filter((d) => d > 1).sort()
  const deep = under[under.length - 1] > 3
  return (d) => Math.min(3, deep && under.includes(d) ? under.indexOf(d) + 2 : d) as 1 | 2 | 3
}

type LevelOf = ReturnType<typeof levels>

function walk(tokens: Token[], quote: number, out: Block[], levelOf: LevelOf, depth = 0) {
  for (const t of tokens) {
    switch (t.type) {
      case 'heading': {
        const h = t as Tokens.Heading
        emitInline(h.tokens, (runs) => ({ type: 'heading', level: levelOf(h.depth), runs, quote }), quote, out)
        break
      }
      case 'paragraph':
        emitInline(
          (t as Tokens.Paragraph).tokens,
          (runs) => ({ type: 'paragraph', runs, quote }),
          quote,
          out,
        )
        break
      case 'text': {
        // bare text at block level (inside list items)
        const tt = t as Tokens.Text
        emitInline(
          tt.tokens ?? [{ type: 'text', raw: tt.raw, text: tt.text } as Tokens.Text],
          (runs) => ({ type: 'paragraph', runs, quote }),
          quote,
          out,
        )
        break
      }
      case 'blockquote':
        walk((t as Tokens.Blockquote).tokens, quote + 1, out, levelOf, depth)
        break
      case 'list': {
        const list = t as Tokens.List
        const start = typeof list.start === 'number' ? list.start : 1
        list.items.forEach((item, i) => {
          const from = out.length
          const own = item.tokens.filter((x) => x.type !== 'checkbox')
          for (const x of own) walk([x], quote, out, levelOf, x.type === 'list' ? depth + 1 : depth)
          // the first words of the item stand beside its mark
          const b = own[0]?.type === 'list' ? undefined : out[from]
          const words = b?.type === 'paragraph' || b?.type === 'heading'
          if (b && !words) return
          out.splice(from, words ? 1 : 0, {
            type: 'listItem',
            ordered: list.ordered,
            index: start + i,
            depth,
            task: item.task ? !!item.checked : null,
            runs: words ? b.runs : [],
            quote,
          })
        })
        break
      }
      case 'code':
        out.push({ type: 'code', text: (t as Tokens.Code).text, quote })
        break
      case 'hr':
        out.push({ type: 'hr', quote })
        break
      case 'html': {
        const text = htmlWords(t.raw)
        if (isBreak(t)) out.push({ type: 'pagebreak', quote })
        else if (text) out.push({ type: 'paragraph', runs: [{ text }], quote })
        break
      }
      case 'table': {
        const tb = t as Tokens.Table
        const pictures: Block[] = []
        const cell = (c: Tokens.TableCell) => {
          const items: InlineItem[] = []
          inline(c.tokens, {}, items)
          for (const it of items) if ('image' in it) pictures.push({ type: 'image', ...it.image, quote })
          return trimRuns(items.filter((it): it is Run => !('image' in it)))
        }
        out.push({ type: 'table', head: tb.header.map(cell), rows: tb.rows.map((r) => r.map(cell)), align: tb.align, quote }, ...pictures)
        break
      }
      default:
        break
    }
  }
}

/** With `addresses`, the first block of every paragraph, list item and so on knows its place in the text. */
export function parseMarkdown(src: string, addresses = false): Block[] {
  const { tokens } = lexDocument(src)
  const out: Block[] = []
  const levelOf = levels(tokens.flatMap((t) => (t.type === 'heading' ? [(t as Tokens.Heading).depth] : [])))
  tokens.forEach((t, i) => {
    if (addresses && t.type === 'list') {
      const list = t as Tokens.List
      const start = typeof list.start === 'number' ? list.start : 1
      list.items.forEach((item, k) => {
        const from = out.length
        walk([{ ...list, items: [item], start: list.ordered ? start + k : '' } as Token], 0, out, levelOf)
        if (out[from]) out[from].at = k ? `${i}.${k}` : String(i)
      })
      return
    }
    const from = out.length
    walk([t], 0, out, levelOf)
    if (addresses && out[from]) out[from].at = String(i)
  })
  return out
}

/** The words of a block, without what is only shown beside a picture. */
export function wordsOf(b: Block): string {
  if ('runs' in b) return b.runs.map((r) => r.text).join('')
  if (b.type === 'code') return b.text
  if (b.type === 'table') return [b.head, ...b.rows].map((row) => row.map((cell) => cell.map((r) => r.text).join('')).join('\t')).join('\n')
  return ''
}

export function docTitle(src: string): string {
  for (const line of src.split('\n')) {
    const t = line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // a picture has no words for a title
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^#+\s*/, '')
      .replace(/[*_=`>\\]/g, '')
      .trim()
    if (t && t !== '+++') return t.slice(0, 40)
  }
  return ''
}
