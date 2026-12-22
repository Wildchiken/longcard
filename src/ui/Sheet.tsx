import { useEffect, useRef, type FocusEvent, type PointerEvent, type ReactNode } from 'react'
import { calm } from '../editor/place'
import { useT } from '../i18n'
import { Icon } from './icons'

const STOPS = 'button:not(:disabled):not([tabindex="-1"]), input:not(:disabled):not([hidden]), select, summary, [tabindex="0"]'

/**
 * A sheet from the lower edge of a phone (from the side when it lies down).
 * Its head can be dragged down to close it. A `quiet` sheet leaves the picture
 * above it in full colour and in use.
 */
export function Sheet({ name, title, onClose, children, foot, quiet, leaving, side }: { name: string; title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; quiet?: boolean; leaving?: boolean; side?: ReactNode }) {
  const t = useT()
  const box = useRef<HTMLElement>(null)
  const drag = useRef<{ y: number; last: number; at: number; speed: number } | null>(null)

  // the keyboard's focus comes along, stays inside, and goes back afterwards
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null
    box.current?.focus({ preventScroll: true })
    return () => {
      if (!matchMedia('(pointer: coarse)').matches) from?.focus?.({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    if (leaving) return
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      } else if (e.key === 'Tab' && !quiet && box.current) {
        const all = Array.from(box.current.querySelectorAll<HTMLElement>(STOPS)).filter((el) => el.offsetParent)
        const here = document.activeElement
        const edge = e.shiftKey ? all[0] : all.at(-1)
        if (here === edge || here === box.current || !box.current.contains(here)) {
          e.preventDefault()
          ;(e.shiftKey ? all.at(-1) : all[0])?.focus()
        }
      }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [onClose, quiet, leaving])

  const move = (px: number) => box.current!.style.setProperty('translate', px ? `0 ${px}px` : '')
  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if ((e.target as Element).closest('button, input') || getComputedStyle(box.current!).getPropertyValue('--drag') !== '1') return
    drag.current = { y: e.clientY, last: e.clientY, at: e.timeStamp, speed: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
    box.current!.style.transition = 'none'
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const ms = Math.max(1, e.timeStamp - d.at)
    d.speed = d.speed * 0.4 + ((e.clientY - d.last) / ms) * 0.6
    d.last = e.clientY
    d.at = e.timeStamp
    move(Math.max(0, e.clientY - d.y))
  }
  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const far = e.clientY - d.y
    const still = e.timeStamp - d.at > 80
    box.current!.style.transition = ''
    if (far > box.current!.offsetHeight / 4 || (!still && d.speed > 0.5 && far > 12)) onClose()
    else move(0)
  }

  // the keyboard of a phone takes half of the screen: once it is up, show the field again
  const onFocus = ({ target }: FocusEvent) => {
    if (target.matches('.input') && matchMedia('(pointer: coarse)').matches) setTimeout(() => target.isConnected && target.scrollIntoView({ block: 'center', behavior: calm() }), 350)
  }

  return (
    <>
      {!quiet && <div className={'scrim' + (leaving ? ' leaving' : '')} onClick={onClose} />}
      <section ref={box} className={`sheet is-${name}` + (leaving ? ' leaving' : '')} role="dialog" aria-modal={!quiet} aria-label={title} tabIndex={-1}>
        <header className="sheet-head" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <h2>{title}</h2>
          {side}
          <button className="btn ghost icon" onClick={onClose} aria-label={t('close')}>
            <Icon.close />
          </button>
        </header>
        <div className="sheet-body" onFocus={onFocus}>
          {children}
        </div>
        {foot && <footer className="sheet-foot">{foot}</footer>}
      </section>
    </>
  )
}
