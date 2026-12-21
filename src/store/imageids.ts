import { parseImageRef } from '../engine/imageref'

/** The stored pictures a text uses. */
export function imageIds(content: string): string[] {
  const ids = new Set<string>()
  for (const m of content.matchAll(/\]\((lc:[^)\s]+)\)/g)) {
    const ref = parseImageRef(m[1])
    if (ref) ids.add(ref.id)
  }
  return [...ids]
}
