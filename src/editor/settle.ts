import { emptyLine, isPhoto } from './format'
import { roomAround } from './table'

// After every load and every change: a page on which each line is a paragraph,
// a heading or an item, without what browsers leave behind.

/** What nobody can type into. */
const SOLID = 'img[data-lc],hr[data-break]'

const BLOCK = /^(?:P|H[1-3]|UL|OL|BLOCKQUOTE|TABLE|PRE|HR|DIV)$/

/** Move nodes about without the caret noticing. */
function still(f: () => void) {
  const sel = getSelection()
  const at = sel?.rangeCount ? ([sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset] as const) : null
  f()
  if (at?.[0]?.isConnected && at[2]?.isConnected && (sel!.anchorNode !== at[0] || sel!.focusNode !== at[2])) sel!.setBaseAndExtent(at[0], at[1], at[2], at[3])
}

/** Words that stand in the page or in a quote by themselves get a line. */
function wrapLoose(box: Element) {
  const loose = Array.from(box.childNodes).filter((n) => !BLOCK.test(n.nodeName))
  if (!loose.length) return
  still(() => {
    let line: HTMLElement | null = null
    for (const n of loose) {
      if (n.nodeType !== Node.ELEMENT_NODE && !n.textContent!.trim() && !line) {
        n.remove()
        continue
      }
      if (!line || line.nextSibling !== n) {
        line = document.createElement('p')
        box.insertBefore(line, n)
      }
      line.append(n)
    }
  })
}

/** Joining two lines, browsers keep the looks of each: "font-size: 27px; font-weight: 700". */
function unstyle(root: Element) {
  const styled = Array.from(root.querySelectorAll('[style],span,font'))
  if (!styled.length) return
  still(() => {
    for (const el of styled) {
      el.removeAttribute('style')
      if (/^(?:SPAN|FONT)$/.test(el.tagName)) el.replaceWith(...Array.from(el.childNodes))
    }
  })
}

/** The paragraph around a picture shows its caption, as the page will. */
function showCaptions(root: HTMLElement) {
  for (const p of Array.from(root.querySelectorAll<HTMLElement>('[data-below]'))) if (!p.querySelector('img[data-cap]')) p.removeAttribute('data-below')
  for (const img of Array.from(root.querySelectorAll<HTMLImageElement>('img[data-cap]'))) {
    const p = img.parentElement
    if (p && p !== root && p.dataset.below !== img.dataset.cap) p.dataset.below = img.dataset.cap
  }
}

export function settle(root: HTMLElement) {
  wrapLoose(root)
  root.querySelectorAll('blockquote').forEach(wrapLoose)
  unstyle(root)
  root.querySelectorAll(SOLID).forEach((el) => el.getAttribute('contenteditable') ?? el.setAttribute('contenteditable', 'false'))
  showCaptions(root)
  roomAround(root)
  // a place to write on below a photograph, a divider or a break
  const last = root.lastElementChild
  if (!last) {
    root.append(emptyLine())
    if (document.activeElement === root) getSelection()!.collapse(root.firstChild, 0)
  } else if (last.tagName === 'HR' || isPhoto(last)) root.append(emptyLine())
}
