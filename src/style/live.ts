import { DETAIL_OPTIONS, FONT_CHOICES, type StyleSpec } from './spec'

// Not every setting does something on every kind of page: a conversation has no
// headings to dress, vertical columns have no divider. What would do nothing is
// not offered (the test beside this paints them all and compares).

type Layout = StyleSpec['detail']['layout']
type Kind = keyof typeof DETAIL_OPTIONS
export type Setting = keyof StyleSpec['detail'] | `size.${keyof StyleSpec['size']}` | `colors.${keyof StyleSpec['colors']}`

const IDLE: Record<Layout, Setting[]> = {
  article: [],
  cover: ['titleAlign', 'cover', 'meta', 'size.titleGap', 'colors.muted'],
  quote: ['titleDeco', 'endMark', 'cover', 'dropCap', 'meta', 'lead', 'size.title', 'size.titleGap'],
  rail: ['cover', 'footer', 'size.titleGap'],
  steps: ['cover', 'footer', 'number'],
  vertical: ['titleAlign', 'titleDeco', 'endMark', 'hr', 'list', 'indent', 'justify', 'dropCap', 'meta', 'lead', 'size.para', 'size.titleGap'],
  talk: ['titleDeco', 'h2', 'quote', 'cover', 'indent', 'justify', 'dropCap', 'lead', 'size.h2', 'size.titleGap'],
  list: ['titleDeco', 'h2', 'hr', 'list', 'cover', 'lead', 'size.para', 'size.titleGap'],
  excerpt: ['titleDeco', 'endMark', 'cover', 'dropCap', 'meta', 'lead', 'size.title', 'size.titleGap'],
  window: ['titleDeco', 'endMark', 'cover', 'dropCap', 'meta', 'lead', 'size.title', 'size.titleGap'],
  marked: [],
  note: ['titleAlign', 'titleDeco', 'cover', 'lead', 'size.title', 'size.titleGap'],
  letter: ['masthead', 'cover', 'footer', 'meta'],
  diary: ['titleDeco', 'lead', 'masthead', 'cover', 'meta'],
  review: ['lead', 'masthead', 'titleAlign', 'titleDeco', 'cover', 'meta', 'size.titleGap'],
  year: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta', 'size.titleGap'],
  invite: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta', 'dropCap', 'indent', 'justify', 'list'],
  recipe: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta', 'size.titleGap'],
  entry: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta', 'size.titleGap'],
  trip: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta'],
  line: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta', 'size.titleGap'],
  essay: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta'],
  caption: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta', 'size.titleGap'],
  roll: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta', 'size.titleGap'],
  film: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta', 'size.titleGap'],
  tiles: ['titleAlign', 'titleDeco', 'lead', 'masthead', 'cover', 'meta', 'size.titleGap'],
  collage: ['titleAlign', 'titleDeco', 'endMark', 'h2', 'hr', 'cover', 'dropCap', 'lead', 'size.titleGap'],
}

/** Options that look the same on a kind of page, joined with "=": the first stands for all. */
const SAME: Partial<Record<Layout, Partial<Record<Kind, string>>>> = {
  article: { cover: 'center=bottom=top poster' },
  cover: { titleDeco: 'none=rule=underline=bar=box=tape=stamp=ornament=hero sunk' },
  quote: { h2: 'plain=accent center bar rule label number underline squiggle', footer: 'split center=stack' },
  excerpt: { footer: 'split center=stack' },
  window: { footer: 'split center=stack' },
  review: { footer: 'split center=stack' },
  recipe: { footer: 'split center=stack' },
  essay: { footer: 'split center=stack' },
  caption: { footer: 'split center=stack' },
  film: { footer: 'split center=stack' },
  roll: { footer: 'split center=stack' },
  tiles: { footer: 'split center=stack' },
  line: { footer: 'split center=stack' },
  invite: { h2: 'plain=center accent bar rule label number underline squiggle' },
  rail: { h2: 'plain=bar=label center accent rule=number underline=squiggle' },
  steps: { h2: 'plain=bar=rule=number=underline=squiggle=label center accent' },
  vertical: {
    h2: 'plain=center=bar=rule=number=underline=squiggle=label accent',
    quote: 'bar=block=corner=frame marks=plain=note',
    frame: 'none=border=inset double',
    cover: 'center=bottom=top poster',
    footer: 'split center=stack',
  },
  talk: { footer: 'split center=stack' },
  list: { quote: 'bar=block=corner=plain=frame marks=note' },
  collage: { footer: 'split center=stack' },
}

/** Does this setting change anything on such a page? */
export function isLive({ detail, fonts }: StyleSpec, k: Setting) {
  if (k === 'headingBold' && FONT_CHOICES.find((f) => f.key === fonts.heading)?.one) return false
  if (IDLE[detail.layout].includes(k)) return false
  // a running head or a band has the name, the date and the number already
  if (k === 'footer' || k === 'number') return detail.masthead === 'none' || detail.masthead === 'line'
  if (k === 'meta') return detail.masthead !== 'line' && detail.masthead !== 'band'
  return true
}

function groups({ detail, colors }: StyleSpec, k: Kind) {
  const all = SAME[detail.layout]?.[k]?.split(' ').map((g) => g.split('=')) ?? DETAIL_OPTIONS[k].map((o) => [o])
  // headings in the accent colour are plain ones where it is the colour of all headings
  if (k !== 'h2' || colors.accent !== colors.heading) return all
  return all.filter((g) => g[0] !== 'accent').map((g) => (g[0] === 'plain' ? [...g, 'accent'] : g))
}

/** The options of a setting that differ from each other on such a page. */
export const optionsOf = (spec: StyleSpec, k: Kind): string[] => groups(spec, k).map((g) => g[0])

/** Which of these a style is set to. */
export const chosenOf = (spec: StyleSpec, k: Kind): string => groups(spec, k).find((g) => g.includes(spec.detail[k]))![0]
