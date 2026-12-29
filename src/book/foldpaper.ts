import { domToMd } from '../editor/md'
import { keep } from '../editor/photos'
import type { DocSettings } from '../engine/types'
import { dropImages } from '../store/db'
import { presetById } from '../style/presets'
import { diagramTimes, drawFold } from './diagram'
import { papers, sheet, type Paper } from './geometry'

export const isFoldpaper = (f: File) => /\.(foldpaper|json)$/i.test(f.name)
type Page = { title: string; body: string; image: string; graphic?: number }
type Project = { version: 1; name: string; paper: Paper; numbers: boolean; pages: Page[] }
const valid = (s: unknown, limit: number) => typeof s === 'string' && s.length <= limit
const raster = /^data:(image\/(?:jpeg|png|webp));base64,/

/** Only inputs from Foldpaper v1. Its pictures are data, never URL requests. */
function read(data: unknown): Project {
  const book = data as Project
  if (
    !book ||
    book.version !== 1 ||
    !valid(book.name, 100) ||
    !Object.hasOwn(papers, book.paper) ||
    !Array.isArray(book.pages) ||
    book.pages.length !== 8 ||
    typeof book.numbers !== 'boolean'
  )
    throw new Error('foldpaper')
  for (const p of book.pages) {
    if (
      !p ||
      !valid(p.title, 500) ||
      !valid(p.body, 40000) ||
      typeof p.image !== 'string' ||
      (p.image && !raster.test(p.image)) ||
      (p.graphic !== undefined && (!Number.isInteger(p.graphic) || p.graphic < -1 || p.graphic >= diagramTimes.length))
    )
      throw new Error('foldpaper')
  }
  return book
}

/** Recreate the procedural drawings of the bundled folding instructions. */
async function illustration(n: number, paper: Paper) {
  const c = document.createElement('canvas')
  c.width = 1200
  c.height = 780
  try {
    const inset = n === 5 ? 148 : 48
    drawFold(c.getContext('2d')!, { x: inset, y: 40, w: c.width - inset * 2, h: 700 }, diagramTimes[n], 1 / sheet(paper).ratio, undefined, n === 0)
    return await new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('imageBad'))), 'image/png'))
  } finally {
    c.width = c.height = 0
  }
}

function photo(url: string) {
  const prefix = raster.exec(url)!
  const raw = atob(url.slice(prefix[0].length))
  const mime = prefix[1]
  if (
    mime === 'image/png'
      ? !raw.startsWith('\x89PNG\r\n\x1a\n')
      : mime === 'image/jpeg'
        ? !raw.startsWith('\xff\xd8\xff')
        : !raw.startsWith('RIFF') || raw.slice(8, 12) !== 'WEBP'
  )
    throw new Error('imageBad')
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

// Translate just the marks Foldpaper knows. Never let a pasted image
// address, an HTML tag or a literal +++ line become a new instruction.
function text(value: string, tag: 'h1' | 'h2' | 'p') {
  const box = document.createElement('div')
  for (const line of value.trim().replace(/\r\n?/g, '\n').split('\n')) {
    if (!line.trim()) continue
    const marker = tag === 'p' ? (line.match(/^(#{1,4} |> |[-*] |\d+\. )/)?.[0] ?? '') : ''
    let el: HTMLElement
    const list = marker && !/^[>#]/.test(marker)
    if (list) {
      const type = /^\d/.test(marker) ? 'ol' : 'ul'
      let group = box.lastElementChild
      if (group?.localName !== type) {
        group = document.createElement(type)
        if (type === 'ol') group.setAttribute('start', String(parseInt(marker, 10)))
        box.append(group)
      }
      el = document.createElement('li')
      group.append(el)
    } else {
      el = document.createElement(marker.startsWith('#') ? (marker.length > 3 ? 'h3' : 'h2') : tag)
      if (marker === '> ') {
        const quote = document.createElement('blockquote')
        quote.append(el)
        box.append(quote)
      } else box.append(el)
    }
    for (const part of line.slice(marker.length).split(/(\*\*[^*\n]+?\*\*)/g)) {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const strong = document.createElement('strong')
        strong.textContent = part.slice(2, -2)
        el.append(strong)
      } else el.append(part)
    }
  }
  return domToMd(box).replace(/^([ \t]*)(\+\+\+|-{3,})([ \t]*)$/gm, '$1\\$2$3')
}

/** Open an editable copy, not a screenshot. A nonempty face starts a new
 * page. The single manuscript can then reflow as cards or a long image. */
export async function importFoldpaper(file: File) {
  if (file.size > 65 * 1024 * 1024) throw new Error('foldpaper')
  const book = read(JSON.parse(await file.text()))
  const ids: string[] = []
  const leaves: string[] = []
  try {
    for (const [i, p] of book.pages.entries()) {
      const n = p.graphic ?? -1
      const image = p.image ? photo(p.image) : n >= 0 ? await illustration(n, book.paper) : null
      let figure = ''
      if (image) {
        const result = await keep(image)
        if ('why' in result) throw new Error(result.why)
        ids.push(result.id)
        figure = '![](lc:' + result.id + ')'
      }
      const parts = [text(p.title, i === 0 ? 'h1' : 'h2'), figure, text(p.body, 'p')]
      const leaf = parts.filter(Boolean).join('\n\n')
      if (leaf) leaves.push(leaf)
    }
    const style = presetById('book')!
    const settings: Partial<DocSettings> = {
      mode: 'book',
      styleId: style.id,
      style: style.spec,
      bookPaper: book.paper,
      bookBalance: false,
      pageNumbers: book.numbers,
      cover: false,
      showDate: false,
      showSignature: false,
      watermark: '',
    }
    return { title: book.name.trim(), content: leaves.join('\n\n+++\n\n'), settings }
  } catch (e) {
    // Only the unused new images from this failed import can be collected.
    if (ids.length) await dropImages('', Date.now() + 1, ids).catch(() => {})
    throw e
  }
}
