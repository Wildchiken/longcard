import { useEffect, useState } from 'react'
import { compose, type Composition } from '../engine/render'
import { DEFAULT_SETTINGS } from '../engine/types'
import { useLang, useT } from '../i18n'
import { getImageBlob } from '../store/db'
import { useDocs } from '../store/docs'
import { originalOf, useStyles } from '../store/styles'
import { PRESETS, SIZE_STEPS, SPACE_STEPS, presetById, sized, spaced, type Palette } from '../style/presets'
import { sameSpec, type StyleSpec } from '../style/spec'
import { Icon } from './icons'
import { PageCanvas } from './Preview'

/** The opening of the user's own text, so every style shows their words. */
function snippet(content: string) {
  let out = ''
  for (const l of content.split('\n')) {
    if (out.length > 200) break
    if (/^!\[/.test(l.trim())) continue
    out += l + '\n'
  }
  return out
}

function Thumb({ id, spec, content }: { id: string; spec: StyleSpec; content: string }) {
  const [comp, setComp] = useState<Composition | null>(null)
  useEffect(() => {
    let live = true
    const t = setTimeout(() => {
      void compose(
        content,
        { ...DEFAULT_SETTINGS, styleId: id, style: spec, mode: 'long', showSignature: false, watermark: '' },
        { date: Date.now(), seed: 1, resolveBlob: getImageBlob },
      ).then((c) => live && setComp(c))
    }, 300)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [id, spec, content])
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

/** Every style as a thumbnail of the user's own text: one tap to switch. */
export function StyleStrip() {
  const lang = useLang((s) => s.lang)
  const doc = useDocs((s) => s.doc)!
  const setSettings = useDocs((s) => s.setSettings)
  const templates = useStyles((s) => s.templates)
  const [content, setContent] = useState(() => snippet(doc.content) || '# Longcard\n\n')
  const current = doc.settings.styleId

  // follow the text, slowly: thumbnails only need its opening
  useEffect(() => {
    const t = setTimeout(() => setContent(snippet(doc.content) || '# Longcard\n\n'), 800)
    return () => clearTimeout(t)
  }, [doc.content])

  const pick = (styleId: string, style: StyleSpec) => {
    if (styleId === current) return
    // keep the size and spacing the user chose
    const base = originalOf(current)
    const { size, space } = base ? stepsOf(doc.settings.style, base) : { size: undefined, space: undefined }
    let next = style
    if (size) next = { ...next, size: sized(next, style, size.k) }
    if (space) next = { ...next, size: spaced(next, style, space) }
    setSettings({ styleId, style: next })
  }

  const items = [
    ...PRESETS.map((p) => ({ id: p.id, name: p[lang], spec: p.spec })),
    ...templates.map((x) => ({ id: 'tpl:' + x.id, name: x.spec.name, spec: x.spec })),
  ]

  return (
    <div className="strip-row" role="listbox" aria-label="style">
      {items.map((x) => (
        <button key={x.id} className="style-card" role="option" aria-selected={current === x.id} onClick={() => pick(x.id, x.spec)}>
          <Thumb id={x.id} spec={current === x.id ? doc.settings.style : x.spec} content={content} />
          <span>{x.name}</span>
        </button>
      ))}
    </div>
  )
}

function Swatch({ p, on, onClick, label }: { p: Palette; on: boolean; onClick: () => void; label: string }) {
  return (
    <button className="pal" aria-pressed={on} aria-label={label} title={label} onClick={onClick}>
      <i style={{ background: p.colors.bg }}>
        <b style={{ background: p.colors.accent }} />
        <u style={{ background: p.colors.text }} />
      </i>
    </button>
  )
}

/** The few adjustments people actually make: colours, size, spacing, output. */
export function QuickBar({ onMore, moreOn }: { onMore: () => void; moreOn: boolean }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const doc = useDocs((s) => s.doc)!
  const setSettings = useDocs((s) => s.setSettings)
  const s = doc.settings
  const spec = s.style
  const base = originalOf(s.styleId)
  const preset = presetById(s.styleId)
  const steps = base ? stepsOf(spec, base) : { size: undefined, space: undefined }
  const set = (style: StyleSpec) => setSettings({ style })

  return (
    <div className="quick">
      {preset && (
        <div className="q-group" aria-label={t('qPalette')}>
          {preset.palettes.map((p) => (
            <Swatch
              key={p.en}
              p={p}
              label={p[lang]}
              on={sameSpec({ ...spec, colors: p.colors }, spec)}
              onClick={() => set({ ...spec, colors: p.colors })}
            />
          ))}
        </div>
      )}
      {base && (
        <div className="seg" aria-label={t('qSize')}>
          {SIZE_STEPS.map((x) => (
            <button key={x.id} aria-pressed={steps.size?.id === x.id} title={t('qSize')} onClick={() => set({ ...spec, size: sized(spec, base, x.k) })}>
              <span className={'aa aa-' + x.id}>{lang === 'zh' ? '字' : 'A'}</span>
            </button>
          ))}
        </div>
      )}
      {base && (
        <div className="seg" aria-label={t('qSpace')}>
          {SPACE_STEPS.map((x) => (
            <button key={x.id} aria-pressed={steps.space?.id === x.id} onClick={() => set({ ...spec, size: spaced(spec, base, x) })}>
              {x[lang]}
            </button>
          ))}
        </div>
      )}
      <div className="seg q-mode">
        <button aria-pressed={s.mode === 'long'} onClick={() => setSettings({ mode: 'long' })}>
          {t('long')}
        </button>
        <button aria-pressed={s.mode === 'cards'} onClick={() => setSettings({ mode: 'cards' })}>
          {t('cards')}
        </button>
      </div>
      {s.mode === 'cards' && (
        <div className="seg q-mode" aria-label={t('ratio')}>
          {(['3:4', '4:5', '1:1', '9:16'] as const).map((r) => (
            <button key={r} aria-pressed={s.ratio === r} onClick={() => setSettings({ ratio: r })}>
              {r}
            </button>
          ))}
        </div>
      )}
      <button className="btn sm more" aria-pressed={moreOn} onClick={onMore} aria-label={t('more')} title={t('more')}>
        <Icon.sliders /> <span className="hide-narrow">{t('more')}</span>
      </button>
    </div>
  )
}
