import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Composition } from '../../engine/render'
import type { ExportFormat } from '../../engine/share'
import { DEFAULT_SETTINGS, type DocSettings } from '../../engine/types'
import { useDocs } from '../../store/docs'
import { useExport, type Export } from '../useExport'

interface Work {
  comp: Composition
  opts: { format: ExportFormat; plan: { scale: number }; title: string; signal: AbortSignal }
  progress: (p: number) => void
  done: (r: { files: File[]; scale: number; fallback: boolean }) => void
  fail: (e: Error) => void
}
const work: Work[] = []
let plan = { files: 1, scale: 3 }
vi.mock('../../engine/export', () => ({
  // no smaller than asked for, unless a test says so
  planExport: (_: Composition, __: ExportFormat, scale: number) => ({ files: plan.files, scale: Math.min(plan.scale, scale) }),
  exportComposition: (comp: Composition, opts: Work['opts'], progress: Work['progress']) =>
    new Promise((done, fail) => work.push({ comp, opts, progress, done, fail })),
}))

const settings: DocSettings = { ...DEFAULT_SETTINGS }
const compOf = (content: string, s = settings) => ({ content, settings: s, pages: [{}] }) as unknown as Composition
const setDoc = (content: string, s = settings) => useDocs.setState({ doc: { id: 'a', title: content, content, settings: s, createdAt: 1, updatedAt: 1 } })
const file = (name: string) => new File(['x'], name, { type: 'image/jpeg' })

let now: Export
let root: Root
function Sheet(p: { comp: Composition; format?: ExportFormat; scale?: number }) {
  now = useExport(p.comp, '标题', p.format ?? 'png', p.scale ?? 2)
  return null
}
const show = (p: Parameters<typeof Sheet>[0]) => act(async () => root.render(<Sheet {...p} />))
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const last = () => work[work.length - 1]

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  work.length = 0
  plan = { files: 1, scale: 3 }
  root = createRoot(document.createElement('div'))
  setDoc('面馆')
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useExport', () => {
  it('starts by itself after a short pause, and hands over the files', async () => {
    await show({ comp: compOf('面馆') })
    expect(now).toMatchObject({ state: 'working', files: null, progress: 0 })
    await wait(300)
    expect(work).toHaveLength(0)
    await wait(100)
    expect(work).toHaveLength(1)
    await act(async () => last().progress(0.426))
    expect(now.progress).toBe(0.42)
    const files = [file('a.png')]
    await act(async () => last().done({ files, scale: 2, fallback: false }))
    expect(now).toMatchObject({ state: 'ready', files, notes: [], hold: null })
  })

  it('tells beforehand how many files there will be, and what is different about them', async () => {
    plan = { files: 3, scale: 1.125 }
    await show({ comp: compOf('面馆') })
    await wait(50)
    expect(work).toHaveLength(0)
    expect(now).toMatchObject({ state: 'working', parts: 3, notes: [{ kind: 'parts', n: 3 }, { kind: 'scale', scale: 1.125 }] })
    await wait(400)
    // what is made is what was told
    expect(last().opts.plan).toEqual(plan)
    await act(async () => last().done({ files: [file('a')], scale: 1.125, fallback: true }))
    expect(now.notes.map((n) => n.kind)).toEqual(['parts', 'scale', 'fonts'])
  })

  it('takes the files back the moment the text or a setting changes', async () => {
    const comp = compOf('面馆')
    await show({ comp })
    await wait(400)
    await act(async () => last().done({ files: [file('a')], scale: 2, fallback: false }))
    expect(now.state).toBe('ready')
    // the text is new, its composition is not there yet
    await act(async () => setDoc('面馆，后来关了'))
    expect(now).toMatchObject({ state: 'working', files: null })
    await wait(1000)
    expect(work).toHaveLength(1)
    await show({ comp: compOf('面馆，后来关了') })
    expect(now.files).toBe(null)
    await wait(400)
    expect(work).toHaveLength(2)
    // the same for a setting, and for another format
    await act(async () => setDoc('面馆，后来关了', { ...settings, watermark: '阿木' }))
    expect(now.files).toBe(null)
    expect(work[1].opts.signal.aborted).toBe(true)
  })

  it('stops the work when a choice changes and when the sheet closes, and forgets what it made', async () => {
    const comp = compOf('面馆')
    await show({ comp })
    await wait(400)
    await show({ comp, format: 'jpeg' })
    expect(work[0].opts.signal.aborted).toBe(true)
    await act(async () => work[0].progress(0.9))
    await act(async () => work[0].done({ files: [file('old')], scale: 2, fallback: false }))
    expect(now).toMatchObject({ state: 'working', files: null, progress: 0 })
    await wait(400)
    expect(last().opts.format).toBe('jpeg')
    await act(async () => root.render(null))
    expect(work[1].opts.signal.aborted).toBe(true)
  })

  it('says when it went wrong, and starts again when asked to', async () => {
    await show({ comp: compOf('面馆') })
    await wait(400)
    await act(async () => last().fail(new Error('encode failed')))
    expect(now).toMatchObject({ state: 'failed', files: null })
    await act(async () => now.retry())
    expect(now.state).toBe('working')
    await wait(400)
    expect(work).toHaveLength(2)
    await act(async () => last().done({ files: [file('a')], scale: 2, fallback: false }))
    expect(now.state).toBe('ready')
  })

  it('gives JPEGs to press and hold inside WeChat, whatever was chosen', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone) Mobile/15E148 MicroMessenger/8.0.60' })
    await show({ comp: compOf('面馆'), format: 'pdf', scale: 3 })
    await wait(400)
    expect(last().opts).toMatchObject({ format: 'jpeg', plan: { scale: 2 } })
    vi.useRealTimers()
    await act(async () => {
      last().done({ files: [file('a'), file('b')], scale: 2, fallback: false })
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(now.state).toBe('ready')
    expect(now.hold).toHaveLength(2)
    expect(now.hold![0]).toMatch(/^data:image\/jpeg;base64,/)
  })
})
