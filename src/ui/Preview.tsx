import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { paintPage } from '../engine/paint'
import type { Composition } from '../engine/render'
import { RATIO_HEIGHT, type DocSettings, type Page } from '../engine/types'
import { useT } from '../i18n'

const STRIP = 1400

/** A canvas that paints part of a page once it scrolls near the viewport. */
export function PageCanvas({
  comp,
  page,
  y0 = 0,
  y1 = page.height,
  width,
  className,
  eager = false,
}: {
  comp: Composition
  page: Page
  y0?: number
  y1?: number
  width: number
  className?: string
  eager?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(eager)
  useEffect(() => {
    if (eager) return
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '900px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [eager])
  useLayoutEffect(() => {
    const c = ref.current
    if (!c || !visible || width <= 0) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
    const scale = (width / page.width) * dpr
    const w = Math.round(page.width * scale)
    const h = Math.max(1, Math.round((y1 - y0) * scale))
    if (c.width !== w) c.width = w
    if (c.height !== h) c.height = h
    const ctx = c.getContext('2d', { alpha: false })!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    paintPage(ctx, page, comp.theme, { scale, y0, y1, info: comp.info })
  }, [comp, page, y0, y1, width, visible])
  return <canvas ref={ref} className={className} style={{ aspectRatio: `${page.width} / ${y1 - y0}` }} />
}

/** The page before its fonts are here: the right paper, with lines where the words will be. */
export function PagePlaceholder({ settings, width }: { settings: DocSettings; width: number }) {
  const t = useT()
  const cards = settings.mode === 'cards'
  const w = Math.min(cards ? 360 : width >= 760 ? 440 : 390, width)
  const { bg, text } = settings.style.colors
  return (
    <div className="page-wait" role="status">
      <div className="page-wait-sheet" style={{ width: w, aspectRatio: cards ? `1080 / ${RATIO_HEIGHT[settings.ratio]}` : '3 / 4', background: bg, color: text }}>
        <i className="t" />
        {[100, 96, 100, 62, 0, 100, 92, 78].map((n, i) => (
          <i key={i} style={{ width: `${n}%` }} />
        ))}
      </div>
      <p>{t('firstLoad')}</p>
    </div>
  )
}

export function Preview({ comp, width }: { comp: Composition; width: number }) {
  const cards = comp.settings.mode === 'cards'
  if (!cards) {
    const page = comp.pages[0]
    // about the width of a phone, how it will be read; a little larger on big screens
    const w = Math.min(width >= 760 ? 440 : 390, width)
    const strips: [number, number][] = []
    for (let y = 0; y < page.height; y += STRIP) strips.push([y, Math.min(page.height, y + STRIP)])
    return (
      <div className="sheet-long" style={{ width: w, background: comp.theme.swatch[0] }}>
        {strips.map(([a, b]) => (
          <PageCanvas key={a} comp={comp} page={page} y0={a} y1={b} width={w} className="strip" />
        ))}
      </div>
    )
  }
  const narrowRatio = comp.settings.ratio === '9:16'
  const cols = width >= 1100 ? 3 : width >= 700 ? 2 : 1
  const cardW = Math.min(narrowRatio ? 300 : 360, (width - (cols - 1) * 24) / cols)
  return (
    <div className="cards" style={{ ['--card-w' as string]: `${cardW}px`, maxWidth: cols * cardW + (cols - 1) * 24 }}>
      {comp.pages.map((p) => (
        <figure className="card" key={p.index}>
          <PageCanvas comp={comp} page={p} width={cardW} />
          <figcaption>
            {String(p.index + 1).padStart(2, '0')} / {String(p.total).padStart(2, '0')}
          </figcaption>
        </figure>
      ))}
    </div>
  )
}
