// Formatting, line by line. The browsers' own commands glue paragraphs together
// when several are chosen, change their order, or leave styles behind; so this
// works on the page itself. It may, because undo is the app's own
// (store/history.ts) and only looks at the text that comes out.

export type Tag = 'P' | 'H1' | 'H2' | 'H3'
export type ListKind = 'UL' | 'OL' | 'TASK'

/** The selection, if it is in this box. */
export function selectionIn(root: HTMLElement): Range | null {
  const sel = getSelection()
  if (!sel?.rangeCount) return null
  const r = sel.getRangeAt(0)
  return root.contains(r.commonAncestorContainer) ? r : null
}

const elementOf = (n: Node | null) => (n instanceof HTMLElement ? n : (n?.parentElement ?? null))
const isList = (el: Element | null | undefined): el is HTMLElement => /^[UO]L$/.test(el?.tagName ?? '')
export const isPhoto = (el: Element) => !el.textContent!.trim() && !!el.querySelector('img')
export const isEmpty = (el: Element) => !el.textContent!.trim() && !el.querySelector('img,ul,ol,table,pre')

export function emptyLine(tag = 'p') {
  const p = document.createElement(tag)
  p.append(document.createElement('br'))
  return p
}

// ── lines ──

/** Paragraphs, headings and the items of lists; not what is in a table or in code. */
function allLines(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>('p,h1,h2,h3,li,div')).filter((el) => {
    if (el.closest('table,pre')) return false
    return el.tagName === 'LI' || (!el.parentElement!.closest('li') && !el.querySelector('p,h1,h2,h3,li,div,table,pre,ul,ol,blockquote'))
  })
}

/** The part of a line that is its own: not the lists inside an item. */
export function ownRange(line: HTMLElement) {
  const r = document.createRange()
  r.selectNodeContents(line)
  const inner = line.tagName === 'LI' && line.querySelector(':scope > ul, :scope > ol')
  if (inner) r.setEndBefore(inner)
  return r
}

/** The lines a selection touches. One of which it only touches the edge does not count. */
export function linesOf(root: HTMLElement, sel = selectionIn(root)): HTMLElement[] {
  if (!sel) return []
  if (sel.collapsed && sel.startContainer !== root) {
    const el = elementOf(sel.startContainer)
    const line = el?.closest('table,pre') ? null : (el?.closest<HTMLElement>('li') ?? el?.closest<HTMLElement>('p,h1,h2,h3,div'))
    if (line && line !== root && root.contains(line)) return [line]
  }
  const found = allLines(root).filter((line) => {
    const own = ownRange(line)
    return sel.compareBoundaryPoints(Range.END_TO_START, own) <= 0 && sel.compareBoundaryPoints(Range.START_TO_END, own) >= 0
  })
  if (found.length > 1) {
    const last = ownRange(found[found.length - 1])
    if (last.toString()) last.setEnd(sel.endContainer, sel.endOffset)
    if (!last.toString() && found[found.length - 1].textContent) found.pop()
  }
  if (found.length > 1) {
    const first = ownRange(found[0])
    if (first.toString()) first.setStart(sel.startContainer, sel.startOffset)
    if (!first.toString() && found[0].textContent) found.shift()
  }
  return found
}

// ── changing them ──

/** What has taken the place of what. */
type Swaps = Map<Node, Node>

const sizeOf = (n: Node) => (n instanceof Text ? n.data.length : n.childNodes.length)

/** Change the lines that are chosen, and leave the selection on the same words. */
function change(root: HTMLElement, f: (lines: HTMLElement[], swaps: Swaps) => void): boolean {
  const r = selectionIn(root)
  const lines = linesOf(root, r).filter((l) => !isPhoto(l))
  if (!r || !lines.length) return false
  const [from, i, to, j] = [r.startContainer, r.startOffset, r.endContainer, r.endOffset]
  const swaps: Swaps = new Map()
  f(lines, swaps)
  const now = (n: Node): Node => (swaps.has(n) ? now(swaps.get(n)!) : n)
  const held = (n: Node, offset: number, end: boolean): [Node, number] => {
    n = now(n)
    if (n !== root && root.contains(n) && !/^(?:[UO]L|BLOCKQUOTE)$/.test(n.nodeName)) return [n, Math.min(offset, sizeOf(n))]
    const line = now(lines[end ? lines.length - 1 : 0])
    return [line, end ? sizeOf(line) : 0]
  }
  const [a, b] = [held(from, i, false), held(to, j, true)]
  getSelection()!.setBaseAndExtent(...a, ...b)
  return true
}

function retag(el: HTMLElement, tag: string, swaps: Swaps) {
  if (el.tagName === tag) return el
  const to = document.createElement(tag)
  to.append(...Array.from(el.childNodes))
  el.replaceWith(to)
  swaps.set(el, to)
  return to
}

// ── lists, as rows: each item with its depth ──

interface Row {
  el: HTMLElement
  /** -1: it stands in no list */
  depth: number
  list: 'UL' | 'OL'
  /** where a numbered list begins to count */
  start?: number
}

const plain = (el: HTMLElement): Row => ({ el, depth: -1, list: 'UL' })

/** The items of a list in their order. The lists inside them are taken out. */
function rowsOf(list: HTMLElement, depth = 0): Row[] {
  const kind = list.tagName as Row['list']
  return Array.from(list.children).flatMap((el, i) => {
    // Google Docs puts the lists of an item after it, not in it
    if (isList(el)) return rowsOf(el, depth + 1)
    const inner = Array.from(el.querySelectorAll<HTMLElement>(':scope > ul, :scope > ol'))
    const rows = inner.flatMap((l) => rowsOf(l, depth + 1))
    inner.forEach((l) => l.remove())
    const start = !depth && !i && kind === 'OL' ? Number(list.getAttribute('start') ?? 1) : undefined
    return [{ el: el as HTMLElement, depth, list: kind, start }, ...rows]
  })
}

/** Rows as the page has them. After a paragraph the numbers go on, after a heading they begin again. */
function pageOf(rows: Row[]): HTMLElement[] {
  const out: HTMLElement[] = []
  let open: HTMLElement[] = []
  let n = 0
  for (const { el, depth, list, start } of rows) {
    if (depth < 0) {
      open = []
      if (/^H\d$/.test(el.tagName)) n = 0
      out.push(el)
      continue
    }
    const d = Math.min(depth, open.length)
    open.length = Math.min(open.length, d + 1)
    const apart = !d && start !== undefined && start !== n + 1
    if (open[d]?.tagName !== list || apart) {
      open.length = d
      open[d] = document.createElement(list)
      if (d) open[d - 1].lastElementChild!.append(open[d])
      else {
        out.push(open[d])
        if (list === 'OL') {
          n = (start ?? n + 1) - 1
          if (n) open[d].setAttribute('start', String(n + 1))
        }
      }
    }
    open[d].append(el)
    if (!d && list === 'OL') n++
  }
  return out
}

/** Write a stretch of the page again, with other rows. `join`: together with the lists right beside it. */
function rework(root: HTMLElement, lines: HTMLElement[], f: (rows: Row[]) => Row[], join = false) {
  for (const box of new Set(lines.map((l) => l.parentElement!.closest('blockquote') ?? root))) {
    const tops = Array.from(box.children).filter((c) => lines.some((l) => c.contains(l)))
    let first = tops[0]
    let last = tops[tops.length - 1]
    if (join && isList(first.previousElementSibling)) first = first.previousElementSibling
    if (join && isList(last.nextElementSibling)) last = last.nextElementSibling
    const run: Element[] = [first]
    while (run[run.length - 1] !== last) run.push(run[run.length - 1].nextElementSibling!)
    const next = last.nextSibling
    const now = pageOf(f(run.flatMap((el) => (isList(el) ? rowsOf(el) : [plain(el as HTMLElement)]))))
    run.forEach((el) => el.remove())
    now.forEach((el) => box.insertBefore(el, next))
  }
}

/** Open a list before or behind an item, with those inside it, for something else to stand there. */
export function splitList(li: HTMLElement, after: boolean, mark: HTMLElement) {
  let list = li.parentElement!
  for (let up; (up = list.parentElement!.closest<HTMLElement>('ul,ol')); ) list = up
  const [box, next] = [list.parentElement!, list.nextSibling]
  const rows = rowsOf(list)
  const i = rows.findIndex((r) => r.el === li)
  let end = i + 1
  while (rows[end]?.depth > rows[i].depth) end++
  rows.splice(after ? end : i, 0, plain(mark))
  // an empty item was only the place where it was wanted
  if (isEmpty(li)) rows.splice(rows.findIndex((r) => r.el === li), 1)
  list.remove()
  pageOf(rows).forEach((el) => box.insertBefore(el, next))
}

/** An item without its list. */
function outOf(li: HTMLElement, swaps: Swaps): HTMLElement[] {
  const blocks: HTMLElement[] = []
  let line: HTMLElement | null = null
  for (const n of Array.from(li.childNodes)) {
    if (n instanceof HTMLElement && /^(?:P|H\d|DIV|PRE|TABLE|BLOCKQUOTE)$/.test(n.tagName)) {
      blocks.push(n)
      line = null
      continue
    }
    if (!line) blocks.push((line = document.createElement('p')))
    line.append(n)
  }
  if (!blocks.length) blocks.push(emptyLine())
  swaps.set(li, blocks[0])
  return blocks
}

/** Out of their quotes; what is left of those stays quoted. */
function unquote(lines: HTMLElement[]) {
  for (let quotes: Set<Element>; (quotes = new Set(lines.flatMap((l) => l.closest('blockquote') ?? []))).size; )
    for (const quote of quotes) {
      const out: Element[] = []
      let rest: Element | null = null
      for (const c of Array.from(quote.children)) {
        if (lines.some((l) => c.contains(l))) {
          out.push(c)
          rest = null
        } else {
          if (!rest) out.push((rest = document.createElement('blockquote')))
          rest.append(c)
        }
      }
      quote.replaceWith(...out)
    }
}

/** Body text or a heading. */
export const setBlock = (root: HTMLElement, tag: Tag) =>
  change(root, (lines, swaps) => {
    unquote(lines)
    rework(root, lines, (rows) => {
      let start: number | undefined
      return rows.flatMap((row) => {
        if (!lines.includes(row.el)) {
          // the first number of a list stays when its first item goes
          const r = row.depth === 0 && start !== undefined ? { ...row, start } : row
          start = undefined
          return [r]
        }
        start ??= row.start
        const [first, ...rest] = row.depth < 0 ? [row.el] : outOf(row.el, swaps)
        return [retag(first, tag, swaps), ...rest].map(plain)
      })
    })
  })

export const kindOf = (line: HTMLElement): ListKind | null => (line.tagName !== 'LI' ? null : line.dataset.task ? 'TASK' : (line.parentElement?.tagName as 'UL' | 'OL'))

/** Items of such a list; or, when all of them are that already, body text again. */
export function toggleList(root: HTMLElement, kind: ListKind): boolean {
  const lines = linesOf(root).filter((l) => !isPhoto(l))
  if (lines.length && lines.every((l) => kindOf(l) === kind)) return setBlock(root, 'P')
  return change(root, (lines, swaps) =>
    rework(
      root,
      lines,
      (rows) => {
        const list = kind === 'OL' ? 'OL' : 'UL'
        const mine = rows.map((r) => lines.includes(r.el))
        return rows.map((row, i) => {
          // a list right behind one that has just been made goes on with it
          if (!mine[i]) return i && mine[i - 1] && row.list === list ? { ...row, start: undefined } : row
          const el = row.depth < 0 ? retag(row.el, 'LI', swaps) : row.el
          if (kind === 'TASK') el.dataset.task ||= ' '
          else delete el.dataset.task
          return { el, depth: Math.max(0, row.depth), list, start: row.list === list ? row.start : undefined }
        })
      },
      true,
    ),
  )
}

/** Items one step in or out, each with its own list. */
export const indent = (root: HTMLElement, by: 1 | -1) =>
  change(root, (lines) => {
    if (!lines.some((l) => l.tagName === 'LI')) return
    rework(root, lines, (rows) => {
      /** the depth of the item whose list moves along with it, how far that one went, and the depth of the row above */
      let under = -1
      let far = 0
      let above = -1
      /** the lists that are open there, by depth */
      let open: Row['list'][] = []
      return rows.map((row) => {
        if (row.depth < 0) {
          under = above = -1
          open = []
          return row
        }
        if (under < 0 || row.depth <= under) {
          under = lines.includes(row.el) ? row.depth : -1
          far = under < 0 ? 0 : Math.max(0, Math.min(row.depth + by, above + 1)) - row.depth
        }
        const depth = Math.min(row.depth + far, above + 1)
        const list = (depth !== row.depth && open[depth]) || row.list
        open = [...open.slice(0, depth), list]
        above = depth
        return { ...row, depth, list }
      })
    })
  })

/** Quoted, or not any more. Quotes that come to stand side by side are one. */
export const toggleQuote = (root: HTMLElement) =>
  change(root, (lines, swaps) => {
    if (lines.every((l) => l.closest('blockquote'))) return unquote(lines)
    const tops = Array.from(root.children).filter((c) => lines.some((l) => c.contains(l)))
    const pour = (from: Element, to: Element) => {
      to.append(...Array.from(from.childNodes))
      from.remove()
    }
    for (const top of tops as HTMLElement[]) {
      const el = /^H\d$/.test(top.tagName) ? retag(top, 'P', swaps) : top
      let quote = el
      if (el.tagName !== 'BLOCKQUOTE') {
        quote = document.createElement('blockquote')
        el.before(quote)
        quote.append(el)
      }
      const [prev, next] = [quote.previousElementSibling, quote.nextElementSibling]
      if (prev?.tagName === 'BLOCKQUOTE') {
        pour(quote, prev)
        quote = prev as HTMLElement
      }
      if (next?.tagName === 'BLOCKQUOTE') pour(next, quote)
    }
  })

/**
 * A heading buried in running text ("……降临二如果我是一个人类……"): the words that
 * are chosen get a line of their own, and what stood around them stays body text.
 */
export function liftOut(root: HTMLElement, tag: Tag): boolean {
  const r = selectionIn(root)
  const [line, more] = linesOf(root, r)
  if (!r || r.collapsed || more || !line || !/^(?:P|DIV)$/.test(line.tagName)) return false
  const [before, after] = [ownRange(line), ownRange(line)]
  before.setEnd(r.startContainer, r.startOffset)
  after.setStart(r.endContainer, r.endOffset)
  if (!before.toString().trim() && !after.toString().trim()) return false
  const title = document.createElement(tag)
  title.textContent = r
    .toString()
    .trim()
    .replace(/[，,。：:；;]+$/, '')
    .replace(/^([一二三四五六七八九十]{1,2})(?=[\u4e00-\u9fff])(?![个件次种些点年月天位条只本张场段步层句类])/, '$1、')
  const rest = document.createElement('p')
  rest.append(after.extractContents())
  r.deleteContents()
  // no line begins or ends with what stood between it and the heading
  for (let n; (n = rest.firstChild) && (n.nodeName === 'BR' || !(n.textContent = n.nodeType === Node.TEXT_NODE ? n.textContent!.replace(/^[\s，,。：:；;]+/, '') : n.textContent)); ) n.remove()
  while (line.lastChild && (line.lastChild.nodeName === 'BR' || !line.lastChild.textContent!.trim())) line.lastChild.remove()
  line.after(title, ...(rest.textContent!.trim() || rest.querySelector('img') ? [rest] : []))
  if (isEmpty(line)) line.remove()
  getSelection()!.selectAllChildren(title)
  getSelection()!.collapseToEnd()
  return true
}

// ── bold and highlight ──

const INLINE = { b: 'b,strong', mark: 'mark' }

const unwrap = (el: Element) => el.replaceWith(...Array.from(el.childNodes))

/** The parts of the selection, one in each line or cell. Headings are bold as they are. */
function partsOf(root: HTMLElement, sel: Range, tag: keyof typeof INLINE) {
  return Array.from(root.querySelectorAll<HTMLElement>('p,h1,h2,h3,li,div,td,th')).flatMap((el) => {
    if (el.closest(tag === 'b' ? 'pre,h1,h2,h3' : 'pre') || el.querySelector(':scope > p, :scope > div')) return []
    const own = ownRange(el)
    if (sel.compareBoundaryPoints(Range.START_TO_END, own) <= 0 || sel.compareBoundaryPoints(Range.END_TO_START, own) >= 0) return []
    if (sel.compareBoundaryPoints(Range.START_TO_START, own) > 0) own.setStart(sel.startContainer, sel.startOffset)
    if (sel.compareBoundaryPoints(Range.END_TO_END, own) < 0) own.setEnd(sel.endContainer, sel.endOffset)
    return own.toString().trim() ? [{ el, part: own }] : []
  })
}

function textsIn(el: Element) {
  const all: Text[] = []
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) all.push(n as Text)
  return all
}

/** Does all of it have the format? */
function has(part: Range, q: string, el: Element) {
  return textsIn(el)
    .filter((t) => t.data.trim() && part.intersectsNode(t))
    .filter((t) => (t === part.endContainer ? part.endOffset > 0 : true) && (t === part.startContainer ? part.startOffset < t.data.length : true))
    .every((t) => t.parentElement!.closest(q))
}

/** Where n characters of a box end; `on`: rather at the beginning of what follows. */
function pointAt(el: Element, n: number, on: boolean): [Node, number] {
  let at: [Node, number] = [el, 0]
  for (const t of textsIn(el)) {
    at = [t, Math.min(n, t.data.length)]
    if (on ? n < t.data.length : n <= t.data.length) break
    n -= t.data.length
  }
  return at
}

/** Put a format on the words that are chosen, or take it off when all of them have it. */
export function toggleInline(root: HTMLElement, tag: keyof typeof INLINE): boolean {
  const sel = selectionIn(root)
  const q = INLINE[tag]
  if (!sel) return false
  if (sel.collapsed) {
    // the caret in a highlight: all of it goes
    const el = elementOf(sel.startContainer)?.closest(q)
    if (!el || !root.contains(el)) return false
    const { startContainer, startOffset } = sel
    unwrap(el)
    getSelection()!.collapse(startContainer, startOffset)
    return true
  }
  const parts = partsOf(root, sel, tag)
  if (!parts.length) return false
  const lengthTo = (el: HTMLElement, node: Node, offset: number) => {
    const r = ownRange(el)
    r.setEnd(node, offset)
    return r.toString().length
  }
  const [first, last] = [parts[0], parts[parts.length - 1]]
  const from = lengthTo(first.el, first.part.startContainer, first.part.startOffset)
  const to = lengthTo(last.el, last.part.endContainer, last.part.endOffset)
  const off = parts.every(({ el, part }) => has(part, q, el))
  for (const { el, part } of parts) {
    if (!off && has(part, q, el)) continue
    const words = part.extractContents()
    words.querySelectorAll(q).forEach(unwrap)
    const around = elementOf(part.startContainer)!.closest(q)
    if (off && around) {
      // out of the middle of it: what follows gets one of its own, and other formats stay
      const rest = document.createRange()
      rest.setStart(part.startContainer, part.startOffset)
      rest.setEnd(around, around.childNodes.length)
      const tail = around.cloneNode(false) as Element
      let inner: Node = words
      for (let a = elementOf(part.startContainer)!; a !== around; a = a.parentElement!) {
        const w = a.cloneNode(false)
        w.appendChild(inner)
        inner = w
      }
      tail.append(rest.extractContents())
      around.after(inner, tail)
    } else if (off) part.insertNode(words)
    else {
      const box = document.createElement(tag)
      box.append(words)
      part.insertNode(box)
    }
    el.querySelectorAll('b,strong,i,em,mark,s,del,a,code').forEach((x) => !x.textContent && !x.querySelector('img,br') && x.remove())
    el.normalize()
    // two of them side by side are one
    for (const x of Array.from(el.querySelectorAll(q)))
      while (x.nextSibling instanceof Element && x.nextSibling.matches(q)) {
        const next = x.nextSibling
        x.append(...Array.from(next.childNodes))
        next.remove()
      }
    el.normalize()
  }
  getSelection()!.setBaseAndExtent(...pointAt(first.el, from, true), ...pointAt(last.el, to, false))
  return true
}

// ── while writing ──

/** What the caret is in: for the buttons. */
export function stateAt(root: HTMLElement) {
  const r = selectionIn(root)
  const lines = linesOf(root, r)
  const [line] = lines
  const el = elementOf(r?.startContainer ?? null)
  const tag = line?.tagName
  return {
    block: (/^H\d$/.test(tag ?? '') ? tag : 'P') as Tag,
    /** the first line, which may be a title without being marked as one */
    first: !!line && line === root.firstElementChild,
    /** headings only */
    heads: !!line && lines.every((l) => /^H\d$/.test(l.tagName)),
    list: line ? kindOf(line) : null,
    quote: !!line?.closest('blockquote'),
    mark: !!el?.closest('mark'),
  }
}

/**
 * Marks typed at the beginning of a line, as in Markdown, become the format
 * they stand for when a space follows. True when they did.
 */
export function typedMarks(root: HTMLElement): boolean {
  const r = selectionIn(root)
  const [line] = linesOf(root, r)
  if (!r?.collapsed || !line || !/^(?:P|DIV|LI)$/.test(line.tagName)) return false
  const head = ownRange(line)
  head.setEnd(r.startContainer, r.startOffset)
  const typed = head.toString()
  const box = /^[[【]([ xX]?)[\]】]$/.exec(typed)
  const number = /^(\d{1,2})[.．)]$/.exec(typed)
  const item = line.tagName === 'LI'
  let act: (() => void) | null = null
  if (box && !line.dataset.task)
    act = () => {
      toggleList(root, 'TASK')
      if (box[1].trim()) linesOf(root)[0].dataset.task = 'x'
    }
  else if (item) return false
  else if (/^#{1,3}$/.test(typed)) act = () => setBlock(root, `H${typed.length}` as Tag)
  else if (/^[>》]$/.test(typed) && !line.closest('blockquote')) act = () => toggleQuote(root)
  else if (/^[-*•]$/.test(typed)) act = () => toggleList(root, 'UL')
  else if (number)
    act = () => {
      toggleList(root, 'OL')
      const list = linesOf(root)[0].parentElement!
      if (list.children.length === 1 && number[1] !== '1') list.setAttribute('start', String(Number(number[1])))
    }
  if (!act) return false
  head.deleteContents()
  if (isEmpty(line) && !line.querySelector('br')) line.append(document.createElement('br'))
  getSelection()!.collapse(line, 0)
  act()
  return true
}

/** Enter on an empty line of a quote leaves it. True when it did. */
export function leaveQuote(root: HTMLElement): boolean {
  const r = selectionIn(root)
  const [line] = linesOf(root, r)
  if (!r?.collapsed || !line || line.tagName === 'LI' || !isEmpty(line) || !line.closest('blockquote')) return false
  return setBlock(root, 'P')
}

/** The tick box beside a point, which is drawn in the margin of its item. */
export function boxAt(root: HTMLElement, x: number, y: number): HTMLElement | null {
  return (
    Array.from(root.querySelectorAll<HTMLElement>('li[data-task]')).find((li) => {
      const left = li.getBoundingClientRect().left
      const line = ownRange(li).getClientRects()[0] ?? li.getBoundingClientRect()
      return x < left && x > left - 40 && y > line.top - 4 && y < line.bottom + 4
    }) ?? null
  )
}
