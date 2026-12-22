import { emptyLine, isEmpty, isPhoto, ownRange, selectionIn, splitList } from './format'

// The places between the lines, where photographs, dividers and card breaks go.
// A photograph never lands in the middle of a sentence.

/** Before or after a line, a table or a picture; without one, at the end of the text. */
export interface Gap {
  line: HTMLElement | null
  after: boolean
}

export const END: Gap = { line: null, after: true }

/** What can stand before or after something else: a line, or a table or code as a whole. */
function pieces(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(':scope > *, blockquote > *, li')).filter((el) => !/^(?:UL|OL|BLOCKQUOTE)$/.test(el.tagName) && !el.parentElement!.closest('table,pre') && !(el.tagName !== 'LI' && el.parentElement!.closest('li')))
}

const pieceOf = (root: HTMLElement, node: Node) => pieces(root).filter((p) => p.contains(node)).pop() ?? null

/** Where the caret is, for something that stands by itself. */
export function gapAtCaret(root: HTMLElement, r = selectionIn(root)): Gap {
  if (!r) return END
  const line = r.endContainer === root ? (root.children[Math.max(0, r.endOffset - 1)] as HTMLElement | undefined) : pieceOf(root, r.endContainer)
  if (!line) return END
  if (/^(?:TABLE|PRE|HR)$/.test(line.tagName)) return { line, after: true }
  const before = ownRange(line)
  before.setEnd(r.endContainer, r.endOffset)
  return { line, after: !!before.toString().trim() || isEmpty(line) || isPhoto(line) }
}

/** The same; but a caret in the middle of a paragraph cuts it in two there. */
export function cutAtCaret(root: HTMLElement): Gap {
  const r = selectionIn(root)
  const gap = gapAtCaret(root, r)
  if (!r || !gap.after || !gap.line || !/^(?:P|DIV)$/.test(gap.line.tagName)) return gap
  const rest = ownRange(gap.line)
  rest.setStart(r.endContainer, r.endOffset)
  // iPhones put the caret before the full stop when the end of a line is tapped
  if (/^[\p{P}\s]*$/u.test(rest.toString())) return gap
  const tail = gap.line.cloneNode(false) as HTMLElement
  tail.append(rest.extractContents())
  gap.line.after(tail)
  return gap
}

/** The gap nearest to a point of the screen. */
export function gapAt(root: HTMLElement, y: number): Gap {
  let best: Gap = END
  let least = Infinity
  for (const line of pieces(root)) {
    const { top, bottom } = boxOf(line)
    if (isEmpty(line) && !line.nextElementSibling && line.parentElement === root) continue
    const away = y < top ? top - y : y > bottom ? y - bottom : 0
    if (away >= least) continue
    least = away
    best = { line, after: y > (top + bottom) / 2 }
  }
  return best
}

/** An item without the lists inside it. */
const boxOf = (line: HTMLElement) => (line.tagName === 'LI' && line.querySelector('ul,ol') ? ownRange(line) : line).getBoundingClientRect()

/** Where to draw a line for it. */
export function edgeOf(root: HTMLElement, { line, after }: Gap) {
  const el = line ?? (root.lastElementChild as HTMLElement | null) ?? root
  const { top, bottom } = boxOf(el)
  return after ? bottom + 5 : top - 5
}

/** Put blocks there. A list or a quote goes on behind them. */
export function insertAt(root: HTMLElement, { line, after }: Gap, blocks: HTMLElement[]) {
  if (!blocks.length) return
  const mark = document.createElement('i')
  if (!line || !root.contains(line)) root.append(mark)
  else if (line.tagName === 'LI') splitList(line, after, mark)
  else if (after) line.after(mark)
  else line.before(mark)
  for (let quote; (quote = mark.closest('blockquote')); ) {
    const rest = quote.cloneNode(false) as HTMLElement
    while (mark.nextSibling) rest.append(mark.nextSibling)
    quote.after(mark, ...(rest.firstChild ? [rest] : []))
    if (!quote.firstChild) quote.remove()
  }
  // the empty line they were wanted on is not needed any more
  const last = root.lastElementChild
  const spare = line && root.contains(line) ? line : last !== mark ? last : mark.previousElementSibling
  if (spare && spare.tagName !== 'LI' && spare !== mark && isEmpty(spare) && !/^(?:HR|TABLE|PRE)$/.test(spare.tagName)) spare.remove()
  mark.replaceWith(...blocks)
  if (!blocks[blocks.length - 1].nextElementSibling) root.append(emptyLine())
}

/** The caret at the beginning of what comes after a block. */
export function caretAfter(block: Element) {
  const next = block.nextElementSibling
  if (!next) return
  let at: Node = next
  while (/^(?:UL|OL|LI|BLOCKQUOTE|TABLE|THEAD|TBODY|TR)$/.test(at.nodeName) && at.firstChild) at = at.firstChild
  getSelection()?.collapse(at, 0)
}

/** The block that holds nothing but this photograph. */
export function blockOfPhoto(img: HTMLImageElement) {
  const p = img.parentElement!
  if (p.tagName === 'P' && isPhoto(p) && p.querySelectorAll('img').length === 1) return p
  const own = document.createElement('p')
  own.append(img)
  return own
}
