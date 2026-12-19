import { zipSync } from 'fflate'
import { jsPDF } from 'jspdf'
import { paintPage } from './paint'
import { encodePng } from './png'
import type { Composition } from './render'
import type { Page } from './types'

import type { ExportFormat } from './share'
export type { ExportFormat }

/** Largest canvas iOS Safari will reliably allocate (4096 × 4096). */
export { MAX_CANVAS_AREA } from './share'
import { MAX_CANVAS_AREA } from './share'

function rowsCanvas(c: Composition, page: Page, scale: number, py0: number, rows: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(page.width * scale)
  canvas.height = rows
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
  paintPage(ctx, page, c.theme, { scale, y0: py0 / scale, y1: (py0 + rows) / scale, info: c.info })
  return canvas
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), type, quality),
  )
}

export interface ExportResult {
  files: File[]
  /** the scale actually used (may be lower than asked for very long JPEGs) */
  scale: number
}

function pixelSize(page: Page, scale: number) {
  return { w: Math.round(page.width * scale), h: Math.round(page.height * scale) }
}

async function pageImage(
  c: Composition,
  page: Page,
  format: 'png' | 'jpeg' | 'webp',
  scale: number,
  onProgress: (p: number) => void,
): Promise<{ blob: Blob; scale: number }> {
  let { w, h } = pixelSize(page, scale)
  if (format === 'png' && w * h > MAX_CANVAS_AREA) {
    // too big for one canvas: paint strips and stream them into a PNG
    const strip = Math.max(64, Math.floor(4_000_000 / w))
    const blob = await encodePng(
      w,
      h,
      strip,
      (y, rows) => rowsCanvas(c, page, scale, y, rows).getContext('2d')!.getImageData(0, 0, w, rows).data,
      onProgress,
    )
    return { blob, scale }
  }
  if (w * h > MAX_CANVAS_AREA) {
    // JPEG/WebP need one canvas: shrink until it fits
    scale = Math.sqrt(MAX_CANVAS_AREA / (page.width * page.height)) * 0.98
    ;({ w, h } = pixelSize(page, scale))
  }
  const canvas = rowsCanvas(c, page, scale, 0, h)
  const blob = await toBlob(canvas, `image/${format}`, format === 'png' ? undefined : 0.92)
  canvas.width = canvas.height = 0
  onProgress(1)
  return { blob, scale }
}

function safeName(s: string) {
  return (s || 'longcard').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) || 'longcard'
}

export async function exportComposition(
  c: Composition,
  opts: { format: ExportFormat; scale: number; title: string },
  onProgress: (p: number) => void = () => {},
): Promise<ExportResult> {
  const base = safeName(opts.title)
  const pages = c.pages
  const n = pages.length

  if (opts.format === 'pdf') {
    const pdf = new jsPDF({ unit: 'px', hotfixes: ['px_scaling'], compress: true, format: [pages[0].width, Math.min(pages[0].height, 19000)] })
    let first = true
    for (let i = 0; i < n; i++) {
      const page = pages[i]
      // jsPDF pages top out around 19200px: slice very long pages
      const sliceH = 19000
      for (let y = 0; y < page.height; y += sliceH) {
        const hUnits = Math.min(sliceH, page.height - y)
        const s = Math.min(opts.scale, Math.sqrt(MAX_CANVAS_AREA / (page.width * hUnits)))
        const rows = Math.round(hUnits * s)
        const canvas = rowsCanvas(c, page, s, Math.round(y * s), rows)
        const data = canvas.toDataURL('image/jpeg', 0.92)
        if (!first) pdf.addPage([page.width, hUnits], hUnits > page.width ? 'portrait' : 'landscape')
        first = false
        pdf.addImage(data, 'JPEG', 0, 0, page.width, hUnits)
        canvas.width = canvas.height = 0
        await new Promise((r) => setTimeout(r, 0))
      }
      onProgress((i + 1) / n)
    }
    const blob = pdf.output('blob')
    return { files: [new File([blob], `${base}.pdf`, { type: 'application/pdf' })], scale: opts.scale }
  }

  const files: File[] = []
  let used = opts.scale
  for (let i = 0; i < n; i++) {
    const r = await pageImage(c, pages[i], opts.format, opts.scale, (p) => onProgress((i + p) / n))
    used = Math.min(used, r.scale)
    const ext = opts.format === 'jpeg' ? 'jpg' : opts.format
    const name = n > 1 ? `${base}-${String(i + 1).padStart(2, '0')}.${ext}` : `${base}.${ext}`
    files.push(new File([r.blob], name, { type: r.blob.type }))
  }
  return { files, scale: used }
}

export async function zipFiles(files: File[], name: string): Promise<File> {
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {}
  for (const f of files) entries[f.name] = [new Uint8Array(await f.arrayBuffer()), { level: 0 }]
  const data = zipSync(entries)
  return new File([data as BlobPart], `${safeName(name)}.zip`, { type: 'application/zip' })
}

