import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import type { Ratio } from '../engine/types'
import { useLang, useT } from '../i18n'
import { getTheme } from '../themes'
import { useDocs } from '../store/docs'
import { Editor } from './Editor'
import { ExportPanel } from './ExportPanel'
import { useApplyScheme, useComposition, useElementWidth, useMedia, useToast } from './hooks'
import { Icon } from './icons'
import { Library, Swatch } from './Library'
import { Preview } from './Preview'
import { RATIOS, SettingsPanel } from './SettingsPanel'
import { StylePicker } from './StylePicker'

type PanelId = 'style' | 'settings' | 'library' | 'export' | null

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

function Workspace() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const doc = useDocs((s) => s.doc)!
  const dirty = useDocs((s) => s.dirty)
  const setSettings = useDocs((s) => s.setSettings)
  const narrow = useMedia('(max-width: 860px)')
  const [tab, setTab] = useState<'write' | 'preview'>('write')
  const [panel, setPanel] = useState<PanelId>(null)
  const { comp, busy } = useComposition(doc.content, doc.settings, doc.id, doc.createdAt)
  const [stageRef, stageW] = useElementWidth<HTMLDivElement>()
  const theme = getTheme(doc.settings.themeId)
  const s = doc.settings
  const close = () => setPanel(null)

  // ⌘E opens export from anywhere
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'e') {
        e.preventDefault()
        setPanel('export')
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  const pageInfo = comp
    ? s.mode === 'long'
      ? `1080 × ${comp.pages[0].height}`
      : t('pages', { n: comp.pages.length })
    : ''

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="seal" />
          Longcard
        </div>
        <div className="doc-title">
          <span className={'save-dot' + (dirty ? ' dirty' : '')} title={dirty ? '…' : t('saved')} />
          <b>{doc.title || t('untitled')}</b>
        </div>
        <div className="seg mobile-tabs">
          <button aria-pressed={tab === 'write'} onClick={() => setTab('write')}>
            {t('write')}
          </button>
          <button aria-pressed={tab === 'preview'} onClick={() => setTab('preview')}>
            {t('preview')}
          </button>
        </div>
        <button className="btn ghost icon" onClick={() => setPanel('library')} aria-label={t('library')} title={t('library')}>
          <Icon.library />
        </button>
        <button className="btn primary" onClick={() => setPanel('export')} disabled={!comp}>
          <Icon.export />
          <span className="hide-narrow">{t('export')}</span>
        </button>
      </header>

      <main className="work" data-tab={tab}>
        <section className="pane editor-pane" aria-label={t('write')}>
          <Editor />
        </section>

        <section className="pane stage" aria-label={t('preview')}>
          <div className="stage-bar">
            <div className="seg">
              <button aria-pressed={s.mode === 'long'} onClick={() => setSettings({ mode: 'long' })}>
                {t('long')}
              </button>
              <button aria-pressed={s.mode === 'cards'} onClick={() => setSettings({ mode: 'cards' })}>
                {t('cards')}
              </button>
            </div>
            {s.mode === 'cards' && (
              <div className="seg">
                {RATIOS.map((r) => (
                  <button key={r} aria-pressed={s.ratio === r} onClick={() => setSettings({ ratio: r as Ratio })}>
                    {r}
                  </button>
                ))}
              </div>
            )}
            <button className="style-chip" onClick={() => setPanel('style')}>
              <Swatch themeId={theme.id} />
              {theme.name[lang]}
            </button>
            <button className="btn icon" onClick={() => setPanel('settings')} aria-label={t('settings')} title={t('settings')}>
              <Icon.settings />
            </button>
            <span className="spacer" />
            {!narrow && <span className="meta">{pageInfo}</span>}
          </div>
          <div className={'busy' + (busy ? ' on' : '')}>{t('rendering')}</div>
          <div className="scroller" ref={stageRef}>
            {comp && stageW > 0 && <Preview comp={comp} width={stageW - (narrow ? 28 : 64)} />}
          </div>
        </section>
      </main>

      {panel === 'style' && <StylePicker onClose={close} />}
      {panel === 'settings' && <SettingsPanel onClose={close} />}
      {panel === 'library' && <Library onClose={close} />}
      {panel === 'export' && comp && <ExportPanel comp={comp} onClose={close} />}
    </div>
  )
}

export function App() {
  const ready = useDocs((s) => s.ready)
  const doc = useDocs((s) => s.doc)
  const init = useDocs((s) => s.init)
  const lang = useLang((s) => s.lang)
  useApplyScheme()
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  }, [lang])
  useEffect(() => {
    void init(lang)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {ready && doc ? <Workspace /> : null}
      <ToastView />
      <Pwa />
    </>
  )
}
