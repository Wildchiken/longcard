// Collects the strips of a picture and packs them. For a long page the packing
// takes half a second, in which Safari would not answer a tap.

/** A new picture, a strip of it, or: pack it. */
export type Order = { width: number; height: number } | { strip: ImageBitmap; y: number } | { type: string; quality?: number }

const canvas = new OffscreenCanvas(1, 1)
const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!

/** Every order gets its answer: true, the picture, or false if there will be none. */
onmessage = async ({ data }: MessageEvent<Order>) => {
  let answer: boolean | Blob = true
  try {
    if ('strip' in data) {
      ctx.drawImage(data.strip, 0, data.y)
      data.strip.close()
    } else if ('width' in data) {
      canvas.width = data.width
      canvas.height = data.height
    } else answer = await canvas.convertToBlob(data)
  } catch {
    answer = false
  }
  postMessage(answer)
}
