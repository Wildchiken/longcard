import { zlibSync } from 'fflate'
import { encodePng } from '../engine/png'
import { complete, type Composition } from '../engine/render'
import { unreadImages } from '../engine/images'
import { imposed, sheet, volumes, type Paper, type Guides } from './geometry'
import { faceCanvas, lines, sheetCanvas } from './draw'
import { density } from './density'

const enc = new TextEncoder()
const num = (v: number) => Number(v.toFixed(6))
const unit = 72 / 25.4
type Block = string | Uint8Array
function pdfFile(objects: Block[][]) {
  const chunks: BlobPart[] = []
  let size = 0
  const append = (part: Block) => {
    const data = typeof part === 'string' ? enc.encode(part) : part
    chunks.push(data as Uint8Array<ArrayBuffer>)
    size += data.length
  }
  append('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')
  const offsets = objects.map((parts, i) => {
    const offset = size
    append(i + 1 + ' 0 obj\n')
    parts.forEach(append)
    append('\nendobj\n')
    return String(offset).padStart(10, '0') + ' 00000 n \n'
  })
  const xref = size
  append('xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n' + offsets.join(''))
  append('trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n')
  return new Blob(chunks, { type: 'application/pdf' })
}

/** Embed lossless flattened page faces. Text uses the very same CJK metrics as
 * preview even if the shop printer has none of the author's fonts. */
async function imageStream(c: HTMLCanvasElement): Promise<Block[]> {
  const w = c.width,
    h = c.height,
    bytes = c.getContext('2d')!.getImageData(0, 0, w, h).data
  const rgb = new Uint8Array(w * h * 3)
  for (let i = 0, j = 0; i < bytes.length; i += 4) {
    rgb[j++] = bytes[i]
    rgb[j++] = bytes[i + 1]
    rgb[j++] = bytes[i + 2]
  }
  const data =
    typeof CompressionStream === 'undefined'
      ? zlibSync(rgb, { level: 5 })
      : new Uint8Array(await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
  return [
    '<< /Type /XObject /Subtype /Image /Width ' +
      w +
      ' /Height ' +
      h +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ' +
      data.length +
      ' >>\nstream\n',
    data,
    '\nendstream',
  ]
}

function guides(paper: Paper, style: Guides) {
  const { h } = sheet(paper)
  if (style === 'none') return ''
  const out = ['q ' + unit + ' 0 0 ' + unit + ' 0 0 cm']
  for (const { x, y, toX, toY, cut } of lines(paper, style)) {
    out.push(cut ? '[] 0 d 0.86 0.25 0.15 RG 0.29 w' : (style === 'full' ? '[1.6 1.4]' : '[]') + ' 0 d 0.44 0.47 0.49 RG 0.17 w')
    out.push([x, h - y, 'm', toX, h - toY, 'l S'].join(' '))
  }
  return out.join('\n') + '\nQ\n'
}

export type BookFormat = 'print' | 'read' | 'png'
type Progress = (fraction: number) => Promise<void>

/** Each real face is rasterized once, upright. PDF matrices alone determine
 * how it is placed on the physical sheet. No giant canvas or JPEG step. */
async function pdf(comp: Composition, reading: boolean, progress: Progress) {
  const { bookPaper, bookGuides } = comp.settings
  const { w, h, pw, ph } = sheet(bookPaper)
  const width = num((reading ? pw : w) * unit),
    height = num((reading ? ph : h) * unit)
  const n = comp.pages.length,
    count = volumes(n) * (reading ? 8 : 1)
  const first = 3 + n
  const objects: Block[][] = [
    ['<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>'],
    ['<< /Type /Pages /Count ' + count + ' /Kids [' + Array.from({ length: count }, (_, i) => first + i * 2 + ' 0 R').join(' ') + '] >>'],
  ]
  for (let i = 0; i < n; i++) {
    const c = faceCanvas(comp, i, Math.round((pw / 25.4) * (reading ? 300 : 450)))
    try {
      objects.push(await imageStream(c))
    } finally {
      c.width = c.height = 0
    }
    await progress((i + 1) / n)
  }
  for (let i = 0; i < count; i++) {
    const refs = (reading ? [{ page: i, col: 0, row: 1, upsideDown: false }] : imposed(i)).filter(({ page }) => page < n)
    const resources = refs.map(({ page }) => '/P' + page + ' ' + (3 + page) + ' 0 R').join(' ')
    const content =
      refs
        .map(({ page, col, row, upsideDown }) => {
          const sign = upsideDown ? -1 : 1
          const x = pw * (col + Number(upsideDown)),
            y = ph * (1 - row + Number(upsideDown))
          const matrix = [pw * sign * unit, 0, 0, ph * sign * unit, x * unit, y * unit].map(num).join(' ')
          return 'q ' + matrix + ' cm /P' + page + ' Do Q\n'
        })
        .join('') + (reading ? '' : guides(bookPaper, bookGuides))
    objects.push([
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        width +
        ' ' +
        height +
        '] /Resources << /XObject << ' +
        resources +
        ' >> >> /Contents ' +
        (first + i * 2 + 1) +
        ' 0 R >>',
    ])
    objects.push(['<< /Length ' + enc.encode(content).length + ' >>\nstream\n', content, 'endstream'])
  }
  return pdfFile(objects)
}

async function png(comp: Composition, volume: number, progress: Progress) {
  const { w, h } = sheet(comp.settings.bookPaper)
  const width = Math.round((w / 25.4) * 300),
    height = Math.round((h / 25.4) * 300)
  let strip: HTMLCanvasElement | undefined,
    top = 0
  // Keep a small overlap so a block crossing the half-sheet line fits.
  try {
    const blob = await encodePng(
      width,
      height,
      (y, rows) => {
        if (!strip || y + rows > top + strip.height) {
          if (strip) strip.width = strip.height = 0
          top = y
          strip = sheetCanvas(comp, volume, width, height, y, Math.min(height - y, Math.ceil(height / 2) + 64))
        }
        return strip.getContext('2d')!.getImageData(0, y - top, width, rows).data
      },
      progress,
    )
    return new Blob([density(new Uint8Array(await blob.arrayBuffer()), 300)], { type: 'image/png' })
  } finally {
    if (strip) strip.width = strip.height = 0
  }
}

export async function exportBook(comp: Composition, format: BookFormat, name: string, signal: AbortSignal, onProgress: (f: number) => void) {
  if (comp.settings.mode !== 'book' || !comp.pages.length || unreadImages(comp.content).length) throw new Error('Incomplete book')
  const ready = await complete(comp, 0, 15000)
  signal.throwIfAborted()
  const progress = async (done: number) => {
    onProgress(done)
    await new Promise((resolve) => setTimeout(resolve, 0))
    signal.throwIfAborted()
  }
  const files: File[] = []
  const title =
    name
      .replace(/[\\/:*?"<>|\x00-\x1F]+/g, '-')
      .trim()
      .slice(0, 88) || 'Longcard'
  if (format === 'png') {
    const n = volumes(comp.pages.length)
    for (let v = 0; v < n; v++) {
      const image = await png(comp, v, (f) => progress((v + f) / n))
      files.push(new File([image], title + (n > 1 ? '-' + (v + 1) : '') + '.png', { type: 'image/png' }))
    }
  } else {
    const out = await pdf(comp, format === 'read', progress)
    files.push(new File([out], title + '.pdf', { type: 'application/pdf' }))
  }
  return { files, fallback: !ready }
}
