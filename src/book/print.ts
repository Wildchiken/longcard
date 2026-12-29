import type { Composition } from '../engine/render'
import { MAX_CANVAS_AREA } from '../engine/share'
import { sheet, volumes, type Paper } from './geometry'
import { sheetCanvas } from './draw'

/** Native print holds all sheets at once. Stay within the per-canvas
 * budget even for one A3, as well as a total for a long run. PDF uses
 * smaller tiles and is independent of these limits. */
export function printSize(paper: Paper, count: number) {
  const { w, h } = sheet(paper)
  const budget = Math.min(MAX_CANVAS_AREA, 36e6 / Math.max(1, count))
  const dpi = Math.min(300, Math.floor(Math.sqrt(budget / (w * h)) * 25.4))
  return { width: Math.round((w * dpi) / 25.4), height: Math.round((h * dpi) / 25.4) }
}

/** The print dialog and the system shortcut both use these same imposed
 * sheets. Leave no full-size canvases in memory after the dialog closes. */
export function preparePrint(comp: Composition) {
  if (document.getElementById('lc-book-print')) return
  const { w, h } = sheet(comp.settings.bookPaper)
  const root = document.createElement('div')
  root.id = 'lc-book-print'
  const page = document.createElement('style')
  page.textContent = '@page {size:' + w + 'mm ' + h + 'mm;margin:0}'
  root.append(page)
  const count = volumes(comp.pages.length)
  const { width, height } = printSize(comp.settings.bookPaper, count)
  if (width < 1 || height < 1) throw new Error('Print size')
  for (let i = 0; i < count; i++) {
    const c = sheetCanvas(comp, i, width, height)
    c.style.width = w + 'mm'
    c.style.height = h + 'mm'
    const pen = c.getContext('2d')!
    pen.putImageData(pen.getImageData(0, 0, 1, 1), 0, 0)
    root.append(c)
  }
  document.body.append(root)
  window.addEventListener('afterprint', clearPrint, { once: true })
}

export function clearPrint() {
  const root = document.getElementById('lc-book-print')
  root?.querySelectorAll('canvas').forEach((c) => (c.width = c.height = 0))
  root?.remove()
  window.removeEventListener('afterprint', clearPrint)
}

export function printBook(comp: Composition) {
  clearPrint()
  preparePrint(comp)
  try {
    window.print()
  } catch (error) {
    clearPrint()
    throw error
  }
}
