import { getImageBlob, putImage, StoreError } from '../store/db'

// Photographs on their way into the text: made small enough, stored on this
// device, and shown.

/** wide enough for the largest picture, which is 2160 pixels wide */
const WIDE = 2160
/** more than this, and an iPhone cannot draw it */
const MOST = 16e6

export const isPicture = (f: File) => f.type.startsWith('image/') || /\.(?:jpe?g|png|gif|webp|avif|hei[cf]|bmp|svg)$/i.test(f.name)

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file)
  } catch {
    // drawings (SVG), and what only the browser's own viewer knows
    const img = new Image()
    const url = URL.createObjectURL(file)
    try {
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

/** Can something be seen through it? */
function holes(c: HTMLCanvasElement) {
  const probe = document.createElement('canvas')
  probe.width = probe.height = 48
  const ctx = probe.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(c, 0, 0, 48, 48)
  return ctx.getImageData(0, 0, 48, 48).data.some((v, i) => i % 4 === 3 && v < 250)
}

async function shrink(file: Blob): Promise<Blob> {
  const pic = await decode(file)
  try {
    const { width, height } = pic
    if (!width || !height) throw new Error('nothing in it')
    const k = Math.min(1, WIDE / width, Math.sqrt(MOST / (width * height)))
    // what every browser reads can stay as it is
    if (k === 1 && (/^image\/(?:png|gif)$/.test(file.type) || (/^image\/(?:jpeg|webp)$/.test(file.type) && file.size < 1.5e6))) return file
    const c = document.createElement('canvas')
    c.width = Math.round(width * k)
    c.height = Math.round(height * k)
    c.getContext('2d')!.drawImage(pic, 0, 0, c.width, c.height)
    // screenshots and drawings stay sharp, photographs become small
    const type = /png|gif|svg/.test(file.type) || holes(c) ? 'image/png' : 'image/jpeg'
    const small = await new Promise<Blob | null>((done) => c.toBlob(done, type, 0.9))
    c.width = c.height = 0
    return small ?? file
  } finally {
    if ('close' in pic) pic.close()
  }
}

export type Lost = 'imageBad' | 'noRoomFile' | 'notStored'

/** Keep a picture. Gives its name in the store, or why there is none. */
export async function keep(file: Blob): Promise<{ id: string } | { why: Lost }> {
  let small: Blob
  try {
    small = await shrink(file)
  } catch {
    return { why: 'imageBad' }
  }
  try {
    return { id: await putImage(small) }
  } catch (e) {
    return { why: e instanceof StoreError && e.why === 'full' ? 'noRoomFile' : 'notStored' }
  }
}

const urls = new Map<string, string>()

/** Give the pictures of a page their faces. */
export async function hydrate(root: HTMLElement) {
  let unread = false
  for (const img of Array.from(root.querySelectorAll<HTMLImageElement>('img[data-lc]'))) {
    const id = img.dataset.lc!
    if (!urls.has(id)) {
      const blob = await getImageBlob(id).catch(() => void (unread = true))
      if (!blob) continue
      urls.set(id, URL.createObjectURL(blob))
    }
    if (img.getAttribute('src') !== urls.get(id)) img.src = urls.get(id)!
  }
  // the store may be back in a moment
  if (unread) setTimeout(() => root.isConnected && void hydrate(root), 5000)
}

/** Once a picture knows its size. */
export const shown = (img: HTMLImageElement) => (img.complete && img.naturalWidth ? Promise.resolve() : new Promise<void>((done) => ['load', 'error'].forEach((e) => img.addEventListener(e, () => done(), { once: true }))))

/** The words of a file. Old Chinese ones are often not in UTF-8. */
export async function readText(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const wide = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null
  if (wide) return new TextDecoder(wide).decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('gb18030').decode(bytes)
  }
}
