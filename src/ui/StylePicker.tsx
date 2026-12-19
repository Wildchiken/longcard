import { useEffect, useState } from 'react'
import { compose, type Composition } from '../engine/render'
import { useLang, useT } from '../i18n'
import { FAMILIES, THEMES } from '../themes'
import { getImageBlob } from '../store/db'
import { useDocs } from '../store/docs'
import { SAMPLE_EN, SAMPLE_ZH } from '../store/sample'
import { hashString } from './hooks'
import { Panel } from './Panel'
import { PageCanvas } from './Preview'

/** The start of the document, so every thumbnail shows your own words. */
function snippet(text: string) {
  const lines = text.split('\n')
  let out = ''
  for (const l of lines) {
    if (out.length > 420) break
    out += l + '\n'
  }
  return out
}

function Thumb({ themeId, content, docId }: { themeId: string; content: string; docId: string }) {
  const doc = useDocs((s) => s.doc)
  const [comp, setComp] = useState<Composition | null>(null)
  useEffect(() => {
    if (!doc) return
    let live = true
    void compose(
      content,
      { ...doc.settings, themeId, mode: 'cards', ratio: '3:4', cover: true, fontScale: 1, watermark: '' },
      { date: doc.updatedAt, seed: hashString(docId), resolveBlob: getImageBlob },
    ).then((c) => live && setComp(c))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeId, content, docId])
  return comp ? <PageCanvas comp={comp} page={comp.pages[0]} width={220} /> : null
}

export function StylePicker({ onClose }: { onClose: () => void }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const doc = useDocs((s) => s.doc)!
  const setSettings = useDocs((s) => s.setSettings)
  const [content] = useState(() => snippet(doc.content.trim() ? doc.content : lang === 'zh' ? SAMPLE_ZH : SAMPLE_EN))
  return (
    <Panel title={t('style')} onClose={onClose} wide>
      {FAMILIES.map((f) => (
        <section className="family" key={f.id}>
          <h3>{lang === 'zh' ? f.zh : f.en}</h3>
          <div className="themes">
            {THEMES.filter((th) => th.family === f.id).map((th) => (
              <button
                key={th.id}
                className="theme-card"
                aria-pressed={doc.settings.themeId === th.id}
                onClick={() => setSettings({ themeId: th.id })}
              >
                <div className="thumb" style={{ background: th.swatch[0] }}>
                  <Thumb themeId={th.id} content={content} docId={doc.id} />
                </div>
                <div className="name">
                  {th.name[lang]}
                  <span>{lang === 'zh' ? th.name.en : ''}</span>
                </div>
                <p>{th.blurb[lang]}</p>
              </button>
            ))}
          </div>
        </section>
      ))}
    </Panel>
  )
}
