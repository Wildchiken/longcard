import { Component, type ReactNode } from 'react'
import { useT } from '../i18n'
import { useDocs } from '../store/docs'
import { TakeAlong } from './SaveNotice'

/** Shows something else where a part of the page breaks, until `again` changes. */
export class ErrorBoundary extends Component<{ again?: unknown; instead: ReactNode | ((again: () => void) => ReactNode); children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError = () => ({ broken: true })
  componentDidUpdate(was: { again?: unknown }) {
    if (this.state.broken && was.again !== this.props.again) this.setState({ broken: false })
  }
  render() {
    const { instead, children } = this.props
    if (!this.state.broken) return children
    return typeof instead === 'function' ? instead(() => this.setState({ broken: false })) : instead
  }
}

/** The whole app is broken, perhaps by the very text that opens first: the words can still be had. */
export function Broken({ again }: { again: () => void }) {
  const t = useT()
  return (
    <div className="stage-empty" role="alert">
      <p>{t('appBroken')}</p>
      <TakeAlong />
      <button className="btn sm" onClick={() => location.reload()}>
        {t('reopen')}
      </button>
      <button
        className="btn sm"
        onClick={() => {
          void useDocs.getState().create()
          again()
        }}
      >
        {t('writeOther')}
      </button>
    </div>
  )
}
