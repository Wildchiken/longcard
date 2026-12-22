import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

// Small pieces that the tools, the sheets and the menus share.

/**
 * In a group of choices the arrow keys go from one to the next and choose it,
 * so that the whole group is one stop for the Tab key.
 */
export function byArrows(e: KeyboardEvent<HTMLElement>) {
  const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? []
  const all = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'))
  const i = all.indexOf(e.target as HTMLElement)
  if (x === undefined || i < 0) return
  e.preventDefault()
  let to: HTMLElement | undefined
  if (y) {
    const here = all[i].getBoundingClientRect()
    const away = (el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      return [(r.top - here.top) * y, Math.abs(r.left - here.left)]
    }
    to = all.filter((el) => away(el)[0] > 8).sort((a, b) => away(a)[0] - away(b)[0] || away(a)[1] - away(b)[1])[0]
  }
  to ??= all[(i + (x || y!) + all.length) % all.length]
  to.focus()
  to.click()
}

export interface Option<T extends string> {
  id: T
  /** what it is called, also for screen readers */
  name: string
  /** what is shown, if not the name */
  face?: ReactNode
}

/** One out of a few. */
export function Choices<T extends string>({ label, value, options, onPick, className = 'seg' }: { label: string; value: T | undefined; options: readonly Option<T>[]; onPick: (id: T) => void; className?: string }) {
  const none = !options.some((o) => o.id === value)
  return (
    <div className={className} role="radiogroup" aria-label={label} onKeyDown={byArrows}>
      {options.map((o, i) => (
        <button key={o.id} role="radio" aria-checked={o.id === value} aria-label={o.face ? o.name : undefined} tabIndex={o.id === value || (none && !i) ? 0 : -1} onClick={() => onPick(o.id)}>
          {o.face ?? o.name}
        </button>
      ))}
    </div>
  )
}

export function Switch({ label, on, set, id }: { label: string; on: boolean; set: (v: boolean) => void; id?: string }) {
  return <input className="switch" id={id} type="checkbox" role="switch" aria-label={label} checked={on} onChange={(e) => set(e.target.checked)} />
}

export function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <Switch label={label} on={on} set={set} />
    </label>
  )
}

/** A label on the left, the choice on the right. */
export function Row({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={'row ' + className}>
      <span className="row-label">{label}</span>
      {children}
    </div>
  )
}

/** A button with a small window under it. Tapping beside it, Escape or a choice closes it. */
export function Popover({
  button,
  children,
  className = '',
}: {
  button: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'dialog' }) => ReactNode
  children: (close: () => void) => ReactNode
  className?: string
}) {
  const [on, setOn] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!on) return
    const from = document.activeElement as HTMLElement | null
    const beside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOn(false)
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOn(false)
      from?.focus()
    }
    addEventListener('pointerdown', beside)
    addEventListener('keydown', esc, true)
    return () => {
      removeEventListener('pointerdown', beside)
      removeEventListener('keydown', esc, true)
    }
  }, [on])
  return (
    <div className={'pop ' + className} ref={box}>
      {button({ onClick: () => setOn(!on), 'aria-expanded': on, 'aria-haspopup': 'dialog' })}
      {on && <div className="pop-box">{children(() => setOn(false))}</div>}
    </div>
  )
}

/** What was there stays for a moment after it has gone, so that it can be seen to leave. */
export function useLinger<T>(value: T | null, ms = 200): { value: T | null; leaving: boolean } {
  const [last, setLast] = useState(value)
  useEffect(() => {
    if (value !== null) return setLast(value)
    const t = setTimeout(() => setLast(null), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return { value: value ?? last, leaving: value === null && last !== null }
}
