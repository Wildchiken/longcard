import { coverPage } from './page/cover'
import { flow } from './page/flow'
import { makeKit, textOf, type LayoutInput } from './page/kit'
import { paginate } from './page/paginate'
import { isSpeaker, quoteScale } from './page/quotecard'
import { turns } from './page/talk'
import type { Page } from './types'
import { layoutVertical, suitsVertical } from './vertical'

export { stripSectionNumber } from './page/kit'
export type { LayoutInput } from './page/kit'

/**
 * Blocks → pages. A text goes through three steps, one file each:
 *   flow       every block becomes boxes, stacked from top to bottom
 *   paginate   the stack is cut into cards, or kept as one long page
 *   cover      the title, as the first card
 */
export function layout(input: LayoutInput): Page[] {
  const { theme: T, settings, blocks } = input
  if (T.vertical && suitsVertical(blocks)) return layoutVertical(input)
  if (T.talk) input = { ...input, blocks: turns(blocks) }
  const at = (k: number, trim = 0) => compose({ ...input, settings: { ...settings, fontScale: settings.fontScale * k } }, trim)

  if (T.quoteCard) {
    // as large as the words allow; on cards, smaller until they fit on one
    const k = quoteScale(blocks)
    let best = at(k)
    const floor = Math.min(k, 0.66)
    for (let z = k * 0.92; settings.mode === 'cards' && best.pages.length > 1 && z >= floor; z *= 0.92) {
      const next = at(z)
      if (next.pages.length < best.pages.length) best = next
    }
    return best.pages
  }

  const first = at(1)
  // a last card with a line or two on it: a touch smaller often saves it
  if (first.loose && first.fill < 0.24)
    for (const k of T.talk ? [0.97, 0.94, 0.91, 0.88] : [0.98, 0.96, 0.94]) {
      const next = at(k)
      if (next.pages.length < first.pages.length) return next.pages
    }
  // turns and items can move over instead: end every card a little earlier
  if ((T.talk || T.form) && first.loose && first.fill < 0.3) {
    let best = first
    for (let trim = 0.05; trim <= 0.4; trim += 0.05) {
      const next = at(1, trim)
      if (next.pages.length > first.pages.length) break
      if (next.fill > best.fill) best = next
      if (best.fill >= 0.4) break
    }
    return best.pages
  }
  return first.pages
}

function compose(input: LayoutInput, trim: number) {
  const kit = makeKit(input)
  const { T, cards } = kit
  let { blocks } = input
  let cover: Page | null = null
  const title = blocks[0]
  if (cards && input.settings.cover && !T.quoteCard && title?.type === 'heading' && title.level === 1) {
    const next = blocks[1]
    let used = 1
    let sub = null
    if (T.cover.kind !== 'titlepage' && next?.type === 'paragraph' && !next.say && textOf(next.runs).length <= 120) {
      sub = next.runs
      used = 2
      // "——外婆" goes with the words it signs
      const by = blocks[2]
      if (by?.type === 'paragraph' && isSpeaker(by)) {
        sub = [...sub, { text: '\n' }, ...by.runs]
        used = 3
      }
    }
    blocks = blocks.slice(used)
    cover = coverPage(kit, title.runs, sub)
  }
  const set = paginate(kit, flow(kit, blocks), !!cover, trim * (kit.pageH - kit.pad.top - kit.pad.bottom))
  const pages = cover ? [cover, ...set.pages] : set.pages
  return { ...set, pages: pages.map((p, index) => ({ ...p, index, total: pages.length })) }
}
