import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../engine/types'

const compose = vi.hoisted(() => vi.fn())
vi.mock('../../engine/render', () => ({ compose, complete: async () => true, lettersIn: () => new Map() }))
import { ErrorBoundary } from '../ErrorBoundary'
import { useComposition } from '../hooks'

let box: HTMLElement
let root: ReturnType<typeof createRoot>
const show = (ui: React.ReactNode) => act(async () => root.render(ui))
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  root = createRoot((box = document.createElement('div')))
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function Page({ text }: { text: string }) {
  const { comp, busy, failed } = useComposition(text, DEFAULT_SETTINGS, text, 0, true)
  return `${comp?.content ?? 'none'} ${busy ? 'busy' : 'still'} ${failed ? 'failed' : 'fine'}`
}

it('shows no picture of another text when one cannot be laid out', async () => {
  compose.mockImplementation(async (content: string) => {
    if (content === 'bad') throw new Error('no')
    return { content }
  })
  const wait = () => act(async () => void (await vi.advanceTimersByTimeAsync(200)))
  await show(<Page text="one" />)
  await wait()
  expect(box.textContent).toBe('one still fine')
  await show(<Page text="bad" />)
  await wait()
  expect(box.textContent).toBe('none still failed')
  await show(<Page text="two" />)
  await wait()
  expect(box.textContent).toBe('two still fine')
})

it('puts something else where a part of the page breaks, until there is something new to show', async () => {
  const Part = ({ ok }: { ok: boolean }) => {
    if (!ok) throw new Error('no')
    return 'drawn'
  }
  const page = (ok: boolean, again: number) => (
    <ErrorBoundary again={again} instead="broken">
      <Part ok={ok} />
    </ErrorBoundary>
  )
  await show(page(false, 1))
  expect(box.textContent).toBe('broken')
  await show(page(true, 1))
  expect(box.textContent).toBe('broken')
  await show(page(true, 2))
  expect(box.textContent).toBe('drawn')
})
