import { useEffect, useRef, useState } from 'react'
import { useLang, useT } from '../i18n'
import { useDocs } from '../store/docs'
import { Icon } from './icons'
import { relTime } from './labels'

/** The title in the header opens recent documents, like the original's dropdown. */
export function DocMenu({ compact }: { compact?: boolean }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const { doc, docs, dirty, open, create, remove } = useDocs()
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
            {docs.slice(0, 30).map((d) => (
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
                  onClick={() => {
                    if (confirm(t('confirmDelete', { title: d.title || t('untitled') }))) void remove(d.id)
                  }}
                >
                  <Icon.trash />
                </button>
              </li>
            ))}
          </ul>
          <p className="menu-foot">{t('localOnly')}</p>
        </div>
      )}
    </div>
  )
}
