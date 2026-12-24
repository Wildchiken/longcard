import { compileStyle } from '../style/compile'
import type { PageInfo, Theme } from '../themes/types'
import { getPieces, loadLetters, measured, missing, widthsVersion, type Rank } from './fonts'
import { imageInfo, loadImages, type BlobResolver } from './images'
import { layout } from './layout'
import { lettersOf, type Letters } from './letters'
import { canvasMeasurer } from './measure'
import { paintPage } from './paint'
import { docTitle, parseMarkdown } from './parse'
import { autoHeadings, isTitle } from './structure'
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

type Kind = DocSettings['style']['detail']['layout']

/** What somebody said is shorter than this; anything longer is an article, on a quote card too. */
export const SAYING = 240

/** Pages that hold what somebody said, and little else. */
const isSaying = (kind?: Kind) => kind === 'quote' || kind === 'excerpt' || kind === 'window'

/** "—— 萧红《呼兰河传》" on a line of its own, near the top */
const SIGNED = /^(?:[^\n]*\n+){1,12}?\s*[—–]{1,2}\s*[^\s—–]/

/**
 * Text without any marks: a short first line followed by a blank one, or by a
 * list, is the title. Not on a quote card, where it is the first half of the
 * quote; nor when somebody has said so (`not`).
 */
export function autoTitle(src: string, kind?: Kind, not?: string) {
  const said = ((isSaying(kind) || kind === 'line') && src.length < SAYING) || (kind === 'note' && SIGNED.test(src)) || (kind === 'letter' && /^\s*[^\n]{1,28}[：:，,！!]\s*\n/.test(src)) || (kind === 'invite' && /^\s*[^\n]{1,28}\n+# /.test(src))
  const m = said ? null : /^\s*([^\s#>|`<+-][^\n]*)\n(?:\s*\n|(?=[-*+] |1[.)] |#{1,6} |```))([\s\S]*)$/.exec(src)
  if (!m || m[1].trim() === not || /^(?:\* |!\[|\d+[.)] )/.test(m[1])) return src
  const line = m[1].trim().replace(/^\*\*([^*]+)\*\*$/, '$1').replace(/\\([!-/:-@[-`{-~])/g, '$1')
  return isTitle(line, m[2]) ? src.replace(m[1], () => '# ' + m[1].trim()) : src
}

/** The blocks to set. One line alone is the title of the page, or, on a quote card, the quote. */
export function toBlocks(content: string, kind?: Kind, not?: string): Block[] {
  const blocks = autoHeadings(tidyBlocks(parseMarkdown(autoTitle(content, kind, not), true)))
  const only = blocks[0]
  if (blocks.length !== 1 || !('runs' in only) || only.quote) return blocks
  const { runs, at } = only
  const words = runs.map((r) => r.text).join('')
  if (kind === 'line') return blocks
  if (isSaying(kind)) return only.type === 'heading' ? [{ type: 'paragraph', runs, quote: 0, at }] : blocks
  if (only.type !== 'paragraph' || kind === 'vertical' || content.trim() === not || words.includes('\n') || Array.from(words).length > 40) return blocks
  return [{ type: 'heading', level: 1, runs, quote: 0, at }]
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
  const blocks = toBlocks(content, settings.style.detail.layout, settings.notTitle)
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
