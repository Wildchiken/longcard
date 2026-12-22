import { beforeEach, describe, expect, it, vi } from 'vitest'

// The connection, played by hand: each `open` hands out what the test says next.
const idb = vi.hoisted(() => ({ next: [] as unknown[], opened: 0, closed: 0 }))
vi.mock('idb', () => ({
  openDB: async () => {
    idb.opened++
    const d = idb.next.length > 1 ? idb.next.shift() : idb.next[0]
    if (d instanceof Error || d instanceof Promise) return Promise.reject(await d)
    return { close: () => idb.closed++, ...(d as object) }
  },
}))

const error = (name: string) => Object.assign(new Error(name), { name })
const no = (name: string) => () => Promise.reject(error(name))
const load = () => import('../db')

beforeEach(() => {
  vi.resetModules()
  Object.assign(idb, { next: [], opened: 0, closed: 0 })
})

describe('the database', () => {
  it('is opened again when the connection was cut, and asked once more', async () => {
    const { getImageBlob } = await load()
    const blob = new Blob(['x'])
    idb.next = [{ get: no('InvalidStateError') }, { get: async () => ({ blob }) }]
    expect(await getImageBlob('a')).toBe(blob)
    await getImageBlob('a')
    expect([idb.opened, idb.closed]).toEqual([2, 1])
  })

  it('is not asked a second time when the disk is full, and says so', async () => {
    const { putDoc } = await load()
    const put = vi.fn(no('QuotaExceededError'))
    idb.next = [{ put }]
    await expect(putDoc({} as never)).rejects.toMatchObject({ why: 'full' })
    expect(put).toHaveBeenCalledTimes(1)
  })

  it('is tried anew each time it could not be opened', async () => {
    const { listFontBlobs } = await load()
    idb.next = [error('UnknownError'), error('UnknownError'), { getAll: async () => [] }]
    await expect(listFontBlobs()).rejects.toMatchObject({ why: 'other' })
    expect(await listFontBlobs()).toEqual([])
  })

  it('is not waited for longer than four seconds', async () => {
    vi.useFakeTimers()
    const { listDocs } = await load()
    idb.next = [{ getAll: () => new Promise(() => {}) }]
    const r = expect(listDocs()).rejects.toMatchObject({ why: 'other' })
    await vi.advanceTimersByTimeAsync(4100)
    await r
    vi.useRealTimers()
  })

  it('hands out the texts it can read, though one is damaged', async () => {
    const { listDocs } = await load()
    const docs: Record<string, unknown> = { a: { id: 'a', content: '一', updatedAt: 1 }, b: { id: 'b', content: 7 }, c: { id: 'c', content: '三', updatedAt: 3 } }
    idb.next = [
      {
        getAll: no('DataError'),
        getAllKeys: async () => ['a', 'b', 'c', 'd'],
        get: async (_: string, k: string) => docs[k] ?? Promise.reject(error('DataError')),
      },
    ]
    expect((await listDocs()).map((d) => d.content)).toEqual(['三', '一'])
  })

  it('gets the bytes where it does not take a file', async () => {
    const { putImage, getImageBlob } = await load()
    let kept: { blob?: Blob } = {}
    const put = async (_: string, x: { blob?: Blob }) => (x.blob ? Promise.reject(error('UnknownError')) : (kept = x))
    idb.next = [{ put, get: async () => kept }]
    await putImage(new Blob(['abc'], { type: 'image/png' }))
    const blob = (await getImageBlob('a'))!
    expect([blob.type, await blob.text()]).toEqual(['image/png', 'abc'])
  })
})
