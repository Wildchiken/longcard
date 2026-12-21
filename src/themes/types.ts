import type { Page } from '../engine/types'

export type Family = 'magazine' | 'handmade' | 'minimal' | 'experimental'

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
  upper?: boolean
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
  family: Family
  name: { zh: string; en: string }
  blurb: { zh: string; en: string }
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
    color: string
    marker: (ordered: boolean, index: number, depth: number) => string
    task?: (ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, done: boolean) => void
    font?: FontSpec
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
  /** mark at the very end of the text */
  endMark?: { kind: 'square' | 'fin'; color: string; font: FontSpec }

  /** a full-width colour block with the title at the top of the page */
  hero?: {
    color: string
    title: string
    rule: string
    height: number
    kicker: TextStyle
    meta: TextStyle
    /** space inside the block, from its top and bottom edges */
    inset: number
  }
  /** a centred card: a big quote mark on top, the title moves to a source line at the end */
  quoteCard?: {
    mark: { font: FontSpec; size: number; color: string }
    attribution: TextStyle
    source: TextStyle
    rule: string
    space: number
  }
  /**
   * Sections laid out as structure, not just a styled heading. After the first
   * section heading, text moves into a column:
   *  - rail: the heading and a big number sit in a narrow left column
   *  - steps: each heading is a numbered node on a line that runs down the page
   */
  section?: {
    kind: 'rail' | 'steps'
    /** rail: width of the left column. steps: room for the line and its nodes */
    inset: number
    /** space between that and the text */
    gap: number
    /** "01" in the rail, the digit inside a node */
    number: { font: FontSpec; size: number; color: string }
    /** the heading text in the rail (steps use headings[2]) */
    heading: TextStyle
    /** rail: hairline between sections. steps: the line */
    line: string
    /** steps: node fill and size */
    node?: { color: string; size: number }
  }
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
    title: TextStyle
    sub: TextStyle
    valign: 'top' | 'center' | 'bottom'
    upper?: boolean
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
  }
}
