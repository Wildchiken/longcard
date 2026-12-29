import { useEffect, useState } from 'react'
import { compose, type Composition } from '../engine/render'
import { DEFAULT_SETTINGS, type Block, type Page } from '../engine/types'
import { translate, type Lang } from '../i18n'
import { useDocs } from '../store/docs'
import type { DETAIL_OPTIONS, StyleSpec } from '../style/spec'
import { PageCanvas } from './Preview'

// Choices are shown as they will look: a corner of a page with the person's
// own words, set with that choice. Nobody has to know what a drop cap is.

/** Words from the text for the small pages; a few of our own where it has none. */
export interface Words {
  title: string
  body: string
  h2: string
  quote: string
  items: string[]
  mark: string
}

export function wordsOf(blocks: Block[], lang: Lang): Words {
  const spare = (k: 'pkTitle' | 'pkBody' | 'pkH2' | 'pkQuote' | 'pkItems' | 'pkMark') => translate(lang, k)
  const text = (b?: Block) => (b && 'runs' in b ? b.runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim() : '')
  const first = (f: (b: Block) => boolean, most: number) => Array.from(text(blocks.find((b) => f(b) && !!text(b)))).slice(0, most).join('')
  const items = blocks.filter((b) => b.type === 'listItem').slice(0, 3).map((b) => Array.from(text(b)).slice(0, 9).join(''))
  const marked = blocks.flatMap((b) => ('runs' in b ? b.runs : [])).find((r) => r.mark)?.text
  return {
    title: first((b) => b.type === 'heading' && b.level === 1, 9) || spare('pkTitle'),
    body: first((b) => b.type === 'paragraph' && !b.quote && text(b).length > 24, 80) || spare('pkBody'),
    h2: first((b) => b.type === 'heading' && b.level > 1, 8) || spare('pkH2'),
    quote: first((b) => b.type === 'paragraph' && !!b.quote, 24) || spare('pkQuote'),
    items: items.length > 1 ? items : spare('pkItems').split('|'),
    mark: Array.from(marked ?? spare('pkMark')).slice(0, 6).join(''),
  }
}

type Kind = keyof typeof DETAIL_OPTIONS

type Side = 'left' | 'middle' | 'right' | 'all'

interface Shot {
  text: (w: Words) => string
  /** how many screen pixels wide the whole page is drawn */
  wide: number
  /** the part of the page that is shown: across, and from which block (or the end) down */
  x: Side
  from: number | 'top' | 'end' | 'foot'
  cards?: boolean
}

const SHOTS: Partial<Record<Kind, Shot>> = {
  // long enough that a page of quotes takes it for an article, and shows its title
  titleAlign: { text: (w) => `# ${w.title}${`\n\n${w.body}`.repeat(4)}`, wide: 84, x: 'all', from: 'top' },
  titleDeco: { text: (w) => `# ${w.title}\n\n${w.body}`, wide: 84, x: 'all', from: 'top' },
  masthead: { text: (w) => `# ${w.title}\n\n${w.body}`, wide: 84, x: 'all', from: 'top' },
  h2: { text: (w) => `${w.body}\n\n## ${w.h2}\n\n${w.body}`, wide: 130, x: 'left', from: 1 },
  quote: { text: (w) => `${w.body}\n\n> ${w.quote}\n\n${w.body}`, wide: 130, x: 'left', from: 1 },
  hr: { text: (w) => `${w.body}\n\n---\n\n${w.body}`, wide: 84, x: 'all', from: 1 },
  // both kinds: the marks of a list without an order, and the numbers of one with
  list: { text: ({ body, items: [a, b, c = a] }) => `${body}\n\n- ${a}\n- ${b}\n\n1. ${c}\n2. ${a}\n\n${body}`, wide: 130, x: 'left', from: 2 },
  mark: { text: (w) => `==${w.mark}== ${w.body}`, wide: 170, x: 'left', from: 0 },
  paper: { text: (w) => w.body, wide: 84, x: 'all', from: 'top' },
  frame: { text: (w) => `# ${w.title}\n\n${w.body}`, wide: 84, x: 'all', from: 'top', cards: true },
  endMark: { text: (w) => w.body, wide: 110, x: 'right', from: 'end' },
  cover: { text: (w) => `# ${w.title}\n\n${w.body}\n\n${w.body}\n\n${w.body}\n\n${w.body}`, wide: 84, x: 'all', from: 'top', cards: true },
  footer: { text: (w) => Array(9).fill(w.body).join('\n\n'), wide: 84, x: 'all', from: 'foot', cards: true },
  number: { text: (w) => Array(9).fill(w.body).join('\n\n'), wide: 130, x: 'right', from: 'foot', cards: true },
}

/** Pages on which the words stand somewhere else. */
const ELSEWHERE: Partial<Record<StyleSpec['detail']['layout'], Partial<Record<Kind, Partial<Shot>>>>> = {
  vertical: { h2: { x: 'right' }, quote: { x: 'right' }, mark: { x: 'right' } },
  // the items of a list share one bubble
  talk: { list: { x: 'right', from: 1 }, mark: { x: 'middle' } },
}

export const hasPeek = (k: Kind) => !!SHOTS[k]

const W = 84
const H = 58

function cropOf(page: Page, shot: Shot) {
  const k = shot.wide / page.width
  const tall = H / k
  const block = typeof shot.from === 'number' ? page.starts[shot.from]?.y : undefined
  const next = typeof shot.from === 'number' ? (page.starts[shot.from + 1]?.y ?? page.contentBottom) : 0
  let y = 0
  if (block !== undefined) y = (block + next - tall) / 2 > block - 30 ? block - 30 : Math.max(0, (block + next - tall) / 2)
  else if (shot.from === 'end') y = page.contentBottom - tall * 0.72
  else if (shot.from === 'foot') y = page.height - tall
  y = Math.max(0, Math.min(page.height - tall, y))
  const x = { all: 0, left: 0, middle: (W - shot.wide) / 2, right: W - shot.wide }[shot.x]
  return { y0: y, y1: Math.min(page.height, y + tall), x }
}

// one after the other, so that a panel full of them does not hold up a tap
let line: Promise<unknown> = Promise.resolve()

export function Peek({ kind, spec, styleId, words }: { kind: Kind; spec: StyleSpec; styleId: string; words: Words }) {
  const [comp, setComp] = useState<Composition | null>(null)
  const createdAt = useDocs((s) => s.doc!.createdAt)
  const showDate = useDocs((s) => s.doc!.settings.showDate)
  const shot = { ...SHOTS[kind]!, ...ELSEWHERE[spec.detail.layout]?.[kind] }
  const text = shot.text(words)
  useEffect(() => {
    let live = true
    const settings = { ...DEFAULT_SETTINGS, styleId, showDate, style: spec, mode: shot.cards ? ('cards' as const) : ('long' as const), ratio: '1:1' as const, cover: kind === 'cover', signature: 'Longcard', showSignature: true }
    line = line
      .then(async () => {
        if (!live) return
        const c = await compose(text, settings, { date: createdAt, seed: 1, resolveBlob: async () => undefined, upTo: 1600, rank: 2, patience: 30000 })
        if (live) setComp(c)
      })
      .catch(() => {})
    return () => void (live = false)
  }, [kind, spec, styleId, text, createdAt, showDate]) // eslint-disable-line react-hooks/exhaustive-deps
  const page = comp?.pages[0]
  const crop = page && cropOf(page, shot)
  return (
    <span className="peek" style={{ background: spec.colors.bg }}>
      {crop && (
        <span style={{ width: shot.wide, translate: `${crop.x}px` }}>
          <PageCanvas comp={comp!} page={page!} y0={crop.y0} y1={crop.y1} width={shot.wide} eager />
        </span>
      )}
    </span>
  )
}
