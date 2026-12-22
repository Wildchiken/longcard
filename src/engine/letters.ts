import { paintPage } from './paint'
import type { Composition } from './render'
import type { Page } from './types'

/** font (as given to a canvas) → the characters set in it */
export type Letters = Map<string, Set<string>>

const nothing = () => {}

/** A pretend canvas that draws nothing and tells of every text put on it. */
export function scribe(note: (text: string, font: string) => void, width: (text: string, font: string) => number) {
  const fonts: string[] = []
  const own: Record<string | symbol, unknown> = {
    font: '',
    // no width: nothing to draw, so textures are not even made
    canvas: { width: 0, height: 0 },
    save: () => void fonts.push(own.font as string),
    restore: () => void (own.font = fonts.pop() ?? own.font),
    fillText: (text: string) => note(text, own.font as string),
    measureText(text: string) {
      const w = width(text, own.font as string)
      return { width: w, actualBoundingBoxLeft: 0, actualBoundingBoxRight: w, actualBoundingBoxAscent: 0, actualBoundingBoxDescent: 0 }
    },
    createLinearGradient: () => ({ addColorStop: nothing }),
    createRadialGradient: () => ({ addColorStop: nothing }),
    createPattern: () => null,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  }
  return new Proxy(own, {
    get: (t, k) => (k in t ? t[k] : nothing),
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D
}

/**
 * Which letters does a picture need, and in which fonts? Paint it once and take
 * notes: headings, footers, page numbers and hand-drawn decorations are all in
 * there, and nothing that is not.
 */
export function lettersOf(c: Pick<Composition, 'theme' | 'info'>, page: Page, width: (text: string, font: string) => number, y0 = 0, y1 = page.height, notes: Letters = new Map()) {
  const note = (text: string, font: string) => {
    let set = notes.get(font)
    if (!set) notes.set(font, (set = new Set()))
    for (const c of text) set.add(c)
  }
  paintPage(scribe(note, width), page, c.theme, { scale: 1, y0, y1, info: c.info })
  return notes
}
