import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { compose, SAYING, type Composition } from '../engine/render'
import type { Suggestion } from '../engine/suggest'
import { DEFAULT_SETTINGS, PAGE_WIDTH } from '../engine/types'
import { useLang, useT } from '../i18n'
import { baseOf, isTuned, pickStyle, styleFor } from '../store/choose'
import { getImageBlob } from '../store/db'
import { useDocs } from '../store/docs'
import { sampleFor } from '../store/sample'
import { useStyles } from '../store/styles'
import { OFFERED, PRESETS, presetById } from '../style/presets'
import type { StyleSpec } from '../style/spec'
import { byArrows } from './parts'
import { useToast } from './hooks'
import { PageCanvas } from './Preview'

/** The opening of a text, so that every style shows its words. Photographs
 *  only where the style is about them. */
export function snippet(content: string, photos = 0) {
  let out = ''
  for (const l of content.split('\n')) {
    if (out.length > SAYING) break
    if (/^!\[/.test(l.trim()) && photos-- <= 0) continue
    out += l + '\n'
  }
  return out.trim() ? out : ''
}

export const openingFor = (spec: StyleSpec, content: string) => snippet(content, spec.detail.layout === 'collage' ? 3 : 0)

/** The top of a page, small. */
export function Thumb({ id, spec, content, go, width = 84 }: { id: string; spec: StyleSpec; content: string; go: boolean; width?: number }) {
  const [comp, setComp] = useState<Composition | null>(null)
  const made = useRef('')
  useEffect(() => {
    // the big picture gets its fonts first
    if (!go) return
    let live = true
    // a colour being tried out, a slider on its way: wait until it stops
    const t = setTimeout(
      () => {
        made.current = content
        void compose(
          content,
          { ...DEFAULT_SETTINGS, styleId: id, style: spec, mode: 'long', showSignature: false, watermark: '' },
          { date: Date.now(), seed: 1, resolveBlob: getImageBlob, upTo: PAGE_WIDTH * 1.3, rank: 2, patience: 30000 },
        ).then((c) => live && setComp(c))
      },
      made.current === content ? 300 : 0,
    )
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [id, spec, content, go])
  const page = comp?.pages[0]
  return (
    <div className="thumb" style={{ background: spec.colors.bg }}>
      {page && <PageCanvas comp={comp} page={page} y0={0} y1={Math.min(page.height, page.width * 1.3)} width={width} eager />}
    </div>
  )
}

/** Every style as a small page of the person's own text: one tap to change. */
export function StyleBoard({ go, rows }: { go: boolean; rows: boolean }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const doc = useDocs((s) => s.doc)!
  const { styleId: current, style, tuned = {} } = doc.settings
  const templates = useStyles((s) => s.templates)
  const [seen, setSeen] = useState({ id: doc.id, words: snippet(doc.content), photos: snippet(doc.content, 3) })
  const [hint, setHint] = useState<Suggestion | null>(null)

  // follow the writing slowly, another text at once
  useEffect(() => {
    const look = () => {
      setSeen((was) => {
        const now = { id: doc.id, words: snippet(doc.content), photos: snippet(doc.content, 3) }
        return now.id === was.id && now.words === was.words && now.photos === was.photos ? was : now
      })
      setHint(styleFor(doc.content, current))
    }
    if (seen.id !== doc.id) return look()
    const t = setTimeout(look, 800)
    return () => clearTimeout(t)
  }, [doc.id, doc.content, current]) // eslint-disable-line react-hooks/exhaustive-deps

  // the chosen style may be past the edge, also when the row was folded away
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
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
  }, [current])

  const wordsFor = (spec: StyleSpec) => (spec.detail.layout === 'collage' ? seen.photos : seen.words) || snippet(sampleFor(lang))
  const known = PRESETS.some((p) => p.id === current) || templates.some((x) => 'tpl:' + x.id === current)
  const toast = useToast((s) => s.show)
  const choose = (id: string, fresh: StyleSpec) => {
    pickStyle(id, fresh)
    // it lives from one marked sentence
    if (fresh.detail.layout === 'marked' && doc.content.trim() && !/==[^=\s]/.test(doc.content)) toast(t('markFirst'))
  }
  const card = (id: string, name: string, fresh: StyleSpec, first: boolean, small: boolean) => {
    const on = current === id
    const spec = on ? style : (tuned[id] ?? fresh)
    const changed = on ? isTuned(style, baseOf(doc.settings)) : !!tuned[id]
    return (
      <button key={id} className={'style-card' + (small ? ' is-row' : '')} role="radio" aria-checked={on} tabIndex={on || (!known && first) ? 0 : -1} onClick={() => choose(id, fresh)}>
        {small ? <i className="dot" style={{ '--a': spec.colors.bg, '--b': spec.colors.accent } as CSSProperties} /> : <Thumb id={id} spec={spec} content={wordsFor(spec)} go={go} />}
        <span>{name}</span>
        {changed && <i className="tuned" role="img" aria-label={t('modified')} title={t('modified')} />}
        {hint === id && !on && <em className="fits">{t('fits')}</em>}
      </button>
    )
  }

  return (
    <div className="board" ref={row} role="radiogroup" aria-label={t('tabStyle')} onKeyDown={byArrows}>
      {(presetById(current)?.retired ? PRESETS.filter((p) => !p.retired || p.id === current) : OFFERED).map((p, i) => card(p.id, p[lang], p.spec, !i, false))}
      {rows && templates.length > 0 && <h3 className="board-head">{t('mine')}</h3>}
      {templates.map((x) => card('tpl:' + x.id, x.spec.name, x.spec, false, rows))}
    </div>
  )
}
