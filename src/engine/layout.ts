import { volumes } from '../book/geometry'
import type { Theme } from '../themes/types'
import { coverPage, coverPhoto } from './page/cover'
import { flow } from './page/flow'
import { isSection, makeKit, textOf, type LayoutInput } from './page/kit'
import { paginate, type Paged } from './page/paginate'
import { isArticle, isSpeaker, quoteScale } from './page/quotecard'
import { opening, titleFirst } from './page/collage'
import { noteOn } from './page/note'
import { isLine, isRoll, thingsOf } from './page/modern'
import { asSteps } from './page/section'
import { turns } from './page/talk'
import { PAGE_WIDTH, type Block, type Page, type Run } from './types'
import { across, framed, layoutVertical, suitsVertical } from './vertical'

export { stripSectionNumber } from './page/kit'
export type { LayoutInput } from './page/kit'

/**
 * Blocks → pages. A text goes through these steps, one file each:
 *   flow       every block becomes boxes, stacked from top to bottom
 *   plan       where the cards are cut, all cuts chosen together
 *   paginate   the stack is drawn as those cards, or as one long page
 *   cover      the title, as the first card
 */
export function layout(input: LayoutInput): Page[] {
  const pages = arrange(input)
  if (input.settings.mode !== 'book') return pages
  // The book's left-hand pages are even. Unlike a card set, a cover still
  // occupies a position in the numbering, as do the final blank faces.
  const numTotal = volumes(pages.length) * 8
  return pages.map((p, index) => ({ ...p, num: index + 1, numTotal }))
}

function arrange(input: LayoutInput): Page[] {
  const { theme: T, settings } = input
  const blocks = input.blocks.map((b) => (b.type === 'heading' && b.level === 1 ? { ...b, runs: plainRuns(b.runs) } : b))
  input = { ...input, blocks }
  if (T.vertical && suitsVertical(blocks)) return layoutVertical(input)
  if (T.vertical) input = { ...input, theme: across(T) }
  if (T.collage || T.hero || T.review || T.trip || T.cover.kind === 'grid') input = { ...input, blocks: titleFirst(blocks) }
  if (T.modern) {
    const at = T.modern.kind === 'film' || T.modern.kind === 'caption' ? titleFirst(blocks) : T.modern.kind === 'line' ? quoted(blocks) : blocks
    const suits = { line: isLine, roll: isRoll, tiles: thingsOf, essay: null, caption: null, film: null }[T.modern.kind]
    // a text it is not made for is an article in the same type
    input = { ...input, blocks: at, ...(suits && !suits(at) && { theme: T.modern.article }) }
  }
  if (T.talk) input = { ...input, blocks: turns(blocks) }
  if (T.section?.kind === 'bands') input = { ...input, blocks: asSteps(blocks) }
  if (T.quoteCard && !isArticle(blocks)) return quote({ ...input, blocks: quoted(blocks) })
  if (T.quoteCard) input = { ...input, theme: T.quoteCard.article }
  if (T.faded && blocks.some((b) => 'runs' in b && b.type !== 'heading' && b.runs.some((r) => r.mark))) input = { ...input, theme: stepBack(T, T.faded) }
  const pages = settings.mode === 'book' ? booklet(input) : settings.mode === 'cards' ? cards(input) : compose(input).pages
  if (T.quoteCard) return pages.map((p) => ({ ...p, article: true }))
  return T.vertical ? pages.map((p) => framed(makeKit(input), p)) : pages
}

/** Pages that begin in a way of their own, on cards too. */
const hasOwnHead = (T: Theme) => !!(T.letter || T.diary || T.review || T.year || T.invite || T.recipe || T.entry || T.trip || T.modern)

/** All words but the marked ones in a paler ink. */
const stepBack = (T: Theme, color: string): Theme => ({ ...T, body: { ...T.body, color }, bold: { ...T.bold, color }, italic: { ...T.italic, color }, quote: { ...T.quote, color } })

/** A title is set in one piece: a link or a word of code in it looks like the rest. */
function plainRuns(runs: Run[]): Run[] {
  const out: Run[] = []
  for (const { link: _link, code: _code, ...r } of runs) {
    const last = out[out.length - 1]
    const same = last && (['bold', 'italic', 'strike', 'mark'] as const).every((k) => !last[k] === !r[k])
    if (same) last.text += r.text
    else out.push({ ...r })
  }
  return out
}

/** On a page that is a quote, words need no quote marks of their own; a title
 *  with nothing under it is what is quoted. */
function quoted(blocks: Block[]): Block[] {
  const [first] = blocks
  if (blocks.length === 1 && first.type === 'heading') return [{ ...first, type: 'paragraph' }]
  const rest = first?.type === 'heading' && !first.quote ? blocks.slice(1) : blocks
  return rest.every((b) => b.quote) ? blocks.map((b) => (b.quote ? { ...b, quote: b.quote - 1 } : b)) : blocks
}

/** As large as the words allow; on cards, smaller until they fit on one. */
function quote(input: LayoutInput) {
  const scale = quoteScale(input.theme, input.blocks, input.measure)
  let best = compose(input, { scale })
  if (input.settings.mode !== 'long')
    for (let z = scale * 0.92; best.pages.length > 1 && z >= Math.min(scale, 0.66); z *= 0.92) {
      const next = compose(input, { scale: z })
      if (next.pages.length < best.pages.length) best = next
    }
  return best.pages
}

/** How much of the opening the cover says: its first paragraph, all of it, nothing;
 *  'push' is the first paragraph even where it takes room from the title. */
type Said = 'first' | 'all' | 'push' | 'none'

/** One way to set the whole text. */
interface Way {
  /** size of everything on the cards, against what was asked for */
  scale?: number
  cover?: boolean
  said?: Said
  balance?: boolean
}

/** Only a short, unbroken article can be distributed freely across a sheet. */
export function bookCanBalance({ theme: t, blocks }: Pick<LayoutInput, 'theme' | 'blocks'>) {
  return (
    blocks.length >= 3 &&
    !blocks.some((b) => b.type === 'pagebreak') &&
    !(t.section || t.form || t.collage || t.talk || t.quoteCard || t.vertical || (hasOwnHead(t) && t.modern?.kind !== 'essay'))
  )
}

/** A book has eight physical places even when the text fits on fewer.
 * Try a roomier setting for ordinary prose only. Sectioned designs,
 * manual breaks and multi-volume texts keep their own rhythm. */
function booklet(input: LayoutInput) {
  const normal = cards(input)
  if (!input.settings.bookBalance || normal.length >= 8 || !bookCanBalance(input)) return normal
  // Do not trade a photo, a title or a line of text for another blank page.
  const factor = Math.min(1.48, Math.sqrt(7 / Math.max(1, normal.length - Number(normal[0]?.cover))))
  for (const scale of new Set([factor, Math.min(1.18, factor), 1])) {
    const next = compose(input, { balance: true, said: 'none', scale })
    if (next.fills.some((fill) => fill > 1.001)) continue
    const pages = next.pages
    if (pages.length > normal.length && pages.length <= 8) return pages
  }
  return normal
}

/** Try the ways a set of cards can be made, and take the one that comes out most even. */
function cards(input: LayoutInput) {
  const { blocks, settings } = input
  const plain = compose(input)
  if (!plain.fills.length) return plain.pages
  const title = settings.cover && blocks[0]?.type === 'heading' && blocks[0].level === 1

  // a text of a few lines is one card with its title on it
  if (title && plain.size < 0.5 && !blocks.some((b) => b.type === 'pagebreak')) {
    const whole = compose(input, { cover: false })
    if (whole.fills.length === 1) return larger(input, whole, { cover: false }, 1.6).pages
  }

  let best = plain
  let cost = plain.cost
  let way: Way = {}
  const consider = (next: typeof plain, w: Way, price: number, by: number) => {
    if (next.cost + price >= cost - by) return
    best = next
    cost = next.cost + price
    way = w
  }
  // an opening of a few lines left over from the cover: all of it there, or
  // none; one that is long for a cover goes there if that saves a card
  if (title && (plain.fills[0] < 0.45 || (!plain.said && isPlain(blocks[1]))))
    for (const [said, price] of [['all', 0], ['push', 0.1], ['none', 0.06]] as const) {
      const next = compose(input, { said })
      if (!next.fills.length) return next.pages
      if (next.said !== best.said) consider(next, { said }, price, 0.05)
    }

  // Keep a short checklist together when it only just runs over the page.
  // An invitation or a day plan can afford a larger change in scale.
  const { invite, recipe, entry, trip, modern, form } = input.theme
  const checklist = form && !title && plain.fills.length === 2 && settings.ratio !== '1:1'
  const least = invite ? 0.64 : checklist ? 0.88 : recipe || entry || trip || (modern && modern.kind !== 'essay' && modern.kind !== 'film') ? 0.8 : 1
  if (least < 1 && plain.fills.length > 1 && !blocks.some((b) => b.type === 'pagebreak'))
    for (let scale = 0.94; scale >= least; scale -= 0.04) {
      const next = compose(input, { scale })
      if (next.fills.length === 1) return next.pages
    }

  // a touch smaller or larger, if the cards come out better
  const { said } = way
  const low = Math.min(...best.fills)
  const top = Math.max(...best.fills)
  const count = best.fills.length
  // Even a full card can have a poor turn. Give a stranded list item
  // or sentence ending the same chance to reflow as a sparse last card.
  const reflow = count > 1 && (low < 0.8 || (best.stranded && count <= 8))
  const scales = [...(reflow ? [0.98, 0.96, 0.94] : []), ...(top < 0.92 ? [1.03, 1.06, 1.1] : []), ...(best.size < 0.75 * count ? [1.15, 1.2] : []), ...(count > 1 && low < 0.6 ? [0.92, 0.9] : [])]
  for (const scale of scales) {
    const next = compose(input, { said, scale })
    const t = Math.abs(1 - scale)
    // the smallest sizes only if they save a card
    if (scale >= 0.94 || next.fills.length < count) consider(next, { said, scale }, scale < 1 ? t + 30 * t * t : 0.3 * t + 2.5 * t * t, 0.01)
  }
  // few words, one card: they are set larger
  if (best.fills.length === 1 && best.size < 0.6) best = larger(input, best, way, title ? 1.5 : 2)
  return best.pages
}

/** The largest size, up to `most`, that still leaves everything on one card. */
function larger(input: LayoutInput, plain: ReturnType<typeof compose>, way: Way, most: number) {
  const from = way.scale ?? 1
  for (let k = Math.min(most, Math.sqrt(0.72 / plain.size)); k > 1.03; k *= 0.95) {
    const next = compose(input, { ...way, scale: from * k })
    if (next.fills.length === 1 && next.size <= 0.88) return next
  }
  return plain
}

/** Text set smaller also sets closer: its lines a little, its gaps more. */
function closer(T: Theme, scale: number): Theme {
  if (scale >= 1 || T.quoteCard) return T
  const t = 1 - scale
  const gap = 1 - 3 * t
  const head = <H extends Theme['headings'][1]>(h: H): H => ({ ...h, before: h.before * gap, after: h.after * gap })
  return {
    ...T,
    body: { ...T.body, lineHeight: T.body.lineHeight * (1 - 0.6 * t), paraGap: T.body.paraGap * gap },
    headings: { 1: T.headings[1], 2: head(T.headings[2]), 3: head(T.headings[3]) },
    list: { ...T.list, gap: T.list.gap * gap },
  }
}

const isPlain = (b: Block | undefined): b is Extract<Block, { type: 'paragraph' }> => b?.type === 'paragraph' && !b.say && !b.quote

/** The opening words that go on the cover, and how many blocks they were. */
function spoken(blocks: Block[], said: Said, fits: (sub: Run[]) => boolean): { sub: Run[] | null; used: number } {
  let sub: Run[] | null = null
  let used = 1
  for (let b = blocks[1]; said !== 'none' && isPlain(b); b = blocks[++used]) {
    // "——外婆" goes with the words it signs
    if (sub && !isSpeaker(b) && said !== 'all') break
    const next: Run[] = sub ? [...sub, { text: '\n' }, ...b.runs] : b.runs
    if (!fits(next)) {
      // all of it or only the start: half an opening helps nobody
      if (said === 'all') return spoken(blocks, 'first', fits)
      break
    }
    sub = next
  }
  return { sub, used }
}

/** Set the text one way. The pages are drawn when they are asked for. */
function compose(input: LayoutInput, { scale = 1, said = 'first', cover: wanted = input.settings.cover, balance = false }: Way = {}): Paged & { said: number } {
  const { theme: T, settings } = input
  const kit = makeKit({ ...input, theme: closer(T, scale), settings: { ...settings, fontScale: settings.fontScale * scale } })
  let { blocks } = input
  let cover: (() => Page) | null = null
  // it keeps its size, whatever the cards are set in
  const front = makeKit(input)
  let words: Run[] | null = null
  const title = blocks[0]
  if (kit.cards && wanted && !T.quoteCard && !hasOwnHead(T) && !noteOn(kit, blocks) && title?.type === 'heading' && title.level === 1) {
    // the photograph on the cover speaks for itself
    const shot = T.collage ? opening(blocks) : null
    const photo = shot ? null : coverPhoto(kit, blocks)
    // the opening words leave most of the cover to the title, and to the list of steps
    const steps = T.cover.kind === 'contents' && blocks.filter(isSection).length > 1
    const share = { first: 0.3, all: 0.36, push: Math.min(0.46, 1 - 680 / kit.pageH), none: 0 }[said] * (steps ? (said === 'push' ? 0.8 : 0.62) : photo ? 0.5 : 1)
    const w = T.cover.kind === 'contents' ? kit.W : kit.W * 0.88 - (T.section?.kind === 'rail' ? T.section.inset : 0)
    const fits = (runs: Run[]) => textOf(runs).length <= 170 && kit.place(runs, T.hero?.meta ?? T.cover.sub, 0, 0, w).h <= kit.pageH * share
    // words before the photograph go with it, or nowhere
    const text = photo ? blocks.filter((b) => b !== photo) : blocks
    // covers that hold the title and nothing else leave them in the text
    const only = shot || T.brackets || T.vertical || T.cover.kind === 'titlepage'
    const { sub, used } = only ? { sub: null, used: 1 } : spoken(text, said, fits)
    words = sub
    blocks = text.slice(used).filter((b) => !(shot?.intro && b === shot.photo))
    // a few opening words go on the cover, not on a card of their own
    const first = blocks[0]
    if (shot && first?.type === 'paragraph' && !first.quote && textOf(first.runs).length <= (kit.pageH > PAGE_WIDTH * 1.2 ? 45 : 16)) {
      words = first.runs
      blocks = blocks.slice(1)
    }
    // what the cover says begins there: the title at its top, the rest somewhere below
    const there = input.blocks.filter((b) => !blocks.includes(b)).flatMap((b, i) => (b.at ? [{ at: b.at, y: i ? kit.pageH * 0.5 : 0 }] : []))
    cover = () => ({ ...coverPage(front, title.runs, words, photo), starts: there })
  }
  const set = paginate(kit, flow(kit, blocks, !!cover), !!cover, balance)
  let pages: Page[] | null = null
  return {
    ...set,
    said: words ? textOf(words).length : 0,
    get pages() {
      if (pages) return pages
      pages = [...(cover ? [cover()] : []), ...set.pages].map((p, index, all) => ({ ...p, index, total: all.length }))
      const said = (what: 'name' | 'date') => kit.said[what] || front.said[what]
      pages[pages.length - 1].unsaid = { name: !said('name'), date: !said('date') }
      return pages
    },
  }
}
