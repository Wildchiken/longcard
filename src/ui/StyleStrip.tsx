import { useEffect, useRef, useState } from 'react'
import { autoTitle, compose, type Composition } from '../engine/render'
import { parseMarkdown } from '../engine/parse'
import { autoHeadings } from '../engine/structure'
import { suggestStyle, type Suggestion } from '../engine/suggest'
import { DEFAULT_SETTINGS, PAGE_WIDTH, type Ratio } from '../engine/types'
import { useLang, useT } from '../i18n'
import { getImageBlob } from '../store/db'
import { useDocs } from '../store/docs'
import { sampleFor } from '../store/sample'
import { originalOf, useStyles } from '../store/styles'
import { PRESETS, SIZE_STEPS, SPACE_STEPS, presetById, sized, spaced, type Palette } from '../style/presets'
import { sameSpec, type StyleSpec } from '../style/spec'
import { PHONE, useMedia } from './hooks'
import { Icon } from './icons'
import { PageCanvas } from './Preview'

/** The opening of the user's own text, so every style shows their words.
 *  Photographs only where the style is about them. */
export function snippet(content: string, photos = 0) {
  let out = ''
  for (const l of content.split('\n')) {
    if (out.length > 200) break
    if (/^!\[/.test(l.trim()) && photos-- <= 0) continue
    out += l + '\n'
  }
  return out.trim() ? out : ''
}

const openings = (content: string) => ({ words: snippet(content), photos: snippet(content, 3) })

export function Thumb({ id, spec, content, go }: { id: string; spec: StyleSpec; content: string; go: boolean }) {
  const [comp, setComp] = useState<Composition | null>(null)
  useEffect(() => {
    // the big picture gets its fonts first
    if (!go) return
    let live = true
    const t = setTimeout(() => {
      void compose(
        content,
        { ...DEFAULT_SETTINGS, styleId: id, style: spec, mode: 'long', showSignature: false, watermark: '' },
        { date: Date.now(), seed: 1, resolveBlob: getImageBlob, upTo: PAGE_WIDTH * 1.3, rank: 2, patience: 30000 },
      ).then((c) => live && setComp(c))
    }, 300)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [id, spec, content, go])
  if (!comp) return <div className="thumb" style={{ background: spec.colors.bg }} />
  const page = comp.pages[0]
  return (
    <div className="thumb" style={{ background: spec.colors.bg }}>
      <PageCanvas comp={comp} page={page} y0={0} y1={Math.min(page.height, page.width * 1.3)} width={84} eager />
    </div>
  )
}

/** Which quick size / spacing step a style is on, if any. */
export function stepsOf(spec: StyleSpec, base: StyleSpec) {
  const size = SIZE_STEPS.find((s) => sized(spec, base, s.k).body === spec.size.body && sized(spec, base, s.k).title === spec.size.title)
  const space = SPACE_STEPS.find((s) => {
    const z = spaced(spec, base, s)
    return z.line === spec.size.line && z.para === spec.size.para
  })
  return { size, space }
}

/** Change style, keeping the quick size and spacing the user chose. */
export function pickStyle(styleId: string, style: StyleSpec) {
  const { doc, setSettings } = useDocs.getState()
  if (!doc || styleId === doc.settings.styleId) return
  const base = originalOf(doc.settings.styleId)
  const { size, space } = base ? stepsOf(doc.settings.style, base) : { size: undefined, space: undefined }
  let next = style
  if (size) next = { ...next, size: sized(next, style, size.k) }
  if (space) next = { ...next, size: spaced(next, style, space) }
  setSettings({ styleId, style: next })
}

/** The style this text seems made for, when it is not the one in use. */
export function styleFor(content: string, current: string): Suggestion | null {
  const s = suggestStyle(autoHeadings(parseMarkdown(autoTitle(content))))
  // a style of one's own is a choice already made
  return s && s !== current && !current.startsWith('tpl:') ? s : null
}

/** Every style as a thumbnail of the user's own text: one tap to switch. */
export function StyleStrip({ go }: { go: boolean }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const doc = useDocs((s) => s.doc)!
  const templates = useStyles((s) => s.templates)
  const [content, setContent] = useState(() => openings(doc.content))
  const current = doc.settings.styleId
  const [hint, setHint] = useState<Suggestion | null>(null)

  // follow the text, slowly: thumbnails only need its opening
  useEffect(() => {
    const t = setTimeout(() => {
      setContent((was) => {
        const now = openings(doc.content)
        return now.words === was.words && now.photos === was.photos ? was : now
      })
      setHint(styleFor(doc.content, current))
    }, 800)
    return () => clearTimeout(t)
  }, [doc.content, current])

  // the chosen style may be past the edge of the row, also when the row was
  // out of sight (on a phone it lives in a tab)
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = row.current
    if (!el) return
    const show = () => {
      const on = el.querySelector<HTMLElement>('[aria-selected="true"]')
      if (!on || !el.clientWidth) return
      const a = on.getBoundingClientRect()
      const b = el.getBoundingClientRect()
      if (a.left < b.left) el.scrollLeft -= b.left - a.left + 16
      else if (a.right > b.right) el.scrollLeft += a.right - b.right + 16
    }
    show()
    let was = el.clientWidth
    const seen = new ResizeObserver(() => {
      if (!was && el.clientWidth) show()
      was = el.clientWidth
    })
    seen.observe(el)
    return () => seen.disconnect()
  }, [current])

  const items = [
    ...PRESETS.map((p) => ({ id: p.id, name: p[lang], spec: p.spec })),
    ...templates.map((x) => ({ id: 'tpl:' + x.id, name: x.spec.name, spec: x.spec })),
  ]

  return (
    <div className="strip-row" ref={row} role="listbox" aria-label="style">
      {items.map((x) => (
        <button key={x.id} className="style-card" role="option" aria-selected={current === x.id} onClick={() => pickStyle(x.id, x.spec)}>
          <Thumb id={x.id} spec={current === x.id ? doc.settings.style : x.spec} content={(x.spec.detail.layout === 'collage' ? content.photos : content.words) || snippet(sampleFor(lang))} go={go} />
          <span>{x.name}</span>
          {hint === x.id && x.id !== current && <em className="fits">{t('fits')}</em>}
        </button>
      ))}
    </div>
  )
}

function Swatch({ p, on, onClick, label, solid }: { p: Palette; on: boolean; onClick: () => void; label: string; solid?: boolean }) {
  // the cover style is seen as its colour block, so show that colour, not the paper
  const [face, dot] = solid ? [p.colors.accent, p.colors.bg] : [p.colors.bg, p.colors.accent]
  return (
    <button className="pal" aria-pressed={on} aria-label={label} title={label} onClick={onClick}>
      <i style={{ background: face }}>
        <b style={{ background: dot }} />
        <u style={{ background: p.colors.text }} />
      </i>
      <span className="pal-name">{label}</span>
    </button>
  )
}

type ToolTab = 'style' | 'color' | 'text' | 'output'
const TABS: ToolTab[] = ['style', 'color', 'text', 'output']
const RATIOS: Ratio[] = ['3:4', '4:5', '1:1', '9:16']
const TAB_ICON = { style: Icon.tStyle, color: Icon.tColor, text: Icon.tText, output: Icon.tFrame }

/**
 * Everything people adjust in the preview: style, colours, text, output.
 *
 * One component, three arrangements, chosen by CSS:
 * - desktop and tablet: the styles in a row and everything else on one line
 *   under them, so that the picture gets the height;
 * - phones upright: a tab bar under the thumb and one group above it at a
 *   time, so the picture keeps the screen (tap the open tab to fold it away);
 * - phones on their side: every group stacked in a column beside the picture.
 */
export function StageTools({ onMore, moreOn, ready }: { onMore: () => void; moreOn: boolean; ready: boolean }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const doc = useDocs((s) => s.doc)!
  const setSettings = useDocs((s) => s.setSettings)
  // phones start with the picture: tools stay folded until a tab is tapped
  const [tab, setTab] = useState<ToolTab | null>(null)
  const phone = useMedia('(max-width: 600px)')
  const thumbs = useMedia(PHONE)
  // desktop: size and spacing share one small panel
  const [textOn, setTextOn] = useState(false)
  const textRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!textOn) return
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !textRef.current?.contains(e.target as Node)) setTextOn(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', away)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', away)
    }
  }, [textOn])

  // and fold again once the picture is being read
  useEffect(() => {
    if (!phone || !tab) return
    const el = document.querySelector<HTMLElement>('.stage .scroller')
    if (!el) return
    const from = el.scrollTop
    const f = () => Math.abs(el.scrollTop - from) > 48 && setTab(null)
    el.addEventListener('scroll', f, { passive: true })
    return () => el.removeEventListener('scroll', f)
  }, [phone, tab])
  const s = doc.settings
  const spec = s.style
  const base = originalOf(s.styleId)
  const preset = presetById(s.styleId)
  const steps = base ? stepsOf(spec, base) : { size: undefined, space: undefined }
  const set = (style: StyleSpec) => setSettings({ style })

  return (
    <div className="stage-tools" data-open={tab ?? 'none'}>
      <div className="tool-panes">
        <section className="tp tp-style" aria-label={t('tabStyle')}>
          <h3 className="tp-label">{t('tabStyle')}</h3>
          <StyleStrip go={ready} />
        </section>

        <section className="tp tp-color" aria-label={t('qPalette')}>
          {preset ? (
            <div className="q-cell">
              <span className="q-label">{t('qPalette')}</span>
              <div className="q-group">
                {preset.palettes.map((p) => (
                  <Swatch
                    key={p.en}
                    p={p}
                    label={p[lang]}
                    solid={preset.spec.detail.layout === 'cover'}
                    on={sameSpec({ ...spec, colors: p.colors }, spec)}
                    onClick={() => set({ ...spec, colors: p.colors })}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="q-cell">
              <span className="q-label">{t('qPalette')}</span>
              <button className="btn sm" onClick={onMore}>
                {t('more')}
              </button>
            </div>
          )}
        </section>

        <section className="tp tp-text" aria-label={t('tabText')} ref={textRef}>
          {!thumbs && base && (
            <button className="btn sm" aria-expanded={textOn} onClick={() => setTextOn(!textOn)}>
              <Icon.tText /> {t('tabText')}
            </button>
          )}
          <div className="tp-pop" data-on={textOn ? '1' : '0'}>
          {base && (
            <div className="q-cell">
              <span className="q-label">{t('qSize')}</span>
              <div className="seg">
                {SIZE_STEPS.map((x) => (
                  <button key={x.id} aria-pressed={steps.size?.id === x.id} aria-label={x[lang]} onClick={() => set({ ...spec, size: sized(spec, base, x.k) })}>
                    <span className={'aa aa-' + x.id}>{lang === 'zh' ? '字' : 'A'}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {base && (
            <div className="q-cell">
              <span className="q-label">{t('qSpace')}</span>
              <div className="seg">
                {SPACE_STEPS.map((x) => (
                  <button key={x.id} aria-pressed={steps.space?.id === x.id} onClick={() => set({ ...spec, size: spaced(spec, base, x) })}>
                    {x[lang]}
                  </button>
                ))}
              </div>
            </div>
          )}
          </div>
        </section>

        <section className="tp tp-output" aria-label={t('tabOutput')}>
          <div className="q-cell">
            <span className="q-label">{t('outShape')}</span>
            <div className="seg">
              <button aria-pressed={s.mode === 'long'} onClick={() => setSettings({ mode: 'long' })}>
                {t('long')}
              </button>
              <button aria-pressed={s.mode === 'cards'} onClick={() => setSettings({ mode: 'cards' })}>
                {t('cards')}
              </button>
            </div>
          </div>
          {s.mode === 'cards' && (
            <div className="q-cell q-ratio">
              <span className="q-label">{t('ratio')}</span>
              {thumbs ? (
                <div className="seg">
                  {RATIOS.map((r) => (
                    <button key={r} aria-pressed={s.ratio === r} onClick={() => setSettings({ ratio: r })}>
                      {r}
                    </button>
                  ))}
                </div>
              ) : (
                <select className="btn sm pick" aria-label={t('ratio')} value={s.ratio} onChange={(e) => setSettings({ ratio: e.target.value as Ratio })}>
                  {RATIOS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              )}
            </div>
          )}
        </section>

        <button className="btn sm more more-desk" aria-pressed={moreOn} onClick={onMore} title={t('more')}>
          <Icon.sliders /> <span>{t('moreShort')}</span>
        </button>
      </div>

      <nav className="tool-tabs" aria-label={t('preview')}>
        {TABS.map((k) => {
          const I = TAB_ICON[k]
          return (
            <button key={k} aria-pressed={tab === k} onClick={() => setTab(tab === k ? null : k)}>
              <I />
              <span>{t(('tab' + k[0].toUpperCase() + k.slice(1)) as 'tabStyle')}</span>
            </button>
          )
        })}
        <button className="tt-more" aria-pressed={moreOn} onClick={onMore}>
          <Icon.sliders />
          <span>{t('moreShort')}</span>
        </button>
      </nav>
    </div>
  )
}
