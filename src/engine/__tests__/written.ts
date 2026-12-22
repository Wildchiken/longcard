import { compileStyle } from '../../style/compile'
import { presetById } from '../../style/presets'
import { layout } from '../layout'
import { scribe } from '../letters'
import { fakeMeasurer } from '../measure'
import { paintPage } from '../paint'
import { docTitle, parseMarkdown } from '../parse'
import { DEFAULT_SETTINGS, type DocSettings } from '../types'

export const NAME = '沈砚'
export const DATE = '2031.04.05'

/** Set a text and write down every word that is painted, page by page: also those
 *  in footers and covers, and those that lean with the paper they stand on. */
export function written(md: string, styleId: string, s: Partial<DocSettings> = {}, image = () => ({ width: 800, height: 600 })) {
  const { spec } = presetById(styleId)!
  const settings: DocSettings = { ...DEFAULT_SETTINGS, styleId, style: spec, signature: NAME, ...s }
  const theme = compileStyle(settings.style, styleId)
  const blocks = parseMarkdown(md, true)
  const date = settings.showDate ? DATE : ''
  const pages = layout({ blocks, theme, settings, measure: fakeMeasurer(), image, date: DATE })
  const info = {
    mode: settings.mode, seed: 1, title: blocks[0]?.type === 'heading' && blocks[0].level === 1 ? docTitle(md) : '',
    signature: settings.signature, showSignature: settings.showSignature, pageNumbers: settings.pageNumbers, date, watermark: '',
  }
  const words = pages.map((page) => {
    const out: string[] = []
    paintPage(scribe((t) => void out.push(t), fakeMeasurer().width), page, theme, { scale: 1, info })
    return out.join('')
  })
  return { pages, words, theme, blocks }
}
