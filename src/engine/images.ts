import type { ImageInfo } from './types'

// Decoded images, keyed by the src written in the Markdown.
// `lc:<id>` points at an image stored locally in IndexedDB.
//
// A photograph takes some 15 MB once it is decoded. Those of the open text are
// here in full; thumbnails of other texts make do with smaller copies, and
// those go again soon after they were painted.

interface Entry {
  source: CanvasImageSource
  info: ImageInfo
  small?: boolean
  /** when somebody last wanted to paint it */
  asked: number
}

const decoded = new Map<string, Entry>()
/** nothing that can be decoded */
const failed = new Set<string>()
/** the database did not hand them out: they may be fine */
const unread = new Set<string>()
const pending = new Map<string, Promise<void>>()

export type BlobResolver = (id: string) => Promise<Blob | undefined>

const isStored = (src: string) => src.startsWith('lc:')

export function imageInfo(src: string): ImageInfo | undefined {
  return decoded.get(src)?.info
}

export function imageSource(src: string): CanvasImageSource | undefined {
  return decoded.get(src)?.source
}

let open = ''
/** The text that is open now: its photographs are needed as they are. */
export function openImages(content: string) {
  open = content
  sweep()
}

/** Those of its photographs that could not be read, though they may be there. */
export const unreadImages = (content: string) => [...unread].filter((src) => content.includes(src))

/** Try to read them again. True when one has come after all. */
export async function readAgain(srcs: string[], resolveBlob: BlobResolver) {
  await loadImages(srcs, resolveBlob)
  return srcs.some((src) => decoded.has(src) && !unread.has(src))
}

/** Try again what could not be decoded, or fetched. */
export function retryFailedImages() {
  failed.clear()
}

let sweeping: ReturnType<typeof setTimeout> | undefined
function sweep() {
  sweeping ??= setTimeout(() => {
    sweeping = undefined
    const others = [...decoded].filter(([src]) => isStored(src) && !open.includes(src))
    const idle = others.filter(([, e]) => Date.now() - e.asked > 5000)
    for (const [src, e] of idle) {
      decoded.delete(src)
      close(e)
    }
    if (idle.length < others.length) sweep()
  }, 5000)
}

const close = (e?: Entry) => (e?.source as Partial<ImageBitmap> | undefined)?.close?.()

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

/** wide enough to be set on a page just like the photograph itself */
const SMALL = 800

async function decode(blob: Blob, small: boolean): Promise<Entry> {
  let source = await createImageBitmap(blob)
  small &&= source.width > SMALL
  if (small) {
    const full = source
    source = await createImageBitmap(full, { resizeWidth: SMALL, resizeHeight: Math.round((SMALL * full.height) / full.width), resizeQuality: 'medium' })
    full.close()
  }
  return { source, info: { width: source.width, height: source.height }, small, asked: Date.now() }
}

async function loadStored(src: string, resolveBlob: BlobResolver, small: boolean) {
  const blob = await resolveBlob(src.slice(3)).catch(() => null)
  if (blob === null) return void unread.add(src)
  unread.delete(src)
  if (!blob) return
  try {
    const e = await decode(blob, small)
    const was = decoded.get(src)
    // the photograph itself may have come while this copy was made
    if (small && was) return close(e)
    decoded.set(src, e)
    close(was)
  } catch {
    // Safari can lose the file behind a Blob: that says nothing about the picture
    const there = await blob.arrayBuffer().catch(() => null)
    if (there) failed.add(src)
    else unread.add(src)
  }
}

async function loadRemote(src: string) {
  try {
    const img = await loadElement(src)
    decoded.set(src, { source: img, info: { width: img.naturalWidth, height: img.naturalHeight }, asked: Date.now() })
  } catch {
    failed.add(src)
  }
}

let line: Promise<void> = Promise.resolve()

/** Decode every image of a document. Resolves when all are ready or failed. */
export async function loadImages(srcs: string[], resolveBlob: BlobResolver) {
  await Promise.all(
    srcs.map((src) => {
      const small = isStored(src) && !open.includes(src)
      const here = decoded.get(src)
      if (here) here.asked = Date.now()
      if ((here && (small || !here.small)) || failed.has(src)) return
      const key = small ? src + ' small' : src
      let p = pending.get(key)
      if (!p) {
        // one after the other for thumbnails: each is decoded in full before it is made smaller
        p = small ? (line = line.then(() => loadStored(src, resolveBlob, true))) : isStored(src) ? loadStored(src, resolveBlob, false) : loadRemote(src)
        p = p.finally(() => pending.delete(key))
        pending.set(key, p)
      }
      return p
    }),
  )
  sweep()
}
