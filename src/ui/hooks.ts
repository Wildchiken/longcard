import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { compose, type Composition } from '../engine/render'
import type { DocSettings } from '../engine/types'
import { getImageBlob } from '../store/db'

export function hashString(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Lay out a document whenever it changes; keeps the last result while working. */
export function useComposition(content: string, settings: DocSettings, docId: string, date: number, delay = 140) {
  const [comp, setComp] = useState<Composition | null>(null)
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)
  useEffect(() => {
    const id = ++seq.current
    setBusy(true)
    const t = setTimeout(async () => {
      try {
        const c = await compose(content, settings, { date, seed: hashString(docId), resolveBlob: getImageBlob })
        if (id === seq.current) setComp(c)
      } finally {
        if (id === seq.current) setBusy(false)
      }
    }, delay)
    return () => clearTimeout(t)
  }, [content, settings, docId, date, delay])
  return { comp, busy }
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

export function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
    ro.observe(el)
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
    return {
      toast: null,
      show(text, action) {
        clearTimeout(timer)
        set({ toast: { id: Date.now(), text, action } })
        timer = setTimeout(() => set({ toast: null }), action ? 8000 : Math.max(2600, text.length * 150))
      },
      hide: () => set({ toast: null }),
    }
  },
)

// ── light / dark for the app itself ──
export type Scheme = 'system' | 'light' | 'dark'
export const useScheme = create<{ scheme: Scheme; set: (s: Scheme) => void }>((set) => ({
  scheme: (localStorage.getItem('lc.scheme') as Scheme) || 'system',
  set(scheme) {
    localStorage.setItem('lc.scheme', scheme)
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
