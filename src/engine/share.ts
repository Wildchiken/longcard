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
