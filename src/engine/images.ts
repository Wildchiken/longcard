import type { ImageInfo } from './types'

// Decoded images, keyed by the src written in the Markdown.
// `lc:<id>` points at an image stored locally in IndexedDB.

interface Entry {
  source: CanvasImageSource
  info: ImageInfo
}

const decoded = new Map<string, Entry>()
const failed = new Set<string>()
const pending = new Map<string, Promise<void>>()

export type BlobResolver = (id: string) => Promise<Blob | undefined>

export function imageInfo(src: string): ImageInfo | undefined {
  return decoded.get(src)?.info
}

export function imageSource(src: string): CanvasImageSource | undefined {
  return decoded.get(src)?.source
}

function loadElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    // without CORS the canvas would be tainted and could not be exported
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image failed: ' + url))
    img.src = url
  })
}

async function load(src: string, resolveBlob: BlobResolver) {
  try {
    let source: CanvasImageSource
    let w: number
    let h: number
    if (src.startsWith('lc:')) {
      const blob = await resolveBlob(src.slice(3))
      if (!blob) throw new Error('missing')
      const bmp = await createImageBitmap(blob)
      source = bmp
      w = bmp.width
      h = bmp.height
    } else {
      const img = await loadElement(src)
      source = img
      w = img.naturalWidth
      h = img.naturalHeight
    }
    decoded.set(src, { source, info: { width: w, height: h } })
  } catch {
    failed.add(src)
  }
}

/** Look again for images that were missing, after a backup brought them back. */
export function retryFailedImages() {
  failed.clear()
}

/** Decode every image of a document. Resolves when all are ready or failed. */
export async function loadImages(srcs: string[], resolveBlob: BlobResolver): Promise<boolean> {
  let changed = false
  await Promise.all(
    srcs.map((src) => {
      if (decoded.has(src) || failed.has(src)) return
      let p = pending.get(src)
      if (!p) {
        p = load(src, resolveBlob).finally(() => pending.delete(src))
        pending.set(src, p)
      }
      changed = true
      return p
    }),
  )
  return changed
}
