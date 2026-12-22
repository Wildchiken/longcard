import { wordsOf } from '../parse'
import type { Block, Op, Run } from '../types'
import { HAN, U, scaled, textOf, type Box, type Kit } from './kit'

// A quote card: the words between two heavy corner brackets, set as large as
// there are few of them. The title becomes the source, beside the closing one.

const ARM = 34 * U
const LEG = 46 * U

const corner = (x: number, y: number, thick: number, color: string, open: boolean): Op[] =>
  open
    ? [
        { k: 'rect', x, y, w: ARM, h: thick, color },
        { k: 'rect', x, y, w: thick, h: LEG, color },
      ]
    : [
        { k: 'rect', x: x - ARM, y: y - thick, w: ARM, h: thick, color },
        { k: 'rect', x: x - thick, y: y - LEG, w: thick, h: LEG, color },
      ]

/** Few words are set large, many small: the page looks equally full. */
export function quoteScale(blocks: Block[]) {
  const n = Array.from(blocks.map((b) => (b.type === 'heading' && b.level === 1 ? '' : wordsOf(b))).join('')).length
  return Math.min(1.7, Math.max(0.68, Math.sqrt(70 / Math.max(1, n))))
}

export function openingBracket(kit: Kit): Box {
  const Q = kit.T.quoteCard!
  return { h: LEG, mt: 0, mb: 18 * U, keep: true, quote: 0, ops: corner(kit.X, 0, Q.thick, Q.color, true) }
}

export function closingBracket(kit: Kit, title: string): Box {
  const { X, W } = kit
  const Q = kit.T.quoteCard!
  const zh = HAN.test(title + kit.settings.signature)
  const lines = [title ? (zh ? `《${title}》` : title) : '', [kit.name, kit.date].filter(Boolean).join('  ')].filter(Boolean)
  const adv = Q.source.size * Q.source.lineHeight
  const room = W - ARM - 20 * U
  const set = lines.map((text) => kit.place([{ text }], Q.source, X, 0, room))
  const h = Math.max(LEG, set.reduce((a, l) => a + l.h, 0))
  let y = h - set.reduce((a, l) => a + l.h, 0) + adv * 0.18
  const ops = corner(X + W, h, Q.thick, Q.color, false)
  for (const l of set) {
    ops.push(...l.ops.map((o) => ({ ...o, y: o.y + y })))
    y += l.h
  }
  return { h, mt: 26 * U, mb: 0, keep: true, quote: 0, ops }
}

export const isSpeaker = (b: Block) => b.type === 'paragraph' && b.quote === 0 && /^\s*[—–-]{1,2}\s*\S/.test(b.runs[0]?.text ?? '')

/** "——外婆", under the words */
export function speaker(kit: Kit, runs: Run[], x: number, w: number): Box[] {
  const a = scaled(kit.T.quoteCard!.attribution, Math.max(0.9, Math.min(1.2, kit.s)))
  const set = [{ ...runs[0], text: runs[0].text.replace(/^\s*([—–-]{1,2})\s*/, '$1 ') }, ...runs.slice(1)]
  return kit.textBoxes(set, a, { x, w, st: kit.styler(a, { rich: false }), mt: 12 * U, mb: 0, quote: 0 })
}

/** Short quotes fill each line with whole clauses: break after a comma. */
export function clauses(kit: Kit, runs: Run[], font: string, w: number): Run[] {
  const plain = textOf(runs)
  if (runs.length !== 1 || plain.includes('\n') || Array.from(plain).length > 90) return runs
  const parts = plain.match(/[^，。；！？,;!?]+[，。；！？,;!?”」』]*/g) ?? [plain]
  if (parts.some((c) => kit.measure.width(c, font) > w)) return runs
  const out: string[] = []
  for (const c of parts) {
    const last = out[out.length - 1]
    if (last !== undefined && kit.measure.width(last + c, font) <= w) out[out.length - 1] = last + c
    else out.push(c)
  }
  return [{ ...runs[0], text: out.join('\n') }]
}
