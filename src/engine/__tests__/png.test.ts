import { inflateSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { crc32, encodePng } from '../png'

/** RGBA pixels of rows y0..y0+h of a picture. */
const rows = (w: number, px: (x: number, y: number) => number[]) => (y0: number, h: number) => {
  const out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.set([...px(x, y0 + y), 255], (y * w + x) * 4)
  return out
}

/** Read a PNG again: its rows as RGB, and the filter every row was given. */
async function read(blob: Blob, w: number, h: number) {
  const data = new Uint8Array(await blob.arrayBuffer())
  expect(Array.from(data.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
  const dv = new DataView(data.buffer)
  const idat: Uint8Array[] = []
  const types: string[] = []
  for (let off = 8; off < data.length; ) {
    const len = dv.getUint32(off)
    const type = new TextDecoder().decode(data.slice(off + 4, off + 8))
    const body = data.slice(off + 8, off + 8 + len)
    expect(dv.getUint32(off + 8 + len)).toBe(crc32([data.slice(off + 4, off + 8), body]))
    types.push(type)
    if (type === 'IDAT') idat.push(body)
    off += 12 + len
  }
  expect(types[0]).toBe('IHDR')
  expect(types[types.length - 1]).toBe('IEND')
  expect([dv.getUint32(16), dv.getUint32(20)]).toEqual([w, h])
  const raw = inflateSync(Buffer.concat(idat))
  const stride = w * 3 + 1
  expect(raw.length).toBe(stride * h)
  const rgb = new Uint8Array(w * 3 * h)
  const filters: number[] = []
  for (let y = 0; y < h; y++) {
    const up = raw[y * stride] === 2
    filters.push(raw[y * stride])
    for (let i = 0; i < w * 3; i++) rgb[y * w * 3 + i] = raw[y * stride + 1 + i] + (up && y ? rgb[(y - 1) * w * 3 + i] : 0)
  }
  return { rgb, filters: new Set(filters) }
}

afterEach(() => vi.unstubAllGlobals())

for (const native of [true, false])
  describe(native ? "encodePng with the browser's compressor" : 'encodePng with fflate', () => {
    const encode = (w: number, h: number, px: (x: number, y: number) => number[], step = async (_: number) => {}) => {
      if (!native) vi.stubGlobal('CompressionStream', undefined)
      expect(typeof CompressionStream).toBe(native ? 'function' : 'undefined')
      return encodePng(w, h, rows(w, px), step)
    }

    it('gives every pixel back, whichever filter its row was given', async () => {
      const W = 300
      const H = 2400 // several strips
      // writing above, a photograph in the middle, writing below
      const px = (x: number, y: number) =>
        y > 900 && y < 1700 ? [(x * 7 + y * 3) % 256, (x * y) % 256, (x + y * 11) % 256] : (x >> 3) % 5 && y % 9 ? [250, 248, 240] : [30, 30, 34]
      const { rgb, filters } = await read(await encode(W, H, px), W, H)
      expect(filters).toEqual(new Set([0, 2]))
      expect(Buffer.compare(rgb, Uint8Array.from({ length: W * H * 3 }, (_, i) => px(Math.floor(i / 3) % W, Math.floor(i / 3 / W))[i % 3]))).toBe(0)
    })

    it('writes the smallest pictures too', async () => {
      const px = (x: number, y: number) => [(x * 30) % 256, (y * 20) % 256, (x * y) % 256]
      for (const [w, h] of [[1, 1], [7, 11]]) {
        const { rgb } = await read(await encode(w, h, px), w, h)
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) expect(Array.from(rgb.slice((y * w + x) * 3, (y * w + x) * 3 + 3))).toEqual(px(x, y))
      }
    })

    it('tells how far it is, and stops when told to', async () => {
      const told: number[] = []
      await encode(300, 2400, () => [9, 9, 9], async (p) => void told.push(p))
      expect(told.length).toBeGreaterThan(1)
      expect(told.at(-1)).toBe(1)
      let steps = 0
      await expect(encode(300, 2400, () => [9, 9, 9], async () => { steps++; throw new Error('stop') })).rejects.toThrow('stop')
      expect(steps).toBe(1)
    })
  })
