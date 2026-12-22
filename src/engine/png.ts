import { Zlib } from 'fflate'

// A streaming PNG encoder. Very long images are taller than any canvas a
// phone will allocate, so they are painted in strips, and every strip is
// packed as soon as it is there.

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

/** Packs bytes the way a PNG wants them and hands over the pieces. The browser's
 *  own compressor takes a third of the time that one written in JavaScript does. */
function packer(out: (piece: Uint8Array) => void): { add: (bytes: Uint8Array<ArrayBuffer>) => Promise<void>; end: () => Promise<void> } {
  if (typeof CompressionStream === 'undefined') {
    const z = new Zlib({ level: 6 }, out)
    return { add: async (b) => z.push(b), end: async () => z.push(new Uint8Array(0), true) }
  }
  const { readable, writable } = new CompressionStream('deflate')
  const writer = writable.getWriter()
  const read = readable.pipeTo(new WritableStream({ write: out }))
  return { add: (b) => writer.write(b), end: () => writer.close().then(() => read) }
}

/** Rows that are filtered alike. */
const BLOCK = 32

/** Is there a photograph in these rows? Told from how many colours a few of the pixels have. */
function photographed(px: Uint32Array, width: number, from: number, to: number) {
  const colours = new Set<number>()
  let n = 0
  for (let y = from; y < to; y += 4) for (let i = y * width + (y % 7), end = (y + 1) * width; i < end; i += 8, n++) colours.add(px[i])
  return colours.size > n * 0.1
}

/**
 * Encode an opaque RGB PNG.
 * `strip(y, h)` returns RGBA pixels for rows y..y+h of the final image. After
 * every strip `step` hears how far it is; it may take its time, and stops the
 * work by throwing.
 */
export async function encodePng(
  width: number,
  height: number,
  strip: (y: number, h: number) => Uint8ClampedArray,
  step: (done: number) => Promise<void>,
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

  const pack = packer((piece) => parts.push(chunk('IDAT', piece)))
  const rowLen = width * 3 + 1
  // about half a MB: Chrome packs photographs on the page's own time, a hundredth of a second for so much
  const rows = BLOCK * Math.max(1, Math.floor(500_000 / rowLen / BLOCK))
  const out = new Uint8Array(rowLen * Math.min(rows, height))
  let above: Uint8ClampedArray = new Uint8ClampedArray(width * 4)
  for (let y = 0; y < height; y += rows) {
    const h = Math.min(rows, height - y)
    const px = strip(y, h)
    const whole = new Uint32Array(px.buffer)
    let o = 0
    let up = false
    for (let r = 0; r < h; r++) {
      // Drawn pages pack best as they are, a quarter smaller than with any
      // filter. Photographs need one, or they come out twice as large: "Up",
      // every pixel as the difference from the one above it.
      if (r % BLOCK === 0) up = photographed(whole, width, r, Math.min(r + BLOCK, h))
      out[o++] = up ? 2 : 0
      let p = r * width * 4
      const end = p + width * 4
      if (up) {
        const before = r ? px : above
        for (let b = r ? p - width * 4 : 0; p < end; p += 4, b += 4) {
          out[o++] = px[p] - before[b]
          out[o++] = px[p + 1] - before[b + 1]
          out[o++] = px[p + 2] - before[b + 2]
        }
      } else
        for (; p < end; p += 4) {
          out[o++] = px[p]
          out[o++] = px[p + 1]
          out[o++] = px[p + 2]
        }
    }
    above = px.subarray((h - 1) * width * 4)
    await pack.add(out.subarray(0, o))
    await step((y + h) / height)
  }
  await pack.end()
  parts.push(chunk('IEND', new Uint8Array(0)))
  return new Blob(parts, { type: 'image/png' })
}
