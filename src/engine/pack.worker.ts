// Collects the strips of a picture and packs them. For a long page the packing
// takes half a second, in which Safari would not answer a tap.

/** A whole card to pack; or a new picture, a strip of it, and: pack it. */
export type Order = { card: ImageBitmap; type: string; quality?: number } | { width: number; height: number } | { strip: ImageBitmap; y: number } | { type: string; quality?: number }

const canvas = new OffscreenCanvas(1, 1)
const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!

/** Handed over like this instead of drawn, a card stays without a fourth
 *  channel, which would make the PNGs of Chrome a sixth larger. */
function canvasOf(card: ImageBitmap) {
  const canvas = new OffscreenCanvas(card.width, card.height)
  try {
    canvas.getContext('bitmaprenderer')!.transferFromImageBitmap(card)
  } catch {
    canvas.getContext('2d', { alpha: false })!.drawImage(card, 0, 0)
  }
  return canvas
}

/** Every order gets its answer: true, the picture, or false if there will be none. */
onmessage = async ({ data }: MessageEvent<Order>) => {
  let answer: boolean | Blob = true
  try {
    if ('card' in data) answer = await canvasOf(data.card).convertToBlob(data)
    else if ('strip' in data) {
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
