import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useLang, useT } from '../i18n'
import { useDocs } from '../store/docs'
import { useStyles } from '../store/styles'
import { loadLetters, quiet } from '../engine/fonts'
import { AdjustPanel } from './AdjustPanel'
import { DocMenu } from './DocMenu'
import { charCount, Editor } from './Editor'
import { ExportPanel } from './ExportPanel'
import { useApplyScheme, useComposition, useElementWidth, useMedia, useToast, useVisibleHeight } from './hooks'
import { Icon } from './icons'
import { PagePlaceholder, Preview } from './Preview'
import { StageTools } from './StyleStrip'

// has anyone typed or tapped since the page opened?
let touched = false
for (const e of ['pointerdown', 'keydown', 'paste', 'drop']) addEventListener(e, () => (touched = true), { once: true, capture: true })

function Pwa() {
  const t = useT()
  const show = useToast((s) => s.show)
  const {
    offlineReady: [offlineReady],
  } = useRegisterSW({
    // The new version is in place: any reload shows it. Do that at once if
    // nothing has been touched yet, otherwise leave the moment to the person.
    onNeedReload() {
      const reload = async () => {
        await useDocs.getState().flush()
        if (!useDocs.getState().dirty) location.reload()
      }
      if (touched) show(t('updateReady'), { label: t('reload'), run: () => void reload() })
      else void reload()
    },
    onRegisteredSW(_url, r) {
      // a tab left open for days asks again when it is looked at
      let last = Date.now()
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || Date.now() - last < 3600e3) return
        last = Date.now()
        void r?.update().catch(() => {})
      })
      // the old files go when a new version arrives: have these in memory
      void Promise.all([import('../engine/export'), import('../store/backup')]).catch(() => {})
    },
  })
  useEffect(() => {
    if (offlineReady) show(t('offlineReady'))
  }, [offlineReady]) // eslint-disable-line react-hooks/exhaustive-deps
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
  const ta = document.querySelector<HTMLElement>('.rich')
  if (!ta) return
  ta.focus()
  document.execCommand(cmd)
}

function Workspace() {
  const t = useT()
  const doc = useDocs((s) => s.doc)!
  const narrow = useMedia('(max-width: 860px)')
  const [tab, setTab] = useState<'write' | 'preview'>('write')
  // on most desktops the settings slide over the text, so that the picture
  // stays where it is; only very wide windows have room for a third column
  const roomy = useMedia('(min-width: 1440px)')
  const drawer = !narrow && !roomy
  const [adjust, setAdjust] = useState(() => roomy && localStorage.getItem('lc.adjust') === '1')
  const [exporting, setExporting] = useState(false)
  const { comp, busy } = useComposition(doc.content, doc.settings, doc.id, doc.createdAt)
  const [stageRef, stageW] = useElementWidth<HTMLDivElement>()
  const s = doc.settings
  const empty = !doc.content.trim()
  const saveFailed = useDocs((x) => x.saveFailed)
  const toast = useToast((x) => x.show)
  useEffect(() => {
    if (saveFailed) toast(t('saveFailed'))
  }, [saveFailed]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleAdjust = () => {
    const v = !adjust
    setAdjust(v)
    if (roomy) localStorage.setItem('lc.adjust', v ? '1' : '0')
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'e') {
        e.preventDefault()
        if (!empty) setExporting(true)
      } else if (e.key === 'Escape' && drawer) {
        setAdjust(false)
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [empty, drawer])

  const meta = comp && !empty ? (s.mode === 'long' ? `1080 × ${comp.pages[0].height}` : t('pages', { n: comp.pages.length })) : ''
  const where = comp && !empty ? (s.mode === 'long' ? `${t('long')} · ${meta}` : `${t('cards')} · ${s.ratio} · ${meta}`) : ''
  const saveLabel = comp && !empty && s.mode === 'cards' ? t('saveCards', { n: comp.pages.length }) : t('saveLong')

  return (
    <div className="app">
      {narrow ? (
        // one pane at a time: write, then preview, then save at the bottom
        <header className="top flow" data-tab={tab}>
          {tab === 'write' ? (
            <>
              <div className="nav-l">
                <DocMenu compact />
              </div>
              <div className="nav-c">
                <span className="nav-sub">{t('chars', { n: charCount(doc.content) })}</span>
              </div>
              <div className="nav-r">
                <button className="btn nav-btn" onClick={() => setTab('preview')}>
                  {t('goPreview')}
                  <Icon.forward />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="nav-l">
                <button className="btn nav-btn back" onClick={() => setTab('write')}>
                  <Icon.back />
                  {t('backWrite')}
                </button>
              </div>
              <div className="nav-c">
                <b>{t('preview')}</b>
                <span className="nav-sub">{where}</span>
              </div>
              <div className="nav-r" />
            </>
          )}
        </header>
      ) : (
        <header className="top">
          <Brand />
          <DocMenu />
          <span className="spacer" />
          <button className="btn ghost icon" onClick={() => history('undo')} aria-label={t('undo')} title={t('undo')}>
            <Icon.undo />
          </button>
          <button className="btn ghost icon" onClick={() => history('redo')} aria-label={t('redo')} title={t('redo')}>
            <Icon.redo />
          </button>
        </header>
      )}

      <main className="work" data-tab={tab} data-adjust={adjust && !narrow ? '1' : '0'}>
        <section className="pane editor-pane" aria-label={t('write')}>
          <Editor />
        </section>

        <section className="pane stage" aria-label={t('preview')}>
          <StageTools onMore={toggleAdjust} moreOn={adjust} ready={!!comp} />
          <div className="scroller" ref={stageRef}>
            {empty ? (
              <div className="stage-empty">
                <Icon.tText />
                <p>{t('emptyStage')}</p>
              </div>
            ) : comp ? (
              stageW > 0 && <Preview comp={comp} width={stageW} />
            ) : (
              stageW > 0 && <PagePlaceholder settings={s} width={stageW} />
            )}
            {comp && !empty && !narrow && <p className="meta out-size">{meta}</p>}
          </div>
          <div className="stage-save">
            <div className={'busy' + (busy && comp && !empty ? ' on' : '')}>{t('rendering')}</div>
            <button className="btn primary save" onClick={() => setExporting(true)} disabled={!comp || empty} aria-keyshortcuts="Meta+E">
              <Icon.save />
              {saveLabel}
            </button>
          </div>
        </section>

        {adjust && (
          <>
            {!roomy && <div className={narrow ? 'scrim' : 'drawer-scrim'} onClick={toggleAdjust} />}
            <AdjustPanel onClose={toggleAdjust} />
          </>
        )}
      </main>

      {exporting && comp && <ExportPanel comp={comp} title={saveLabel} onClose={() => setExporting(false)} />}
    </div>
  )
}

/** The wordmark waits its turn: the picture gets its fonts first. */
function Brand() {
  useEffect(() => void loadLetters(new Map([['900 21px "Fraunces"', new Set('Longcard')]]), 2), [])
  return (
    <div className="brand">
      <span className="seal" />
      <span>Longcard</span>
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
  // On a first visit there is no service worker yet, and installing it means
  // downloading the app once more: let the first picture come before it.
  const [calm, setCalm] = useState(() => !!navigator.serviceWorker?.controller)
  useEffect(() => void quiet.then(() => setCalm(true)), [])
  useApplyScheme()
  useVisibleHeight()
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
      {calm && <Pwa />}
    </>
  )
}
