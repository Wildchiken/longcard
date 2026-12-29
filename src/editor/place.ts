import { lexDocument } from '../engine/breaks'
import type { Spot } from '../engine/places'
import { domToMd, mdToHtml } from './md'

// Between a point in the formatted text and the address of the block it is in
// (engine/breaks.ts), so that the picture can follow the caret and a click in
// the picture can find its paragraph.

/** The text box, for the parts of the app outside it. */
export const surface: { current: HTMLElement | null } = { current: null }

const LINE = 'li,p,h1,h2,h3,pre,td,th,blockquote'

/** How many blocks of the stored text an element of the text box makes. */
function blocksIn(el: Element) {
  const box = document.createElement('div')
  box.append(el.cloneNode(true))
  return lexDocument(domToMd(box)).tokens.length
}

/** The spot of the text at a point of the editor. */
export function spotOf(root: HTMLElement, node: Node, offset: number): Spot | null {
  const before = document.createRange()
  before.selectNodeContents(root)
  before.setEnd(node, offset)
  const box = document.createElement('div')
  box.append(before.cloneContents())
  // an empty line would not count as one: put a letter where the point is
  let end: Node = box
  while (end.lastChild) end = end.lastChild
  while (end !== box && (end.nodeType === Node.TEXT_NODE || /^(BR|IMG|HR)$/.test(end.nodeName))) end = end.parentNode!
  ;(end as Element).append('x')
  const { tokens } = lexDocument(domToMd(box))
  const last = tokens.at(-1)
  if (!last) return null
  const item = last.type === 'list' ? last.items.length - 1 : 0
  return { at: `${tokens.length - 1}${item ? '.' + item : ''}`, share: shareOf(root, node, offset) }
}

/** How far into its paragraph a point is. */
function shareOf(root: HTMLElement, node: Node, offset: number) {
  const el = node instanceof HTMLElement ? node : node.parentElement
  const line = el?.closest(LINE)
  if (!line || !root.contains(line)) return 0
  const r = document.createRange()
  r.selectNodeContents(line)
  const all = r.toString().length
  r.setEnd(node, offset)
  return all ? r.toString().length / all : 0
}

/** Where the caret is, or was while something else had the focus. */
export function caretSpot(): Spot | null {
  const root = surface.current
  const sel = getSelection()
  return root && sel?.focusNode && root.contains(sel.focusNode) ? spotOf(root, sel.focusNode, sel.focusOffset) : null
}

/** The first paragraph in view of the text box; null close to the beginning. */
export function topSpot(): Spot | null {
  const root = surface.current
  const view = root?.closest('.rich-scroll')
  if (!root || !view || view.scrollTop < view.clientHeight / 2) return null
  const top = view.getBoundingClientRect().top + 8
  let n = 0
  for (const el of Array.from(root.children)) {
    if (el.getBoundingClientRect().bottom > top) return { at: String(n), share: 0 }
    n += blocksIn(el)
  }
  return null
}

/** The element that shows a block. */
export function elementAt(root: HTMLElement, at: string): HTMLElement | null {
  const [block, item = 0] = at.split('.').map(Number)
  let n = 0
  for (const el of Array.from(root.children) as HTMLElement[]) {
    n += blocksIn(el)
    if (n > block) return el.querySelectorAll<HTMLElement>(':scope > li')[item] ?? el
  }
  return null
}

/** Put the caret at the beginning of a block, and bring it into view. */
export function goTo(at: string) {
  const root = surface.current
  const el = root && elementAt(root, at)
  const view = root?.closest('.rich-scroll')
  if (!el || !view) return
  root.focus({ preventScroll: true })
  getSelection()?.collapse(el, 0)
  const box = view.getBoundingClientRect()
  const { top, bottom } = el.getBoundingClientRect()
  if (top < box.top + 16 || Math.min(bottom, top + 60) > box.bottom - 16) view.scrollTo({ top: view.scrollTop + top - box.top - box.height * 0.3, behavior: calm() })
}

/** Continue a manuscript from the blank tail of a booklet. Only move the
 * selection. Opening a blank page must never create text or a page break. */
export function continueWriting() {
  const root = surface.current
  if (!root) return
  root.focus({ preventScroll: true })
  const tail = root.lastElementChild
  const r = document.createRange()
  r.selectNodeContents(tail && !tail.matches('img,hr,table') ? tail : root)
  r.collapse(false)
  const sel = getSelection()
  sel?.removeAllRanges()
  sel?.addRange(r)
  const view = root.closest('.rich-scroll')
  if (view) view.scrollTop = view.scrollHeight
}

/** Movement for those who like it. */
export const calm = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')

/** The point where the first `end` characters of the stored text end. */
export function pointAt(root: HTMLElement, content: string, end: number): [Node, number] {
  const before = document.createElement('div')
  before.innerHTML = mdToHtml(content.slice(0, end))
  const next = /\n\s*\n$/.test(content.slice(0, end)) && root.childNodes[before.childNodes.length]
  let left = next ? 0 : (before.lastChild?.textContent?.length ?? 0)
  let at: Node = next || (root.childNodes[Math.max(0, before.childNodes.length - 1)] ?? root)
  let offset = 0
  const words = document.createTreeWalker(at, NodeFilter.SHOW_TEXT)
  for (let n = words.nextNode() as Text | null; n; n = words.nextNode() as Text | null) {
    at = n
    offset = Math.min(left, n.data.length)
    if (left <= n.data.length) break
    left -= n.data.length
  }
  return [at, offset]
}
