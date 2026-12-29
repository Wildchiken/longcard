import { isSection } from '../engine/page/kit'
import { countNamed, isLine, isRoll, long, thingsOf } from '../engine/page/modern'
import { WHEN } from '../engine/page/occasions'
import { isArticle, isSpeaker } from '../engine/page/quotecard'
import { asSteps } from '../engine/page/section'
import { autoTitle } from '../engine/render'
import { parseMarkdown, wordsOf } from '../engine/parse'
import { autoHeadings } from '../engine/structure'
import { suggestStyle, type Suggestion } from '../engine/suggest'
import type { DocSettings, Mode } from '../engine/types'
import { PRESETS, SIZE_STEPS, SPACE_STEPS, sized, spaced, type Preset } from '../style/presets'
import { sameSpec, type StyleSpec } from '../style/spec'
import { useDocs } from './docs'
import { originalOf } from './styles'

// Choosing a style. What was changed by hand in one style is kept with the
// text, so that looking at another style loses nothing; the quick steps for
// size and spacing are about the reader, not the style, and go along.

/** The built-in style a look belongs to: the one with the same kind of page. */
export const presetOf = (spec: StyleSpec): Preset => PRESETS.find((p) => p.spec.detail.layout === spec.detail.layout)!

/** A style as it was before anything was changed in it. */
export const baseOf = (s: Pick<DocSettings, 'styleId' | 'style'>): StyleSpec => originalOf(s.styleId) ?? presetOf(s.style).spec

/** Which quick size and spacing step a style is on, if any. */
export function stepsOf(spec: StyleSpec, base: StyleSpec) {
  const size = SIZE_STEPS.find((s) => sized(spec, base, s.k).body === spec.size.body && sized(spec, base, s.k).title === spec.size.title)
  const space = SPACE_STEPS.find((s) => {
    const z = spaced(spec, base, s)
    return z.line === spec.size.line && z.para === spec.size.para
  })
  return { size, space }
}

/** Has anything been changed that the quick steps do not cover? */
export function isTuned(spec: StyleSpec, base: StyleSpec) {
  const { size, space } = stepsOf(spec, base)
  let plain = base
  if (size) plain = { ...plain, size: sized(plain, base, size.k) }
  if (space) plain = { ...plain, size: spaced(plain, base, space) }
  return !sameSpec(plain, spec)
}

/** The settings for another style: as it was left the last time, or as it comes. */
export function changeStyle(s: DocSettings, styleId: string, fresh: StyleSpec): Pick<DocSettings, 'styleId' | 'style' | 'tuned'> {
  const base = baseOf(s)
  const { [s.styleId]: _was, ...tuned } = s.tuned ?? {}
  if (isTuned(s.style, base)) tuned[s.styleId] = s.style
  let style = tuned[styleId] ?? fresh
  const [here, there] = [stepsOf(s.style, base), stepsOf(style, fresh)]
  if (here.size && there.size) style = { ...style, size: sized(style, fresh, here.size.k) }
  if (here.space && there.space) style = { ...style, size: spaced(style, fresh, here.space) }
  return { styleId, style, tuned }
}

export function pickStyle(styleId: string, fresh: StyleSpec) {
  const { doc, setSettings } = useDocs.getState()
  if (doc && styleId !== doc.settings.styleId) setSettings(changeStyle(doc.settings, styleId, fresh))
}

/** The style in use, as it comes. */
export function resetStyle() {
  const { doc, setSettings } = useDocs.getState()
  if (!doc) return
  const { [doc.settings.styleId]: _was, ...tuned } = doc.settings.tuned ?? {}
  setSettings({ style: baseOf(doc.settings), tuned })
}

const read = (content: string) => autoHeadings(parseMarkdown(autoTitle(content)))

/** The style this text seems made for, when it is not the one in use. */
export function styleFor(content: string, current: string): Suggestion | null {
  const s = suggestStyle(read(content))
  // a style of one's own is a choice already made
  return s && s !== current && !current.startsWith('tpl:') ? s : null
}

type Choice = Suggestion | 'cover' | 'window'

/** Keep the order stable while the user tries different styles. Strong
 * matches come before general reading pages. */
export function recommendedStyles(content: string, mode: Mode = 'long'): string[] {
  const blocks = read(content)
  const title = blocks[0]?.type === 'heading' && blocks[0].level === 1 ? wordsOf(blocks[0]) : ''
  const body = title ? blocks.slice(1) : blocks
  const hint = suggestStyle(blocks)
  const marked = body.some((b) => 'runs' in b && b.runs.some((r) => r.mark))
  const out = new Set<Choice>()
  const add = (...ids: Choice[]) => ids.forEach((id) => out.add(id))
  const finish = () => {
    if (mode === 'book' || hint === 'book') add('book')
    add('essay', 'book')
    if (marked) add('marked')
    add('cover')
    // Both reading layouts can spread a short manuscript across a booklet.
    // Keep a specialist style first when the text really calls for one.
    const [first] = out
    const order = mode === 'book' ? new Set([first, 'book', 'essay', ...out]) : out
    return [...order].slice(0, 5)
  }
  if (!blocks.length || body.some((b) => b.type === 'table' || b.type === 'code')) return finish()

  // General shapes are checked against the actual layout rules below.
  // The remaining hints recognise a specific format (a recipe, a day, etc.).
  if (hint && !['line', 'excerpt', 'essay', 'book', 'roll', 'tiles', 'list', 'caption', 'film', 'collage'].includes(hint)) add(hint)

  const photos = body.filter((b) => b.type === 'image' && !b.quote)
  if (photos.length) {
    const lead = body.slice(0, 2).includes(photos[0])
    const length = long(body.map(wordsOf).join(''))
    const brief = length <= 110 * photos.length && body.every((b) => !b.quote && (b.type === 'paragraph' || b.type === 'image'))
    // A few words can sit on a photo. Keep a score or an itinerary below it.
    const photo = photos[0]
    const words = length + (photo.type === 'image' && photo.caption ? long(photo.caption) : 0)
    const overlay = lead && brief && !out.size && photos.length === 1 && words <= 64
    if (brief && photos.length > 1) add('collage')
    if (overlay && words <= 22) add('film')
    if (lead && (brief || hint === 'caption' || hint === 'film')) add('caption')
    if (overlay) add('film')
    if (brief) add('collage')
    return finish()
  }

  const items = body.filter((b) => b.type === 'listItem' && !b.depth && !b.quote)
  const tasks = items.some((b) => b.type === 'listItem' && b.task !== null)
  const heads = body.filter(isSection)
  if (!tasks && (hint === 'roll' || ((!hint || hint === 'line') && countNamed(body) >= 2)) && isRoll(blocks)) add('roll')

  const plain = body.every((b) => b.type === 'paragraph')
  if (plain) {
    const short = blocks.length <= 4 && !isArticle(blocks)
    if (marked && short) add('marked')
    if (title && body.length <= 5 && WHEN.test(body.map(wordsOf).join('\n'))) {
      if (/^come (?:and|over|to)\b/i.test(title)) add('invite')
      if (/集市|市集|读书会|展览|演出|\b(market|meetup|concert|exhibition)\b/i.test(title)) add('cover')
    }
    if (!out.size && short) {
      if (hint === 'excerpt' || body.some((b) => b.quote || isSpeaker(b))) add('excerpt', 'window')
      else if (mode !== 'book' && isLine(blocks) && body.length <= 2) {
        if (title && body.length) add('cover')
        add('line')
        if (!title) add('window', 'excerpt')
      }
    }
  }

  if (items.length || heads.length) {
    if (asSteps(blocks) !== blocks) add('steps')
    // A few items inside a story do not make the whole page a checklist.
    const main = items.length > 0 && items.length >= 2 * body.filter((b) => b.type === 'paragraph').length
    const tiles = !tasks && hint !== 'recipe' && (main || heads.length > 0) ? thingsOf(blocks) : null
    if (hint === 'list' || (main && hint !== 'tiles' && !tiles?.things.some((t) => t.text.length))) add('list')
    if (tiles) {
      add('tiles')
      if (heads.length >= 2 && heads.length <= 9) add('steps')
    }
    if (main) add('list')
  }
  return finish()
}
