import { fontString } from '../fonts'
import type { Run } from '../types'
import { U, baselineIn, pad2, readingTime, scaled, shift, stripSectionNumber, type Box, type Kit } from './kit'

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
  // a band: a very large number with the heading standing on the same line. A
  // number wider than half the page has the line to itself, the heading below it.
  const label = String(index)
  const em = measure.width(label, fontString(S.number.font, 100)) / 100
  const make = (size: number): Box => {
    const cap = size * 0.735
    const under = size * em > W * 0.42
    const nx = under ? X : X + size * em + 14 * U
    const st = under ? { ...h2, size: h2.size * 1.3 } : h2
    const lead = st.size * st.lineHeight
    const head = kit.place(runs, st, nx, 0, X + W - nx, { balance: true })
    const base = under ? cap : Math.max(cap, head.h)
    // beside the number, the last line of the heading shares its baseline
    const dy = under ? cap + 18 * U : base - baselineIn(head.h - lead, lead, st.size)
    return {
      h: (under ? dy + head.h : base) + 4 * U, mt: S.pad * 2, mb: T.headings[2].after * s, keep: true, quote: 0, band: index,
      ops: [{ k: 'text', x: X - size * 0.045, y: base, text: label, font: fontString(S.number.font, size), color: S.number.color }, ...shift(head.ops, dy)],
    }
  }
  const least = S.number.size * Math.min(1.15, s)
  // on a card of its own the number takes the room the text leaves: a short
  // step is a picture of its number
  const grow = (max: number, picture: boolean) => {
    let lo = least
    let hi = Math.min(picture ? least * 1.4 : 330 * U, (W * 0.98) / em)
    for (let i = 0; i < 14; i++) {
      const size = (lo + hi) / 2
      if (make(size).h > max) hi = size
      else lo = size
    }
    return make(lo)
  }
  return [{ ...make(least), grow: cards ? grow : undefined }]
}
