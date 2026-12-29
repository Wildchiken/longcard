import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { compose, SAYING, type Composition } from '../engine/render'
import { PAGE_WIDTH, pageHeight } from '../engine/types'
import { useLang, useT } from '../i18n'
import { baseOf, changeStyle, isTuned, pickStyle, recommendedStyles, stepsOf } from '../store/choose'
import { getImageBlob, type Doc } from '../store/db'
import { useDocs } from '../store/docs'
import { sampleFor } from '../store/sample'
import { useStyles } from '../store/styles'
import { OFFERED, PRESETS, presetById } from '../style/presets'
import type { StyleSpec } from '../style/spec'
import { byArrows } from './parts'
import { hashString, useToast } from './hooks'
import { closeSheet } from './steps'
import { PageCanvas } from './Preview'

/** Keep the opening paragraphs and the first photos of a long draft. */
export function snippet(content: string, photos = 0) {
  let out = ''
  for (const l of content.split('\n')) {
    if (out.length > SAYING) break
    if (/^!\[/.test(l.trim()) && photos-- <= 0) continue
    out += l + '\n'
  }
  return out.trim() ? out : ''
}

/** The top of a page, small. */
export function Thumb({ id, spec, content, go, doc, width = 84 }: { id: string; spec: StyleSpec; content: string; go: boolean; doc: Doc; width?: number }) {
  const { id: docId, createdAt, settings } = doc
  const [comp, setComp] = useState<Composition | null>(null)
  const [near, setNear] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { mode, ratio, cover, fontScale, showDate, signature, showSignature, pageNumbers, bookMargin, bookPaper, bookBalance, notTitle } = settings
  const { size, space } = stepsOf(settings.style, baseOf(settings))
  const cards = mode !== 'long'
  const extent = cards ? pageHeight(settings) : PAGE_WIDTH * 1.3

  // Only compose the visible choices and the next few. In particular a
  // hidden toolbar should never compete with the page being exported.
  useEffect(() => {
    const ob = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: '180px' })
    ob.observe(ref.current!)
    return () => ob.disconnect()
  }, [])
  useEffect(() => {
    if (!go || !near) return
    let live = true
    const delay = setTimeout(() => {
      const style = settings.styleId === id ? spec : changeStyle(settings, id, spec).style
      void compose(content, { ...settings, styleId: id, style }, {
        date: createdAt, seed: hashString(docId), resolveBlob: getImageBlob, upTo: extent, rank: 2, patience: 30000,
      }).then((c) => live && setComp(c)).catch(() => live && setComp(null))
    }, 50)
    return () => {
      live = false
      clearTimeout(delay)
    }
    // Switching to an adjacent style must not recompose every thumbnail.
  }, [go, near, id, spec, settings.tuned?.[id], size?.id, space?.id, content, createdAt, docId, mode, ratio, cover, fontScale, showDate, signature, showSignature, pageNumbers, bookMargin, bookPaper, bookBalance, notTitle, extent])
  const page = comp?.pages[0]
  return (
    <div ref={ref} className={'thumb' + (cards ? ' is-page' : '')} style={{ background: spec.colors.bg, aspectRatio: cards ? String(PAGE_WIDTH / extent) : undefined }}>
      {page && <PageCanvas comp={comp} page={page} y0={0} y1={Math.min(page.height, extent)} width={width} eager />}
    </div>
  )
}

/** Every style as a small page of the person's own text: one tap to change. */
const groups = [
  ['styleReading', ['essay', 'book', 'letter', 'diary', 'vertical']],
  ['styleWords', ['line', 'excerpt', 'window', 'marked', 'note']],
  ['stylePhoto', ['film', 'caption', 'collage', 'review', 'trip']],
  ['styleLists', ['tiles', 'roll', 'list', 'steps', 'recipe']],
  ['styleLife', ['cover', 'invite', 'year', 'talk', 'entry']],
] as const

export function StyleBoard({ go, rows, catalog = false }: { go: boolean; rows: boolean; catalog?: boolean }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const doc = useDocs((s) => s.doc)!
  const { styleId: current, style, tuned = {}, mode } = doc.settings
  const templates = useStyles((s) => s.templates)
  const [seen, setSeen] = useState({ id: doc.id, content: doc.content })
  useEffect(() => {
    if (!go || (seen.id === doc.id && seen.content === doc.content)) return
    const now = { id: doc.id, content: doc.content }
    if (seen.id !== doc.id || !rows) return setSeen(now)
    const timer = setTimeout(() => setSeen(now), 600)
    return () => clearTimeout(timer)
  }, [go, seen.id, seen.content, doc.id, doc.content, rows])
  const picks = useMemo(() => recommendedStyles(seen.content, mode), [seen.content, mode])
  const words = useMemo(() => {
    const text = seen.content.trim() || sampleFor(lang)
    return text.length <= 1400 ? text : snippet(text, 3)
  }, [seen.content, lang])

  // the chosen style may be past the edge, also when the row was folded away
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (catalog) return
    const el = row.current!
    const show = () => {
      const on = el.querySelector<HTMLElement>('[aria-checked="true"]')
      if (!on || !el.clientWidth) return
      const [a, b] = [on.getBoundingClientRect(), el.getBoundingClientRect()]
      if (el.scrollHeight > el.clientHeight + 1) {
        if (a.top < b.top) el.scrollTop -= b.top - a.top + 40
        else if (a.bottom > b.bottom - 12) el.scrollTop += a.bottom - b.bottom + 40
      }
      if (el.scrollWidth <= el.clientWidth) return
      if (a.left < b.left + 16) el.scrollLeft -= b.left - a.left + 40
      else if (a.right > b.right - 16) el.scrollLeft += a.right - b.right + 40
    }
    show()
    let was = el.clientWidth
    const watch = new ResizeObserver(() => {
      if (!was && el.clientWidth) show()
      was = el.clientWidth
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [current, catalog, picks])

  const known = PRESETS.some((p) => p.id === current) || templates.some((x) => 'tpl:' + x.id === current)
  const toast = useToast((s) => s.show)
  const choose = (id: string, fresh: StyleSpec) => {
    pickStyle(id, fresh)
    if (catalog) closeSheet()
    // it lives from one marked sentence
    if (fresh.detail.layout === 'marked' && doc.content.trim() && !/==[^=\s]/.test(doc.content)) toast(t('markFirst'))
  }
  const card = (id: string, name: string, fresh: StyleSpec, first: boolean, small: boolean) => {
    const on = current === id
    const spec = on ? style : (tuned[id] ?? fresh)
    const changed = on ? isTuned(style, baseOf(doc.settings)) : !!tuned[id]
    return (
      <button key={id} className={'style-card' + (small ? ' is-row' : '')} role="radio" aria-checked={on} aria-description={picks.includes(id) ? t('stylePicks') : undefined} tabIndex={on || (!known && first) ? 0 : -1} onClick={() => choose(id, fresh)}>
        {small ? <i className="dot" style={{ '--a': spec.colors.bg, '--b': spec.colors.accent } as CSSProperties} /> : <Thumb doc={doc} id={id} spec={on ? style : fresh} content={words} go={go} width={catalog ? 120 : 84} />}
        <span>{name}</span>
        {changed && <i className="tuned" role="img" aria-label={t('modified')} title={t('modified')} />}
        {picks.includes(id) && <i className="fits" aria-hidden="true" title={t('stylePicks')} />}
      </button>
    )
  }

  // Recommendations are a stable prefix, never reordered by a tap.
  const offered = presetById(current)?.retired ? PRESETS.filter((p) => !p.retired || p.id === current) : OFFERED
  const ids = offered.map((p) => p.id)
  const top = picks.filter((id) => ids.includes(id))
  const normal = [...top, ...ids.filter((id) => !top.includes(id))]
  const builtIn = (id: string, first = false) => {
    const p = presetById(id)
    return p && card(p.id, p[lang], p.spec, first, false)
  }
  return (
    <div className={'board' + (catalog ? ' catalog' : '')} ref={row} role="radiogroup" aria-label={t('tabStyle')} onKeyDown={byArrows}>
      {catalog ? groups.map(([key, group], i) => (
        <section key={key}>
          <h3>{t(key)}</h3>
          <div>{group.map((id, j) => builtIn(id, !i && !j))}</div>
        </section>
      )) : normal.map((id, i) => builtIn(id, !i))}
      {catalog && ids.filter((id) => !groups.some(([, g]) => g.some((entry) => id === entry))).map((id) => builtIn(id))}
      {(rows || catalog) && templates.length > 0 && <h3 className="board-head">{t('mine')}</h3>}
      {templates.map((x) => card('tpl:' + x.id, x.spec.name, x.spec, false, rows))}
    </div>
  )
}
