import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { calm, caretSpot, surface } from '../editor/place'
import { placeOf, spotAt, type Spot } from '../engine/places'
import type { Composition } from '../engine/render'
import type { Page } from '../engine/types'

// The picture stays with the reader. It follows the caret where text and
// picture are side by side, and it keeps the paragraph being read in its place
// when it is set anew in another style, shape or size.

/** The pages on screen, seen as places in the text. */
class Sight {
  pages: Page[] = []
  /** the paragraph being read, and how far below the top of the view it is */
  held: { spot: Spot; down: number } | null = null
  constructor(readonly box: HTMLElement) {}

  private top() {
    return this.box.getBoundingClientRect().top
  }
  private face(page: number) {
    return this.box.querySelector(`[data-page="${page}"]`)?.getBoundingClientRect()
  }
  /** How far below the top of the view a spot is. */
  down(spot: Spot) {
    const { page, y } = placeOf(this.pages, spot)
    const r = this.face(page)
    return r?.height ? r.top - this.top() + (y / this.pages[page].height) * r.height : null
  }
  /** The spot that far below the top of the view. */
  at(down: number): Spot | null {
    const y = this.top() + down
    for (let i = 0; i < this.pages.length; i++) {
      const r = this.face(i)
      if (r?.height && r.bottom > y) return spotAt(this.pages, i, (Math.max(0, y - r.top) / r.height) * this.pages[i].height)
    }
    return null
  }
  hold(down = 110) {
    if (!this.box.clientHeight || !this.box.clientWidth) return
    if (this.box.hasAttribute('data-deck')) {
      const index = Math.round(this.box.scrollLeft / this.box.clientWidth)
      const p = this.pages[index]
      const spot = index && p ? spotAt(this.pages, index, p.starts[0]?.y ?? p.contentTop + 1) : null
      this.held = spot ? { spot, down: 24 } : null
      return
    }
    // At the end of a tall screen the last sheet cannot scroll all the
    // way to the top. Keep the sheet at the centre of the break editor,
    // even when the previous sheet's footer is still visible above it.
    if (this.box.hasAttribute('data-breaking')) down = this.box.clientHeight / 2
    const spot = this.box.scrollTop < 24 ? null : this.at(down)
    const at = spot && this.down(spot)
    this.held = spot && at !== null ? { spot, down: at! } : null
  }
  back() {
    if (this.box.hasAttribute('data-deck')) {
      const i = this.held ? placeOf(this.pages, this.held.spot).page : 0
      this.box.scrollLeft = i * this.box.clientWidth
      return
    }
    const now = this.held && this.down(this.held.spot)
    if (now !== null) this.box.scrollTop += now - this.held!.down
  }
  show(spot: Spot, share: number, always = false) {
    if (this.box.hasAttribute('data-deck')) {
      const i = placeOf(this.pages, spot).page
      this.box.scrollTo({ left: i * this.box.clientWidth, behavior: calm() })
      return
    }
    const h = this.box.clientHeight
    const now = this.down(spot)
    if (now === null || (!always && now > h * 0.15 && now < h * 0.7)) return
    this.box.scrollTo({ top: this.box.scrollTop + now - h * share, behavior: calm() })
  }
}

let sight: Sight | null = null

/** Bring a block into the upper part of the picture's view. */
export const showBlock = (at: string) => sight?.show({ at, share: 0 }, 0.2, true)

/** Open the picture here the next time it is shown. */
export function openAt(spot: Spot | null) {
  if (sight) sight.held = spot && { spot, down: 24 }
  if (sight && !spot) sight.box.scrollTop = 0
}

/** The address of the block under a point of the screen. */
export function blockAt(face: HTMLElement, x: number, y: number) {
  const page = Number(face.dataset.page)
  const p = sight?.pages[page]
  const r = face.getBoundingClientRect()
  return p && spotAt(sight!.pages, page, ((y - r.top) / r.height) * p.height, ((x - r.left) / r.width) * p.width)?.at
}

let hush = 0
/** The caret is about to be put somewhere on purpose: the picture need not move. */
export const quietly = (f: () => void) => {
  hush = performance.now() + 400
  f()
}

let resting = false
/** A whole text has just come in: show how it begins, until the caret is moved. */
export function fromTheTop() {
  hush = performance.now() + 400
  resting = true
  openAt(null)
}

/**
 * Keep the picture in `box` at its place. `beside`: the text is on screen as
 * well. `shown`: the picture is on screen.
 */
export function useSight(box: RefObject<HTMLElement | null>, comp: Composition | null, width: number, docId: string, beside: boolean, shown: boolean, deck = false) {
  const mine = useRef<Sight | null>(null)
  const follow = useRef<() => void>(() => {})
  const typed = useRef('')

  useLayoutEffect(() => {
    const s = (mine.current = sight = new Sight(box.current!))
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => s.hold())
    }
    s.box.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      s.box.removeEventListener('scroll', onScroll)
      if (sight === s) sight = null
    }
  }, [box])

  // another text begins at its beginning
  useLayoutEffect(() => {
    mine.current!.held = null
    box.current!.scrollTo(0, 0)
  }, [box, docId])

  useLayoutEffect(() => {
    if (!comp || !width) return
    const s = mine.current!
    s.pages = comp.pages
    s.back()
    if (typed.current !== comp.content) {
      if (typed.current) follow.current()
      typed.current = comp.content
    }
  }, [comp, width, shown, deck])

  useEffect(() => {
    if (!beside) return
    const el = box.current!
    let timer: ReturnType<typeof setTimeout>
    let free = false // somebody is looking around: leave the picture alone until the caret moves
    let last: Node | null = null
    let at = -1
    const soon = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const spot = !free && !resting && caretSpot()
        if (spot) mine.current!.show(spot, 0.38)
      }, 220)
    }
    const onCaret = () => {
      const sel = getSelection()
      if (!sel?.focusNode || !surface.current?.contains(sel.focusNode) || (sel.focusNode === last && sel.focusOffset === at)) return
      last = sel.focusNode
      at = sel.focusOffset
      if (performance.now() < hush) return
      free = resting = false
      soon()
    }
    const onHand = () => {
      free = true
      clearTimeout(timer)
    }
    follow.current = soon
    document.addEventListener('selectionchange', onCaret)
    for (const e of ['wheel', 'touchmove', 'pointerdown', 'keydown']) el.addEventListener(e, onHand, { passive: true })
    return () => {
      clearTimeout(timer)
      follow.current = () => {}
      document.removeEventListener('selectionchange', onCaret)
      for (const e of ['wheel', 'touchmove', 'pointerdown', 'keydown']) el.removeEventListener(e, onHand)
    }
  }, [box, beside, docId])
}
