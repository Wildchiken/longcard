import { memo, useLayoutEffect, useRef, useState } from 'react'
import { faceCanvas, sheetCanvas } from '../book/draw'
import { sheet } from '../book/geometry'
import { waitFor, type Composition } from '../engine/render'

export function useBookSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [box, set] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current!
    const update = () => set({ w: el.clientWidth, h: el.clientHeight })
    const ob = new ResizeObserver(update)
    ob.observe(el)
    update()
    return () => ob.disconnect()
  }, [])
  return [ref, box] as const
}

/** The page, the little strip at the bottom, and an imposed sheet all use
 * the print renderer. Only the current set of eight is kept on screen. */
export const BookCanvas = memo(function BookCanvas({
  comp,
  at,
  width,
  whole = false,
}: {
  comp: Composition
  at: number
  width: number
  whole?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current!
    const page = sheet(comp.settings.bookPaper)
    const faces = whole ? comp.pages.slice(at * 8, at * 8 + 8) : comp.pages.slice(at, at + 1)
    let alive = true
    const draw = () => {
      if (!alive || width <= 0) return
      const size = Math.min(4096, Math.max(1, Math.round(width * Math.min(2.5, Math.max(1.5, devicePixelRatio)))))
      const image = whole
        ? sheetCanvas(comp, at, size, Math.round((size * page.h) / page.w), 0, Math.round((size * page.h) / page.w), true)
        : faceCanvas(comp, at, size)
      canvas.width = image.width
      canvas.height = image.height
      canvas.getContext('2d', { alpha: false })!.drawImage(image, 0, 0)
      image.width = image.height = 0
    }
    const pending = faces.map((p) => waitFor(comp, p, 0, p.height)).filter(Boolean)
    if (pending.length) void Promise.all(pending).then(draw)
    else draw()
    return () => {
      alive = false
      canvas.width = canvas.height = 0
    }
  }, [comp, at, width, whole])
  return <canvas aria-hidden="true" ref={ref} className="book-canvas" />
})
