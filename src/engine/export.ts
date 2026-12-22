import { zipSync } from 'fflate'
import { paintPage } from './paint'
import { makePdf, type PdfPage } from './pdf'
import { encodePng } from './png'
import { complete, type Composition } from './render'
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
  /** some letters are in the system's font: theirs could not be fetched */
  fallback: boolean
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
  const fallback = !(await complete(c, 0, 15000))

  if (opts.format === 'pdf') {
    const out: PdfPage[] = []
    for (let i = 0; i < n; i++) {
      const page = pages[i]
      // a PDF page is at most 200 inches (19200 px) long: slice very long pages
      const sliceH = 19000
      for (let y = 0; y < page.height; y += sliceH) {
        const hUnits = Math.min(sliceH, page.height - y)
        const s = Math.min(opts.scale, Math.sqrt(MAX_CANVAS_AREA / (page.width * hUnits)))
        const rows = Math.round(hUnits * s)
        const canvas = rowsCanvas(c, page, s, Math.round(y * s), rows)
        const jpeg = new Uint8Array(await (await toBlob(canvas, 'image/jpeg', 0.92)).arrayBuffer())
        out.push({ w: page.width, h: hUnits, jpeg, pw: canvas.width, ph: canvas.height })
        canvas.width = canvas.height = 0
        await new Promise((r) => setTimeout(r, 0))
      }
      onProgress((i + 1) / n)
    }
    return { files: [new File([makePdf(out, opts.title || base)], `${base}.pdf`, { type: 'application/pdf' })], scale: opts.scale, fallback }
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
  return { files, scale: used, fallback }
}

export async function zipFiles(files: File[], name: string): Promise<File> {
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {}
  for (const f of files) entries[f.name] = [new Uint8Array(await f.arrayBuffer()), { level: 0 }]
  const data = zipSync(entries)
  return new File([data as BlobPart], `${safeName(name)}.zip`, { type: 'application/zip' })
}

