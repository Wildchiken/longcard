import type { Measurer } from './types'

export function canvasMeasurer(): Measurer {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const cache = new Map<string, number>()
  let current = ''
  return {
    width(text, font) {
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
