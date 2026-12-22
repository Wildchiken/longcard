import { compileStyle } from '../style/compile'
import type { PageInfo, Theme } from '../themes/types'
import { getPieces, loadLetters, measured, missing, widthsVersion, type Rank } from './fonts'
import { imageInfo, loadImages, type BlobResolver } from './images'
import { layout } from './layout'
import { lettersOf, type Letters } from './letters'
import { canvasMeasurer } from './measure'
import { paintPage } from './paint'
import { docTitle, parseMarkdown } from './parse'
import { autoHeadings } from './structure'
import { tidyBlocks } from './tidy'
import type { Block, DocSettings, Measurer, Page } from './types'

let measurer: Measurer | null = null
let version = -1
function getMeasurer() {
  // a font that has come since changes widths measured without it: start over
  if (!measurer || version !== widthsVersion()) {
    measurer = canvasMeasurer()
    version = widthsVersion()
  }
  return measurer
}

export interface Composition {
  /** the text this was made from */
  content: string
  pages: Page[]
  theme: Theme
  blocks: Block[]
  settings: DocSettings
  info: Omit<PageInfo, 'page' | 'scale'>
  /** every letter of it can be drawn */
  ready: boolean
  /** how long to wait for a font before the system's stands in, in ms */
  patience: number
}

/** The letters of a composition, from the top down to `upTo`. */
export function lettersIn(c: Composition, upTo = Infinity): Letters {
  const notes: Letters = new Map()
  const { width } = getMeasurer()
  for (const page of c.pages) {
    if (upTo <= 0) break
    lettersOf(c, page, width, 0, Math.min(page.height, upTo), notes)
    upTo -= page.height
  }
  return notes
}

/** Fetch what a part of a page needs; null if it can be painted right away. */
export function waitFor(c: Composition, page: Page, y0: number, y1: number): Promise<boolean> | null {
  if (c.ready) return null
  const need = missing(lettersOf(c, page, getMeasurer().width, y0, y1))
  return need.length ? getPieces(need, 0, c.patience) : null
}

/** Fetch every letter of a composition. False if some did not come. */
export async function complete(c: Composition, rank: Rank, patience = c.patience) {
  if (!c.ready) c.ready = await loadLetters(lettersIn(c), rank, patience)
  return c.ready
}

/**
 * Plain text pasted without any marks: a short first line followed by a blank
 * line is the title, as people expect from the original app.
 */
export function autoTitle(src: string) {
  const m = /^\s*([^\n#>\-*+\d`!\[|][^\n]{0,39})\n\s*\n/.exec(src)
  if (!m || /[。！？.!?，,]$/.test(m[1].trim())) return src
  // "老板：早" opens a conversation, it does not name one
  const who = /^\s*([^\s：:]{1,12})\s*[：:]/.exec(m[1])
  if (who && src.split('\n').filter((l) => l.trim().startsWith(who[1]) && /^\s*[：:]/.test(l.trim().slice(who[1].length))).length > 1) return src
  return src.replace(m[1], '# ' + m[1].trim())
}

export function formatDate(t: number) {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`
}

export function imageSrcs(blocks: Block[]) {
  return blocks.filter((b) => b.type === 'image').map((b) => (b as { src: string }).src)
}

export interface ComposeOptions {
  date: number
  seed: number
  resolveBlob: BlobResolver
  /** have the letters ready this far down; the rest can follow (`complete`) */
  upTo?: number
  rank?: Rank
  patience?: number
}

/** Markdown + settings → laid out pages, with images and fonts ready. */
export async function compose(content: string, settings: DocSettings, opts: ComposeOptions): Promise<Composition> {
  const { upTo = Infinity, rank = 0, patience = 8000 } = opts
  const blocks = autoHeadings(tidyBlocks(parseMarkdown(autoTitle(content), true)))
  const theme = compileStyle(settings.style, settings.styleId)
  await loadImages(imageSrcs(blocks), opts.resolveBlob)
  const c: Composition = {
    content,
    pages: [],
    theme,
    blocks,
    settings,
    ready: false,
    patience,
    info: {
      mode: settings.mode,
      seed: opts.seed,
      title: blocks[0]?.type === 'heading' && blocks[0].level === 1 ? docTitle(content) : '',
      signature: settings.signature.trim(),
      showSignature: settings.showSignature,
      pageNumbers: settings.pageNumbers,
      date: settings.showDate ? formatDate(opts.date) : '',
      watermark: settings.watermark,
    },
  }
  // A Chinese character is as wide as it is high in every font, so lines can
  // be broken before its font is here. Letters and figures have to be measured:
  // set the pages once to learn which are used, fetch those, and set them again.
  for (let round = 0; ; round++) {
    c.pages = layout({ blocks, theme, settings, measure: getMeasurer(), image: imageInfo, date: formatDate(opts.date) })
    const need = missing(lettersIn(c))
    const narrow = need.filter(measured)
    if (!need.length) c.ready = true
    if (!narrow.length || round === 2) break
    // what is on screen will hardly change: ask for it in the same breath
    if (!round) void loadLetters(lettersIn(c, upTo), rank, patience)
    if (!(await getPieces(narrow, rank, patience))) break
  }
  if (!c.ready) {
    const seen = await loadLetters(lettersIn(c, upTo), rank, patience)
    if (upTo === Infinity) c.ready = seen
  }
  return c
}

/** Paint a page, or a strip of it, onto a new canvas. */
export function renderToCanvas(c: Composition, page: Page, scale: number, y0 = 0, y1 = page.height) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(page.width * scale)
  canvas.height = Math.max(1, Math.round((y1 - y0) * scale))
  const ctx = canvas.getContext('2d', { alpha: false })!
  paintPage(ctx, page, c.theme, { scale, y0, y1, info: c.info })
  return canvas
}
