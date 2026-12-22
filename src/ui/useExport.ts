import { useEffect, useMemo, useState } from 'react'
import type { Composition } from '../engine/render'
import type { ExportFormat } from '../engine/share'
import { useDocs } from '../store/docs'

// TEMPORARY: stands in for the version of the export branch, same interface
export type Note = { kind: 'scale'; scale: number } | { kind: 'parts'; n: number } | { kind: 'fonts' }
export interface Export {
  files: File[] | null
  state: 'working' | 'ready' | 'failed'
  progress: number
  parts: number | null
  notes: Note[]
  hold: string[] | null
  retry: () => void
}
export function useExport(comp: Composition, title: string, format: ExportFormat, scale: number): Export {
  const current = useDocs((s) => s.doc?.content === comp.content && s.doc.settings === comp.settings)
  const [tries, setTries] = useState(0)
  const job = useMemo(() => ({ comp, title, format, scale, tries }), [comp, title, format, scale, tries])
  const [made, setMade] = useState<{ job: object; files: File[] | null; failed?: boolean } | null>(null)
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    if (!current) return
    let live = true
    setMade(null)
    setProgress(0)
    const timer = setTimeout(async () => {
      try {
        const { exportComposition } = await import('../engine/export')
        const r = await exportComposition(comp, { format, scale, title }, (p) => live && setProgress(p))
        if (live) setMade({ job, files: r.files })
      } catch {
        if (live) setMade({ job, files: null, failed: true })
      }
    }, 350)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [job, current]) // eslint-disable-line react-hooks/exhaustive-deps
  const now = current && made?.job === job ? made : null
  return { files: now?.files ?? null, state: now?.failed ? 'failed' : now?.files ? 'ready' : 'working', progress, parts: null, notes: [], hold: null, retry: () => setTries((n) => n + 1) }
}
