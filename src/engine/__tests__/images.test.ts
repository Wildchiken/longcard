import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const made: { width: number; height: number; close: () => void; closed: boolean }[] = []
const bitmap = (width: number, height: number) => {
  const b = { width, height, closed: false, close: () => (b.closed = true) }
  made.push(b)
  return b
}
const open = () => made.filter((b) => !b.closed).map((b) => b.width)
const load = () => import('../images')
const photo = async () => new Blob(['x'])

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  made.length = 0
  vi.stubGlobal('createImageBitmap', async (_: unknown, o?: { resizeWidth: number; resizeHeight: number }) => (o ? bitmap(o.resizeWidth, o.resizeHeight) : bitmap(2000, 1500)))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('keeps the photographs of the open text and lets those of others go', async () => {
  const { imageInfo, loadImages, openImages } = await load()
  openImages('![](lc:a)')
  await loadImages(['lc:a'], photo)
  openImages('![](lc:b)')
  await loadImages(['lc:b'], photo)
  expect(open()).toEqual([2000, 2000])
  await vi.advanceTimersByTimeAsync(12_000)
  expect(open()).toEqual([2000])
  expect([imageInfo('lc:a'), imageInfo('lc:b')?.width]).toEqual([undefined, 2000])
})

it('makes small copies for thumbnails, and never shows them in the text itself', async () => {
  const { imageInfo, imageSource, loadImages, openImages } = await load()
  openImages('something else')
  await loadImages(['lc:a', 'lc:b'], photo)
  expect(imageInfo('lc:a')).toEqual({ width: 800, height: 600 })
  expect(open()).toEqual([800, 800])
  openImages('![](lc:a?w=50)')
  // a thumbnail asks at the same moment
  await Promise.all([loadImages(['lc:a'], photo), loadImages(['lc:a'], photo)])
  expect((imageSource('lc:a') as ImageBitmap).width).toBe(2000)
  expect(open()).toEqual([800, 2000])
})

it('asks again for a photograph that could not be read, not for one that is broken', async () => {
  const { imageInfo, loadImages, openImages, readAgain, retryFailedImages, unreadImages } = await load()
  const text = '![](lc:a)'
  openImages(text)
  const away = () => Promise.reject(new Error('no connection'))
  await loadImages(['lc:a'], away)
  expect(unreadImages(text)).toEqual(['lc:a'])
  expect(await readAgain(['lc:a'], away)).toBe(false)
  expect(await readAgain(['lc:a'], photo)).toBe(true)
  expect([unreadImages(text), imageInfo('lc:a')?.width]).toEqual([[], 2000])

  const decode = vi.fn(async () => Promise.reject(new Error('cannot be decoded')))
  vi.stubGlobal('createImageBitmap', decode)
  await loadImages(['lc:broken'], photo)
  await loadImages(['lc:broken'], photo)
  expect(decode).toHaveBeenCalledTimes(1)
  retryFailedImages()
  await loadImages(['lc:broken'], photo)
  expect(decode).toHaveBeenCalledTimes(2)
})
