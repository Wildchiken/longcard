import { useEffect, useMemo, useState } from 'react'
import type { Composition } from '../engine/render'
import { dataUrl, mustHold, type ExportFormat } from '../engine/share'
import { useDocs } from '../store/docs'

// Everything the save sheet needs to know, and nothing about how it looks.
// The files are made as soon as it opens, and again when a choice changes, so
// that saving is one tap. (Sharing needs the tap itself: it cannot wait for
// the files to be made after it.)

/** Something to tell about the files. */
export type Note =
  /** so long that it is smaller than asked for: this many times 1080 pixels across */
  | { kind: 'scale'; scale: number }
  /** so long that one page becomes this many files */
  | { kind: 'parts'; n: number }
  /** some letters are in the system's font */
  | { kind: 'fonts' }

export interface Export {
  /** there when `state` is 'ready', and always of the text and the choices as they are now */
  files: File[] | null
  state: 'working' | 'ready' | 'failed'
  /** from 0 to 1 */
  progress: number
  /** how many files there will be; known soon, before they are made */
  parts: number | null
  /** the first two kinds are known as soon as `parts` is */
  notes: Note[]
  /** Pictures to press and hold, as addresses for <img>, in browsers that can
   *  neither share nor download (see `mustHold`). null everywhere else. They
   *  are always JPEG, whatever format was asked for. */
  hold: string[] | null
  retry: () => void
}

type Made = Pick<Export, 'files' | 'parts' | 'notes' | 'hold'> & { job: object; failed?: boolean }

export function useExport(comp: Composition, title: string, format: ExportFormat, scale: number): Export {
  // a change is in the document at once, and in the composition a moment later
  const current = useDocs((s) => s.doc?.content === comp.content && s.doc.settings === comp.settings)
  const [tries, setTries] = useState(0)
  const job = useMemo(() => ({ comp, title, format, scale, tries }), [comp, title, format, scale, tries])
  const [made, setMade] = useState<Made | null>(null)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (!current) return
    const stop = new AbortController()
    const { signal } = stop
    const { comp, title } = job
    const held = mustHold()
    const format = held ? 'jpeg' : job.format
    const scale = held ? Math.min(2, job.scale) : job.scale
    setMade(null)
    setProgress(0)

    const run = async () => {
      const { exportComposition, planExport } = await import('../engine/export')
      const plan = planExport(comp, format, scale)
      const notes: Note[] = []
      if (plan.files > comp.pages.length) notes.push({ kind: 'parts', n: plan.files })
      if (plan.scale < scale) notes.push({ kind: 'scale', scale: plan.scale })
      const soon = { job, files: null, parts: plan.files, notes, hold: null }
      if (!signal.aborted) setMade(soon)
      // let the sheet open, and whoever is typing go on
      await new Promise((r) => setTimeout(r, 350))
      signal.throwIfAborted()
      const r = await exportComposition(comp, { format, scale, title, signal }, (p) => signal.aborted || setProgress(Math.floor(p * 100) / 100))
      const hold = held ? await Promise.all(r.files.map(dataUrl)) : null
      if (!signal.aborted) setMade({ ...soon, files: r.files, hold, notes: r.fallback ? [...notes, { kind: 'fonts' }] : notes })
    }
    run().catch(() => signal.aborted || setMade({ job, files: null, parts: null, notes: [], hold: null, failed: true }))
    return () => stop.abort()
  }, [job, current])

  const now = current && made?.job === job ? made : null
  return {
    files: now?.files ?? null,
    state: now?.failed ? 'failed' : now?.files ? 'ready' : 'working',
    progress: now ? progress : 0,
    parts: now?.parts ?? null,
    notes: now?.notes ?? [],
    hold: now?.hold ?? null,
    retry: () => setTries((n) => n + 1),
  }
}
