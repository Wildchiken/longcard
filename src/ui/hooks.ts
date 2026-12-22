import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { onLateFonts, stock } from '../engine/fonts'
import { openImages, readAgain, retryFailedImages, unreadImages } from '../engine/images'
import { complete, compose, lettersIn, type Composition } from '../engine/render'
import { PAGE_WIDTH, RATIO_HEIGHT, type DocSettings } from '../engine/types'
import { getImageBlob } from '../store/db'
import { local } from '../store/local'
import { useDocs } from '../store/docs'
import { step } from '../store/history'
import { useStyles } from '../store/styles'

export function hashString(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Lay out a document whenever it changes; keeps the last result while working.
 *  `shown`: somebody is looking at it. `failed`: there is none. */
export function useComposition(content: string, settings: DocSettings, docId: string, date: number, shown: boolean) {
  const [comp, setComp] = useState<Composition | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  // a font or a photograph that a picture went without has come after all: set it again
  const [late, setLate] = useState(0)
  useEffect(() => onLateFonts(() => setLate((n) => n + 1)), [])
  const fonts = useStyles((s) => s.fonts)
  useEffect(() => {
    retryFailedImages()
    setFailed(false)
  }, [docId])
  const seq = useRef(0)
  const once = useRef(false)
  /** how long the last one took, and what it was made from */
  const cost = useRef(50)
  const made = useRef<{ content: string; settings: DocSettings; late: number; fonts: unknown } | null>(null)
  const later = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    const id = ++seq.current
    const was = made.current
    if (was?.content === content && was.settings === settings && was.late === late && was.fonts === fonts) return setBusy(false)
    setBusy(true)
    openImages(content)
    const first = !once.current
    // While someone types, a slow page must not hold up the keys. On a phone the
    // picture is not even on screen then; it is made when the typing pauses, or
    // when it is asked for.
    const typing = was?.settings === settings && was.content !== content
    const wait = first ? 0 : !shown ? 900 : typing ? Math.min(400, 60 + cost.current) : 0
    const t = setTimeout(
      async () => {
        try {
          const start = performance.now()
          const c = await compose(content, settings, {
            date,
            seed: hashString(docId),
            resolveBlob: getImageBlob,
            // the first picture need not be complete, only as far as a screen shows it
            upTo: first ? (settings.mode === 'cards' ? RATIO_HEIGHT[settings.ratio] * 3 : PAGE_WIDTH * 2.4) : Infinity,
            patience: first ? 8000 : 3000,
          })
          cost.current = performance.now() - start
          if (id !== seq.current) return
          once.current = true
          made.current = { content, settings, late, fonts }
          setComp(c)
          setFailed(false)
          // then the rest of it, and then what other texts will need
          void complete(c, 1).then(() => {
            clearTimeout(later.current)
            later.current = setTimeout(() => id === seq.current && void stock(lettersIn(c)), 12000)
          })
        } catch {
          if (id !== seq.current) return
          // rather no picture than that of another text
          made.current = null
          setComp(null)
          setFailed(true)
        } finally {
          if (id === seq.current) setBusy(false)
        }
      },
      wait,
    )
    return () => clearTimeout(t)
  }, [content, settings, docId, date, late, fonts, shown])
  // Only a photograph that has come is worth another picture: each new one makes
  // the files to save anew. One that is lost for good is asked for less and less.
  useEffect(() => {
    const unread = unreadImages(comp?.content ?? '')
    if (!unread.length) return
    let t: ReturnType<typeof setTimeout>
    let over = false
    const look = (wait: number) => {
      t = setTimeout(async () => {
        const come = await readAgain(unread, getImageBlob)
        if (over) return
        if (come) setLate((n) => n + 1)
        else look(wait * 2)
      }, wait)
    }
    look(5000)
    return () => {
      over = true
      clearTimeout(t)
    }
  }, [comp])
  return { comp, busy, failed }
}

/** Phones, upright or on their side. */
export const PHONE = '(max-width: 600px), (max-width: 960px) and (max-height: 520px) and (orientation: landscape)'

export function useMedia(query: string) {
  const [m, setM] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return m
}

/** The width inside an element; while it is not shown, the one it had. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => e.contentRect.width && setW(Math.floor(e.contentRect.width)))
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

// ── toasts ──
interface Toast {
  id: number
  text: string
  action?: { label: string; run: () => void }
}
export const useToast = create<{ toast: Toast | null; show: (text: string, action?: Toast['action']) => void; hide: () => void }>(
  (set) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let id = 0
    return {
      toast: null,
      show(text, action) {
        clearTimeout(timer)
        set({ toast: { id: ++id, text, action } })
        timer = setTimeout(() => set({ toast: null }), action ? 8000 : Math.max(2600, text.length * 150))
      },
      hide: () => set({ toast: null }),
    }
  },
)

/** Say what was done to the text, with a way back for as long as nothing else has been done to it. */
export function sayDone(text: string, undo: string) {
  const { doc } = useDocs.getState()
  useToast.getState().show(text, { label: undo, run: () => step('undo') })
  const { toast } = useToast.getState()
  const off = useDocs.subscribe((s) => {
    if (s.doc?.id === doc?.id && s.doc?.content === doc?.content && s.doc?.settings === doc?.settings) return
    off()
    if (useToast.getState().toast === toast) useToast.getState().hide()
  })
}

// ── light / dark for the app itself ──
export type Scheme = 'system' | 'light' | 'dark'
export const useScheme = create<{ scheme: Scheme; set: (s: Scheme) => void }>((set) => ({
  scheme: (local.get('lc.scheme') as Scheme) || 'system',
  set(scheme) {
    local.set('lc.scheme', scheme)
    set({ scheme })
  },
}))

export function useApplyScheme() {
  const scheme = useScheme((s) => s.scheme)
  const prefersDark = useMedia('(prefers-color-scheme: dark)')
  const dark = scheme === 'dark' || (scheme === 'system' && prefersDark)
  useEffect(() => {
    document.documentElement.dataset.scheme = dark ? 'dark' : 'light'
  }, [dark])
}

/**
 * Follow the visible part of the screen. On iPhones the keyboard covers the
 * page instead of shrinking it, so the app is sized to what is left and the
 * formatting bar ends up right above the keys. `data-kb` marks the keyboard
 * as up.
 */
export function useVisibleHeight() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const fit = () => {
      root.style.setProperty('--vvh', `${Math.round(vv.height)}px`)
      root.toggleAttribute('data-kb', window.innerHeight - vv.height > 120)
      // iOS scrolls the whole page to reach the caret; the editor scrolls itself
      if (window.scrollY) window.scrollTo(0, 0)
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => {
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
      root.style.removeProperty('--vvh')
      root.removeAttribute('data-kb')
    }
  }, [])
}
