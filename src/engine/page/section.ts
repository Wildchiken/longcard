import { fontString } from '../fonts'
import type { Run } from '../types'
import { U, baselineIn, readingTime, scaled, stripSectionNumber, pad2, type Box, type Kit } from './kit'

// Section headings that are part of the page's structure.

/** What sits in the rail: a heavy rule across the page, and small things beside the text. */
function railBox(kit: Kit, ops: Box['ops'], reach: number, always = false): Box {
  const { X, W, T, s } = kit
  const S = T.section!
  const before = T.headings[2].before * s
  const rule: Box['ops'] = [{ k: 'rect', x: X, y: -before * 0.5, w: W, h: S.rule, color: S.line }]
  return { h: 0, mt: before, mb: 0, keep: true, quote: 0, ops: always ? [...rule, ...ops] : ops, reach, topRule: always ? undefined : rule }
}

/** Under the title: who, when and how long, in the rail beside the opening. */
export function railOpener(kit: Kit): Box {
  const { X, T, s } = kit
  const m = scaled(T.section!.meta!, s)
  const adv = m.size * m.lineHeight
  const lines = [kit.name, kit.date, readingTime(kit.input.blocks)].filter(Boolean)
  const ops = lines.flatMap((text, i) => kit.place([{ text }], m, X, 6 * U * s + i * adv, T.section!.inset + T.section!.gap).ops)
  return railBox(kit, ops, lines.length * adv, true)
}

/** The closing words after a divider: ruled off, with no number. */
export const railClosing = (kit: Kit): Box => railBox(kit, [], 0)

export function sectionHeading(kit: Kit, runs0: Run[], index: number): Box[] {
  const { X, W, T, s, measure, cards } = kit
  const S = T.section!
  const runs = stripSectionNumber(runs0)
  const h2 = scaled(T.headings[2], s)
  const adv = h2.size * h2.lineHeight
  if (S.kind === 'rail') {
    const size = S.number.size * s
    const number: Box['ops'] = [{ k: 'text', x: X, y: baselineIn(0, adv, h2.size), text: pad2(index), font: fontString(S.number.font, size), color: S.number.color }]
    return [
      railBox(kit, number, adv),
      ...kit.textBoxes(runs, h2, {
        x: X + S.inset + S.gap, w: W - S.inset - S.gap, st: kit.styler(h2, { rich: false }),
        mt: 0, mb: T.headings[2].after * s, keepAll: true, balance: true, quote: 0,
      }),
    ]
  }
  // a band: a very large number with the heading standing on the same line
  const size = S.number.size * Math.min(1.15, s) * (cards ? 1.3 : 1)
  const font = fontString(S.number.font, size)
  const label = String(index)
  const nx = X + measure.width(label, font) + 14 * U
  const head = kit.place(runs, h2, nx, 0, X + W - nx, { balance: true })
  const cap = size * 0.74
  const h = Math.max(cap, head.h)
  const base = h
  return [
    {
      h: h + 4 * U, mt: S.pad * 2, mb: T.headings[2].after * s, keep: true, quote: 0, band: index,
      ops: [
        { k: 'text', x: X - size * 0.04, y: base, text: label, font, color: S.number.color },
        // the last line of the heading shares the number's baseline
        ...head.ops.map((o) => ({ ...o, y: o.y + base - baselineIn(head.h - adv, adv, h2.size) })),
      ],
    },
  ]
}
