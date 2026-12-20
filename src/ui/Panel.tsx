import { useEffect, type ReactNode } from 'react'
import { useT } from '../i18n'
import { Icon } from './icons'

/** Side panel on wide screens, bottom sheet on phones. */
export function Panel({
  title,
  onClose,
  children,
  footer,
  wide,
  tabs,
  className,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  tabs?: ReactNode
  className?: string
}) {
  const t = useT()
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className={'panel' + (wide ? ' wide' : '') + (className ? ' ' + className : '')} role="dialog" aria-modal="true" aria-label={title}>
        <header className="panel-head">
          <h2>{title}</h2>
          <button className="btn ghost icon" onClick={onClose} aria-label={t('close')}>
            <Icon.close />
          </button>
        </header>
        {tabs}
        <div className="panel-body">{children}</div>
        {footer && <footer className="panel-foot">{footer}</footer>}
      </section>
    </>
  )
}
