import { compileStyle } from '../style/compile'
import type { PageInfo, Theme } from '../themes/types'
import { ensureFonts } from './fonts'
import { imageInfo, loadImages, type BlobResolver } from './images'
import { layout } from './layout'
import { canvasMeasurer } from './measure'
import { paintPage } from './paint'
import { docTitle, parseMarkdown, plainText } from './parse'
import { autoHeadings } from './structure'
import { tidyBlocks } from './tidy'
import type { Block, DocSettings, Measurer, Page } from './types'

let measurer: Measurer | null = null
function getMeasurer() {
  if (!measurer) {
    measurer = canvasMeasurer()
    // a font that finished late changes every width: start over
    document.fonts?.addEventListener('loadingdone', () => (measurer = canvasMeasurer()))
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

/** Markdown + settings → laid out pages, with fonts and images ready. */
export async function compose(
  content: string,
  settings: DocSettings,
  opts: { date: number; seed: number; resolveBlob: BlobResolver },
): Promise<Composition> {
  const blocks = autoHeadings(tidyBlocks(parseMarkdown(autoTitle(content), true)))
  const theme = compileStyle(settings.style, settings.styleId)
  await Promise.all([
    ensureFonts(theme, plainText(blocks), settings.signature + settings.watermark),
    loadImages(imageSrcs(blocks), opts.resolveBlob),
  ])
  const pages = layout({ blocks, theme, settings, measure: getMeasurer(), image: imageInfo, date: formatDate(opts.date) })
  return {
    content,
    pages,
    theme,
    blocks,
    settings,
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
