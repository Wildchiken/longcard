import { Zlib } from 'fflate'

// A streaming PNG encoder. Very long images are taller than any canvas a
// phone will allocate, so we paint them in strips and compress row by row.

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(parts: Uint8Array[]): number {
  let c = 0xffffffff
  for (const p of parts) for (let i = 0; i < p.length; i++) c = CRC_TABLE[(c ^ p[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(12 + data.length)
  const dv = new DataView(out.buffer)
  dv.setUint32(0, data.length)
  const tb = new TextEncoder().encode(type)
  out.set(tb, 4)
  out.set(data, 8)
  dv.setUint32(8 + data.length, crc32([tb, data]))
  return out
}

/**
 * Encode an opaque RGB PNG.
 * `strip(y, h)` returns RGBA pixels for rows y..y+h of the final image.
 */
export async function encodePng(
  width: number,
  height: number,
  stripHeight: number,
  strip: (y: number, h: number) => Promise<Uint8ClampedArray> | Uint8ClampedArray,
  onProgress?: (p: number) => void,
): Promise<Blob> {
  const parts: BlobPart[] = []
  parts.push(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]))
  const ihdr = new Uint8Array(13)
  const dv = new DataView(ihdr.buffer)
  dv.setUint32(0, width)
  dv.setUint32(4, height)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // RGB
  parts.push(chunk('IHDR', ihdr))

  const idat: Uint8Array[] = []
  const z = new Zlib({ level: 6 })
  z.ondata = (d) => idat.push(d)

  const rowLen = width * 3 + 1
  let prev = new Uint8Array(width * 3)
  for (let y = 0; y < height; y += stripHeight) {
    const h = Math.min(stripHeight, height - y)
    const rgba = await strip(y, h)
    const out = new Uint8Array(rowLen * h)
    for (let r = 0; r < h; r++) {
      const cur = new Uint8Array(width * 3)
      for (let x = 0, si = r * width * 4, di = 0; x < width; x++, si += 4, di += 3) {
        cur[di] = rgba[si]
        cur[di + 1] = rgba[si + 1]
        cur[di + 2] = rgba[si + 2]
      }
      // "Up" filter: smooth paper and flat colour compress far better
      const o = r * rowLen
      out[o] = 2
      for (let i = 0; i < cur.length; i++) out[o + 1 + i] = (cur[i] - prev[i]) & 0xff
      prev = cur
    }
    z.push(out, false)
    onProgress?.(Math.min(1, (y + h) / height))
    await new Promise((r) => setTimeout(r, 0))
  }
  z.push(new Uint8Array(0), true)

  // split IDAT into reasonable chunks
  let total = 0
  for (const d of idat) total += d.length
  const all = new Uint8Array(total)
  let off = 0
  for (const d of idat) {
    all.set(d, off)
    off += d.length
  }
  const CH = 1 << 20
  for (let i = 0; i < all.length; i += CH) parts.push(chunk('IDAT', all.slice(i, i + CH)))
  parts.push(chunk('IEND', new Uint8Array(0)))
  return new Blob(parts, { type: 'image/png' })
}
