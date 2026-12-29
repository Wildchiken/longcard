// Shared types for the Longcard layout engine.
// Everything is laid out in a fixed coordinate space that is 1080 units wide;
// rendering scales that space to whatever pixel size is needed.

import { printable, type Paper, type Guides } from '../book/geometry'

export const PAGE_WIDTH = 1080

export interface Run {
  text: string
  bold?: boolean
  italic?: boolean
  code?: boolean
  strike?: boolean
  link?: boolean
  mark?: boolean
}

/** One turn of a conversation: on which side, whether somebody else spoke just
 *  before, and the name to show above it, if any. */
export interface Say {
  left: boolean
  fresh: boolean
  name: string
  /** the items of a list, said in one breath */
  items?: Extract<Block, { type: 'listItem' }>[]
  /** words of somebody else, quoted in the bubble */
  quoted?: boolean
}

/** `at`: where the block starts in the text, for card breaks (see breaks.ts) */
export type Block = { at?: string } & (
  | { type: 'heading'; level: 1 | 2 | 3; runs: Run[]; quote: number }
  | { type: 'paragraph'; runs: Run[]; quote: number; say?: Say }
  | {
      type: 'listItem'
      ordered: boolean
      index: number
      depth: number
      task: boolean | null
      runs: Run[]
      quote: number
    }
  | { type: 'code'; text: string; quote: number; say?: Say }
  | { type: 'table'; head: Run[][]; rows: Run[][][]; align: ('left' | 'center' | 'right' | null)[]; quote: number; say?: Say }
  | { type: 'hr'; quote: number }
  | { type: 'image'; src: string; alt: string; quote: number; size?: number; caption?: string }
  | { type: 'pagebreak'; quote: number }
)

export type Mode = 'long' | 'cards' | 'book'
export type Ratio = '3:4' | '1:1' | '9:16' | '4:5'

export const RATIO_HEIGHT: Record<Ratio, number> = {
  '3:4': 1440,
  '4:5': 1350,
  '1:1': 1080,
  '9:16': 1920,
}

import type { StyleSpec } from '../style/spec'
import { PRESETS } from '../style/presets'

export interface DocSettings {
  /** preset id, `tpl:<id>` for a saved template, or '' once edited from scratch */
  styleId: string
  style: StyleSpec
  /** other styles this text has been tried in, as they were left (see store/choose.ts) */
  tuned?: Record<string, StyleSpec>
  mode: Mode
  ratio: Ratio
  bookPaper: Paper
  bookMargin: number
  bookGuides: Guides
  bookBalance: boolean
  fontScale: number
  signature: string
  showSignature: boolean
  pageNumbers: boolean
  cover: boolean
  watermark: string
  showDate: boolean
  /** the first line of the text, when it is not to be the title that it looks like */
  notTitle?: string
}

export const DEFAULT_SETTINGS: DocSettings = {
  styleId: PRESETS[0].id,
  style: PRESETS[0].spec,
  mode: 'long',
  ratio: '3:4',
  bookPaper: 'A4',
  bookMargin: 3,
  bookGuides: 'full',
  bookBalance: true,
  fontScale: 1,
  signature: '',
  showSignature: true,
  pageNumbers: true,
  cover: true,
  watermark: '',
  showDate: true,
}

export function pageHeight(settings: DocSettings) {
  if (settings.mode !== 'book') return RATIO_HEIGHT[settings.ratio]
  const area = printable(settings.bookPaper, settings.bookMargin)
  return Math.round(PAGE_WIDTH / area.aspect)
}

/** One drawing instruction, positioned in page units. */
export type Op =
  | {
      k: 'text'
      x: number
      y: number // baseline
      text: string
      font: string
      color: string
      /** part of a heading, which stays with what follows it */
      head?: boolean
    }
  /** one piece of a vertical column: (x, y) is its centre. `up` stands, `side` lies
   *  along the column, `mid` centres its ink, `corner` puts it top right (，。、) */
  | { k: 'glyph'; x: number; y: number; text: string; font: string; size: number; color: string; as: 'up' | 'side' | 'mid' | 'corner' }
  | { k: 'rect'; x: number; y: number; w: number; h: number; color: string; r?: number }
  /** `cut`: how far down and in the picture the frame begins, and how large the whole picture is, when only a part of it shows */
  | { k: 'image'; x: number; y: number; w: number; h: number; src: string; r?: number; cut?: { from: number; h: number; left?: number; w?: number } }
  | { k: 'fn'; x: number; y: number; h: number; fn: (ctx: CanvasRenderingContext2D) => void }

export interface Page {
  index: number
  total: number
  width: number
  height: number
  ops: Op[]
  /** content area, for theme decorations that care */
  contentTop: number
  contentBottom: number
  cover: boolean
  /** places where a new card could start: the block, and how far down (or, on vertical pages, across) */
  marks?: { at: string; pos: number }[]
  /** the break in the text that started this card */
  manual?: string
  /** where each block of the text begins: how far down, and on a vertical sheet how far across */
  starts: { at: string; y: number; x?: number }[]
  vertical?: boolean
  /** part of an article on a page meant for a few lines */
  article?: boolean
  /** shows its place in the set some other way than with a number */
  bare?: boolean
  /** no page has said who and when: the foot of the last one does */
  unsaid?: { name: boolean; date: boolean }
  /** card number shown in the footer (a cover is not counted) */
  num: number
  numTotal: number
}

export interface Measurer {
  width(text: string, font: string): number
}

export interface ImageInfo {
  width: number
  height: number
}
