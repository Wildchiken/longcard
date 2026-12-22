import { zipSync } from 'fflate'
import { cutPage } from './cuts'
import { paintPage } from './paint'
import type { Order } from './pack.worker'
import PackWorker from './pack.worker?worker&inline'
import { makePdf, type PdfPage } from './pdf'
import { encodePng } from './png'
import { complete, type Composition } from './render'
import { MAX_CANVAS_AREA, mustHold, type ExportFormat } from './share'
import type { Page } from './types'

/** The tallest card at 2×, in pixels. A canvas of this size is there on any phone,
 *  so up to here a page is painted whole, and the browser packs it, a PNG too. */
const PIECE = 2160 * 3840

// ── what a canvas can hold ──

interface Room {
  /** rows */
  side: number
  /** pixels */
  area: number
}

/** Try it: a canvas that is too large does not complain, it stays empty. */
function holds(w: number, h: number) {
  const canvas = document.createElement('canvas')
  try {
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.fillRect(w - 1, h - 1, 1, 1)
    return ctx.getImageData(w - 1, h - 1, 1, 1).data[3] > 0
  } catch {
    return false
  } finally {
    canvas.width = canvas.height = 0
  }
}

/** What every phone can do. A picture to press and hold stands in the page as text, and has to be smaller still. */
const SAFE: Room = { side: 16_380, area: mustHold() ? 10e6 : MAX_CANVAS_AREA }
let known: Room | null = mustHold() ? SAFE : null
const fits = (room: Room, w: number, h: number) => w * h <= room.area && h <= room.side

/** The largest canvas to be had here. iPhones stop at 16 million pixels, newer
 *  ones at 67; Firefox stops at 32,767 rows. A phone that promises more has no
 *  memory for it: every million takes 4 MB. */
function canvasRoom(): Room {
  if (!known) {
    const areas = matchMedia('(pointer: coarse)').matches ? [64e6, 32e6] : [142e6, 64e6, 32e6]
    const square = (area: number) => Math.floor(Math.sqrt(area))
    known = {
      side: [65_500, 32_700].find((rows) => holds(1, rows)) ?? SAFE.side,
      area: areas.find((a) => holds(square(a), square(a))) ?? SAFE.area,
    }
  }
  return known
}

// ── what will come out ──

/** How a page becomes files, or pages of a PDF: where each begins, and the end of the last. */
export interface Plan {
  scale: number
  cuts: number[]
}

/** `room` says what one canvas can hold; it is asked only when a page needs a large one. */
export function planPage(page: Page, format: ExportFormat, scale: number, room: () => Room = canvasRoom): Plan {
  const whole = [0, page.height]
  if (format === 'png') return { scale, cuts: whole } // written strip by strip, so it can be of any length
  if (format === 'pdf') return { scale, cuts: cutPage(page, 19_000) } // a page has at most 200 inches: 19,200
  const { width, height } = page
  const rows = format === 'webp' ? 16_380 : 65_500 // what the format allows
  if (fits(SAFE, width * scale, height * scale)) return { scale, cuts: whole }
  const { side, area } = room()
  const most = Math.min(side, rows)
  /** the largest scale at which one file holds this much of the page. In eighths:
   *  they make whole pixels of a page 1080 wide, and strips that meet without a seam (see `paint`) */
  const fit = (h: number) => Math.floor(8 * Math.min(scale, most / h, Math.sqrt(area / (width * h)))) / 8
  // Shrink a little to keep it in one piece, but a page less than 1080 pixels
  // across cannot be read on a phone any more: from there on it is cut.
  const least = Math.min(1, scale)
  if (fit(height) >= least) return { scale: fit(height), cuts: whole }
  const cuts = cutPage(page, Math.min(most / least, area / (width * least ** 2)))
  return { scale: fit(Math.max(...cuts.slice(1).map((y, i) => y - cuts[i]))), cuts }
}

export type ExportPlan = ReturnType<typeof planExport>

/** What the files will be, known before they are made. */
export function planExport(c: Composition, format: ExportFormat, scale: number) {
  const pages = c.pages.map((p) => planPage(p, format, scale))
  return {
    pages,
    /** how many files */
    files: format === 'pdf' ? 1 : pages.reduce((n, p) => n + p.cuts.length - 1, 0),
    /** lower than asked for if a very long page has to fit a canvas */
    scale: Math.min(...pages.map((p) => p.scale)),
  }
}

// ── making them ──

/** Let the browser draw and answer taps. (A timer would take 4 ms every time.) */
const pause = () =>
  new Promise<void>((done) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      done()
    }
    port2.postMessage(0)
  })

/** Paints pages and has them packed. Rows are counted in pixels of the picture;
 *  `step` hears after every strip how far down the page it is. */
function press(c: Composition, step: (y: number) => Promise<void>, signal?: AbortSignal) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
  let worker: Worker | null = null
  let stop: (reason: unknown) => void = () => {}
  signal?.addEventListener('abort', () => stop(signal.reason))

  /** Wait for each answer: strips sent all at once fill the memory, and the page stands still. */
  const ask = (order: Order, give: Transferable[] = []) =>
    new Promise<boolean | Blob>((resolve, reject) => {
      stop = reject
      // it comes inside this file: one of its own would be gone after an update,
      // while an older page is still open
      worker ??= new PackWorker()
      worker.onmessage = ({ data }) => (data ? resolve(data) : reject(new Error('not packed')))
      worker.onerror = () => reject(new Error('no worker'))
      worker.postMessage(order, give)
    })

  /** Paint some rows of a page; returns where on the strip they begin. A letter
   *  that only just reaches into a canvas can lose its edge, so there is more
   *  around them. It starts at a multiple of 8 units: from a crooked number, Safari
   *  may round the same line up on one strip and down on the next. */
  const paint = (page: Page, scale: number, from: number, rows: number) => {
    const w = Math.round(page.width * scale)
    const unit = Math.ceil(8 * scale)
    const top = (Math.floor(from / unit) - 1) * unit
    const h = from - top + rows + unit
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    // paintPage leaves out what begins far below y1, but the letters of a poster
    // reach up to 1000 units above their line. The canvas itself cuts off the rest.
    paintPage(ctx, page, c.theme, { scale, y0: top / scale, y1: (top + h) / scale + 1000, info: c.info })
    return from - top
  }

  const picture = async (page: Page, format: ExportFormat, scale: number, from: number, to: number): Promise<Blob> => {
    const w = Math.round(page.width * scale)
    const type = `image/${format}`
    const quality = mustHold() ? 0.85 : 0.92
    if (to - from === Math.round(page.height * scale) && w * to <= PIECE) {
      // a card goes over in one piece
      canvas.width = w
      canvas.height = to
      paintPage(ctx, page, c.theme, { scale, info: c.info })
      const card = await createImageBitmap(canvas)
      await step(page.height)
      return (await ask({ card, type, quality }, [card])) as Blob
    }
    // a strip full of photographs takes Safari a tenth of a second
    const photos = page.ops.some((op) => op.k === 'image')
    const share = Math.floor(PIECE / (photos ? 8 : 4) / w)
    if (format === 'png') {
      // More is painted at once than packed: photographs and the watermark are drawn anew every time.
      let there = { from, to: from, at: 0 }
      const pixels = (y: number, rows: number) => {
        const top = from + y
        if (top + rows > there.to) {
          const end = Math.min(to, top + share)
          there = { from: top, to: end, at: paint(page, scale, top, end - top) }
        }
        return ctx.getImageData(0, there.at + top - there.from, w, rows).data
      }
      return encodePng(w, to - from, pixels, (done) => step((from + done * (to - from)) / scale))
    }
    await ask({ width: w, height: to - from })
    for (let y = from; y < to; y += share) {
      const rows = Math.min(share, to - y)
      const strip = await createImageBitmap(canvas, 0, paint(page, scale, y, rows), w, rows)
      await ask({ strip, y: y - from }, [strip])
      await step((y + rows) / scale)
    }
    return (await ask({ type, quality })) as Blob
  }

  return {
    picture,

    /** One page of a PDF: as many pictures as it takes, one below the other. */
    async pdfPage(page: Page, scale: number, from: number, to: number): Promise<PdfPage> {
      const w = Math.round(page.width * scale)
      const share = Math.floor(PIECE / w)
      const images: PdfPage['images'] = []
      for (let y = from; y < to; y += share) {
        // each reaches a little under the next: no hairline shows between them
        const end = Math.min(to, y + share + 8)
        const jpeg = new Uint8Array(await (await picture(page, 'jpeg', scale, y, end)).arrayBuffer())
        images.push({ y: (y - from) / scale, h: (end - y) / scale, jpeg, pw: w, ph: end - y })
      }
      return { w: page.width, h: (to - from) / scale, images }
    },

    clear() {
      worker?.terminate()
      // Safari keeps the memory of a canvas until it is made small
      canvas.width = canvas.height = 0
    },
  }
}

function safeName(s: string) {
  return (s || 'longcard').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) || 'longcard'
}

export interface ExportResult {
  files: File[]
  /** the scale actually used */
  scale: number
  /** some letters are in the system's font: theirs could not be fetched */
  fallback: boolean
}

/** Turn a composition into files. Throws as soon as `signal` calls it off. */
export async function exportComposition(
  c: Composition,
  opts: { format: ExportFormat; plan: ExportPlan; title: string; signal?: AbortSignal },
  onProgress: (p: number) => void = () => {},
): Promise<ExportResult> {
  const { format, plan, signal } = opts
  const base = safeName(opts.title)
  const fallback = !(await complete(c, 0, 15000))
  signal?.throwIfAborted()

  const total = c.pages.reduce((h, p) => h + p.height, 0)
  let above = 0
  const step = async (y: number) => {
    onProgress(Math.min(1, (above + y) / total))
    await pause()
    signal?.throwIfAborted()
  }
  const { picture, pdfPage, clear } = press(c, step, signal)
  const blobs: Blob[] = []
  const sheets: PdfPage[] = []
  let large = false
  try {
    for (const [i, page] of c.pages.entries()) {
      const { scale, cuts } = plan.pages[i]
      for (let k = 1; k < cuts.length; k++) {
        const from = Math.round(cuts[k - 1] * scale)
        const to = Math.round(cuts[k] * scale)
        // these two need one canvas for all of it
        large = (format === 'jpeg' || format === 'webp') && !fits(SAFE, page.width * scale, to - from)
        if (format === 'pdf') sheets.push(await pdfPage(page, scale, from, to))
        else blobs.push(await picture(page, format, scale, from, to))
      }
      above += page.height
    }
  } catch (e) {
    // perhaps there is less memory than it seemed: when it is tried again, ask for less
    if (large && !signal?.aborted) known = SAFE
    throw e
  } finally {
    clear()
  }
  if (format === 'pdf') blobs.push(makePdf(sheets, opts.title || base))
  const ext = format === 'jpeg' ? 'jpg' : format
  const files = blobs.map((b, i) => new File([b], `${base}${blobs.length > 1 ? `-${String(i + 1).padStart(2, '0')}` : ''}.${ext}`, { type: b.type }))
  return { files, scale: plan.scale, fallback }
}

export async function zipFiles(files: File[], name: string): Promise<File> {
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {}
  for (const f of files) entries[f.name] = [new Uint8Array(await f.arrayBuffer()), { level: 0 }]
  const data = zipSync(entries)
  return new File([data as BlobPart], `${safeName(name)}.zip`, { type: 'application/zip' })
}
