import type { Page } from '../engine/types'

export interface FontSpec {
  /** one family, or a list: Latin face first, Chinese fallback after */
  family: string | string[]
  weight: number
  italic?: boolean
}

export interface TextStyle {
  font: FontSpec
  size: number
  lineHeight: number
  color: string
  align?: 'left' | 'center' | 'right'
  justify?: boolean
}

export interface HeadingStyle extends TextStyle {
  before: number
  after: number
  /** extra drawing around a heading; (x, y) is the top-left of the heading box */
  paint?: (ctx: CanvasRenderingContext2D, box: HeadingBox) => void
}

export interface HeadingBox {
  x: number
  y: number
  w: number
  h: number
  lineWidths: number[]
  lineHeight: number
  align: 'left' | 'center' | 'right'
  first: boolean
  /** 1-based count of headings of this level so far */
  index: number
  /** draw the heading text again, shifted and recoloured (misprints, shadows) */
  redraw: (ctx: CanvasRenderingContext2D, dx: number, dy: number, color: string) => void
}

export interface PageInfo {
  page: Page
  mode: 'long' | 'cards' | 'book'
  seed: number
  /** the document's title, for running heads */
  title: string
  /** device pixels per page unit */
  scale: number
  signature: string
  showSignature: boolean
  pageNumbers: boolean
  date: string
  watermark: string
}

/** what stands around a quote */
export type Look = 'corners' | 'marks' | 'bare'

/** a speech bubble: its colour, its words, and what lies under marked words and code */
export interface Bubble {
  fill: string
  ink: string
  mark: string
  code: string
}

export interface Theme {
  id: string
  swatch: [string, string, string]
  ink: string
  padding: { x: number; top: number; bottom: number }
  cardPadding: { x: number; top: number; bottom: number }

  /** large numbers: a day, a score, an hour */
  figures: FontSpec
  body: TextStyle & { paraGap: number; indent?: number }
  headings: { 1: HeadingStyle; 2: HeadingStyle; 3: HeadingStyle }
  bold: { font: FontSpec; color?: string }
  italic: { font: FontSpec; color?: string }
  /** `line`: a thin rule under the words; `ink`: marked words are set bold, in this colour */
  mark: { color: string; kind: 'band' | 'under' | 'line' | 'box' | 'invert'; text?: string; ink?: string }
  code: { font: FontSpec; color: string; bg: string; inlineBg: string; size?: number }
  link: { color: string }
  quote: {
    indent: number
    color: string
    font?: FontSpec
    /** extra room above and below a quote, for boxes and big marks */
    space?: number
    paint: (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void
  }
  list: {
    indent: number
    /** space above and below each item */
    gap: number
    color: string
    /** `counted`: Chinese numerals would read well here */
    marker: (ordered: boolean, index: number, depth: number, counted?: boolean) => string
    task?: (ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, done: boolean) => void
    font?: FontSpec
  }
  /** rules of a table (colour, thickness): over and under it, below its head, between its rows */
  table: {
    outer?: [string, number]
    under?: [string, number]
    row?: [string, number]
    head?: { fill?: string; ink?: string; font?: FontSpec }
    /** the first column names the rows: set in bold */
    first?: boolean
    /** air between the edge of the table and its words */
    inset?: number
  }
  hr: { height: number; paint: (ctx: CanvasRenderingContext2D, x: number, cy: number, w: number) => void }
  image: {
    radius: number
    /** extra room above and below for frames that reach outside the photo */
    space?: number
    paint?: (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) => void
    after?: (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) => void
  }
  dropCap?: { font: FontSpec; color: string; lines: number }
  /** line under the title: author · date · reading time */
  meta?: TextStyle & { after: number; /** the rest stands somewhere else on the page */ only?: 'name' | 'time' }
  /** the first paragraph after the title, set larger */
  lead?: TextStyle
  /** blank space above the title, like the opening of a chapter */
  sink?: number
  /** the date closes a long image, as in a printed essay */
  colophon?: TextStyle
  /** mark at the very end of the text */
  endMark?: { kind: 'square' | 'fin'; color: string; font: FontSpec }

  /** a poster: a sheet of colour with the title filling it */
  hero?: {
    color: string
    title: string
    kicker: TextStyle
    meta: TextStyle
    /** space inside the sheet, from its top and bottom edges */
    inset: number
  }
  /** words between two corner brackets, under a large quote mark, or with nothing
   *  around them; the title moves to a source line at the end */
  quoteCard?: {
    look: Look
    color: string
    /** stroke of the brackets */
    thick: number
    attribution: TextStyle
    source: TextStyle
    /** the same paper for a text that is too long for a quote */
    article: Theme
  }
  /** an article: its title stands between the same brackets */
  brackets?: { look: Look; color: string; thick: number; source: TextStyle }
  /** once a sentence is marked, all other words step back into this colour */
  faded?: string
  /** a letter: who and when at the end, to the right */
  letter?: boolean
  /** a diary: the number of the day over the text, and what stands beside it */
  diary?: { color: string; beside: TextStyle }
  /** a review: the score and the last words in `color`, stars not given in `off`;
   *  `fade` is the paper, so far let through */
  review?: { color: string; off: string; small: TextStyle; fade: (alpha: number) => string }
  /** a year in numbers: their colours in turn, the rules between them, what they count */
  year?: { colors: string[]; line: string; title: TextStyle; label: TextStyle; small: string }
  /** an invitation: the line over the title, the rule under it, and who asks */
  invite?: { line: string; over: TextStyle; host: TextStyle }
  /** a recipe: the band with its name, the numbers of the steps, the lines between the ingredients */
  recipe?: { ink: string; color: string; line: string; facts: TextStyle; small: TextStyle }
  /** a word: how it sounds, what kind it is, the rule under it, remarks */
  entry?: { sound: TextStyle; tag: TextStyle; line: string; remark: string }
  /** the plan of a day: the hours and the line they are on, the stops, and notes on them */
  trip?: { color: string; paper: string; name: TextStyle; note: TextStyle }
  /** six pages of large words and small: names, dates and what is said second in `soft`,
   *  a block of colour in `accent` with words in `onAccent`, others in `fill` */
  modern?: { kind: 'line' | 'essay' | 'caption' | 'roll' | 'film' | 'tiles'; small: TextStyle; soft: string; accent: string; onAccent: string; fill: string; article: Theme }
  /** an excerpt on a band of colour at the top, one's own words below it */
  note?: { fill: string; ink: string; mark: string; words: TextStyle; source: TextStyle }
  /**
   * Sections as structure, not just a styled heading:
   *  - rail: numbers, date and author hang in a narrow left column under heavy
   *    rules, and all text stands in the column beside it
   *  - bands: each section is a band across the page (or a card of its own)
   *    with a very large number
   */
  section?: {
    kind: 'rail' | 'bands'
    /** rail: width of the left column, and the space beside it */
    inset: number
    gap: number
    number: { font: FontSpec; size: number; color: string }
    line: string
    /** rail: thickness of the rules */
    rule: number
    /** rail: author, date and reading time beside the opening */
    meta?: TextStyle
    /** bands: every other one has this colour, and this much room above and below */
    tint?: string
    pad: number
  }
  /** a conversation: speech bubbles, the first speaker on the left */
  talk?: { left: Bubble; right: Bubble; name: string }
  /** a board of taped photographs with slips of paper between them */
  collage?: { print: string; slip: string; tape: string; label: string; ink: string }
  /** a printed form: everything in one frame, a box to tick before each item */
  form?: { font: FontSpec; line: string; paper: string; tick: string }
  /** columns that run down and from right to left, on a ruled grid */
  vertical?: {
    /** the rules between the columns, and the frame around them */
    line: string
    edge: string
    ruled: boolean
    frame: 'none' | 'border' | 'double'
    /** the cover of a stitched book: its paper, thread and title slip */
    cover: string
    thread: string
    slip: string
    slipInk: string
    seal: string
  }
  /** long images shorter than width × this are padded out and centred */
  minAspect?: number

  cover: {
    /** what the first card is: a title page, a grid, a list of steps, or just the title */
    kind: 'plain' | 'titlepage' | 'grid' | 'contents'
    /** colour of the rules around a title page */
    frame?: string
    title: TextStyle
    sub: TextStyle
    /** author and date */
    small: TextStyle
    valign: 'top' | 'center' | 'bottom'
    paint?: (ctx: CanvasRenderingContext2D, w: number, h: number, info: PageInfo) => void
  }

  background: (ctx: CanvasRenderingContext2D, w: number, h: number, info: PageInfo) => void
  /** drawn after the content: grain, frames, tape */
  overlay?: (ctx: CanvasRenderingContext2D, w: number, h: number, info: PageInfo) => void
  footer: {
    font: FontSpec
    size: number
    color: string
    layout: 'split' | 'center' | 'stack'
    rule?: string
    numberStyle?: 'slash' | 'dash' | 'roman' | 'plain'
    /** the head of every page says who and when */
    headed?: boolean
    /** cards: the author is not repeated on every one */
    once?: boolean
    /** cards: the title stands where the author would */
    running?: boolean
    /** the page number is already in the running head */
    hidden?: boolean
  }
}
