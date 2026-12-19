import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { crc32, encodePng } from '../png'

async function bytes(b: Blob) {
  return new Uint8Array(await b.arrayBuffer())
}

describe('encodePng', () => {
  it('writes a valid PNG from strips', async () => {
    const W = 7
    const H = 11
    const px = (x: number, y: number) => [(x * 30) % 256, (y * 20) % 256, (x * y) % 256]
    const blob = await encodePng(W, H, 3, (y0, h) => {
      const out = new Uint8ClampedArray(W * h * 4)
      for (let y = 0; y < h; y++)
        for (let x = 0; x < W; x++) {
          const [r, g, b] = px(x, y0 + y)
          out.set([r, g, b, 255], (y * W + x) * 4)
        }
      return out
    })
    const data = await bytes(blob)
    expect(Array.from(data.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])

    // walk the chunks, check CRCs, collect IDAT
    const dv = new DataView(data.buffer)
    let off = 8
    const idat: Uint8Array[] = []
    const types: string[] = []
    while (off < data.length) {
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

    // undo the Up filter and compare pixels
    const raw = inflateSync(Buffer.concat(idat))
    const stride = W * 3 + 1
    let prev = new Uint8Array(W * 3)
    for (let y = 0; y < H; y++) {
      expect(raw[y * stride]).toBe(2)
      const row = new Uint8Array(W * 3)
      for (let i = 0; i < W * 3; i++) row[i] = (raw[y * stride + 1 + i] + prev[i]) & 0xff
      for (let x = 0; x < W; x++) expect(Array.from(row.slice(x * 3, x * 3 + 3))).toEqual(px(x, y))
      prev = row
    }
  })
})
