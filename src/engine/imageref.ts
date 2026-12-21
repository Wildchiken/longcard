// A picture in a document is `![](lc:<id>?w=50&c=<caption>)`: the id of the
// stored file, how much of the text width it takes, and the line under it.

export interface ImageRef {
  id: string
  /** percent of its natural width on the page; absent = as large as it goes */
  size?: number
  caption?: string
}

export const IMAGE_SIZES = [50, 75, 100] as const

export function parseImageRef(src: string): ImageRef | null {
  const m = /^lc:([\w-]+)(?:\?(.*))?$/.exec(src.replace(/&amp;/g, '&'))
  if (!m) return null
  const ref: ImageRef = { id: m[1] }
  for (const part of (m[2] ?? '').split('&')) {
    const [k, v = ''] = part.split('=')
    if (k === 'w') {
      const n = Math.round(Number(v))
      if (n >= 20 && n < 100) ref.size = n
    } else if (k === 'c') {
      try {
        const c = decodeURIComponent(v).trim()
        if (c) ref.caption = c
      } catch {
        /* a damaged caption is dropped, the picture stays */
      }
    }
  }
  return ref
}

export function formatImageRef({ id, size, caption }: ImageRef): string {
  const q: string[] = []
  if (size && size < 100) q.push('w=' + size)
  const c = caption?.replace(/\s+/g, ' ').trim()
  // brackets, stars and the like must not be read as Markdown
  if (c) q.push('c=' + encodeURIComponent(c).replace(/[!'()*~_]/g, (x) => '%' + x.charCodeAt(0).toString(16).toUpperCase()))
  return `lc:${id}${q.length ? '?' + q.join('&') : ''}`
}
