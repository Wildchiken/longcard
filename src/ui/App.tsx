import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { topSpot } from '../editor/place'
import { loadLetters, quiet } from '../engine/fonts'
import type { Composition } from '../engine/render'
import { useLang, useT } from '../i18n'
import { readEditor, useDocs } from '../store/docs'
import { step, useHistory } from '../store/history'
import { useStyles } from '../store/styles'
import { charCount } from './count'
import { AppSettings, DocList, newDoc } from './Docs'
import { Editor } from './Editor'
import { useApplyScheme, useComposition, useToast, useVisibleHeight } from './hooks'
import { Icon } from './icons'
import { Popover, useLinger } from './parts'
import { Save } from './Save'
import { SaveNotice } from './SaveNotice'
import { useScreen } from './screen'
import { Sheet } from './Sheet'
import { openAt } from './sight'
import { Stage } from './Stage'
import { StyleBoard } from './Styles'
import { closeSheet, look, openSheet, useStep, write } from './steps'
import { ModeSwitch, ToolCard, ToolColumn } from './Tools'
import { Tune } from './Tune'
import { setBreaking, useView } from './view'

// has anyone typed or tapped since the page opened?
let touched = false
for (const e of ['pointerdown', 'keydown', 'paste', 'drop']) addEventListener(e, () => (touched = true), { once: true, capture: true })

function Pwa() {
  const t = useT()
  const show = useToast((s) => s.show)
  useRegisterSW({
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
  return null
}

/** What lies along the lower edge of the screen, and is not to be covered. */
const BARS = '[data-step="write"] .ptools, [data-step="look"] .foot, .sheet-foot, .break-bar'

function ToastView() {
  const { toast, hide } = useToast()
  const step = useStep()
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const app = el.closest('.app')!
    const bars = Array.from(app.querySelectorAll(BARS))
    const place = () => {
      const end = app.getBoundingClientRect().bottom
      const up = bars.map((b) => b.getBoundingClientRect()).map((r) => (r.height ? end - r.top : 0))
      el.style.setProperty('--clear', `${Math.max(0, ...up)}px`)
    }
    place()
    const seen = new ResizeObserver(place)
    bars.forEach((b) => seen.observe(b))
    return () => seen.disconnect()
  }, [toast, step])
  if (!toast) return null
  return (
    <div className="toast" role="status" key={toast.id} ref={box}>
      <span>{toast.text}</span>
      {toast.action && (
        <button
          onClick={() => {
            hide()
            toast.action!.run()
          }}
        >
          {toast.action.label}
        </button>
      )}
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

function UndoRedo() {
  const t = useT()
  const can = useHistory()
  return (
    <span className="undo">
      <button className="btn ghost icon" onClick={() => step('undo')} disabled={!can.undo} aria-label={t('undo')} title={`${t('undo')} ⌘Z`}>
        <Icon.undo />
      </button>
      <button className="btn ghost icon" onClick={() => step('redo')} disabled={!can.redo} aria-label={t('redo')} title={`${t('redo')} ⇧⌘Z`}>
        <Icon.redo />
      </button>
    </span>
  )
}

const DocsButton = () => {
  const t = useT()
  return (
    <button className="btn ghost icon" aria-haspopup="dialog" aria-label={t('docs')} title={t('docs')} onClick={() => openSheet('docs')}>
      <Icon.docs />
    </button>
  )
}

/** Where only one of the two is on screen: on to the picture, at the paragraph that is being read. */
function GoLook({ empty }: { empty: boolean }) {
  const t = useT()
  const from = useRef('')
  return (
    <button
      className="btn primary go-look"
      disabled={empty}
      onClick={() => {
        // unless nothing has moved since the picture was left
        readEditor()
        const at = topSpot()
        if (from.current !== (at?.at ?? '')) openAt(at)
        from.current = at?.at ?? ''
        look()
      }}
    >
      {t('preview')}
      <Icon.forward />
    </button>
  )
}

function BackToText() {
  const t = useT()
  return (
    <button className="btn ghost back" onClick={write} aria-label={t('backWrite')}>
      <Icon.back />
      <span>{t('backWrite')}</span>
    </button>
  )
}

function DeskHead() {
  const t = useT()
  const { title, dirty } = { title: useDocs((s) => s.doc!.title), dirty: useDocs((s) => s.dirty) }
  return (
    <header className="top">
      <Brand />
      <Popover
        className="docs-pop"
        button={(p) => (
          <button className="doc-title" {...p}>
            <i className={'save-dot' + (dirty ? ' dirty' : '')} title={dirty ? t('saving') : t('saved')} />
            <b>{title || t('untitled')}</b>
            <Icon.chevron />
          </button>
        )}
      >
        {(close) => <DocList close={close} />}
      </Popover>
      <button className="btn ghost" onClick={() => void newDoc()}>
        <Icon.plus /> {t('newDoc')}
      </button>
      <UndoRedo />
      <span className="spacer" />
      <Popover
        className="app-pop"
        button={(p) => (
          <button className="btn ghost" {...p}>
            {t('app')}
            <Icon.chevron />
          </button>
        )}
      >
        {() => <AppSettings />}
      </Popover>
    </header>
  )
}

/** Sheets over a phone, and the list of texts on everything without room for a menu. */
function Sheets({ comp }: { comp: Composition | null }) {
  const t = useT()
  const screen = useScreen()
  const sheet = useStep((s) => s.sheet)
  const mine = sheet === 'docs' ? screen !== 'desk' : screen === 'phone'
  const { value, leaving } = useLinger(mine ? sheet : null, 220)
  if (value === 'docs')
    return (
      <Sheet
        name="docs"
        title={t('docs')}
        onClose={closeSheet}
        leaving={leaving}
        foot={
          <button className="btn primary" onClick={() => (closeSheet(), void newDoc())}>
            <Icon.plus /> {t('newDoc')}
          </button>
        }
      >
        <DocList close={closeSheet} />
        <AppSettings />
      </Sheet>
    )
  if (value === 'styles')
    return (
      <Sheet name="styles" title={t('allStyles')} onClose={closeSheet} leaving={leaving} side={<span className="style-key"><i className="fits" />{t('stylePicks')}</span>}>
        <StyleBoard go={!!comp} rows={false} catalog />
      </Sheet>
    )
  if (value === 'tune') return <Tune comp={comp} shell={Sheet} leaving={leaving} />
  if (value === 'save' && comp) return <Save comp={comp} shell={Sheet} leaving={leaving} />
  return null
}

const inField = (el: EventTarget | null) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement

function Workspace() {
  const t = useT()
  const doc = useDocs((s) => s.doc)!
  const opened = useDocs((s) => s.opened)
  const screen = useScreen()
  const looking = useStep((s) => s.look)
  const breaking = useView((s) => s.breaking)
  const toast = useToast((s) => s.show)
  const beside = screen === 'desk'
  const shown = beside || looking
  const empty = !doc.content.trim()
  const { comp, busy, failed } = useComposition(doc.content, doc.settings, doc.id, doc.createdAt, shown)
  const book = doc.settings.mode === 'book'
  const matches = comp?.settings === doc.settings && comp.content === doc.content
  const ready = !empty && !failed && matches ? comp : null

  // Keep the sheet and the previous preview mounted while a new layout is
  // prepared. The export actions check that they have the current revision.
  const preview = comp?.settings.mode === doc.settings.mode && !empty && !failed ? comp : null
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.isComposing || e.keyCode === 229) return
      const key = e.key.toLowerCase()
      const undo = key === 'z' && !inField(e.target)
      const redo = undo ? e.shiftKey : key === 'y' && e.ctrlKey && !inField(e.target)
      if (key === 'e' && !e.shiftKey) {
        readEditor()
        if (useDocs.getState().doc?.content.trim() && !failed) {
          if (!shown) look()
          openSheet('save')
        }
      } else if (key === 's') void useDocs.getState().flush().then((ok) => toast(t(ok ? 'saved' : 'stillNotKept')))
      else if (undo || redo) step(redo ? 'redo' : 'undo')
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    addEventListener('keydown', k, true)
    return () => removeEventListener('keydown', k, true)
  }, [failed, shown, t, toast])

  const phone = screen === 'phone'
  const cards = doc.settings.mode !== 'long'
  const reader = useStep((s) => s.sheet === 'reader') && phone && !book && looking
  useEffect(() => {
    if (!reader) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') closeSheet() }
    addEventListener('keydown', close)
    return () => removeEventListener('keydown', close)
  }, [reader])
  const goLook = <GoLook empty={empty} />
  return (
    <div className="app" data-step={beside ? 'both' : looking ? 'look' : 'write'} data-reader={reader || undefined}>
      {reader ? (
        <header className="top reader-head">
          <button className="btn ghost icon" aria-label={t('close')} onClick={closeSheet}><Icon.close /></button>
          <span>{t('tapToEdit')}</span>
        </header>
      ) : beside ? (
        <DeskHead />
      ) : looking ? (
        screen !== 'flat' && (
          <header className="top">
            <BackToText />
            {phone ? <ModeSwitch /> : <b className="top-title">{doc.title || t('untitled')}</b>}
            <span className="top-end">
              {phone && !cards && !empty && (
                <button className="btn ghost icon" aria-label={t('seeFull')} disabled={!ready} onClick={() => openSheet('reader')}><Icon.expand /></button>
              )}
              {phone && cards && !empty && (
                <button className="btn ghost" aria-pressed={breaking} disabled={!ready} onClick={() => setBreaking(!breaking)}>
                  {t('breaks')}
                </button>
              )}
            </span>
          </header>
        )
      ) : (
        screen !== 'flat' && (
          <header className="top">
            <DocsButton />
            {phone ? <span className="top-note">{t('chars', { n: charCount(doc.content) })}</span> : <b className="top-title">{doc.title || t('untitled')}</b>}
            <UndoRedo />
            {!phone && goLook}
          </header>
        )
      )}
      <SaveNotice />

      <main className="work">
        <section className="write" aria-label={t('write')} inert={!beside && looking}>
          <Editor
            key={opened}
            before={
              screen === 'flat' && (
                <>
                  <DocsButton />
                  <UndoRedo />
                </>
              )
            }
            after={(phone || screen === 'flat') && goLook}
          />
        </section>
        <Stage key={opened} comp={comp} empty={empty} busy={busy} failed={failed} beside={beside} shown={shown} foot={phone ? <ToolCard comp={preview} /> : undefined} />
        {!phone && <ToolColumn comp={preview} back={screen === 'flat' && <BackToText />} hidden={!shown} />}
      </main>

      <Sheets comp={preview} />
      <ToastView />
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
  const [calm, setCalm] = useState(() => import.meta.env.MODE !== 'portable' && !!navigator.serviceWorker?.controller)
  useEffect(() => void quiet.then(() => setCalm(true)), [])
  useApplyScheme()
  useVisibleHeight()
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  }, [lang])
  useEffect(() => {
    // uploaded fonts must be registered before the first layout uses them
    void loadFonts()
    void init()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {ready && fontsReady && doc ? <Workspace /> : null}
      {import.meta.env.MODE !== 'portable' && calm && <Pwa />}
    </>
  )
}
