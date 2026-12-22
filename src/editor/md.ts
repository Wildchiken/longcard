import { showBreaks } from '../engine/breaks'
import { formatImageRef, parseImageRef } from '../engine/imageref'
import { markdown } from '../engine/markdown'
import { levels } from '../engine/parse'
import { linesOf, plainLines, understand } from './read'

// The editor shows formatted text, the document is stored as Markdown.
// mdToHtml builds the editor's DOM from a document; domToMd reads it back.
// Only the structures the layout engine draws survive the round trip.

const KEEP = new Set([
  'P', 'H1', 'H2', 'H3', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'HR', 'PRE', 'CODE',
  'STRONG', 'B', 'EM', 'I', 'DEL', 'S', 'MARK', 'A', 'BR', 'IMG', 'INPUT',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
])

/** Turn pasted or stored Markdown into clean editor HTML. */
export const mdToHtml = (md: string, imageUrl: (id: string) => string = () => '') => mdToDom(md, imageUrl).innerHTML

function mdToDom(md: string, imageUrl: (id: string) => string = () => ''): HTMLElement {
  const html = markdown.parse(showBreaks(md, '<hr data-break="1">'), { async: false }) as string
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  threeLevels(doc.body)
  clean(doc.body, imageUrl)
  // the newlines marked puts between blocks would become empty paragraphs
  for (const box of [doc.body, ...Array.from(doc.body.querySelectorAll('blockquote,ul,ol,li,table,thead,tbody,tr'))]) {
    for (const n of Array.from(box.childNodes)) if (n.nodeType === Node.TEXT_NODE && /^\s*\n\s*$/.test(n.textContent!)) n.remove()
  }
  // a cell with nothing in it has no place for the caret
  for (const c of Array.from(doc.body.querySelectorAll('th,td'))) if (!c.childNodes.length) c.append(doc.createElement('br'))
  return doc.body
}

/** Six levels of headings become the three that are drawn. */
function threeLevels(root: Element) {
  const depth = (h: Element) => Number(h.tagName[1])
  const heads = Array.from(root.querySelectorAll('h1,h2,h3,h4,h5,h6'))
  const levelOf = levels(heads.filter((h) => !h.closest('blockquote')).map(depth))
  for (const h of heads) if (levelOf(depth(h)) !== depth(h)) rename(h, 'H' + levelOf(depth(h)))
}

function clean(el: Element, imageUrl: (id: string) => string) {
  for (const child of Array.from(el.children)) {
    clean(child, imageUrl)
    const tag = child.tagName
    if (tag === 'INPUT') {
      const li = child.closest('li')
      if (li) li.setAttribute('data-task', (child as HTMLInputElement).checked ? 'x' : ' ')
      child.remove()
      continue
    }
    if (!KEEP.has(tag)) {
      child.replaceWith(...Array.from(child.childNodes))
      continue
    }
    for (const a of Array.from(child.attributes)) {
      if (tag === 'A' && a.name === 'href' && !/^\s*javascript:/i.test(a.value)) continue
      if (tag === 'HR' && a.name === 'data-break') continue
      if (tag === 'LI' && a.name === 'data-task') continue
      if (tag === 'OL' && a.name === 'start') continue // a list a card break runs through
      if (/^T[HD]$/.test(tag) && a.name === 'align') continue
      if (tag === 'IMG' && /^(alt|data-(lc|size|cap))$/.test(a.name)) continue
      if (tag === 'IMG' && a.name === 'src') {
        const ref = parseImageRef(a.value)
        if (ref) {
          child.setAttribute('data-lc', ref.id)
          if (ref.size) child.setAttribute('data-size', String(ref.size))
          if (ref.caption) child.setAttribute('data-cap', ref.caption)
          child.setAttribute('src', imageUrl(ref.id))
        }
        continue
      }
      child.removeAttribute(a.name)
    }
  }
}

function rename(el: Element, tag: string) {
  const n = el.ownerDocument.createElement(tag)
  for (const a of Array.from(el.attributes)) n.setAttribute(a.name, a.value)
  n.append(...Array.from(el.childNodes))
  el.replaceWith(n)
  return n
}

// ── DOM → Markdown ─────────────────────────────────────────────

const BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'UL', 'OL', 'HR', 'PRE', 'TABLE', 'FIGURE', 'SECTION', 'ARTICLE'])
const TABLE_PARTS = new Set(['TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD'])

function escapeText(s: string) {
  return s
    .replace(/\u00a0/g, ' ')
    .replace(/[\\*_`[\]<~]|&(?=#?\w+;)/g, '\\$&')
    .replace(/==/g, '\\=\\=')
}

/** A line of text that begins like a list, a heading or a quote; or, under another, looks like the rule of a heading or a table. */
function escapeLineStart(line: string, i: number) {
  if (i && /^(?:-+|=+|[-:| ]*\|[-:| ]*)$/.test(line)) return '\\' + line
  return line.replace(/^(\s*)(#{1,6}(?=\s|$)|>|[-+](?=\s|$))/, '$1\\$2').replace(/^(\s*\d{1,9})(?=[.)](?:\s|$))/, '$1\\')
}

/** Move spaces out of a span so `** x**` never happens. */
function wrap(inner: string, mark: string) {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!
  return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : inner
}

function isBold(el: HTMLElement) {
  const w = el.style?.fontWeight
  return el.tagName === 'B' || el.tagName === 'STRONG' || w === 'bold' || Number(w) >= 600
}
function isItalic(el: HTMLElement) {
  return el.tagName === 'I' || el.tagName === 'EM' || el.style?.fontStyle === 'italic'
}
function isMark(el: HTMLElement) {
  const bg = el.style?.backgroundColor
  return el.tagName === 'MARK' || (!!bg && bg !== 'transparent' && bg !== 'inherit' && !/rgba\(.*,\s*0\)/.test(bg))
}

/** An address as Markdown can hold it. */
const address = (url: string) => url.trim().replace(/[\s()<>]/g, (c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))

/** More backticks around it than there are in it. */
const ticks = (s: string, least: number) => '`'.repeat(Math.max(least, ...(s.match(/`+/g) ?? []).map((t) => t.length + 1)))
function codeSpan(s: string) {
  const pad = /^`|`$/.test(s) ? ' ' : ''
  return s ? ticks(s, 1) + pad + s + pad + ticks(s, 1) : ''
}

/** The marks around an element, the inner ones first. */
const marksOf = (el: HTMLElement, italics: boolean) =>
  [
    /^(?:DEL|S|STRIKE)$/.test(el.tagName) && '~~',
    isMark(el) && '==',
    italics && isItalic(el) && '*',
    // bold inside bold would close the outer mark
    isBold(el) && !el.parentElement?.closest('b,strong') && '**',
  ].filter((m) => m !== false)

/** What stands in a line. The same mark side by side is one: "**a****b**" cannot be read back. */
function inlines(nodes: Node[], italics = true): string {
  const parts: { marks: string[]; text: string }[] = []
  for (const n of nodes) {
    const el = n.nodeType === Node.ELEMENT_NODE ? (n as HTMLElement) : null
    const code = el?.tagName === 'CODE'
    const marks = code ? ['`'] : el ? marksOf(el, italics) : []
    const text = code ? el.textContent!.replace(/\n/g, ' ') : inline(n, italics)
    const last = parts[parts.length - 1]
    if (marks.length && last?.marks.join() === marks.join()) last.text += text
    else if (text) parts.push({ marks, text })
  }
  return parts.map(({ marks, text }) => (marks[0] === '`' ? codeSpan(text) : marks.reduce(wrap, text))).join('')
}

function inline(node: Node, italics: boolean): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeText((node as Text).data.replace(/\n/g, ' '))
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as HTMLElement
  const tag = el.tagName
  if (tag === 'BR') return '\n'
  if (tag === 'IMG') {
    const src = el.getAttribute('src') ?? ''
    if (el.dataset.lc) return `![](${formatImageRef({ id: el.dataset.lc, size: Number(el.dataset.size) || undefined, caption: el.dataset.cap })})`
    return /^(?:https?:|data:image)/.test(src) ? `![${escapeText(el.getAttribute('alt') ?? '')}](${address(src)})` : ''
  }
  const inner = inlines(Array.from(el.childNodes), italics)
  if (tag === 'A') {
    const url = el.getAttribute('href')
    // an address that stands for itself is a link without any marks
    if (url && url === el.textContent && /^https?:\/\/[!-~]+$/.test(url) && !/^[!-~]/.test(el.nextSibling?.textContent ?? '')) return url
    return url ? `[${inner}](${address(url)})` : inner
  }
  // paragraphs in a cell or an item: each on its own line
  return BLOCKS.has(tag) || tag === 'LI' ? `\n${inner}\n` : inner
}

/** Does Markdown find the same words in it? */
function readsBack(md: string, nodes: Node[]): boolean {
  const box = document.createElement('div')
  box.innerHTML = markdown.parseInline(md, { async: false }) as string
  const bare = (s: string | null) => s!.replace(/\s/g, '')
  return bare(box.textContent) === bare(nodes.map((n) => n.textContent).join(''))
}

/** The lines of a paragraph, or of a cell, where <br> parts them. */
function lineOf(nodes: Node[], br = '\n') {
  let text = inlines(nodes)
  const fits = () => readsBack(text.trim().replace(/\n+/g, br), nodes)
  // italics can go wrong where they touch something, "*注：***重点**": the words matter more than the slant
  if (/(?<![*\\])\*(?!\*)|\*{3}|~{3}/.test(text) && !fits()) {
    const joined = (s: string) => s.replace(/(`[^`]*`|\\.)|\*{4}|~{4}/g, (_, keep?: string) => keep ?? '')
    text = joined(text)
    if (!fits()) text = joined(inlines(nodes, false))
  }
  // a trailing <br> is how browsers keep an empty line open
  return text
    .replace(/^\n+|\n+$/g, '')
    .split('\n')
    .map((l) => l.replace(/\s+$/, '').replace(/^ +/, ''))
}
const inlineOf = (nodes: Node[]) => lineOf(nodes).map(escapeLineStart).join('\n')

/** What code says, without what a web page writes beside it ("bash", "copy"). */
function codeOf(pre: Element): string {
  const code = pre.querySelectorAll('code')
  const text = (n: Node): string =>
    n.nodeName === 'BR' ? '\n' : n.nodeType === Node.TEXT_NODE ? (n as Text).data : Array.from(n.childNodes).map(text).join('') + (/^(?:DIV|P|LI)$/.test(n.nodeName) && n.nextSibling ? '\n' : '')
  return (code.length ? Array.from(code).map((c) => text(c).replace(/\n$/, '')) : [text(pre)]).join('\n').replace(/\n$/, '')
}

function fence(pre: Element) {
  const code = codeOf(pre)
  return `${ticks(code, 3)}\n${code}\n${ticks(code, 3)}`
}

/** The rows of a table. A cell that spans several leaves empty ones beside and under it. */
function gridOf(table: Element): (Element | null)[][] {
  const rows = Array.from(table.querySelectorAll('tr')).filter((r) => r.closest('table') === table)
  const grid: (Element | null | undefined)[][] = rows.map(() => [])
  rows.forEach((r, y) => {
    let x = 0
    for (const c of Array.from(r.children)) {
      while (grid[y][x] !== undefined) x++
      const [w, h] = ['colspan', 'rowspan'].map((a) => Math.min(Number(c.getAttribute(a)) || 1, 50))
      for (let j = 0; j < h && y + j < rows.length; j++) for (let i = 0; i < w; i++) grid[y + j][x + i] = i || j ? null : c
    }
  })
  const wide = Math.max(0, ...grid.map((r) => r.length))
  return grid.map((r) => Array.from({ length: wide }, (_, x) => r[x] ?? null))
}

function tableMd(table: Element): string {
  const grid = gridOf(table)
  if (!grid.length || !grid[0].length) return ''
  const rows = grid.map((r) => r.map((c) => (c ? lineOf(Array.from(c.childNodes), '<br>').filter(Boolean).join('<br>').replace(/\|/g, '\\|') : '')))
  if (!rows.flat().some(Boolean)) return ''
  const sides = grid[0].map((_, x) => grid.map((r) => r[x]?.getAttribute('align')).find((a) => a && /^(?:left|center|right)$/.test(a)))
  const rule = sides.map((a) => (a === 'right' ? '---:' : a === 'center' ? ':---:' : a ? ':---' : '---'))
  return [rows[0], rule, ...rows.slice(1)].map((r) => `| ${r.join(' | ')} |`).join('\n')
}

/** What an item holds, in its order: lines of text, lists, code. */
function itemParts(nodes: Node[]): string[] {
  const out: string[] = []
  let run: Node[] = []
  let loose = false
  const flush = () => {
    // dashes in an item are its words, not a rule
    const t = inlineOf(run).replace(/^(?=-(?: ?-)+$)/, '\\')
    // without an empty line, text after a list would be part of its last item
    if (t) out.push((loose ? '\n' : '') + t)
    if (t) loose = false
    run = []
  }
  for (const c of nodes) {
    const el = c instanceof HTMLElement && BLOCKS.has(c.tagName) ? c : null
    if (el && /^(?:UL|OL|PRE|BLOCKQUOTE|TABLE)$/.test(el.tagName)) {
      flush()
      const b = blockMd(el)
      // only a list from 1 on may follow words directly
      if (b.length) out.push((el.tagName === 'TABLE' || (out.length && el.getAttribute('start')) ? '\n' : '') + b.join('\n\n'))
      loose = el.tagName !== 'PRE'
    } else if (el?.querySelector('ul,ol,pre,blockquote,table')) {
      flush()
      out.push(...itemParts(Array.from(el.childNodes)))
    } else run.push(c)
  }
  flush()
  return out
}

/** Two lists in a row are one to Markdown, unless the second is written 1) 2) */
const isSecond = (list: Element): boolean => list.previousElementSibling?.tagName === 'OL' && !isSecond(list.previousElementSibling)

function listMd(list: HTMLElement): string {
  const ordered = list.tagName === 'OL'
  const dot = isSecond(list) ? ')' : '.'
  let n = Number(list.getAttribute('start') ?? 1)
  const items: { nodes: Node[]; task?: string }[] = []
  for (const c of Array.from(list.childNodes)) {
    if (c.nodeName === 'LI') items.push({ nodes: Array.from(c.childNodes), task: (c as HTMLElement).dataset.task })
    // Google Docs puts the lists of an item after it, not in it
    else if (c.textContent!.trim()) items.length ? items[items.length - 1].nodes.push(c) : items.push({ nodes: [c] })
  }
  return items
    .map(({ nodes, task }) => {
      const mark = ordered ? `${n++}${dot} ` : '- '
      const parts = itemParts(nodes)
      // a table cannot stand beside the mark
      if (parts[0]?.startsWith('\n')) parts.unshift('')
      return (mark + (task ? `[${task === 'x' ? 'x' : ' '}] ` : '') + parts.join('\n')).replace(/\n(?!\n|$)/g, '\n' + ' '.repeat(Math.max(3, mark.length)))
    })
    .join('\n')
}

/** One block as Markdown; a box of blocks gives several. */
function blockMd(el: HTMLElement): string[] {
  const tag = el.tagName
  const nodes = Array.from(el.childNodes)
  let md: string
  if (/^H\d$/.test(tag)) {
    // nothing after "# " is taken for a mark but another row of # at the end
    const t = lineOf(nodes).join(' ').trim().replace(/(^|\s)(#+)$/, '$1\\$2')
    md = t && '#'.repeat(Math.min(3, Number(tag[1]))) + ' ' + t
  } else if (tag === 'BLOCKQUOTE') {
    const inner = blocks(el).join('\n\n')
    md = inner.trim() && inner.split('\n').map((l) => (l ? '> ' + l : '>')).join('\n')
  } else if (tag === 'UL' || tag === 'OL') md = listMd(el)
  else if (tag === 'HR') md = el.dataset.break ? '+++' : '---'
  else if (tag === 'PRE') md = fence(el)
  else if (tag === 'TABLE') md = tableMd(el)
  // P, DIV and friends: a box if it holds blocks, else a paragraph
  else if (Array.from(el.children).some((c) => BLOCKS.has(c.tagName))) return blocks(el)
  else md = inlineOf(nodes)
  return md.trim() ? [md] : []
}

function blocks(parent: Node): string[] {
  const out: string[] = []
  let run: Node[] = []
  const flush = () => {
    const t = inlineOf(run)
    if (t.trim()) out.push(t)
    run = []
  }
  for (const node of Array.from(parent.childNodes)) {
    const el = node instanceof HTMLElement ? node : null
    // a lone image stands as its own block
    const lone = el?.tagName === 'IMG' && inline(el, true)
    if (!el || !(lone || BLOCKS.has(el.tagName))) {
      run.push(node)
      continue
    }
    flush()
    out.push(...(lone ? [lone] : blockMd(el)))
  }
  flush()
  return out
}

export function domToMd(root: Node): string {
  return blocks(root).join('\n\n')
}

// ── pasting plain text ─────────────────────────────────────────

/** Marks that only Markdown has. "- a" and "1. a" are not among them: everybody writes lists like that. */
const MARKDOWN =
  /^#{1,6} \S|^#{2,6}[^\s#]|^```|\*\*[^\s*][^*\n]*\*\*|~~[^\s~][^~\n]*~~|==[^\s=][^=\n]*==|(?<!`)`[^`\n]+`(?!`)|\]\((?:https?:|mailto:|data:|lc:|[/.#])|^ {0,3}\|?(?: *:?-+:? *\|)+ *(?::?-+:? *)?$|^> \S|^\s*[-*+] \[[ xX]\] /m
export const isMarkdown = (text: string) => MARKDOWN.test(text)

/** Plain text as Markdown, the way it was meant (see read.ts). `fresh`: the page is still empty. */
export function pastedText(text: string, fresh = false): string {
  const t = text
    .replace(/\r\n?|[\v\f\u2028\u2029]/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\0-\x08\x0e-\x1f\u200b\u2060\ufeff]/g, '')
  if (!isMarkdown(t)) return domToMd(understand(plainLines(t), fresh, true))
  // a reply under a line that was quoted is not a part of it
  const md = t.replace(/^(#{2,6})(?=[^\s#])/gm, '$1 ').replace(/^(>.*)\n(?=[^\s>])/gm, '$1\n\n')
  return domToMd(understand(linesOf(mdToDom(md)), fresh, !/\n[ \t]*\n/.test(t.trim())))
}

// ── pasting formatted text ─────────────────────────────────────

const INLINE_MARK = 'STRONG,B,EM,I,MARK,DEL,S'
/** Tags that end a line, as a <div> does, and the title of a Word document. */
const BOXES = 'main,header,footer,aside,nav,address,dl,dt,dd,figcaption,details,summary,center,form,fieldset,caption,p.MsoTitle'
const HAN = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/

/** A background that was chosen to stand out, not the page's own white or grey. */
function isHighlight(color: string) {
  const c = /rgba?\(([^)]+)\)/.exec(color)
  let rgb: number[]
  if (c) {
    const p = c[1].split(/[\s,/]+/).filter(Boolean).map(Number)
    if (p.length > 3 && p[3] < 0.1) return false
    rgb = p.slice(0, 3)
  } else {
    const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())
    if (!h) return /^(yellow|lime|cyan|aqua|pink|orange|gold)$/i.test(color.trim())
    const x = h[1].length === 3 ? h[1].replace(/./g, '$&$&') : h[1]
    rgb = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16))
  }
  return Math.max(...rgb) - Math.min(...rgb) > 40
}

const styleOf = (el: Element, name: string) =>
  new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, 'i').exec(el.getAttribute('style') ?? '')?.[1].trim() ?? ''

function wrapContents(el: Element, tag: string) {
  const w = el.ownerDocument.createElement(tag)
  w.append(...Array.from(el.childNodes))
  el.append(w)
}

function unwrap(el: Element) {
  el.replaceWith(...Array.from(el.childNodes))
}

/** Word writes lists as paragraphs with the bullet typed in. */
function wordLists(root: Element) {
  let list: Element | null = null
  for (const p of Array.from(root.querySelectorAll('p'))) {
    if (!/mso-list:\s*l\d/i.test(p.getAttribute('style') ?? '')) {
      list = null
      continue
    }
    let marker = ''
    for (const sp of Array.from(p.querySelectorAll('span'))) {
      if (/mso-list:\s*ignore/i.test(sp.getAttribute('style') ?? '')) {
        marker += sp.textContent
        sp.remove()
      }
    }
    const tag = /^\s*[\da-z一二三四五六七八九十]{1,3}[.)、）]/i.test(marker) ? 'OL' : 'UL'
    const doc = p.ownerDocument
    if (!list || list.tagName !== tag || list.nextElementSibling !== p) {
      list = doc.createElement(tag)
      p.before(list)
    }
    const li = doc.createElement('li')
    li.append(...Array.from(p.childNodes))
    list.append(li)
    p.remove()
  }
}

export interface Pasted {
  html: string
  /** pictures that came inside the text; `data-lc="paste-<n>"` in the html */
  images: string[]
  /** pictures left on another site: a web page may not read them */
  lost: number
}

/**
 * Formatted text from a web page, Word, a chat or a note app, reduced to what
 * the picture can show. Null when there is no formatting worth keeping, and
 * the plain text should be used instead.
 */
export function pastedHtml(html: string, plain = '', fresh = false): Pasted | null {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root = doc.body
  root.querySelectorAll('style,script,noscript,template,title,meta,link,svg,button,select,textarea,iframe,video,audio,canvas,[hidden],[aria-hidden="true"]').forEach((e) => e.remove())
  if (!root.textContent?.trim()) return null
  // a text file open in the browser is one big <pre>, but it is not code
  if (root.children.length === 1 && root.firstElementChild!.tagName === 'PRE' && !root.querySelector('code') && plain) return null

  // Markdown copied from a code editor arrives as coloured text: read the source
  const semantic = root.querySelector('h1,h2,h3,h4,h5,h6,ul,ol,blockquote,strong,table')
  if (!semantic && /^(#{1,6} |> |[-*] |\d+\. |```)|\*\*[^*\n]+\*\*/m.test(plain)) return null

  wordLists(root)
  for (const el of Array.from(root.querySelectorAll(BOXES))) {
    if (el.tagName === 'CAPTION') el.closest('table')?.before(el)
    rename(el, el.matches('.MsoTitle') ? 'H1' : 'DIV')
  }
  const images: string[] = []
  let lost = 0

  for (const el of Array.from(root.querySelectorAll('*'))) {
    const tag = el.tagName
    if (tag === 'IMG') {
      const src = el.getAttribute('src') ?? ''
      const own = el.getAttribute('data-lc')
      if (own && /^[\w-]+$/.test(own)) continue
      if (/^data:image\//i.test(src)) el.setAttribute('data-lc', 'paste-' + (images.push(src) - 1))
      else {
        // tracking dots and emoji pictures are no loss
        const w = Number(el.getAttribute('width')) || parseFloat(styleOf(el, 'width')) || 999
        if (w > 48 && (src || el.getAttribute('data-src'))) lost++
        el.remove()
      }
      continue
    }
    if (el.closest('pre')) continue
    const block = BLOCKS.has(tag) || tag === 'LI' || TABLE_PARTS.has(tag)
    const holdsBlocks = !!el.querySelector('p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,table,section,article,hr')
    const weight = styleOf(el, 'font-weight')
    const plainWeight = !!weight && !/^bold/.test(weight) && !(Number(weight) >= 600)
    const inHeading = !!el.closest('h1,h2,h3,h4,h5,h6')
    // Google Docs wraps a whole document in a bold tag that is not bold
    if ((tag === 'B' || tag === 'STRONG') && (plainWeight || holdsBlocks || inHeading)) {
      unwrap(el)
      continue
    }
    if (!holdsBlocks && !inHeading && !['UL', 'OL', 'HR', 'BR', 'B', 'STRONG', 'TABLE', 'TBODY', 'THEAD', 'TR', 'TH'].includes(tag)) {
      if (weight && !plainWeight) wrapContents(el, 'strong')
      if (/^(italic|oblique)/.test(styleOf(el, 'font-style')) && !['I', 'EM'].includes(tag)) wrapContents(el, 'em')
      const bg = styleOf(el, 'background-color') || styleOf(el, 'background')
      if (!block && tag !== 'MARK' && isHighlight(bg) && (el.textContent ?? '').length <= 160) wrapContents(el, 'mark')
      if (/line-through/.test(styleOf(el, 'text-decoration') + styleOf(el, 'text-decoration-line')) && !['DEL', 'S'].includes(tag)) wrapContents(el, 'del')
    }
    el.removeAttribute('style')
  }

  // a table that only holds the page together falls away; the inner ones go first
  for (const table of Array.from(root.querySelectorAll('table')).reverse()) {
    const cells = Array.from(table.querySelectorAll('th,td'))
    const rows = Array.from(table.querySelectorAll('tr'))
    const text = (c: Element) => c.textContent!.replace(/\s+/g, ' ').trim()
    const data =
      rows.some((r) => r.children.length > 1) &&
      !table.querySelector('table,h1,h2,h3,blockquote,pre') &&
      (!table.querySelector('ul,ol,p + p,div + div') || (rows.length > 1 && cells.every((c) => text(c).length <= 120)))
    if (data) continue
    table.replaceWith(
      ...cells
        .filter((c) => c.closest('table') === table)
        .map((c) => {
          const d = doc.createElement('div')
          d.append(...Array.from(c.childNodes))
          return d
        }),
    )
  }

  // blocks inside inline tags (a card that is one big link) step out of them
  for (const el of Array.from(root.querySelectorAll('*')).reverse()) {
    if (BLOCKS.has(el.tagName) || TABLE_PARTS.has(el.tagName) || el.tagName === 'LI' || el.tagName === 'BR' || el.tagName === 'IMG') continue
    if (!KEEP.has(el.tagName) || el.querySelector('p,div,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,pre,section,article,hr')) unwrap(el)
  }
  // a mark inside the same mark says nothing new
  for (const el of Array.from(root.querySelectorAll(INLINE_MARK))) {
    const same = el.matches('strong,b') ? 'strong,b' : el.matches('em,i') ? 'em,i' : el.matches('del,s') ? 'del,s' : 'mark'
    if (el.parentElement?.closest(same)) unwrap(el)
  }
  root.normalize()

  // line breaks in the source are only spaces, and between Chinese not even that
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const t = walker.currentNode as Text
    if (t.parentElement?.closest('pre')) continue
    t.data = t.data.replace(/\u200b|\ufeff/g, '').replace(/[ \t]*[\r\n][ \t\r\n]*/g, (m, at: number, all: string) => {
      const a = all[at - 1]
      const b = all[at + m.length]
      return a && b && HAN.test(a) && HAN.test(b) ? '' : ' '
    }).replace(/[ \t]{2,}/g, ' ')
  }

  threeLevels(root)
  const md = domToMd(root)
    // the page sets its own indents
    .replace(/^[\u3000 ]+(?=\S)/gm, (m) => (m.includes('　') ? '' : m))
    .trim()
  if (!md) return null
  const kept = lost > 0 || images.length > 0 || root.querySelector('h1,h2,h3,ul,ol,blockquote,pre,hr,table,img,a[href],code,' + INLINE_MARK)
  if (!kept) return null
  const box = mdToDom(md)
  // a few words out of a sentence go into the line where the caret is
  const only = box.children.length === 1 && box.firstElementChild!.tagName === 'P' && !box.querySelector('img,br')
  return { html: only ? box.firstElementChild!.innerHTML : mdToHtml(domToMd(understand(linesOf(box), fresh, false))), images, lost }
}
