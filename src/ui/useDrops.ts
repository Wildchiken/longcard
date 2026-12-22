import { useEffect, useRef, useState } from 'react'
import { edgeOf, END, gapAt, type Gap } from '../editor/gap'
import { isPicture } from '../editor/photos'

// Dropping things on the app. A photograph goes where a line shows it will go;
// beside the text, to its end. The window catches whatever is let go of, or the
// browser would open the file and the app would be gone.

export interface Dropped {
  photos: (files: File[], gap: Gap) => void
  texts: (files: File[]) => void
  /** words from somewhere else */
  words: (data: DataTransfer, gap: Gap) => void
  /** a photograph of the text itself */
  move: (img: HTMLImageElement, gap: Gap) => void
}

export interface Hover {
  /** where the line goes, inside the scrolling box */
  top?: number
  hint?: 'dropEnd' | 'dropNew'
}

export function useDrops(root: { current: HTMLElement | null }, on: Dropped): Hover | null {
  const [hover, setHover] = useState<Hover | null>(null)
  const now = useRef(on)
  now.current = on
  useEffect(() => {
    let img: HTMLImageElement | null = null
    /** something from this page, which the browser moves by itself */
    let own = false
    const inText = (e: DragEvent) => !!root.current?.closest('.rich-scroll')?.contains(e.target as Node)
    const whole = (g: Gap): Hover => {
      const el = root.current!
      const box = el.closest<HTMLElement>('.rich-scroll')!
      return { top: edgeOf(el, g) - box.getBoundingClientRect().top + box.scrollTop }
    }
    const start = (e: DragEvent) => {
      const el = e.target as Element
      img = el instanceof HTMLImageElement && el.dataset.lc && root.current?.contains(el) ? el : null
      own = true
    }
    const end = () => {
      img = null
      own = false
      setHover(null)
    }
    const kindOf = (e: DragEvent) => {
      const data = e.dataTransfer
      if (img) return 'move'
      if (!data || own) return null
      if (data.types.includes('Files')) {
        const files = Array.from(data.items).filter((i) => i.kind === 'file')
        return files.length && files.every((i) => !i.type.startsWith('image/')) ? 'texts' : 'photos'
      }
      return inText(e) && data.types.some((x) => /^text\/(?:html|plain)$/.test(x)) ? 'words' : null
    }
    const over = (e: DragEvent) => {
      const kind = kindOf(e)
      if (!kind || !root.current) return
      e.preventDefault()
      e.dataTransfer!.dropEffect = kind === 'move' ? 'move' : 'copy'
      const next: Hover = kind === 'texts' ? { hint: 'dropNew' } : inText(e) ? whole(gapAt(root.current, e.clientY)) : kind === 'move' ? {} : { hint: 'dropEnd' }
      setHover((was) => (was && was.top === next.top && was.hint === next.hint ? was : next))
    }
    const leave = (e: DragEvent) => !e.relatedTarget && setHover(null)
    const drop = (e: DragEvent) => {
      const kind = kindOf(e)
      const el = root.current
      const moved = img
      end()
      if (!kind || !el) return
      e.preventDefault()
      e.stopPropagation()
      const gap = inText(e) ? gapAt(el, e.clientY) : END
      if (moved) return inText(e) && now.current.move(moved, gap)
      const files = Array.from(e.dataTransfer!.files)
      const photos = files.filter(isPicture)
      if (photos.length) now.current.photos(photos, gap)
      else if (files.length) now.current.texts(files)
      else now.current.words(e.dataTransfer!, gap)
    }
    const all = { dragstart: start, dragend: end, dragover: over, dragleave: leave, drop } as Record<string, (e: DragEvent) => void>
    for (const [name, f] of Object.entries(all)) addEventListener(name, f as EventListener, true)
    return () => {
      for (const [name, f] of Object.entries(all)) removeEventListener(name, f as EventListener, true)
    }
  }, [root])
  return hover
}
