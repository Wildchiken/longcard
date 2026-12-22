// Keys in and around a table. Inside a cell the browsers do well by themselves.
// Beside a table they pull the next paragraph into its last cell, or glue
// together what stood on its two sides; and when a table is the first or the
// last thing on the page, there is no line to put the caret on.

const LINE = '<p><br></p>'

export const cellOf = (node: Node | null) => (node instanceof Element ? node : node?.parentElement)?.closest<HTMLElement>('th,td') ?? null

function select(r: Range) {
  const sel = getSelection()!
  sel.removeAllRanges()
  sel.addRange(r)
}

function caretIn(el?: Element | null) {
  if (!el) return
  const sel = getSelection()!
  sel.selectAllChildren(el)
  sel.collapseToEnd()
}

/**
 * Through the browser's own command, so that one undo takes it back. Gives what
 * stands there now. With the table a divider right after it would vanish, and a
 * list or a quote would take in what replaces it: all up to the next paragraph
 * is written again.
 */
function replace(table: Element, html: string): Element | undefined {
  const box = table.parentElement!
  const at = Array.from(box.children).indexOf(table)
  const r = document.createRange()
  r.selectNode(table)
  let last = table
  while (last.nextElementSibling && !/^(?:P|DIV|H\d)$/.test(last.nextElementSibling.tagName)) {
    last = last.nextElementSibling
    html += last.outerHTML
  }
  r.setEndAfter(last)
  // the end of a quote or of code would run into that paragraph, and an empty one would go: a line more does so instead
  const next = last.nextElementSibling
  if (next && (/^(?:BLOCKQUOTE|PRE)$/.test(last.tagName) || next.innerHTML === '<br>')) html += LINE
  select(r)
  // Safari would not take back what cannot be edited
  document.execCommand('insertHTML', false, html.replace(/ contenteditable="false"(?=[^<>]*>)/g, ''))
  return box.children[at]
}

/** The table that is selected as a whole, with nothing beside it. */
function chosen(r: Range): Element | null {
  const el = r.startContainer.childNodes[r.startOffset]
  return el?.nodeName === 'TABLE' && r.endContainer === r.startContainer && r.endOffset === r.startOffset + 1 ? (el as Element) : null
}

/** The table right before the caret, or right after it: only the edge of a paragraph lies between them. */
function beside(r: Range, root: HTMLElement, back: boolean) {
  return Array.from(root.querySelectorAll('table')).find((table) => {
    const side = table.compareDocumentPosition(r.startContainer)
    if (side & Node.DOCUMENT_POSITION_CONTAINED_BY || !(side & (back ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING))) return false
    const gap = r.cloneRange()
    if (back) gap.setStartAfter(table)
    else gap.setEndBefore(table)
    const between = gap.cloneContents()
    return !between.textContent!.trim() && between.children.length < 2 && !between.querySelector('img,hr,li + li,p + p')
  })
}

/** Delete, Backspace and cut; true when all is done and the browser should not do anything. */
export function deleteNear(r: Range, root: HTMLElement, back: boolean): boolean {
  const whole = chosen(r)
  if (whole) {
    caretIn(replace(whole, LINE))
    return true
  }
  if (!r.collapsed) return false
  const row = cellOf(r.startContainer)?.closest('tr')
  if (row) {
    // an empty row goes, and the table with its last one
    if (!back || row.textContent!.trim() || row.querySelector('img')) return false
    const table = row.closest('table')!
    const at = Array.from(table.rows).indexOf(row)
    const less = table.cloneNode(true) as HTMLTableElement
    less.deleteRow(at)
    const now = replace(table, less.rows.length ? less.outerHTML : LINE)
    caretIn(now?.querySelectorAll('tr')[Math.max(0, at - 1)]?.lastElementChild ?? now)
    return true
  }
  // the first press takes hold of the table, the second deletes it
  const table = beside(r, root, back)
  if (!table) return false
  const all = document.createRange()
  all.selectNode(table)
  select(all)
  return true
}

/** Tab goes from cell to cell, and makes a new row after the last one. */
export function tabFrom(cell: HTMLElement, back: boolean) {
  const table = cell.closest('table')!
  const cells = Array.from(table.querySelectorAll('th,td'))
  const to = cells.indexOf(cell) + (back ? -1 : 1)
  if (to < cells.length) return caretIn(cells[Math.max(0, to)])
  const more = table.cloneNode(true) as HTMLTableElement
  const row = more.insertRow()
  for (const c of Array.from(more.rows[row.rowIndex - 1].cells)) {
    const td = row.insertCell()
    td.innerHTML = '<br>'
    if (c.align) td.align = c.align
  }
  const now = replace(table, more.outerHTML)
  caretIn(Array.from(now?.querySelectorAll('tr') ?? []).pop()?.firstElementChild)
}

/** Out of a table, to a new line under it: a picture or a divider has no place in a cell. */
export function leaveTable(cell: HTMLElement) {
  const table = cell.closest('table')!
  caretIn(replace(table, table.outerHTML + LINE)?.nextElementSibling)
}

/** A line to write on above a table that begins the page, and below one that ends it; the same for code. */
export function roomAround(root: HTMLElement) {
  if (root.firstElementChild?.matches('table,pre')) root.insertAdjacentHTML('afterbegin', LINE)
  if (root.lastElementChild?.matches('table,pre')) root.insertAdjacentHTML('beforeend', LINE)
}
