import { useEffect, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { calm } from '../editor/place'
import type { Composition } from '../engine/render'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { useBookSize } from './BookCanvas'
import { Icon } from './icons'
import { PageCanvas } from './Preview'
import { Sheet } from './Sheet'
import { blockAt } from './sight'
import { useView } from './view'
import { closeSheet, editParagraph, openSheet, useStep } from './steps'

/** One full card per swipe. Let the browser own touch scrolling, snapping
 * and pinch zoom. Resize the canvas only when the available space changes. */
export function CardStrip({ comp, reading }: { comp: Composition; reading: boolean }) {
  const t = useT()
  const [track, { w, h }] = useBookSize()
  const doc = useDocs((s) => s.doc)!
  const page = comp.pages[0]
  const width = Math.max(1, Math.floor(Math.min(w - (reading ? 12 : 32), ((h - 14) * page.width) / page.height)))
  return (
    <div className="card-strip" ref={track}>
      {comp.pages.map((p) => (
        <figure className="card" key={p.index}>
          <button
            className="card-face"
            data-page={p.index}
            aria-label={t('cardNumber', { n: p.index + 1 }) + ' · ' + t(reading ? 'bookEdit' : 'seeFull')}
            onClick={(e) => {
              if (!reading) return openSheet('reader')
              if (doc.content !== comp.content) return
              const at = e.detail ? blockAt(e.currentTarget, e.clientX, e.clientY) : null
              editParagraph(at ?? p.starts[0]?.at ?? '0')
            }}
          >
            <PageCanvas comp={comp} page={p} width={width} />
          </button>
        </figure>
      ))}
    </div>
  )
}

function Overview({ comp, at, go }: { comp: Composition; at: number; go: (page: number) => void }) {
  const t = useT()
  const grid = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    grid.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [])
  return createPortal(
    <Sheet name="pages" title={t('cardAll')} onClose={closeSheet}>
      <div className="page-grid" ref={grid}>
        {comp.pages.map((p, i) => (
          <button
            key={i}
            style={{ '--ratio': p.width / p.height } as CSSProperties}
            aria-current={i === at ? 'page' : undefined}
            aria-label={t('cardNumber', { n: i + 1 })}
            onClick={() => { go(i); closeSheet() }}
          >
            <PageCanvas comp={comp} page={p} width={125} />
            {i + 1}
          </button>
        ))}
      </div>
    </Sheet>,
    document.body,
  )
}

export function CardPager({ box, comp, reading }: { box: RefObject<HTMLDivElement | null>; comp: Composition; reading: boolean }) {
  const t = useT()
  const sheet = useStep((s) => s.sheet)
  const index = useView(s => s.cardIndex)
  const total = comp.pages.length
  const at = Math.min(index, total - 1)
  const go = (n: number, animate = false) => {
    const el = box.current
    if (el && n >= 0 && n < total) el.scrollTo({ left: n * el.clientWidth, behavior: animate ? calm() : 'instant' })
  }
  useLayoutEffect(() => {
    const el = box.current!
    const current = () => {
      if (!el.clientWidth) return
      const cardIndex = Math.min(total - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)))
      if (cardIndex !== useView.getState().cardIndex) useView.setState({ cardIndex })
    }
    current()
    el.addEventListener('scroll', current, { passive: true })
    const observer = new ResizeObserver(current)
    observer.observe(el)
    return () => { observer.disconnect(); el.removeEventListener('scroll', current) }
  }, [box, comp])
  useEffect(() => {
    if (!reading) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        go(at + (e.key === 'ArrowRight' ? 1 : -1), true)
      }
    }
    window.addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [reading, at, total])
  if (reading && total === 1) return null
  return (
    <div className="card-pager">
      {!reading && total > 1 && <button className="btn ghost icon" aria-label={t('cardAll')} aria-haspopup="dialog" onClick={() => openSheet('pages')}><Icon.grid /></button>}
      <div>
        {total > 1 && <button className="btn ghost icon" disabled={!at} onClick={() => go(at - 1, true)} aria-label={t('cardPrev')}><Icon.back /></button>}
        <span aria-live="polite" aria-atomic="true">{total === 1 ? comp.settings.ratio : (at + 1) + ' / ' + total}</span>
        {total > 1 && <button className="btn ghost icon" disabled={at + 1 === total} onClick={() => go(at + 1, true)} aria-label={t('cardNext')}><Icon.forward /></button>}
      </div>
      {!reading && <button className="btn ghost icon" aria-label={t('seeFull')} onClick={() => openSheet('reader')}><Icon.expand /></button>}
      {sheet === 'pages' && <Overview comp={comp} at={at} go={go} />}
    </div>
  )
}
