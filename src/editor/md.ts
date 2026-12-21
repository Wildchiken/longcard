import { formatImageRef, parseImageRef } from '../engine/imageref'
import { markdown } from '../engine/markdown'

// The editor shows formatted text, the document is stored as Markdown.
// mdToHtml builds the editor's DOM from a document; domToMd reads it back.
// Only the structures the layout engine draws survive the round trip.

const PAGEBREAK_RE = /^[ \t]*\+\+\+[ \t]*$/gm

const KEEP = new Set([
  'P', 'H1', 'H2', 'H3', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'HR', 'PRE', 'CODE',
  'STRONG', 'B', 'EM', 'I', 'DEL', 'S', 'MARK', 'A', 'BR', 'IMG', 'INPUT',
])

/** Turn pasted or stored Markdown into clean editor HTML. */
export function mdToHtml(md: string, imageUrl: (id: string) => string = () => ''): string {
  const src = md.replace(/\r\n?/g, '\n').replace(PAGEBREAK_RE, '\n<hr data-break="1">\n')
  const html = markdown.parse(src, { async: false }) as string
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  clean(doc.body, imageUrl)
  // the newlines marked puts between blocks would become empty paragraphs
  for (const box of [doc.body, ...Array.from(doc.body.querySelectorAll('blockquote,ul,ol,li'))]) {
    for (const n of Array.from(box.childNodes)) if (n.nodeType === Node.TEXT_NODE && !n.textContent!.trim()) n.remove()
  }
  return doc.body.innerHTML
}

function clean(el: Element, imageUrl: (id: string) => string) {
  for (const child of Array.from(el.children)) {
    clean(child, imageUrl)
    let tag = child.tagName
    if (/^H[4-6]$/.test(tag)) tag = 'H3'
    if (tag === 'TABLE') {
      // tables become one paragraph per row, as in the picture
      const rows = Array.from(child.querySelectorAll('tr')).map((tr) =>
        Array.from(tr.children).map((c) => c.textContent?.trim() ?? '').join('　'),
      )
      child.replaceWith(...rows.map((r) => Object.assign(child.ownerDocument.createElement('p'), { textContent: r })))
      continue
    }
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
    const out = tag === child.tagName ? child : rename(child, tag)
    for (const a of Array.from(out.attributes)) {
      if (tag === 'A' && a.name === 'href' && !/^\s*javascript:/i.test(a.value)) continue
      if (tag === 'HR' && a.name === 'data-break') continue
      if (tag === 'LI' && a.name === 'data-task') continue
      if (tag === 'OL' && a.name === 'start') continue // a list a card break runs through
      if (tag === 'IMG' && /^(alt|data-(lc|size|cap))$/.test(a.name)) continue
      if (tag === 'IMG' && a.name === 'src') {
        const ref = parseImageRef(a.value)
        if (ref) {
          out.setAttribute('data-lc', ref.id)
          if (ref.size) out.setAttribute('data-size', String(ref.size))
          if (ref.caption) out.setAttribute('data-cap', ref.caption)
          out.setAttribute('src', imageUrl(ref.id))
        }
        continue
      }
      out.removeAttribute(a.name)
    }
    if (tag === 'IMG') out.setAttribute('contenteditable', 'false')
    if (tag === 'HR' && out.hasAttribute('data-break')) out.setAttribute('contenteditable', 'false')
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

const BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'UL', 'OL', 'HR', 'PRE', 'FIGURE', 'SECTION', 'ARTICLE'])

function escapeText(s: string) {
  return s
    .replace(/\u00a0/g, ' ')
    .replace(/[\\*_`[\]<~]/g, '\\$&')
    .replace(/==/g, '\\=\\=')
}

function escapeLineStart(line: string) {
  return line.replace(/^(\s*)(#{1,6}\s|>|[-+](?=\s)|\d+(?=[.)]\s))/, (_, sp, m) => sp + '\\' + m)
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

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeText((node as Text).data.replace(/\n/g, ' '))
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as HTMLElement
  const tag = el.tagName
  if (tag === 'BR') return '\n'
  if (tag === 'IMG') return el.dataset.lc ? `![](${formatImageRef({ id: el.dataset.lc, size: Number(el.dataset.size) || undefined, caption: el.dataset.cap })})` : ''
  const inner = Array.from(el.childNodes).map(inline).join('')
  if (tag === 'CODE') return '`' + (el.textContent ?? '') + '`'
  if (tag === 'A') return el.getAttribute('href') ? `[${inner}](${el.getAttribute('href')})` : inner
  let out = inner
  if (tag === 'DEL' || tag === 'S' || tag === 'STRIKE') out = wrap(out, '~~')
  if (isMark(el)) out = wrap(out, '==')
  if (isItalic(el)) out = wrap(out, '*')
  // bold inside bold would close the outer mark
  if (isBold(el) && !el.parentElement?.closest('b,strong')) out = wrap(out, '**')
  return out
}

function inlineOf(nodes: Node[]) {
  // two bold spans side by side are one: "**a****b**" cannot be read back
  const text = nodes
    .map(inline)
    .join('')
    .replace(/(`[^`]*`|\\.)|\*{4}/g, (_, keep?: string) => keep ?? '')
  // a trailing <br> is how browsers keep an empty line open
  return text
    .replace(/\n+$/, '')
    .split('\n')
    .map((l) => escapeLineStart(l.replace(/\s+$/, '').replace(/^ +/, '')))
    .join('\n')
}

function listItems(list: HTMLElement, depth: number): string {
  const ordered = list.tagName === 'OL'
  let n = Number(list.getAttribute('start')) || 1
  const pad = '   '.repeat(depth)
  const lines: string[] = []
  for (const li of Array.from(list.children)) {
    if (li.tagName !== 'LI') continue
    const own: Node[] = []
    const nested: HTMLElement[] = []
    for (const c of Array.from(li.childNodes)) {
      if (c instanceof HTMLElement && (c.tagName === 'UL' || c.tagName === 'OL')) nested.push(c)
      else if (c instanceof HTMLElement && c.tagName === 'P') own.push(...Array.from(c.childNodes), document.createElement('br'))
      else own.push(c)
    }
    const task = (li as HTMLElement).dataset.task
    const marker = (ordered ? `${n++}. ` : '- ') + (task ? `[${task === 'x' ? 'x' : ' '}] ` : '')
    const text = inlineOf(own).replace(/\n/g, '\n' + pad + '   ')
    lines.push(pad + marker + text)
    for (const l of nested) lines.push(listItems(l, depth + 1))
  }
  return lines.join('\n')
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
    if (!el || !BLOCKS.has(el.tagName)) {
      // a lone image stands as its own block
      if (el?.tagName === 'IMG' && el.dataset.lc) {
        flush()
        out.push(inline(el))
        continue
      }
      run.push(node)
      continue
    }
    flush()
    const tag = el.tagName
    if (/^H\d$/.test(tag)) {
      const level = Math.min(3, Number(tag[1]))
      const t = inlineOf(Array.from(el.childNodes)).replace(/\n/g, ' ').trim()
      if (t) out.push('#'.repeat(level) + ' ' + t)
    } else if (tag === 'BLOCKQUOTE') {
      const inner = blocks(el).join('\n\n')
      if (inner.trim()) out.push(inner.split('\n').map((l) => (l ? '> ' + l : '>')).join('\n'))
    } else if (tag === 'UL' || tag === 'OL') {
      const l = listItems(el, 0)
      if (l.trim()) out.push(l)
    } else if (tag === 'HR') {
      out.push(el.dataset.break ? '+++' : '---')
    } else if (tag === 'PRE') {
      out.push('```\n' + (el.textContent ?? '').replace(/\n$/, '') + '\n```')
    } else {
      // P, DIV and friends: a container if it holds blocks, else a paragraph
      const hasBlock = Array.from(el.children).some((c) => BLOCKS.has(c.tagName))
      if (hasBlock) out.push(...blocks(el))
      else {
        const t = inlineOf(Array.from(el.childNodes))
        if (t.trim()) out.push(t)
      }
    }
  }
  flush()
  return out
}

export function domToMd(root: Node): string {
  return blocks(root).join('\n\n')
}

/**
 * Plain text pasted from a web page or chat usually has one paragraph per
 * line. Markdown would join those lines, so give each its own paragraph
 * unless the text is clearly verse or a list of short lines.
 */
export function pastedText(text: string) {
  const t = text.replace(/\r\n?/g, '\n')
  if (t.includes('\n\n')) return t
  const lines = t.split('\n').filter((l) => l.trim())
  if (lines.length < 2) return t
  const long = lines.filter((l) => l.trim().length > 40).length
  return long >= lines.length / 3 ? lines.join('\n\n') : t
}

// ── pasting formatted text ─────────────────────────────────────

const INLINE_MARK = 'STRONG,B,EM,I,MARK,DEL,S'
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
export function pastedHtml(html: string, plain = ''): Pasted | null {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root = doc.body
  root.querySelectorAll('style,script,noscript,template,title,meta,link,svg,button,select,textarea,iframe,video,audio,canvas,[hidden],[aria-hidden="true"]').forEach((e) => e.remove())
  if (!root.textContent?.trim()) return null

  // Markdown copied from a code editor arrives as coloured text: read the source
  const semantic = root.querySelector('h1,h2,h3,h4,h5,h6,ul,ol,blockquote,strong,table')
  if (!semantic && /^(#{1,6} |> |[-*] |\d+\. |```)|\*\*[^*\n]+\*\*/m.test(plain)) return null

  wordLists(root)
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
    const block = BLOCKS.has(tag) || tag === 'LI'
    const holdsBlocks = !!el.querySelector('p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,table,section,article,hr')
    const weight = styleOf(el, 'font-weight')
    const plainWeight = !!weight && !/^bold/.test(weight) && !(Number(weight) >= 600)
    const inHeading = !!el.closest('h1,h2,h3,h4,h5,h6')
    // Google Docs wraps a whole document in a bold tag that is not bold
    if ((tag === 'B' || tag === 'STRONG') && (plainWeight || holdsBlocks || inHeading)) {
      unwrap(el)
      continue
    }
    if (!holdsBlocks && !inHeading && !['UL', 'OL', 'HR', 'BR', 'B', 'STRONG', 'TABLE', 'TBODY', 'THEAD', 'TR'].includes(tag)) {
      if (weight && !plainWeight) wrapContents(el, 'strong')
      if (/^(italic|oblique)/.test(styleOf(el, 'font-style')) && !['I', 'EM'].includes(tag)) wrapContents(el, 'em')
      const bg = styleOf(el, 'background-color') || styleOf(el, 'background')
      if (!block && tag !== 'MARK' && isHighlight(bg) && (el.textContent ?? '').length <= 160) wrapContents(el, 'mark')
      if (/line-through/.test(styleOf(el, 'text-decoration') + styleOf(el, 'text-decoration-line')) && !['DEL', 'S'].includes(tag)) wrapContents(el, 'del')
    }
    el.removeAttribute('style')
  }

  // tables: rows of data become one line each; tables used for layout fall away
  for (const table of Array.from(root.querySelectorAll('table')).reverse()) {
    const rows = Array.from(table.querySelectorAll('tr'))
    const data = rows.some((r) => r.children.length > 1) && !table.querySelector('h1,h2,h3,ul,ol,blockquote,pre,p + p')
    const out: Element[] = []
    for (const r of rows) {
      if (!data) {
        for (const c of Array.from(r.children)) {
          const d = doc.createElement('div')
          d.append(...Array.from(c.childNodes))
          out.push(d)
        }
        continue
      }
      const p = doc.createElement('p')
      p.textContent = Array.from(r.children).map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim()).join('　')
      if (p.textContent.trim()) out.push(p)
    }
    table.replaceWith(...out)
  }

  // blocks inside inline tags (a card that is one big link) step out of them
  for (const el of Array.from(root.querySelectorAll('*')).reverse()) {
    if (BLOCKS.has(el.tagName) || el.tagName === 'LI' || el.tagName === 'BR' || el.tagName === 'IMG') continue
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

  const md = domToMd(root)
    // the page sets its own indents
    .replace(/^[\u3000 ]+(?=\S)/gm, (m) => (m.includes('　') ? '' : m))
    .trim()
  if (!md) return null
  const kept = lost > 0 || images.length > 0 || root.querySelector('h1,h2,h3,h4,h5,h6,ul,ol,blockquote,pre,hr,img,a[href],code,' + INLINE_MARK) || /\S　\S/.test(md)
  if (!kept) return null
  let out = mdToHtml(md)
  // a few words out of a sentence go into the line where the caret is
  const box = doc.createElement('div')
  box.innerHTML = out
  if (box.children.length === 1 && box.firstElementChild!.tagName === 'P' && !box.querySelector('img')) out = box.firstElementChild!.innerHTML
  return { html: out, images, lost }
}
