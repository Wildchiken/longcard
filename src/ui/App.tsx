import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import type { Ratio } from '../engine/types'
import { useLang, useT } from '../i18n'
import { useDocs } from '../store/docs'
import { useStyles } from '../store/styles'
import { presetById } from '../style/presets'
import { AdjustPanel } from './AdjustPanel'
import { DocMenu } from './DocMenu'
import { Editor } from './Editor'
import { ExportPanel } from './ExportPanel'
import { useApplyScheme, useComposition, useElementWidth, useMedia, useToast } from './hooks'
import { Icon } from './icons'
import { Preview } from './Preview'
import { StyleGallery } from './StyleGallery'

const RATIOS: Ratio[] = ['3:4', '4:5', '1:1', '9:16']

function Pwa() {
  const t = useT()
  const show = useToast((s) => s.show)
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady],
    updateServiceWorker,
  } = useRegisterSW()
  useEffect(() => {
    if (offlineReady) show(t('offlineReady'))
  }, [offlineReady]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (needRefresh) show(t('updateReady'), { label: t('reload'), run: () => void updateServiceWorker(true) })
  }, [needRefresh]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

function ToastView() {
  const { toast, hide } = useToast()
  if (!toast) return null
  return (
    <div className="toast" role="status" key={toast.id}>
      {toast.text}
      {toast.action && (
        <button
          onClick={() => {
            toast.action!.run()
            hide()
          }}
        >
          {toast.action.label}
        </button>
      )}
    </div>
  )
}

function history(cmd: 'undo' | 'redo') {
  const ta = document.querySelector<HTMLTextAreaElement>('.editor textarea')
  if (!ta) return
  ta.focus()
  document.execCommand(cmd)
}

function Workspace() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const doc = useDocs((s) => s.doc)!
  const setSettings = useDocs((s) => s.setSettings)
  const templates = useStyles((s) => s.templates)
  const narrow = useMedia('(max-width: 860px)')
  const [tab, setTab] = useState<'write' | 'preview'>('write')
  const [adjust, setAdjust] = useState(() => !narrow && localStorage.getItem('lc.adjust') === '1')
  const [gallery, setGallery] = useState(false)
  const [exporting, setExporting] = useState(false)
  const { comp, busy } = useComposition(doc.content, doc.settings, doc.id, doc.createdAt)
  const [stageRef, stageW] = useElementWidth<HTMLDivElement>()
  const s = doc.settings
  const styleName = s.styleId.startsWith('tpl:')
    ? templates.find((x) => 'tpl:' + x.id === s.styleId)?.spec.name
    : presetById(s.styleId)?.[lang]

  const toggleAdjust = () => {
    const v = !adjust
    setAdjust(v)
    if (!narrow) localStorage.setItem('lc.adjust', v ? '1' : '0')
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'e') {
        e.preventDefault()
        setExporting(true)
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  const meta = comp ? (s.mode === 'long' ? `1080 × ${comp.pages[0].height}` : t('pages', { n: comp.pages.length })) : ''

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="seal" />
          <span className="hide-narrow">Longcard</span>
        </div>
        <DocMenu />
        <span className="spacer" />
        <div className="seg mobile-tabs">
          <button aria-pressed={tab === 'write'} onClick={() => setTab('write')}>
            {t('write')}
          </button>
          <button aria-pressed={tab === 'preview'} onClick={() => setTab('preview')}>
            {t('preview')}
          </button>
        </div>
        <button className="btn ghost icon hide-narrow" onClick={() => history('undo')} aria-label={t('undo')} title={t('undo')}>
          <Icon.undo />
        </button>
        <button className="btn ghost icon hide-narrow" onClick={() => history('redo')} aria-label={t('redo')} title={t('redo')}>
          <Icon.redo />
        </button>
        <button className="btn" aria-pressed={adjust} onClick={toggleAdjust}>
          <Icon.sliders />
          <span className="hide-narrow">{t('adjust')}</span>
        </button>
        <button className="btn primary" onClick={() => setExporting(true)} disabled={!comp}>
          <Icon.export />
          <span className="hide-narrow">{t('export')}</span>
        </button>
      </header>

      <main className="work" data-tab={tab} data-adjust={adjust && !narrow ? '1' : '0'}>
        <section className="pane editor-pane" aria-label={t('write')}>
          <Editor />
        </section>

        <section className="pane stage" aria-label={t('preview')}>
          <div className="stage-bar">
            <div className="style-wrap">
              <button className="style-chip" aria-expanded={gallery} onClick={() => setGallery(!gallery)}>
                <i className="dot" style={{ background: s.style.colors.bg, borderColor: s.style.colors.accent }} />
                <b>{styleName || s.style.name}</b>
                <Icon.chevron />
              </button>
              {gallery && <StyleGallery onClose={() => setGallery(false)} />}
            </div>
            <div className="seg">
              <button aria-pressed={s.mode === 'long'} onClick={() => setSettings({ mode: 'long' })}>
                {t('long')}
              </button>
              <button aria-pressed={s.mode === 'cards'} onClick={() => setSettings({ mode: 'cards' })}>
                {t('cards')}
              </button>
            </div>
            {s.mode === 'cards' && (
              <div className="seg" aria-label={t('ratio')}>
                {RATIOS.map((r) => (
                  <button key={r} aria-pressed={s.ratio === r} onClick={() => setSettings({ ratio: r })}>
                    {r}
                  </button>
                ))}
              </div>
            )}
            <span className="spacer" />
            {!narrow && <span className="meta">{meta}</span>}
          </div>
          <div className={'busy' + (busy ? ' on' : '')}>{t('rendering')}</div>
          <div className="scroller" ref={stageRef}>
            {comp && stageW > 0 && <Preview comp={comp} width={stageW} />}
          </div>
        </section>

        {adjust && (
          <>
            {narrow && <div className="scrim" onClick={toggleAdjust} />}
            <AdjustPanel onClose={toggleAdjust} />
          </>
        )}
      </main>

      {exporting && comp && <ExportPanel comp={comp} onClose={() => setExporting(false)} />}
    </div>
  )
}

export function App() {
  const ready = useDocs((s) => s.ready)
  const doc = useDocs((s) => s.doc)
  const init = useDocs((s) => s.init)
  const loadFonts = useStyles((s) => s.loadFonts)
  const fontsReady = useStyles((s) => s.fontsReady)
  const lang = useLang((s) => s.lang)
  useApplyScheme()
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  }, [lang])
  useEffect(() => {
    // uploaded fonts must be registered before the first layout uses them
    void loadFonts().then(() => init(lang))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {ready && fontsReady && doc ? <Workspace /> : null}
      <ToastView />
      <Pwa />
    </>
  )
}
