import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { clearPrint, preparePrint } from '../book/print'
import { goTo } from '../editor/place'
import type { Composition } from '../engine/render'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { ErrorBoundary } from './ErrorBoundary'
import { useWidth } from './hooks'
import { Icon } from './icons'
import { PagePlaceholder, Preview } from './Preview'
import { BookStage } from './BookStage'
import { CardStrip, CardPager } from './CardStrip'
import { editParagraph, openSheet, useStep } from './steps'
import { CardTools } from './Save'
import { hasMouse } from './screen'
import { blockAt, quietly, useSight } from './sight'
import { setBreaking, setTab, useView } from './view'

/** While card breaks are being set: what to do, and the way out. */
function BreakBar() {
  const t = useT()
  const book = useDocs(s => s.doc!.settings.mode === 'book')
  return (
    <div className="break-bar" role="toolbar" aria-label={t('setBreaks')}>
      <span>{t(book ? 'bookManual' : 'breaksHint')}</span>
      <button className="btn primary" onClick={() => setBreaking(false)}>
        {t('breaksDone')}
      </button>
    </div>
  )
}

/**
 * The desk with the picture on it. `beside`: the text is on screen too.
 * `foot`: on a phone tools have their own space below the preview.
 */
export interface StageProps {
  comp: Composition | null
  empty: boolean
  busy: boolean
  failed: boolean
  beside: boolean
  shown: boolean
  foot?: ReactNode
}

export function Stage(props: StageProps) {
  const doc = useDocs((s) => s.doc!)
  const breaking = useView((s) => s.breaking)
  // The reader can unmount for a card preview or for the break editor.
  // Keep the place here, for the lifetime of this manuscript.
  const [at, setAt] = useState(0)
  const [spread, setSpread] = useState<boolean | null>(null)
  useEffect(() => () => setBreaking(false), [doc.id, doc.settings.mode])
  const { comp, empty } = props
  useEffect(() => {
    if (!comp || empty || doc.settings.mode !== 'book' || comp.settings !== doc.settings || comp.content !== doc.content) return
    const print = () => preparePrint(comp)
    window.addEventListener('beforeprint', print)
    return () => {
      window.removeEventListener('beforeprint', print)
      clearPrint()
    }
  }, [comp, empty, doc.settings, doc.content])
  if (doc.settings.mode === 'book' && !breaking)
    return <BookStage {...props} at={at} setAt={setAt} spread={spread} setSpread={setSpread} comp={props.comp?.settings.mode === 'book' ? props.comp : null} />
  return <PictureStage {...props} bookAt={at} />
}

function PictureStage({ comp, empty, busy, failed, beside, shown, foot, bookAt }: StageProps & { bookAt: number }) {
  const t = useT()
  const doc = useDocs((s) => s.doc)!
  const box = useRef<HTMLDivElement>(null)
  const [room, width] = useWidth<HTMLDivElement>()
  const breaking = useView((s) => s.breaking) && doc.settings.mode !== 'long' && !empty
  const tab = useView((s) => s.tab)
  const reading = useStep((s) => s.sheet === 'reader') && !!foot
  const deck = !!foot && !breaking && !empty && comp?.settings.mode === 'cards'
  useSight(box, empty ? null : comp, width, doc.id, beside, shown, deck)

  const found = useRef(false)
  useLayoutEffect(() => {
    if (!breaking || found.current || !width || comp?.settings.mode !== 'book') return
    // A cover has no break position. Start on the first editable leaf then.
    const first = !bookAt && comp.pages[0]?.cover ? comp.pages.findIndex(p => p.marks?.length || p.manual) : -1
    const target = first >= 0 ? first : Math.min(comp.pages.length - 1, bookAt)
    const page = box.current?.querySelector('[data-page="' + target + '"]')
    if (!page) return
    found.current = true
    page.closest('.card')?.scrollIntoView({ block: 'start' })
  }, [width,comp,breaking,bookAt])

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
    if (!seen && comp?.settings.mode !== 'book') lines[0]?.closest('.card')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setBreaking(false)
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [breaking, comp?.settings.mode])
  // on a phone the open tool folds away once the picture is being read
  useEffect(() => {
    if (!foot || !tab || deck || reading || breaking) return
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
  }, [foot, tab, deck, reading, breaking])

  // a click on a paragraph of the picture puts the caret there in the text
  const onClick = (e: MouseEvent) => {
    const el = e.target as Element
    if (breaking || el.closest('button, a, input, .kit')) return
    const face = el.closest<HTMLElement>('[data-page]')
    if (foot && !reading) {
      if (tab) return setTab(null)
      if (face) openSheet('reader')
      return
    }
    if (!face || comp?.content !== doc.content) return
    const at = blockAt(face, e.clientX, e.clientY)
    if (reading) editParagraph(at ?? '0')
    else if (beside && at) quietly(() => goTo(at))
  }

  const long = doc.settings.mode === 'long'
  const broken = (
    <div className="stage-empty">
      <p>{t('pageBroken')}</p>
    </div>
  )
  return (
    <section className="stage" aria-label={t('preview')} inert={!shown}>
      <div className="scroller" ref={box} onClick={onClick} data-breaking={breaking || undefined} data-deck={deck || undefined}>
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
                {deck ? <CardStrip comp={comp} reading={reading} /> : (
                  <Preview comp={comp} width={width} breaking={breaking} tools={hasMouse() && comp.settings.mode !== 'book' ? (p) => <CardTools comp={comp} index={p.index} /> : undefined} />
                )}
                {long && !foot && <p className="out-size">{t('sizeHint', { w: comp.pages[0].width, h: Math.round(comp.pages[0].height) })}</p>}
              </ErrorBoundary>
            ) : failed ? (
              broken
            ) : (
              <PagePlaceholder settings={doc.settings} width={width} />
            ))
          )}
        </div>
      </div>
      {deck && <CardPager box={box} comp={comp} reading={reading} />}
      {foot && !reading && <div className="foot">{breaking ? <BreakBar /> : foot}</div>}
      {!foot && breaking && <BreakBar />}
      <div className={'busy' + (busy && comp && !empty ? ' on' : '')}>{t('rendering')}</div>
    </section>
  )
}
