import { useEffect, useRef, useState } from 'react'
import { compose, type Composition } from '../engine/render'
import { DEFAULT_SETTINGS } from '../engine/types'
import { useLang, useT } from '../i18n'
import { getImageBlob } from '../store/db'
import { useDocs } from '../store/docs'
import { useStyles } from '../store/styles'
import { PRESET_GROUPS, PRESETS } from '../style/presets'
import type { StyleSpec } from '../style/spec'
import { PageCanvas } from './Preview'

const THUMB_W = 118
const THUMB_H = 150

/** The opening of the user's own text, so every style shows their words. */
function snippet(content: string) {
  const lines = content.split('\n')
  let out = ''
  for (const l of lines) {
    if (out.length > 260) break
    if (/^!\[/.test(l.trim())) continue
    out += l + '\n'
  }
  return out
}

function Thumb({ id, spec, content }: { id: string; spec: StyleSpec; content: string }) {
  const [comp, setComp] = useState<Composition | null>(null)
  useEffect(() => {
    let live = true
    void compose(content, { ...DEFAULT_SETTINGS, styleId: id, style: spec, mode: 'long', showSignature: false, watermark: '' }, { date: Date.now(), seed: 1, resolveBlob: getImageBlob }).then(
      (c) => live && setComp(c),
    )
    return () => {
      live = false
    }
  }, [id, spec, content])
  if (!comp) return <div className="thumb" style={{ background: spec.colors.bg }} />
  const page = comp.pages[0]
  const y1 = Math.min(page.height, (page.width * THUMB_H) / THUMB_W)
  return (
    <div className="thumb" style={{ background: spec.colors.bg }}>
      <PageCanvas comp={comp} page={page} y0={0} y1={y1} width={THUMB_W} eager />
    </div>
  )
}

export function StyleGallery({ onClose }: { onClose: () => void }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const doc = useDocs((s) => s.doc)!
  const setSettings = useDocs((s) => s.setSettings)
  const templates = useStyles((s) => s.templates)
  const ref = useRef<HTMLDivElement>(null)
  const [content] = useState(() => snippet(doc.content) || '# Longcard\n\n')
  const current = doc.settings.styleId

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const c = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as Element).closest?.('.style-chip')) onClose()
    }
    window.addEventListener('keydown', k)
    window.addEventListener('pointerdown', c)
    return () => {
      window.removeEventListener('keydown', k)
      window.removeEventListener('pointerdown', c)
    }
  }, [onClose])

  const pick = (styleId: string, style: StyleSpec) => setSettings({ styleId, style })

  return (
    <div className="gallery" ref={ref} role="dialog" aria-label={t('style')}>
      {templates.length > 0 && (
        <section>
          <h3>{t('mine')}</h3>
          <div className="gallery-grid">
            {templates.map((x) => (
              <button key={x.id} className="style-card" aria-pressed={current === 'tpl:' + x.id} onClick={() => pick('tpl:' + x.id, x.spec)}>
                <Thumb id={'tpl:' + x.id} spec={x.spec} content={content} />
                <span>{x.spec.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {PRESET_GROUPS.map((g) => (
        <section key={g.id}>
          <h3>{g[lang]}</h3>
          <div className="gallery-grid">
            {PRESETS.filter((p) => p.group === g.id).map((p) => (
              <button key={p.id} className="style-card" aria-pressed={current === p.id} onClick={() => pick(p.id, p.spec)}>
                <Thumb id={p.id} spec={p.spec} content={content} />
                <span>{p[lang]}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
