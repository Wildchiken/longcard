import { marked } from 'marked'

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
  const html = marked.parse(src, { gfm: true, breaks: true, async: false }) as string
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  clean(doc.body, imageUrl)
  marks(doc.body)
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
      if (tag === 'IMG' && a.name === 'alt') continue
      if (tag === 'IMG' && a.name === 'src') {
        const m = /^lc:([\w-]+)$/.exec(a.value)
        if (m) {
          out.setAttribute('data-lc', m[1])
          out.setAttribute('src', imageUrl(m[1]))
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

/** ==highlight== is not Markdown, so marked leaves it as text. */
function marks(root: Element) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const hits: Text[] = []
  while (walker.nextNode()) {
    const t = walker.currentNode as Text
    if (t.data.includes('==') && !t.parentElement?.closest('code,pre')) hits.push(t)
  }
  for (const t of hits) {
    const parts = t.data.split(/==([^=\n]+?)==/)
    if (parts.length < 3) continue
    const frag = root.ownerDocument.createDocumentFragment()
    parts.forEach((p, i) => {
      if (!p) return
      if (i % 2) frag.append(Object.assign(root.ownerDocument.createElement('mark'), { textContent: p }))
      else frag.append(p)
    })
    t.replaceWith(frag)
  }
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
  if (tag === 'IMG') return el.dataset.lc ? `![](lc:${el.dataset.lc})` : ''
  const inner = Array.from(el.childNodes).map(inline).join('')
  if (tag === 'CODE') return '`' + (el.textContent ?? '') + '`'
  if (tag === 'A') return el.getAttribute('href') ? `[${inner}](${el.getAttribute('href')})` : inner
  let out = inner
  if (tag === 'DEL' || tag === 'S' || tag === 'STRIKE') out = wrap(out, '~~')
  if (isMark(el)) out = wrap(out, '==')
  if (isItalic(el)) out = wrap(out, '*')
  if (isBold(el)) out = wrap(out, '**')
  return out
}

function inlineOf(nodes: Node[]) {
  const text = nodes.map(inline).join('')
  // a trailing <br> is how browsers keep an empty line open
  return text
    .replace(/\n+$/, '')
    .split('\n')
    .map((l) => escapeLineStart(l.replace(/\s+$/, '')))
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
