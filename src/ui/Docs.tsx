import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { canShareFiles, downloadFile, fromHomeScreen, shareFiles } from '../engine/share'
import { useLang, useT } from '../i18n'
import type { Doc } from '../store/db'
import { useDocs } from '../store/docs'
import { local } from '../store/local'
import { useStyles } from '../store/styles'
import { charCount } from './count'
import { useScheme, useToast, type Scheme } from './hooks'
import { Icon } from './icons'
import { relTime } from './labels'
import { acceptedTexts, useOpenManuscripts } from './openManuscripts'
import { Choices, Row } from './parts'
import { blame } from './SaveNotice'
import { hasMouse } from './screen'
import { snippet, Thumb } from './Styles'

const REPO = 'https://github.com/Wildchiken/longcard'

/** A small picture of a text in its own style, made once it scrolls into view. */
function DocThumb({ doc }: { doc: Doc }) {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true))
    io.observe(ref.current!)
    return () => io.disconnect()
  }, [])
  return (
    <div className="doc-thumb" ref={ref}>
      <Thumb doc={doc} id={doc.settings.styleId} spec={doc.settings.style} content={snippet(doc.content, 3)} go={seen && !!doc.content.trim()} width={44} />
    </div>
  )
}

/** The words around the first match, when the title does not show it. */
function excerpt(d: Doc, q: string) {
  const text = d.content.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[#>*=`\\]/g, '').replace(/\s+/g, ' ')
  const i = text.toLowerCase().indexOf(q)
  return i < 0 ? '' : (i > 8 ? '…' : '') + text.slice(Math.max(0, i - 8), i + 40)
}

/** A new page; an empty one that is open already will do. */
export async function newDoc() {
  const { doc, create } = useDocs.getState()
  if (!doc || doc.content.trim()) await create()
}

/** All texts, the deleted ones, and the backup. `close` puts the list away. */
export function DocList({ close }: { close: () => void }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const { doc, docs, bin, open, remove, duplicate, restore, erase } = useDocs()
  const toast = useToast((s) => s.show)
  const [showBin, setShowBin] = useState(false)
  const [find, setFind] = useState('')
  /** touch: the row whose two actions are showing */
  const [more, setMore] = useState('')
  const list = useRef<HTMLUListElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const openTexts = useOpenManuscripts()
  const [reading, setReading] = useState(false)
  const mouse = hasMouse()

  if (!doc) return null
  const name = (d: Doc) => d.title || t('untitled')
  const q = find.trim().toLowerCase()
  const shown = q ? docs.filter((d) => d.title.toLowerCase().includes(q) || excerpt(d, q)) : docs

  const go = (id: string) => {
    close()
    void open(id)
  }
  const copy = (d: Doc) => {
    close()
    void duplicate(d.id).then(() => toast(t('duplicated')))
  }
  const toBin = async (d: Doc) => {
    setMore('')
    if (await remove(d.id)) toast(t('deleted', { title: name(d) }), { label: t('undo'), run: () => void restore(d.id) })
  }
  // from the search box into the list, and up and down in it
  const onKeyDown = (e: KeyboardEvent) => {
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>('.doc-open') ?? [])
    const i = rows.indexOf(document.activeElement as HTMLElement)
    const down = e.key === 'ArrowDown'
    if (down || (e.key === 'ArrowUp' && i >= 0)) {
      e.preventDefault()
      rows[Math.max(0, Math.min(rows.length - 1, i + (down ? 1 : -1)))]?.focus()
    } else if (e.key === 'Enter' && i < 0 && q && shown.length && (e.target as Element).matches('input')) go(shown[0].id)
  }

  return (
    <div className="docs" onKeyDown={onKeyDown}>
      {docs.length > 4 && (
        <input className="input docs-find" type="search" value={find} placeholder={t('search')} aria-label={t('search')} autoFocus={mouse} enterKeyHint="search" autoComplete="off" onChange={(e) => setFind(e.target.value)} />
      )}
      {!shown.length && <p className="hint">{t('noMatch')}</p>}
      <ul className="doc-list" ref={list}>
        {shown.map((d) => (
          <li key={d.id} aria-current={d.id === doc.id || undefined}>
            <div className="doc-row">
              <button className="doc-open" onClick={() => go(d.id)}>
                <DocThumb doc={d} />
                <span className="doc-lines">
                  <b>{name(d)}</b>
                  <small>{(q && !d.title.toLowerCase().includes(q) && excerpt(d, q)) || `${relTime(d.updatedAt, lang, t)} · ${t('chars', { n: charCount(d.content) })}`}</small>
                </span>
              </button>
              {mouse ? (
                <span className="doc-tools">
                  <button className="btn ghost icon sm" title={t('duplicate')} aria-label={`${t('duplicate')} ${name(d)}`} onClick={() => copy(d)}>
                    <Icon.copy />
                  </button>
                  <button className="btn ghost icon sm" title={t('delete')} aria-label={`${t('delete')} ${name(d)}`} onClick={() => void toBin(d)}>
                    <Icon.trash />
                  </button>
                </span>
              ) : (
                <button className="btn ghost icon" aria-label={`${t('more')} ${name(d)}`} aria-expanded={more === d.id} onClick={() => setMore(more === d.id ? '' : d.id)}>
                  <Icon.more />
                </button>
              )}
            </div>
            {more === d.id && (
              <div className="two">
                <button className="btn" onClick={() => copy(d)}>
                  <Icon.copy /> {t('duplicate')}
                </button>
                <button className="btn" onClick={() => void toBin(d)}>
                  <Icon.trash /> {t('delete')}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {bin.length > 0 && !q && (
        <div className="docs-bin">
          <button className="docs-fold" aria-expanded={showBin} onClick={() => setShowBin(!showBin)}>
            <Icon.trash />
            <span>{t('bin')}</span>
            <small>{bin.length}</small>
            <Icon.chevron />
          </button>
          {showBin && (
            <>
              <ul>
                {bin.map((d) => (
                  <li key={d.id} className="doc-row">
                    <span className="doc-lines">
                      <b>{name(d)}</b>
                      <small>{relTime(d.deletedAt!, lang, t)}</small>
                    </span>
                    <button
                      className="btn sm"
                      onClick={() => {
                        close()
                        void restore(d.id)
                      }}
                    >
                      {t('putBack')}
                    </button>
                    <button className="btn ghost icon sm" title={t('erase')} aria-label={`${t('erase')} ${name(d)}`} onClick={() => confirm(t('confirmErase', { title: name(d) })) && void erase(d.id)}>
                      <Icon.close />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="hint">{t('binHint')}</p>
            </>
          )}
        </div>
      )}
      {!q && <>
        <button type="button" className="btn docs-open-file" onClick={() => input.current?.click()} disabled={reading}>
          <Icon.upload /> {t('openFile')} <small>.txt · .md · .foldpaper</small>
        </button>
        <input ref={input} type="file" hidden accept={acceptedTexts} multiple onChange={async e => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (!files.length) return
          setReading(true)
          try { if (await openTexts(files)) close() } finally { setReading(false) }
        }} />
      </>}
      <Backup />
    </div>
  )
}

/** Safari on an iPhone forgets sites after a week. */
const forgets = () => /iPhone|iPad/.test(navigator.userAgent) && !fromHomeScreen()

function Backup() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const toast = useToast((s) => s.show)
  const { flush, reload, docs } = useDocs()
  const [working, setWorking] = useState(false)
  /** made, and waiting for the tap that sharing needs */
  const [made, setMade] = useState<{ file: File; said: string } | null>(null)
  const [last, setLast] = useState(() => Number(local.get('lc.lastBackup')) || 0)
  const [kept, setKept] = useState(true)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (forgets()) void navigator.storage?.persisted?.().then(setKept)
  }, [])

  const during = async (f: () => Promise<void>, bad: 'backupBad' | 'restoreBad') => {
    setWorking(true)
    try {
      await flush()
      await f()
    } catch (e) {
      toast(t(blame(e, bad)))
    } finally {
      setWorking(false)
    }
  }
  const done = (said: string) => {
    const now = Date.now()
    local.set('lc.lastBackup', String(now))
    setLast(now)
    setMade(null)
    toast(said)
  }
  const make = () =>
    during(async () => {
      const r = await (await import('../store/backup')).makeBackup()
      const said = r.lost ? t('backupLost', { n: r.lost }) : t('backupDone', { n: r.docs })
      if (fromHomeScreen() && canShareFiles([r.file])) return setMade({ file: r.file, said })
      downloadFile(r.file)
      done(said)
    }, 'backupBad')
  const read = (f?: File) =>
    f &&
    during(async () => {
      // some of it may have come in before it broke off
      const r = await (await import('../store/backup')).restoreBackup(f).finally(reload)
      if (r.fonts) await useStyles.getState().loadFonts()
      toast(r.added ? t('restoreDone', { n: r.added }) : t('restoreSame'))
    }, 'restoreBad')

  const only = docs.length < 2 && !docs[0]?.content.trim()
  return (
    <div className="docs-backup">
      <p className="hint">{!kept ? t('keepSafari') : fromHomeScreen() && only ? t('keepHome') : last ? t('backupLast', { when: relTime(last, lang, t) }) : t('backupNever')}</p>
      <div className="two">
        {made ? (
          <button className="btn primary" onClick={() => void shareFiles([made.file], made.file.name).then((ok) => ok && done(made.said), () => toast(t('backupBad')))}>
            <Icon.share /> {t('toFiles')}
          </button>
        ) : (
          <button className="btn" disabled={working} onClick={() => void make()}>
            <Icon.download /> {t('backup')}
          </button>
        )}
        <button className="btn" disabled={working} onClick={() => input.current?.click()}>
          <Icon.upload /> {t('restoreBackup')}
        </button>
      </div>
      <input ref={input} type="file" hidden accept=".zip,application/zip" onChange={(e) => (void read(e.target.files?.[0]), (e.target.value = ''))} />
    </div>
  )
}

/** Language and light or dark: about the app, not about a text. */
export function AppSettings() {
  const t = useT()
  const { lang, setLang } = useLang()
  const { scheme, set } = useScheme()
  const [offline, setOffline] = useState(import.meta.env.MODE === 'portable')
  useEffect(() => {
    if (import.meta.env.MODE === 'portable' || location.protocol === 'file:') return
    void navigator.serviceWorker?.getRegistration().then((r) => setOffline(!!r?.active)).catch(() => setOffline(false))
  }, [])
  return (
    <div className="app-settings">
      <Row label={t('language')}>
        <Choices
          label={t('language')}
          value={lang}
          options={[
            { id: 'zh', name: '中文' },
            { id: 'en', name: 'English' },
          ]}
          onPick={setLang}
        />
      </Row>
      <Row label={t('appearance')}>
        <Choices label={t('appearance')} value={scheme} options={(['system', 'light', 'dark'] as const).map((id: Scheme) => ({ id, name: t(id) }))} onPick={set} />
      </Row>
      <p className="hint">
        {t(offline ? 'aboutOffline' : 'about')}{' '}
        <a href={REPO} target="_blank" rel="noreferrer">
          GitHub
        </a>
      </p>
    </div>
  )
}
