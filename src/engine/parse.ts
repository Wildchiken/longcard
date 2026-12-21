import type { Token, Tokens } from 'marked'
import { parseImageRef } from './imageref'
import { isBreak, lexDocument } from './breaks'
import type { Block, Run } from './types'

type Style = Omit<Run, 'text'>

function decode(text: string) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}

type InlineItem = Run | { image: { src: string; alt: string; size?: number; caption?: string } }

function inline(tokens: Token[] | undefined, style: Style, out: InlineItem[]) {
  if (!tokens) return
  for (const t of tokens) {
    switch (t.type) {
      case 'text':
      case 'escape': {
        const tt = t as Tokens.Text
        if (tt.tokens && tt.tokens.length) inline(tt.tokens, style, out)
        else if (tt.text) out.push({ ...style, text: decode(tt.text) })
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
      case 'html':
        break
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
  return r
}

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

function walk(tokens: Token[], quote: number, out: Block[], depth = 0) {
  for (const t of tokens) {
    switch (t.type) {
      case 'heading': {
        const h = t as Tokens.Heading
        const level = Math.min(3, Math.max(1, h.depth)) as 1 | 2 | 3
        emitInline(h.tokens, (runs) => ({ type: 'heading', level, runs, quote }), quote, out)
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
        walk((t as Tokens.Blockquote).tokens, quote + 1, out, depth)
        break
      case 'list': {
        const list = t as Tokens.List
        const start = typeof list.start === 'number' ? list.start : 1
        list.items.forEach((item, i) => {
          const inner: Block[] = []
          walk(item.tokens.filter((x) => x.type !== 'list' && x.type !== 'checkbox'), quote, inner, depth)
          let first = true
          for (const b of inner) {
            if (first && (b.type === 'paragraph' || b.type === 'heading')) {
              out.push({
                type: 'listItem',
                ordered: list.ordered,
                index: start + i,
                depth,
                task: item.task ? !!item.checked : null,
                runs: b.runs,
                quote,
              })
            } else out.push(b)
            first = false
          }
          if (first) {
            out.push({
              type: 'listItem',
              ordered: list.ordered,
              index: start + i,
              depth,
              task: item.task ? !!item.checked : null,
              runs: [],
              quote,
            })
          }
          const nested = item.tokens.filter((x) => x.type === 'list')
          if (nested.length) walk(nested, quote, out, depth + 1)
        })
        break
      }
      case 'code':
        out.push({ type: 'code', text: (t as Tokens.Code).text, quote })
        break
      case 'hr':
        out.push({ type: 'hr', quote })
        break
      case 'html':
        if (isBreak(t)) out.push({ type: 'pagebreak', quote })
        break
      case 'table': {
        const tb = t as Tokens.Table
        const row = (cells: Tokens.TableCell[]) => {
          const runs: Run[] = []
          cells.forEach((c, i) => {
            if (i) runs.push({ text: '  ·  ' })
            const items: InlineItem[] = []
            inline(c.tokens, {}, items)
            for (const it of items) if (!('image' in it)) runs.push(it)
          })
          return runs
        }
        out.push({ type: 'paragraph', runs: row(tb.header).map((r) => ({ ...r, bold: true })), quote })
        for (const r of tb.rows) out.push({ type: 'paragraph', runs: row(r), quote })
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
  tokens.forEach((t, i) => {
    if (addresses && t.type === 'list') {
      const list = t as Tokens.List
      const start = typeof list.start === 'number' ? list.start : 1
      list.items.forEach((item, k) => {
        const from = out.length
        walk([{ ...list, items: [item], start: list.ordered ? start + k : '' } as Token], 0, out)
        if (out[from]) out[from].at = k ? `${i}.${k}` : String(i)
      })
      return
    }
    const from = out.length
    walk([t], 0, out)
    if (addresses && out[from]) out[from].at = String(i)
  })
  return out
}

/** Plain text of a document, used for font preloading and titles. */
export function plainText(blocks: Block[]): string {
  return blocks
    .map((b) => ('runs' in b ? b.runs.map((r) => r.text).join('') : b.type === 'code' ? b.text : b.type === 'image' ? (b.caption ?? '') : ''))
    .join('\n')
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
