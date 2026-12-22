import { isSquare, isWide } from './fonts'
import type { Measurer } from './types'

const SIZE = /([\d.]+)px/

export function canvasMeasurer(): Measurer {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const cache = new Map<string, number>()
  let current = ''
  let of = ''
  // the size of the last font asked about, or 0 if its characters are not square
  let square = 0
  return {
    width(text, font) {
      if (font !== of) {
        of = font
        square = isSquare(font) ? Number(SIZE.exec(font)![1]) : 0
      }
      if (square && text.length <= 2 && isWide(text.codePointAt(0)!) && (text.length === 1 || text.codePointAt(0)! > 0xffff)) return square
      const key = font + '\u0001' + text
      let w = cache.get(key)
      if (w === undefined) {
        if (font !== current) {
          ctx.font = font
          current = font
        }
        w = ctx.measureText(text).width
        if (cache.size > 50000) cache.clear()
        cache.set(key, w)
      }
      return w
    },
  }
}

/** Fixed-width measurer for tests: CJK = 1em, everything else 0.5em. */
export function fakeMeasurer(): Measurer {
  return {
    width(text, font) {
      const size = Number(/([\d.]+)px/.exec(font)?.[1] ?? 16)
      let w = 0
      for (const ch of text) w += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? size : size / 2
      return w
    },
  }
}
