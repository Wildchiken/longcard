import { useEffect, useRef, useState } from 'react'
import { useLang, useT } from '../i18n'
import type { Doc } from '../store/db'
import { useDocs } from '../store/docs'
import { local } from '../store/local'
import { useStyles } from '../store/styles'
import { downloadFile } from '../engine/share'
import { useToast } from './hooks'
import { Icon } from './icons'
import { relTime } from './labels'
import { snippet, Thumb } from './StyleStrip'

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
      <Thumb id={doc.settings.styleId} spec={doc.settings.style} content={snippet(doc.content, doc.settings.style.detail.layout === 'collage' ? 3 : 0)} go={seen && !!doc.content.trim()} />
    </div>
  )
}

/** The words around the first match, when the title does not show it. */
function excerpt(d: Doc, q: string) {
  const text = d.content.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[#>*=`\\]/g, '').replace(/\s+/g, ' ')
  const i = text.toLowerCase().indexOf(q)
  return i < 0 ? '' : (i > 8 ? '…' : '') + text.slice(Math.max(0, i - 8), i + 40)
}

/** The title in the header opens recent documents, like the original's dropdown. */
export function DocMenu({ compact }: { compact?: boolean }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const { doc, docs, bin, dirty, open, create, remove, duplicate, restore, erase, reload, flush } = useDocs()
  const toast = useToast((s) => s.show)
  const [showBin, setShowBin] = useState(false)
  const [find, setFind] = useState('')
  const [working, setWorking] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const last = Number(local.get('lc.lastBackup')) || 0

  const onDelete = async (id: string, title: string) => {
    const kept = await remove(id)
    if (kept) toast(t('deleted', { title }), { label: t('undoDelete'), run: () => void restore(id) })
  }

  const onBackup = async () => {
    setWorking(true)
    try {
      await flush()
      const r = await (await import('../store/backup')).makeBackup()
      downloadFile(r.file)
      local.set('lc.lastBackup', String(Date.now()))
      toast(t('backupDone', { n: r.docs }))
    } catch (e) {
      toast(t('failed', { msg: (e as Error).message }))
    } finally {
      setWorking(false)
    }
  }

  const onRestore = async (f?: File) => {
    if (!f) return
    setWorking(true)
    try {
      await flush()
      const r = await (await import('../store/backup')).restoreBackup(f)
      if (r.fonts) await useStyles.getState().loadFonts()
      await reload()
      toast(r.added ? t('restoreDone', { n: r.added }) : t('restoreSame'))
    } catch {
      toast(t('restoreBad'))
    } finally {
      setWorking(false)
    }
  }
  const [on, setOn] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!on) return setFind('')
    const c = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && setOn(false)
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOn(false)
    window.addEventListener('pointerdown', c)
    window.addEventListener('keydown', k)
    return () => {
      window.removeEventListener('pointerdown', c)
      window.removeEventListener('keydown', k)
    }
  }, [on])

  if (!doc) return null
  const q = find.trim().toLowerCase()
  // the open text is newer than its copy in the list
  const all = docs.map((d) => (d.id === doc.id ? doc : d))
  const shown = q ? all.filter((d) => d.title.toLowerCase().includes(q) || excerpt(d, q)) : all
  return (
    <div className="doc-menu" ref={ref}>
      {compact ? (
        <button className="btn nav-btn icon" aria-expanded={on} aria-label={t('docs')} title={t('docs')} onClick={() => setOn(!on)}>
          <Icon.docs />
        </button>
      ) : (
        <button className="doc-title" aria-expanded={on} onClick={() => setOn(!on)}>
          <span className={'save-dot' + (dirty ? ' dirty' : '')} title={dirty ? '…' : t('saved')} />
          <b>{doc.title || t('untitled')}</b>
          <Icon.chevron />
        </button>
      )}
      {on && (
        <div className="menu" role="menu">
          <button
            className="menu-item new"
            role="menuitem"
            onClick={() => {
              setOn(false)
              void create()
            }}
          >
            <Icon.plus /> {t('newDoc')}
          </button>
          {docs.length > 4 ? (
            <input className="input menu-find" type="search" value={find} placeholder={t('search')} aria-label={t('search')} onChange={(e) => setFind(e.target.value)} />
          ) : (
            <div className="menu-label">{t('recent')}</div>
          )}
          {!shown.length && <p className="menu-foot">{t('noMatch')}</p>}
          <ul>
            {shown.map((d) => (
              <li key={d.id} className={d.id === doc.id ? 'on' : ''}>
                <button
                  className="menu-item"
                  role="menuitem"
                  onClick={() => {
                    setOn(false)
                    void open(d.id)
                  }}
                >
                  <DocThumb doc={d} />
                  <span className="doc-lines">
                    <span className="name">{d.title || t('untitled')}</span>
                    <span className="when">{(q && !d.title.toLowerCase().includes(q) && excerpt(d, q)) || relTime(d.updatedAt, lang, t)}</span>
                  </span>
                </button>
                <button
                  className="btn ghost icon sm"
                  title={t('duplicate')}
                  aria-label={`${t('duplicate')} ${d.title || t('untitled')}`}
                  onClick={() => {
                    setOn(false)
                    void duplicate(d.id).then(() => toast(t('duplicated')))
                  }}
                >
                  <Icon.copy />
                </button>
                <button
                  className="btn ghost icon sm"
                  aria-label={`${t('delete')} ${d.title || t('untitled')}`}
                  onClick={() => void onDelete(d.id, d.title || t('untitled'))}
                >
                  <Icon.trash />
                </button>
              </li>
            ))}
          </ul>
          {bin.length > 0 && (
            <div className="menu-bin">
              <button className="menu-item" aria-expanded={showBin} onClick={() => setShowBin(!showBin)}>
                <Icon.trash />
                <span className="name">{t('bin')}</span>
                <span className="when">{bin.length}</span>
                <Icon.chevron />
              </button>
              {showBin && (
                <>
                  <ul>
                    {bin.map((d) => (
                      <li key={d.id}>
                        <span className="menu-item gone">
                          <span className="name">{d.title || t('untitled')}</span>
                          <span className="when">{relTime(d.deletedAt!, lang, t)}</span>
                        </span>
                        <button
                          className="btn sm"
                          onClick={() => {
                            setOn(false)
                            void restore(d.id)
                          }}
                        >
                          {t('putBack')}
                        </button>
                        <button
                          className="btn ghost icon sm"
                          title={t('erase')}
                          aria-label={`${t('erase')} ${d.title || t('untitled')}`}
                          onClick={() => {
                            if (confirm(t('confirmErase', { title: d.title || t('untitled') }))) void erase(d.id)
                          }}
                        >
                          <Icon.close />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="menu-foot">{t('binHint')}</p>
                </>
              )}
            </div>
          )}
          <div className="menu-backup">
            <p>{last ? t('backupLast', { when: relTime(last, lang, t) }) : t('backupNever')}</p>
            <div className="two">
              <button className="btn" disabled={working} onClick={() => void onBackup()}>
                <Icon.download /> {t('backup')}
              </button>
              <button className="btn" disabled={working} onClick={() => file.current?.click()}>
                <Icon.upload /> {t('restoreBackup')}
              </button>
            </div>
            <input
              ref={file}
              type="file"
              hidden
              accept=".zip,application/zip"
              onChange={(e) => {
                void onRestore(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
