import { useLayoutEffect, useState, type MouseEvent } from 'react'
import { IMAGE_SIZES } from '../engine/imageref'
import { useT } from '../i18n'
import { Icon } from './icons'

const keep = (e: MouseEvent) => e.preventDefault() // the keyboard stays as it is

/** What can be done with one picture. Under it on wide screens; in place of the bar on phones. */
export function PictureTools({
  img,
  floating,
  onSize,
  onCaption,
  onReplace,
  onDelete,
  onClose,
}: {
  img: HTMLImageElement
  floating: boolean
  onSize: (n: number) => void
  onCaption: (c: string) => void
  onReplace: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const t = useT()
  const [size, setSize] = useState(Number(img.dataset.size) || 100)
  const [cap, setCap] = useState(img.dataset.cap ?? '')
  const [top, setTop] = useState(0)
  useLayoutEffect(() => {
    if (!floating) return
    const box = img.closest<HTMLElement>('.rich-scroll')!
    const place = () => setTop(img.getBoundingClientRect().bottom - box.getBoundingClientRect().top + box.scrollTop + 8)
    place()
    const ro = new ResizeObserver(place)
    ro.observe(img)
    ro.observe(box)
    return () => ro.disconnect()
  }, [img, floating])
  const labels = [t('imgSmall'), t('imgMedium'), t('imgLarge')]
  return (
    <div className={'pic-tools' + (floating ? ' floating' : ' pcard open')} style={floating ? { top } : undefined} role="toolbar" aria-label={t('imgTools')}>
      <input
        className="input"
        value={cap}
        maxLength={60}
        placeholder={t('imgCaption')}
        aria-label={t('imgCaption')}
        enterKeyHint="done"
        onChange={(e) => (setCap(e.target.value), onCaption(e.target.value))}
        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && onClose()}
      />
      <div className="pic-row">
        <div className="seg">
          {IMAGE_SIZES.map((n, i) => (
            <button key={n} aria-pressed={size === n} onMouseDown={keep} onClick={() => (setSize(n), onSize(n))}>
              {labels[i]}
            </button>
          ))}
        </div>
        <button className="btn ghost sm" onMouseDown={keep} onClick={onReplace}>
          <Icon.image /> {t('imgReplace')}
        </button>
        <button className="btn ghost icon sm" aria-label={t('delete')} title={t('delete')} onMouseDown={keep} onClick={onDelete}>
          <Icon.trash />
        </button>
        {!floating && (
          <button className="btn sm" onClick={onClose}>
            {t('imgDone')}
          </button>
        )}
      </div>
    </div>
  )
}
