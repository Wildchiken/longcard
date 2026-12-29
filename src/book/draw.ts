import { paintPage } from '../engine/paint'
import type { Composition } from '../engine/render'
import { imposed, printable, sheet, type Paper, type Guides } from './geometry'

/** Coordinates in millimetres measured from the top left. A cut is always
 * one continuous segment in the middle two cells. */
export function lines(paper: Paper, guides: Guides) {
  const { w, h, pw, ph } = sheet(paper)
  const result: { x: number; y: number; toX: number; toY: number; cut: boolean }[] = []
  const line = (x: number, y: number, toX: number, toY: number, cut = false) => result.push({ x, y, toX, toY, cut })
  if (guides === 'full') {
    for (let i = 1; i <= 3; i++) line(i * pw, 0, i * pw, h)
    line(0, ph, pw, ph)
    line(3 * pw, ph, w, ph)
    line(pw, ph, 3 * pw, ph, true)
  } else if (guides === 'ticks') {
    for (let i = 1; i <= 3; i++) for (const y of [0, h - 2, ph - 1]) line(i * pw, y, i * pw, y + 2)
    for (const x of [0, w - 2]) line(x, ph, x + 2, ph)
    for (const [x, dx] of [
      [pw, 2],
      [2 * pw, 1],
      [3 * pw, -2],
    ])
      line(x, ph, x + dx, ph, true)
  }
  return result
}

/** Paint into a paper-sized face. The white border is outside the chosen
 * Longcard design. Blank faces have no signature, running title or number. */
export function faceCanvas(comp: Composition, index: number, width: number) {
  const { bookPaper, bookMargin } = comp.settings
  const { margin, pw, ph, ratio, innerW, innerH } = printable(bookPaper, bookMargin)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(width / ratio))
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const page = comp.pages[index]
  if (page) {
    // Clip even the opaque background painted in device coordinates.
    const x = canvas.width / pw,
      y = canvas.height / ph
    const scale = Math.min(innerW / page.width, innerH / page.height)
    ctx.save()
    ctx.scale(x, y)
    ctx.translate(margin + (innerW - page.width * scale) / 2, margin + (innerH - page.height * scale) / 2)
    ctx.beginPath()
    ctx.rect(0, 0, page.width * scale, page.height * scale)
    ctx.clip()
    paintPage(ctx, page, comp.theme, { scale, info: comp.info })
    ctx.restore()
  }
  return canvas
}

/** Paint a sheet or one horizontal band. PNG export only keeps half a sheet
 * alive at a time, including an A3 at 300 dpi on Safari. */
export function sheetCanvas(comp: Composition, volume: number, width: number, height: number, y = 0, rows = height, preview = false) {
  const { bookPaper, bookGuides } = comp.settings
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = rows
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: rows !== height })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, rows)
  ctx.translate(0, -y)
  for (const { page, col, row, upsideDown } of imposed(volume)) {
    const left = Math.round((width * col) / 4),
      top = Math.round((height * row) / 2)
    const right = Math.round((width * (col + 1)) / 4),
      bottom = Math.round((height * (row + 1)) / 2)
    if (bottom <= y || top >= y + rows || !comp.pages[page]) continue
    const face = faceCanvas(comp, page, right - left)
    ctx.save()
    if (upsideDown) {
      ctx.translate(right, bottom)
      ctx.rotate(Math.PI)
    } else ctx.translate(left, top)
    ctx.drawImage(face, 0, 0, right - left, bottom - top)
    ctx.restore()
    face.width = face.height = 0
  }
  const { w, h } = sheet(bookPaper)
  ctx.scale(width / w, height / h)
  for (const line of lines(bookPaper, bookGuides)) {
    ctx.beginPath()
    ctx.moveTo(line.x, line.y)
    ctx.lineTo(line.toX, line.toY)
    ctx.lineWidth = Math.max(line.cut ? 0.29 : 0.17, preview ? ((line.cut ? 2.5 : 1.4) * w) / width : 0)
    ctx.strokeStyle = line.cut ? '#db4027' : '#70777e'
    ctx.setLineDash(line.cut || bookGuides !== 'full' ? [] : [1.6, 1.4])
    ctx.stroke()
  }
  return canvas
}
