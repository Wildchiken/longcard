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
  mode: 'long' | 'cards'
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

export interface Theme {
  id: string
  swatch: [string, string, string]
  ink: string
  padding: { x: number; top: number; bottom: number }
  cardPadding: { x: number; top: number; bottom: number }

  body: TextStyle & { paraGap: number; indent?: number }
  headings: { 1: HeadingStyle; 2: HeadingStyle; 3: HeadingStyle }
  bold: { font: FontSpec; color?: string }
  italic: { font: FontSpec; color?: string }
  mark: { color: string; kind: 'band' | 'under' | 'box' | 'invert'; text?: string }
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
    marker: (ordered: boolean, index: number, depth: number) => string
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
  meta?: TextStyle & { after: number; /** the masthead already shows author and date */ timeOnly?: boolean }
  /** the first paragraph after the title, set larger */
  lead?: TextStyle
  /** blank space above the title, like the opening of a chapter */
  sink?: number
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
  /** words between two corner brackets; the title moves to a source line at the end */
  quoteCard?: {
    color: string
    /** stroke of the brackets */
    thick: number
    attribution: TextStyle
    source: TextStyle
  }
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
  talk?: { left: { fill: string; ink: string }; right: { fill: string; ink: string }; name: string }
  /** a board of taped photographs with slips of paper between them */
  collage?: { print: string; slip: string; tape: string; label: string; ink: string }
  /** a printed form: everything in one frame, a box to tick before each item */
  form?: { font: FontSpec; line: string; paper: string; done: string; tick: string }
  /** columns that run down and from right to left, on a ruled grid */
  vertical?: {
    /** column rules and frame */
    line: string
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
    /** author and date are already shown at the top: only page numbers here */
    hideMeta?: boolean
    /** cards: the title stands where the author would */
    running?: boolean
    /** the page number is already in the running head */
    hidden?: boolean
  }
}
