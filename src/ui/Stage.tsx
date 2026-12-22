import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { goTo } from '../editor/place'
import type { Composition } from '../engine/render'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { ErrorBoundary } from './ErrorBoundary'
import { useWidth } from './hooks'
import { Icon } from './icons'
import { PagePlaceholder, Preview } from './Preview'
import { CardTools } from './Save'
import { hasMouse } from './screen'
import { blockAt, quietly, useSight } from './sight'
import { setBreaking, setTab, useView } from './view'

/** While card breaks are being set: what to do, and the way out. */
function BreakBar() {
  const t = useT()
  return (
    <div className="break-bar" role="toolbar" aria-label={t('setBreaks')}>
      <span>{t('breaksHint')}</span>
      <button className="btn primary" onClick={() => setBreaking(false)}>
        {t('breaksDone')}
      </button>
    </div>
  )
}

/**
 * The desk with the picture on it. `beside`: the text is on screen too.
 * `foot`: on a phone the tools lie on the lower edge of the desk; they are part
 * of what scrolls, so that a swipe that starts on them moves the page.
 */
export function Stage({ comp, empty, busy, failed, beside, shown, foot }: { comp: Composition | null; empty: boolean; busy: boolean; failed: boolean; beside: boolean; shown: boolean; foot?: ReactNode }) {
  const t = useT()
  const doc = useDocs((s) => s.doc)!
  const box = useRef<HTMLDivElement>(null)
  const [room, width] = useWidth<HTMLDivElement>()
  const breaking = useView((s) => s.breaking) && doc.settings.mode === 'cards' && !empty
  const tab = useView((s) => s.tab)
  useSight(box, empty ? null : comp, width, doc.id, beside, shown)

  // begin at a card that has a line on it; Escape is the way out, too
  useEffect(() => {
    if (!breaking) return
    const el = box.current!
    const view = el.getBoundingClientRect()
    const lines = Array.from(el.querySelectorAll('.breaks button'))
    const seen = lines.some((b) => {
      const y = b.getBoundingClientRect().top
      return y > view.top + 20 && y < view.bottom - 90
    })
    if (!seen) lines[0]?.closest('.card')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setBreaking(false)
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [breaking])
  useEffect(() => () => setBreaking(false), [doc.id, doc.settings.mode])

  // on a phone the open tool folds away once the picture is being read
  useEffect(() => {
    if (!foot || !tab) return
    const el = box.current!
    // only a hand folds it: another style moves the page as well, to keep the place
    let from: number | null = null
    const hand = () => void (from = el.scrollTop)
    const wheel = () => void (from ??= el.scrollTop)
    const fold = () => from !== null && Math.abs(el.scrollTop - from) > 48 && setTab(null)
    const off = new AbortController()
    const on = { passive: true, signal: off.signal }
    el.addEventListener('touchstart', (e) => !(e.target as Element).closest('.kit') && hand(), on)
    el.addEventListener('wheel', wheel, on)
    el.addEventListener('scroll', fold, on)
    return () => off.abort()
  }, [foot, tab]) // eslint-disable-line react-hooks/exhaustive-deps

  // a click on a paragraph of the picture puts the caret there in the text
  const onClick = (e: MouseEvent) => {
    const el = e.target as Element
    if (breaking || el.closest('button, a, input, .kit')) return
    if (foot) return setTab(null)
    const face = beside && el.closest<HTMLElement>('[data-page]')
    const at = face && blockAt(face, e.clientX, e.clientY)
    if (at) quietly(() => goTo(at))
  }

  const long = doc.settings.mode === 'long'
  const broken = (
    <div className="stage-empty">
      <p>{t('pageBroken')}</p>
    </div>
  )
  return (
    <section className="stage" aria-label={t('preview')} inert={!shown}>
      <div className="scroller" ref={box} onClick={onClick} data-breaking={breaking || undefined}>
        <div className="room" ref={room}>
          {empty ? (
            <div className="stage-empty">
              <Icon.tText />
              <p>{t('emptyStage')}</p>
            </div>
          ) : (
            width > 0 &&
            (comp ? (
              <ErrorBoundary again={comp} instead={broken}>
                <Preview comp={comp} width={width} breaking={breaking} tools={hasMouse() ? (p) => <CardTools comp={comp} index={p.index} /> : undefined} />
                {long && !foot && <p className="out-size">{t('sizeHint', { w: comp.pages[0].width, h: Math.round(comp.pages[0].height) })}</p>}
              </ErrorBoundary>
            ) : failed ? (
              broken
            ) : (
              <PagePlaceholder settings={doc.settings} width={width} />
            ))
          )}
        </div>
        {foot && <div className="foot">{breaking ? <BreakBar /> : foot}</div>}
      </div>
      {!foot && breaking && <BreakBar />}
      <div className={'busy' + (busy && comp && !empty ? ' on' : '')}>{t('rendering')}</div>
    </section>
  )
}
