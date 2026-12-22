import type { Theme } from '../../themes/types'
import { fontString } from '../fonts'
import { wordsOf } from '../parse'
import { PAGE_WIDTH, type Block, type Measurer, type Op, type Run } from '../types'
import { posterTitle } from './bigtitle'
import { HAN, U, scaled, shift, textOf, type Box, type Kit } from './kit'

// A quote card: the words between two heavy corner brackets, set as large as
// there are few of them. The title becomes the source, beside the closing one.
// A text too long for that is an article: its title stands between the brackets.

/** The brackets of this page; on a square card they give way to the words. */
function bracketsOf(kit: Kit) {
  const { color, thick } = (kit.T.quoteCard ?? kit.T.brackets)!
  const k = kit.T.quoteCard && kit.cards && kit.settings.ratio === '1:1' ? 0.66 : 1
  return { color, thick: thick * (k < 1 ? 0.8 : 1), arm: 34 * U * k, leg: 46 * U * k, gap: 18 * U * k }
}

function corner(kit: Kit, x: number, y: number, open: boolean): Op[] {
  const { color, thick, arm, leg } = bracketsOf(kit)
  return open
    ? [
        { k: 'rect', x, y, w: arm, h: thick, color },
        { k: 'rect', x, y, w: thick, h: leg, color },
      ]
    : [
        { k: 'rect', x: x - arm, y: y - thick, w: arm, h: thick, color },
        { k: 'rect', x: x - thick, y: y - leg, w: thick, h: leg, color },
      ]
}

const isTitle = (b: Block) => b.type === 'heading' && b.level === 1 && !b.quote

/** More than a few sentences, or words with a structure of their own: not a quote. */
export function isArticle(blocks: Block[]) {
  const rest = blocks.filter((b) => !isTitle(b))
  return Array.from(rest.map(wordsOf).join('')).length > 170 || rest.some((b) => b.type === 'code' || b.type === 'table') || rest.filter((b) => b.type === 'heading').length > 1
}

const clausesOf = (text: string) => text.match(/[^，。；：！？,;:!?]+[，。；：！？,;:!?”」』]*/g) ?? [text]

/** What a clause takes of a line: the blank half of the mark at its end may stand in the margin. */
function roomFor(measure: Measurer, clause: string, font: string) {
  const mark = /[，。；：、]$/.exec(clause)?.[0]
  return measure.width(clause, font) - (mark ? measure.width(mark, font) / 2 : 0)
}

/** Few words are set large, many small: the page looks equally full. */
export function quoteScale(T: Theme, blocks: Block[], measure: Measurer) {
  const text = blocks.filter((b) => !isTitle(b) && !isSpeaker(b)).map(wordsOf).join('\n')
  const n = Array.from(text.replace(/\n/g, '')).length
  const k = Math.min(1.7, Math.max(0.68, Math.sqrt(70 / Math.max(1, n))))
  if (n > 40) return k
  // a few clauses: as large as the longest of them allows
  const font = fontString(T.body.font, T.body.size)
  const widest = Math.max(1, ...text.split('\n').flatMap(clausesOf).map((c) => roomFor(measure, c, font)))
  return Math.max(k, Math.min(2.7, ((PAGE_WIDTH - T.padding.x * 2) * 0.98) / widest))
}

export function openingBracket(kit: Kit): Box {
  const { leg, gap } = bracketsOf(kit)
  return { h: leg, mt: 0, mb: gap, keep: true, quote: 0, ops: corner(kit, kit.X, 0, true) }
}

/** Beside the closing bracket stand the source, the author and the date. */
export function closingBracket(kit: Kit, title: string): Box {
  const { X, W } = kit
  const { arm, leg, gap } = bracketsOf(kit)
  const { source } = (kit.T.quoteCard ?? kit.T.brackets)!
  // a title that brings its own marks, or is not Chinese, needs none
  const named = HAN.test(title) && !/[《》]/.test(title) ? `《${title}》` : title
  const set = [named, [kit.name, kit.date].filter(Boolean).join('  ')].filter(Boolean).map((text) => kit.place([{ text }], source, X, 0, W - arm - 20 * U))
  const all = set.reduce((a, l) => a + l.h, 0)
  const h = Math.max(leg, all)
  let y = h - all + source.size * source.lineHeight * 0.18
  const ops = corner(kit, X + W, h, false)
  for (const l of set) {
    ops.push(...shift(l.ops, y))
    y += l.h
  }
  return { h, mt: gap * 1.45, mb: 0, keep: true, quote: 0, ops }
}

/** The first card of an article: its title between the brackets, who and when beside the closing one. */
export function bracketCover(kit: Kit, title: Run[], top: number, bottom: number): Op[] {
  const { T, X, W } = kit
  const { leg } = bracketsOf(kit)
  const room = bottom - top
  const above = 26 * U
  const below = 30 * U
  const head = posterTitle(kit, title, { ...T.headings[1], color: T.body.color }, { w: W, h: Math.min(room * 0.62, room - leg * 2 - above - below), max: T.headings[1].size * 2.6 })
  const y = top + Math.max(0, (room - leg * 2 - above - below - head.h) / 2)
  const end = closingBracket(kit, '')
  return [...corner(kit, X, y, true), ...head.draw(X, y + leg + above, T.body.color), ...shift(end.ops, y + leg + above + head.h + below)]
}

/** "——外婆": who said the words above it. */
export const isSpeaker = (b: Block, quote = 0) => b.type === 'paragraph' && b.quote === quote && /^\s*[—–-]{1,2}\s*\S/.test(b.runs[0]?.text ?? '')

/** "——外婆", under the words */
export function speaker(kit: Kit, runs: Run[], x: number, w: number): Box[] {
  const a = scaled(kit.T.quoteCard!.attribution, Math.max(0.9, Math.min(1.2, kit.s)))
  const set = [{ ...runs[0], text: runs[0].text.replace(/^\s*([—–-]{1,2})\s*/, '$1 ') }, ...runs.slice(1)]
  return kit.textBoxes(set, a, { x, w, st: kit.styler(a, { rich: false }), mt: 12 * U, mb: 0, quote: 0 })
}

/** Short quotes fill each line with whole clauses: break after a comma. */
export function clauses(kit: Kit, runs: Run[], font: string, w: number): Run[] {
  const plain = textOf(runs)
  if (runs.length !== 1 || plain.includes('\n')) return runs
  const parts = clausesOf(plain)
  const takes = (c: string) => roomFor(kit.measure, c, font)
  if (parts.some((c) => takes(c) > w)) return runs
  const out: string[] = []
  for (const c of parts) {
    const last = out[out.length - 1]
    if (last !== undefined && takes(last + c) <= w) out[out.length - 1] = last + c
    else out.push(c)
  }
  return [{ ...runs[0], text: out.join('\n') }]
}
