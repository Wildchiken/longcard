import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Tokens } from 'marked'
import { addBreak, lexDocument, removeBreak } from '../engine/breaks'
import { paintPage } from '../engine/paint'
import { waitFor, type Composition } from '../engine/render'
import { pageHeight, type DocSettings, type Page } from '../engine/types'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { newStep, step } from '../store/history'
import { useToast } from './hooks'
import { Icon } from './icons'

/** How long a piece of a long page is painted at a time, in page units. */
const STRIP = 1400

/** A canvas with a part of a page. It is painted when it comes near the
 *  screen, and lets go of its memory when it has gone far away again. */
export function PageCanvas({ comp, page, y0 = 0, y1 = page.height, width, eager = false }: { comp: Composition; page: Page; y0?: number; y1?: number; width: number; eager?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [near, setNear] = useState(eager)
  useEffect(() => {
    if (eager) return
    // Prime the two neighbours so a swipe never starts on an empty canvas.
    const deck = ref.current!.closest('[data-deck]')
    const seen = new IntersectionObserver(([e]) => setNear(e.isIntersecting),
      deck ? { root: deck, rootMargin: '0px 100%' } : { rootMargin: '900px 0px' })
    seen.observe(ref.current!)
    return () => seen.disconnect()
  }, [eager])
  const dpr = window.devicePixelRatio || 1
  // a whole number of the screen's own pixels, or a line shows between two pieces
  const height = Math.max(1, Math.round((((y1 - y0) * width) / page.width) * dpr)) / dpr
  useLayoutEffect(() => {
    const c = ref.current!
    if (!near) {
      c.width = c.height = 0
      return
    }
    if (width <= 0) return
    const paint = () => {
      const k = Math.min(dpr, 2.5)
      const w = Math.round(width * k)
      const h = Math.max(1, Math.round(height * k))
      if (c.width !== w) c.width = w
      if (c.height !== h) c.height = h
      const ctx = c.getContext('2d', { alpha: false })!
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      paintPage(ctx, page, comp.theme, { scale: w / page.width, y0, y1, info: comp.info })
    }
    const fonts = waitFor(comp, page, y0, y1)
    if (!fonts) return paint()
    let live = true
    void fonts.then(() => live && paint())
    return () => void (live = false)
  }, [comp, page, y0, y1, width, height, near, dpr])
  return <canvas ref={ref} style={{ width, height, background: comp.theme.swatch[0] }} />
}

/** The page before its fonts are here: the right paper, with lines where the words will be. */
export function PagePlaceholder({ settings, width }: { settings: DocSettings; width: number }) {
  const t = useT()
  const cards = settings.mode !== 'long'
  const { bg, text } = settings.style.colors
  return (
    <div className="page-wait" role="status">
      <div className="page-wait-sheet" style={{ width: cards ? cardsIn(width, settings).card : longIn(width), aspectRatio: cards ? `1080 / ${pageHeight(settings)}` : '3 / 4', background: bg, color: text }}>
        <i className="t" />
        {[100, 96, 100, 62, 0, 100, 92, 78].map((n, i) => (
          <i key={i} style={{ width: `${n}%` }} />
        ))}
      </div>
      <p>{t('firstLoad')}</p>
    </div>
  )
}

/** The first words of a block, to call it by. */
function wordsAt(content: string, at: string) {
  const [block, item = 0] = at.split('.').map(Number)
  const token = lexDocument(content).tokens[block]
  const raw = (token?.type === 'list' ? (token as Tokens.List).items[item]?.text : token && 'text' in token ? token.text : '') ?? ''
  const words = raw.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*=`~\\#>|]/g, '').replace(/\s+/g, ' ').trim()
  return words.length > 14 ? words.slice(0, 13) + '…' : words
}

/** Lines over a card where the next one could start. */
function BreakLines({ page, content, onBreak }: { page: Page; content: string; onBreak: (at: string) => void }) {
  const t = useT()
  return (
    <div className={'breaks' + (page.vertical ? ' is-v' : '')}>
      {(page.marks ?? []).map((m) => {
        const words = wordsAt(content, m.at)
        const name = words ? t('breakAt', { words }) : t('breakHere')
        const pos = `${(m.pos / (page.vertical ? page.width : page.height)) * 100}%`
        return (
          <button key={m.at} title={name} aria-label={name} style={page.vertical ? { left: pos } : { top: pos }} onClick={() => onBreak(m.at)}>
            <Icon.pagebreak />
          </button>
        )
      })}
    </div>
  )
}

/** About the width of a phone, how it will be read; a little larger on big screens. */
export const longIn = (width: number) => Math.min(width >= 760 ? 440 : 390, width)

/** How many cards stand side by side, and how wide they are. */
export function cardsIn(width: number, { ratio, mode }: Pick<DocSettings, 'ratio' | 'mode'>) {
  const cols = width >= 1100 ? 3 : width >= 700 ? 2 : 1
  return { cols, card: Math.floor(Math.min(mode === 'cards' && ratio === '9:16' ? 300 : 360, (width - (cols - 1) * 24) / cols)) }
}

/** The pages. Each face carries its number (`data-page`): sight.ts finds places in the text by it. */
export function Preview({ comp, width, breaking, tools }: { comp: Composition; width: number; breaking?: boolean; tools?: (page: Page) => ReactNode }) {
  const t = useT()
  const toast = useToast((s) => s.show)
  // addresses belong to the text that was laid out, not to one typed since
  const edit = (f: (src: string) => string, said?: string) => {
    const { doc, setContent } = useDocs.getState()
    if (!doc || doc.content !== comp.content) return
    newStep()
    setContent(f(doc.content))
    newStep()
    if (said) toast(said, { label: t('undo'), run: () => step('undo') })
  }
  if (comp.settings.mode === 'long') {
    const page = comp.pages[0]
    const w = longIn(width)
    // pieces of a whole number of pixels on every kind of screen
    const k = w / page.width
    const piece = (Math.round((STRIP * k) / 4) * 4) / k
    const strips: number[] = []
    for (let y = 0; y < page.height - 1; y += piece) strips.push(y)
    return (
      <div className="sheet-long" data-page={0} style={{ width: w, background: comp.theme.swatch[0] }}>
        {strips.map((y) => (
          <PageCanvas key={Math.round(y)} comp={comp} page={page} y0={y} y1={Math.min(page.height, y + piece)} width={w} />
        ))}
      </div>
    )
  }
  const { cols, card } = cardsIn(width, comp.settings)
  return (
    <div className="cards" style={{ '--card': `${card}px`, '--cols': cols } as CSSProperties}>
      {comp.pages.map((p) => (
        <figure className="card" key={p.index}>
          <div className="card-face" data-page={p.index}>
            <PageCanvas comp={comp} page={p} width={card} />
            {breaking && <BreakLines page={p} content={comp.content} onBreak={(at) => edit((src) => addBreak(src, at), comp.settings.mode === 'book' ? t('bookBreak') : t('breakSet', { n: p.num + 1 }))} />}
            {!breaking && tools?.(p)}
          </div>
          <figcaption>
            {comp.settings.mode === 'book' ? t('bookPage', { n: p.index + 1 }) : p.cover ? t('coverCard') : `${p.num} / ${p.numTotal}`}
            {p.manual && (
              <button onClick={() => edit((src) => removeBreak(src, p.manual!))}>
                {t('breakUndo')} <Icon.close />
              </button>
            )}
          </figcaption>
        </figure>
      ))}
    </div>
  )
}
