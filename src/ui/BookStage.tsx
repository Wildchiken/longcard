import { useEffect, useRef, useState, type PointerEvent, type MouseEvent } from 'react'
import { clamp, imposed, printable, sheet, volumes } from '../book/geometry'
import { caretSpot, surface, topSpot } from '../editor/place'
import { placeOf, spotAt } from '../engine/places'
import type { Composition } from '../engine/render'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { BookCanvas, useBookSize } from './BookCanvas'
import { BookFold } from './BookFold'
import { Icon } from './icons'
import { Choices } from './parts'
import type { StageProps } from './Stage'
import { editParagraph, useStep } from './steps'
import { setTab, useView } from './view'

function BookSheet({ comp, volume, pick }: { comp: Composition; volume: number; pick: (index: number) => void }) {
  const t = useT()
  const [ref, { w, h }] = useBookSize()
  const [numbers, setNumbers] = useState(false)
  const s = sheet(comp.settings.bookPaper)
  const width = Math.min(w, (h * s.w) / s.h)
  return (
    <>
      <div className="book-space" ref={ref}>
        <div className="book-sheet" style={{ width, aspectRatio: s.w / s.h }}>
          <BookCanvas comp={comp} at={volume} width={width} whole />
          <div className="book-grid">
            {imposed(volume).map(({ page, upsideDown }) => (
              <button key={page} title={t('bookPage', { n: page + 1 })} aria-label={t('bookPage', { n: page + 1 })} onClick={() => pick(page)}>
                {numbers && (
                  <span aria-hidden="true">
                    {page + 1}
                    {upsideDown ? '↓' : '↑'}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="book-checks">
        {comp.settings.bookGuides !== 'none' && (
          <div>
            <span data-ticks={comp.settings.bookGuides === 'ticks' || undefined}>{t('bookCrease')}</span>
            <span>{t('bookCut')}</span>
          </div>
        )}
        <button type="button" className="btn sm" aria-pressed={numbers} onClick={() => setNumbers(!numbers)}>
          {t(numbers ? 'bookHideMap' : 'bookMap')}
        </button>
      </div>
      <div className="book-notes">
        <strong>{t('bookSheetInfo', { paper: comp.settings.bookPaper, n: volumes(comp.pages.length) })}</strong>
        <span>{t('bookSheetHow')}</span>
        <span>{t('bookPrintHow')}</span>
      </div>
    </>
  )
}

type Spread = {
  spread: boolean | null
  setSpread: (both: boolean) => void
}
function Reader({
  comp,
  index,
  pick,
  edit,
  closeTools,
  spread,
  setSpread,
}: Spread & { comp: Composition; index: number; pick: (index: number) => void; edit: (at: string | null) => void; closeTools: () => boolean }) {
  const t = useT()
  const [ref, { w, h }] = useBookSize()
  const both = spread ?? w > 620
  const volume = Math.floor(index / 8),
    count = volumes(comp.pages.length)
  const page = index % 8
  const left = both && page !== 0 && page !== 7 ? index - Number(page % 2 === 0) : index
  const pair = both && page !== 0 && page !== 7
  const faces = pair ? [left, left + 1] : [left]
  const prev = left - 1,
    next = left + faces.length
  const { bookPaper, bookMargin } = comp.settings
  const paper = printable(bookPaper, bookMargin)
  const width = Math.min(w / (both ? 2 : 1), h * paper.ratio, 580)
  const down = useRef<{ x: number; y: number; id: number } | null>(null)
  const swipe = useRef(false)
  const group = useRef<HTMLDivElement>(null)
  const [direction, setDirection] = useState(1)
  const go = (at: number) => {
    if (at < 0 || at >= count * 8) return
    setDirection(at > index ? 1 : -1)
    pick(at)
  }
  const start = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0) return
    down.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    swipe.current = false
    const target = e.target as HTMLElement
    target.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const a = down.current
    if (!a || a.id !== e.pointerId || !group.current) return
    const dx = e.clientX - a.x,
      dy = e.clientY - a.y
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
      swipe.current = true
      group.current.style.translate = clamp(dx * 0.38, -75, 75) + 'px 0'
    }
  }
  const finish = (e: PointerEvent<HTMLDivElement>) => {
    const a = down.current
    if (!a || a.id !== e.pointerId) return
    down.current = null
    if (group.current) group.current.style.translate = ''
    if (e.type === 'pointercancel') {
      swipe.current = true
      return
    }
    const dx = e.clientX - a.x,
      dy = e.clientY - a.y
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      swipe.current = true
      closeTools()
      go(dx < 0 ? next : prev)
    } else if (Math.hypot(dx, dy) > 10) swipe.current = true
  }
  const focusText = (e: MouseEvent<HTMLButtonElement>, at: number) => {
    if (swipe.current && e.detail !== 0) return
    if (closeTools()) return
    const face = comp.pages[at]
    if (!face) return edit(null)
    const rect = e.currentTarget.getBoundingClientRect()
    const y = e.detail ? (e.clientY - rect.top) / rect.height : 0
    const x = e.detail ? (e.clientX - rect.left) / rect.width : 0
    const relY = (y * paper.ph - paper.margin) / paper.innerH
    const relX = (x * paper.pw - paper.margin) / paper.innerW
    const spot = spotAt(comp.pages, at, Math.max(face.contentTop, relY * face.height), relX * face.width)
    const dest = spot?.at ?? face.starts[0]?.at ?? '0'
    pick(at)
    edit(dest)
  }
  const label = (at: number) => (at % 8 === 0 ? t('bookCover') : at % 8 === 7 ? t('bookBack') : t('bookPage', { n: at + 1 }))
  return (
    <>
      <div className="book-space book-reader" ref={ref} onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}>
        <div className={'book-leaves' + (pair ? ' paired' : '')} ref={group} key={left} data-dir={direction}>
          {faces.map((at) => (
            <button
              type="button"
              key={at}
              className="book-leaf"
              data-face={at}
              style={{ width, aspectRatio: paper.ratio }}
              title={comp.pages[at] ? t('bookEdit') : t('bookBlankTip')}
              aria-label={label(at) + ' · ' + (comp.pages[at] ? t('bookEdit') : t('bookEmpty') + ' · ' + t('bookBlankTip'))}
              onClick={(e) => focusText(e, at)}
            >
              <BookCanvas comp={comp} at={at} width={width} />
              {!comp.pages[at] && (
                <span className="book-empty">
                  <Icon.plus />
                  {t('bookContinue')}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="book-paging">
        <button className="btn ghost sm" onClick={() => setSpread(!both)}>
          {t(both ? 'bookOne' : 'bookSpread')}
        </button>
        <div>
          <button className="btn icon ghost" aria-label={t('bookPrevious')} disabled={prev < 0} onClick={() => go(prev)}>
            <Icon.back />
          </button>
          <span aria-live="polite">
            {pair ? left + 1 + '–' + (left + 2) : left + 1} / {8 * count}
          </span>
          <button className="btn icon ghost" aria-label={t('bookNext')} disabled={next >= count * 8} onClick={() => go(next)}>
            <Icon.forward />
          </button>
        </div>
        <small>{bookPaper}</small>
      </div>
      <nav className="book-pages" aria-label={t('bookView')}>
        {Array.from({ length: 8 }, (_, n) => {
          const at = volume * 8 + n
          return (
            <button
              key={at}
              onClick={() => go(at)}
              aria-current={at === index ? 'page' : undefined}
              data-pair={(pair && faces.includes(at)) || undefined}
              aria-label={t('bookPage', { n: at + 1 })}
              title={label(at)}
              data-empty={!comp.pages[at] || undefined}
            >
              <span style={{ aspectRatio: paper.ratio }}>{comp.pages[at] && <BookCanvas comp={comp} at={at} width={58} />}</span>
              <small>{at + 1}</small>
            </button>
          )
        })}
      </nav>
    </>
  )
}

type Look = 'read' | 'sheet' | 'fold'
export function BookStage({
  comp,
  empty,
  busy,
  failed,
  beside,
  shown,
  foot,
  at,
  setAt,
  spread,
  setSpread,
}: StageProps & Spread & { at: number; setAt: (n: number) => void }) {
  const t = useT()
  const [view, setView] = useState<Look>('read')
  const total = volumes(comp?.pages.length ?? 0)
  const index = clamp(at, 0, 8 * total - 1)
  const volume = Math.floor(index / 8)
  const panel = useView((s) => s.tab)
  const open = useStep((s) => s.sheet)
  const doc = useDocs((s) => s.doc!)
  const current = !!comp && comp.content === doc.content && comp.settings === doc.settings
  const closeTools = () => {
    if (!foot || !panel) return false
    setTab(null)
    return true
  }
  const pick = (n: number) => {
    setAt(n)
    setView('read')
  }
  const edit = (block: string | null) => {
    if (current) editParagraph(block, beside)
  }

  // While writing, show the page that contains the current paragraph. A
  // reader flipping through a booklet is left alone until the caret moves.
  const seen = useRef(at ? doc.content : '')
  const previous = useRef<Composition | null>(null)
  useEffect(() => {
    if (!comp || !shown || !current) return
    const follow = () => {
      const spot = caretSpot() ?? (!beside ? topSpot() : null)
      if (spot) setAt(placeOf(comp.pages, spot).page)
    }
    const before = previous.current
    if (seen.current !== comp.content) follow()
    else if (before && before !== comp && before.pages[at]) {
      // When margins, font or balance change, follow the paragraph that
      // began this page. A deliberately selected blank is left alone.
      const mark = before.pages[at].starts[0]
      if (mark && before.pages.length !== comp.pages.length) setAt(placeOf(comp.pages, { at: mark.at, share: 0 }).page)
      else if (at >= comp.pages.length) setAt(Math.max(0, comp.pages.length - 1))
    }
    previous.current = comp
    seen.current = comp.content
    if (!beside) return
    const onChange = () => {
      if (document.activeElement === surface.current) follow()
    }
    document.addEventListener('selectionchange', onChange)
    return () => document.removeEventListener('selectionchange', onChange)
  }, [comp, shown, current, beside, at, setAt])
  useEffect(() => {
    if (!shown || open || empty || view !== 'read') return
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as Element)?.closest?.('[contenteditable],input,textarea,select,[role=radiogroup],.pop-box')) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      document
        .querySelector<HTMLButtonElement>(e.key === 'ArrowRight' ? '.book-paging > div button:last-child' : '.book-paging > div button:first-child')
        ?.click()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [view, shown, open, empty])
  return (
    <section className="stage book-stage" inert={!shown} aria-label={t('bookView')} data-look={view}>
      {!empty && (
        <div className="book-switch">
          <Choices
            label={t('bookView')}
            className="seg book-modes"
            value={view}
            options={[
              {
                id: 'read',
                name: t('bookRead'),
                face: (
                  <>
                    <Icon.book />
                    {t('bookRead')}
                  </>
                ),
              },
              {
                id: 'sheet',
                name: t('bookSheet'),
                face: (
                  <>
                    <Icon.sheet />
                    {t('bookSheet')}
                  </>
                ),
              },
              {
                id: 'fold',
                name: t('bookFold'),
                face: (
                  <>
                    <Icon.fold />
                    {t('bookFold')}
                  </>
                ),
              },
            ]}
            onPick={(v) => {
              closeTools()
              setView(v)
            }}
          />
          {total > 1 && (
            <select aria-label={t('bookVolumes')} value={volume} onChange={(e) => setAt(Number(e.target.value) * 8)}>
              {Array.from({ length: total }, (_, n) => (
                <option key={n} value={n}>
                  {t('bookVolume', { n: n + 1 })} / {total}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {empty || !comp || failed ? (
        <div className="stage-empty">
          <Icon.book />
          <p>{t(empty ? 'emptyStage' : failed ? 'pageBroken' : 'bookPreparing')}</p>
        </div>
      ) : view === 'fold' ? (
        shown && <BookFold comp={comp} volume={volume} />
      ) : view === 'sheet' ? (
        <BookSheet comp={comp} volume={volume} pick={pick} />
      ) : (
        <Reader comp={comp} spread={spread} setSpread={setSpread} index={index} pick={pick} edit={edit} closeTools={closeTools} />
      )}
      {foot && <div className="foot">{foot}</div>}
      <div className={'busy' + (busy && comp && !empty ? ' on' : '')}>{t('rendering')}</div>
    </section>
  )
}
