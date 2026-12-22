import { useSyncExternalStore } from 'react'

/**
 * How the app is arranged. The stylesheet reads the same word from
 * <html data-screen>, so only this file decides.
 *   phone   one step at a time, tools under the thumb
 *   flat    a phone on its side: the tools in a column beside the picture
 *   tablet  upright, or half a window: the same with more room
 *   desk    text, picture and tools side by side
 */
export type Screen = 'phone' | 'flat' | 'tablet' | 'desk'

// a phone upright with its keyboard out is wider than high as well, but never this wide
const flat = matchMedia('(min-width: 501px) and (max-width: 960px) and (max-height: 520px) and (orientation: landscape)')
const phone = matchMedia('(max-width: 600px)')
const narrow = matchMedia('(max-width: 860px)')

const now = (): Screen => (flat.matches ? 'flat' : phone.matches ? 'phone' : narrow.matches ? 'tablet' : 'desk')
const tell = () => (document.documentElement.dataset.screen = now())
tell()

const subscribe = (f: () => void) => {
  const on = () => (tell(), f())
  for (const q of [flat, phone, narrow]) q.addEventListener('change', on)
  return () => {
    for (const q of [flat, phone, narrow]) q.removeEventListener('change', on)
  }
}

export const useScreen = () => useSyncExternalStore(subscribe, now)

/** Something that points exactly and has keys beside it: a computer, not a finger. */
export const hasMouse = () => matchMedia('(hover: hover) and (pointer: fine)').matches
