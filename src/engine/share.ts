// Light helpers that the UI needs before the (lazy) export code is loaded.

/** Largest canvas iOS Safari will reliably allocate (4096 × 4096). */
export const MAX_CANVAS_AREA = 16_000_000

export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'pdf'

/** Safari cannot write WebP: asked for it, a canvas quietly gives a PNG. */
export function canWriteWebp() {
  const c = document.createElement('canvas')
  c.width = c.height = 1
  return c.toDataURL('image/webp').startsWith('data:image/webp')
}

/** Inside WeChat, QQ, Weibo and other apps a page can neither share nor download
 *  a file. There a picture is saved by pressing and holding it. */
export function mustHold(ua = navigator.userAgent, canShare = 'share' in navigator) {
  // on a computer there is nothing to press and hold, and WeChat saves files there
  if (/Windows|Macintosh|X11/.test(ua)) return false
  if (/MicroMessenger|\bQQ\/|Weibo/i.test(ua)) return true
  // Few apps say who they are. But every browser of an iPhone can share, and
  // Android marks a page that is shown by an app with "wv".
  return !canShare && /iPhone|iPad|iPod|; wv\)/.test(ua)
}

/** A file as an address that works in every app: some know nothing of `blob:`. */
export function dataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
}

/** An iPhone home-screen app can share, but cannot save a download. */
export const fromHomeScreen = () => (navigator as { standalone?: boolean }).standalone === true

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function canShareFiles(files: File[]) {
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files })
  } catch {
    return false
  }
}

export async function shareFiles(files: File[], title: string) {
  try {
    await navigator.share({ files, title })
    return true
  } catch (e) {
    // the user closed the share sheet: not an error
    if ((e as Error).name === 'AbortError') return false
    throw e
  }
}
