import { useEffect, useRef, useState } from 'react'
import { useLang, useT } from '../i18n'
import { useDocs } from '../store/docs'
import { useStyles } from '../store/styles'
import { downloadFile } from '../engine/share'
import { useToast } from './hooks'
import { Icon } from './icons'
import { relTime } from './labels'

/** The title in the header opens recent documents, like the original's dropdown. */
export function DocMenu({ compact }: { compact?: boolean }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const { doc, docs, bin, dirty, open, create, remove, restore, erase, reload, flush } = useDocs()
  const toast = useToast((s) => s.show)
  const [showBin, setShowBin] = useState(false)
  const [working, setWorking] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const last = Number(localStorage.getItem('lc.lastBackup')) || 0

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
      localStorage.setItem('lc.lastBackup', String(Date.now()))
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
    if (!on) return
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
          <div className="menu-label">{t('recent')}</div>
          <ul>
            {docs.map((d) => (
              <li key={d.id} className={d.id === doc.id ? 'on' : ''}>
                <button
                  className="menu-item"
                  role="menuitem"
                  onClick={() => {
                    setOn(false)
                    void open(d.id)
                  }}
                >
                  <i className="dot" style={{ background: d.settings.style?.colors.bg, borderColor: d.settings.style?.colors.accent }} />
                  <span className="name">{d.title || t('untitled')}</span>
                  <span className="when">{relTime(d.updatedAt, lang, t)}</span>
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
