import { fontString } from '../fonts'
import { PAGE_WIDTH, type Block, type Op, type Run } from '../types'
import { U, scaled, shift, textOf, type Box, type Kit } from './kit'
import { isSpeaker } from './quotecard'

// Words of somebody else on a band of colour at the top of the page, and what
// one thinks of them below. The excerpt is what the text opens with: a quote,
// everything down to "—— 鲁迅《故乡》", or else its first few lines.

type Words = Extract<Block, { type: 'paragraph' }>

const isTitle = (b: Block | undefined) => b?.type === 'heading' && b.level === 1 && !b.quote
const isPlain = (b: Block | undefined): b is Words => b?.type === 'paragraph' && !b.quote
const size = (b: Words) => Array.from(textOf(b.runs)).length

/** The blocks of the excerpt, as the text has them after its title. */
function excerpt(blocks: Block[], titled: boolean): Words[] {
  const first = blocks[0]
  if (first?.type === 'paragraph' && first.quote) {
    const n = blocks.findIndex((b) => b.type !== 'paragraph' || !b.quote)
    const set = (n < 0 ? blocks : blocks.slice(0, n)) as Words[]
    const next = blocks[set.length]
    return !set.some((b) => isSpeaker(b, b.quote)) && isPlain(next) && isSpeaker(next) ? [...set, next] : set
  }
  const end = blocks.slice(0, 8).findIndex((b) => !isPlain(b) || isSpeaker(b))
  if (end > 0 && isPlain(blocks[end])) return blocks.slice(0, end + 1) as Words[]
  return !titled && isPlain(first) && size(first) <= 120 ? [first] : []
}

const bare = (runs: Run[]) => runs.map(({ mark: _mark, code: _code, link: _link, ...r }) => r)

/** The band, and what is left to set below it; null for a text that has nothing to put there. */
export function noteHead(kit: Kit, blocks: Block[]): { box: Box; rest: Block[]; titled: boolean } | null {
  const { T, X, W, s, cards, pad, pageH } = kit
  const N = T.note!
  const title = isTitle(blocks[0]) ? (blocks[0] as Extract<Block, { type: 'heading' }>) : null
  const text = title ? blocks.slice(1) : blocks
  const said = excerpt(text, !!title)
  if (!said.length && !title) return null
  const from = said.find((b) => isSpeaker(b, b.quote))
  const words = said.filter((b) => b !== from)
  if (said.length && !words.length) return null
  const sets = words.length ? words.map((b) => bare(b.runs)) : [title!.runs]
  const n = sets.reduce((a, r) => a + Array.from(textOf(r)).length, 0)
  const full = N.words.size * (words.length ? Math.max(0.74, Math.min(1.3, Math.sqrt(46 / Math.max(1, n)))) : 1.5)

  const square = cards && pageH <= PAGE_WIDTH
  const glyph = (square ? 76 : 112) * U
  const by = from ? [{ ...from.runs[0], text: from.runs[0].text.replace(/^\s*[—–-]{1,2}\s*/, '') }, ...from.runs.slice(1)] : null
  const build = (k: number) => {
    const style = { ...scaled(N.words, s), size: full * s * k }
    const ops: Op[] = []
    let y = (square ? 26 : 34) * U
    if (words.length) {
      ops.push({ k: 'text', x: X - glyph * 0.015, y: y + glyph * 0.785, text: '“', font: fontString({ family: 'Fraunces', weight: 900 }, glyph), color: N.mark })
      y += glyph * 0.393 + 20 * U
    } else y += 10 * U
    for (const runs of sets) {
      const p = kit.place(runs, style, X, y, W, { balance: n <= 90 })
      ops.push(...p.ops)
      y += p.h + 5 * U
    }
    if (by) {
      const p = kit.place(by, scaled(N.source, s), X, y + 13 * U, W)
      ops.push(...p.ops)
      y += 13 * U + p.h
    }
    return { ops, h: y + 26 * U }
  }
  // on a card it leaves room for what comes below
  let band = build(1)
  if (cards) for (let k = 0.92; k > 0.7 && band.h > pageH * 0.62; k -= 0.08) band = build(k)
  if (cards && band.h > pageH * 0.78) return null
  const rest = text.slice(said.length)
  let h = band.h
  if (!rest.length) {
    // nothing below it yet: the colour takes most of the page
    h = Math.max(h, (cards ? pageH : PAGE_WIDTH * (T.minAspect ?? 1)) * 0.66)
  } else if (cards) {
    // a line or two of what follows is no beginning: then the card is the excerpt's alone
    const adv = T.body.size * s * T.body.lineHeight
    const lines = rest.reduce((n, b) => n + ('runs' in b ? Math.ceil((Array.from(textOf(b.runs)).length * T.body.size * s) / W) : 6), 0)
    const room = (pageH - pad.bottom - h - 28 * U) / adv
    if (room < 4 && lines > room) h = pageH - pad.bottom
  }
  const ops: Op[] = [{ k: 'rect', x: 0, y: 0, w: PAGE_WIDTH, h, color: N.fill }, ...shift(band.ops, (h - band.h) * 0.5)]
  return {
    box: { h: h - pad.top, mt: 0, mb: 28 * U, keep: rest.length > 0 && !(cards && h >= pageH - pad.bottom), quote: 0, ops: shift(ops, -pad.top), at: blocks[0].at },
    rest: title && words.length ? [title, ...rest] : rest,
    titled: !words.length,
  }
}

/** Has this text such a band? Then it needs no cover. */
export const noteOn = (kit: Kit, blocks: Block[]) => !!kit.T.note && !!noteHead(kit, blocks)
