/** Keep the print scale when a saved PNG is opened in a desktop layout app.
 * Browsers normally tag all canvas images as 96 dpi, even 3508-pixel A4s. */
export function density(png: Uint8Array, dpi: number): Uint8Array<ArrayBuffer> {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a) throw new Error('Invalid PNG')
  const chunk = new Uint8Array(21)
  const info = new DataView(chunk.buffer)
  info.setUint32(0, 9)
  info.setUint32(4, 0x70485973) // pHYs
  info.setUint32(8, Math.round(dpi / 0.0254))
  info.setUint32(12, Math.round(dpi / 0.0254))
  info.setUint8(16, 1)
  let crc = 0xffffffff
  for (const c of chunk.subarray(4, 17)) {
    crc ^= c
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  info.setUint32(17, (crc ^ 0xffffffff) >>> 0)
  let at = 8
  for (; at < png.length - 8;) {
    const name = view.getUint32(at + 4)
    if (name === 0x70485973 || name === 0x49444154) break
    at += 12 + view.getUint32(at)
  }
  const skip = view.getUint32(at + 4) === 0x70485973 ? 12 + view.getUint32(at) : 0
  const output = new Uint8Array(png.length + 21 - skip)
  output.set(png.subarray(0, at))
  output.set(chunk, at)
  output.set(png.subarray(at + skip), at + 21)
  return output
}
