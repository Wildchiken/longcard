import { fontString } from '../fonts'
import { wordsOf } from '../parse'
import { splitRuns } from '../structure'
import type { Block, Run } from '../types'
import { HAN, U, baselineIn, isSection, pad2, readingTime, scaled, shift, stripSectionNumber, tallCard, textOf, type Box, type Kit } from './kit'

// Section headings that are part of the page's structure.

type Item = Extract<Block, { type: 'listItem' }>

/** Length in Chinese characters; a Latin letter is half of one. */
const lengthOf = (text: string) => Array.from(text).reduce((a, c) => a + (HAN.test(c) || /[\u3000-\u303f\uff00-\uffef]/.test(c) ? 1 : 0.5), 0)

/** "量米：两杯，洗到水清" → what the step is called, and what to do. */
function named(runs: Run[]): [Run[], Run[]] {
  const plain = (rs: Run[]) => rs.map((r) => ({ ...r, bold: undefined }))
  const text = textOf(runs)
  if (lengthOf(text) <= 26 && !/[\n：]|——/.test(text)) return [plain(runs).map((r, i) => (i === runs.length - 1 ? { ...r, text: r.text.replace(/。$/, '') } : r)), []]
  const [first] = runs
  if (first.bold && !runs[1]?.bold && lengthOf(first.text) <= 16) {
    const at = first.text.length
    const [a, b] = splitRuns(runs, at, /^\s*[：:，,。、–—-]*\s*/.exec(text.slice(at))![0].length)
    if (b.length) return [plain(a).map((r) => ({ ...r, text: r.text.replace(/[：:，,。、]$/, '') })), b]
  }
  const m = /\n|\s*——\s*|\s[–—-]\s|[：:](?![\d/])|[。！？]|[.!?](?=\s)/.exec(text)
  if (!m || lengthOf(text.slice(0, m.index)) < 2 || lengthOf(text.slice(0, m.index)) > 16) return [[], runs]
  const keep = /[！？!?]/.test(m[0]) ? 1 : 0
  const [a, b] = splitRuns(runs, m.index + keep, m[0].length - keep)
  return b.length ? [plain(a), b] : [[], runs]
}

/**
 * A numbered list, in a text without sections, is the steps: every item gets a
 * band and a number of its own. No word is added; only the mark goes where an
 * item is cut in two.
 */
export function asSteps(blocks: Block[]): Block[] {
  if (blocks.some(isSection)) return blocks
  const isStep = (b: Block) => b.type === 'listItem' && b.ordered && !b.depth && !b.quote && b.task === null
  const steps = blocks.filter(isStep) as Item[]
  if (steps.length < 3 || steps.length > 12 || steps.some((b, i) => b.index !== i + 1)) return blocks
  const from = blocks.indexOf(steps[0])
  let to = blocks.indexOf(steps[steps.length - 1]) + 1
  // what is under the last item belongs to it: nested items, a picture, and
  // paragraphs if the steps before it have some too
  const under = (i: number) => blocks[i] && !isStep(blocks[i]) && blocks[i].type !== 'hr' && blocks[i].type !== 'heading' && blocks[i].type !== 'pagebreak'
  const paragraphs = blocks.slice(blocks.indexOf(steps[steps.length - 2]) + 1, to - 1).filter((b) => b.type === 'paragraph').length
  for (let left = paragraphs; under(to) && (blocks[to].type !== 'paragraph' || left-- > 0); ) to++
  // a short list inside an essay stays a list
  const size = (set: Block[]) => set.reduce((a, b) => a + lengthOf(wordsOf(b)), 0)
  const rest = [...blocks.slice(blocks[0].type === 'heading' ? 1 : 0, from), ...blocks.slice(to)]
  if (size(rest) > size(blocks.slice(from, to))) return blocks

  const out = blocks.slice(0, from)
  for (const b of blocks.slice(from, to)) {
    if (b.type === 'listItem' && isStep(b)) {
      const [head, text] = named(b.runs)
      out.push({ type: 'heading', level: 2, runs: head, quote: 0, ...(b.at ? { at: b.at } : {}) })
      if (text.length) out.push({ type: 'paragraph', runs: text, quote: 0 })
    } else out.push(b.type === 'listItem' && b.depth ? { ...b, depth: b.depth - 1 } : b)
  }
  // words after the last step belong to none of them
  if (blocks[to] && blocks[to].type !== 'hr') out.push({ type: 'hr', quote: 0 })
  return [...out, ...blocks.slice(to)]
}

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
  // the rail does not get wider, so neither does this
  const m = scaled(T.section!.meta!, Math.min(1.1, s))
  const adv = m.size * m.lineHeight
  const lines = [kit.name, kit.date, readingTime(kit.input.blocks)].filter(Boolean)
  const ops = lines.flatMap((text, i) => kit.place([{ text }], m, X, 6 * U * s + i * adv, T.section!.inset + T.section!.gap).ops)
  return railBox(kit, ops, 6 * U * s + lines.length * adv, true)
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
    const under = size * em > W * 0.42 || (tallCard(kit) && size > W * 0.5)
    const nx = under ? X : X + size * em + 14 * U
    const st = { ...h2, size: h2.size * (under ? 1.3 : 1), lineHeight: 1.35 }
    const lead = st.size * st.lineHeight
    const head = runs.length ? kit.place(runs, st, nx, 0, X + W - nx, { balance: true }) : { h: 0, ops: [] }
    const base = under ? cap : Math.max(cap, head.h)
    // beside the number, the last line of the heading shares its baseline
    const dy = under ? cap + 18 * U : base - baselineIn(head.h - lead, lead, st.size)
    return {
      h: (under && head.h ? dy + head.h : base) + 4 * U, mt: S.pad * 2, mb: 16 * U * s, keep: true, quote: 0, band: index,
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
