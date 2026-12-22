import { autoTitle } from '../engine/render'
import { parseMarkdown } from '../engine/parse'
import { autoHeadings } from '../engine/structure'
import { suggestStyle, type Suggestion } from '../engine/suggest'
import type { DocSettings } from '../engine/types'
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

/** The style this text seems made for, when it is not the one in use. */
export function styleFor(content: string, current: string): Suggestion | null {
  const s = suggestStyle(autoHeadings(parseMarkdown(autoTitle(content))))
  // a style of one's own is a choice already made
  return s && s !== current && !current.startsWith('tpl:') ? s : null
}
