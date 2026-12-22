import type { FontSpec, Theme } from '../themes/types'

// Every family is self-hosted (see src/fonts.css). The Chinese fonts are split
// into ~100 unicode-range slices each, so we ask the browser for exactly the
// characters a document uses before measuring anything.

const FALLBACK = '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif'

export function fontString(f: FontSpec, size: number): string {
  const fams = (Array.isArray(f.family) ? f.family : [f.family]).map((x) => `"${x}"`).join(', ')
  return `${f.italic ? 'italic ' : ''}${f.weight} ${Math.round(size * 100) / 100}px ${fams}, ${FALLBACK}`
}

export function themeFonts(t: Theme): FontSpec[] {
  const list: FontSpec[] = [
    t.body.font,
    t.headings[1].font,
    t.headings[2].font,
    t.headings[3].font,
    t.bold.font,
    t.italic.font,
    t.code.font,
    t.footer.font,
    t.cover.title.font,
    t.cover.sub.font,
  ]
  if (t.quote.font) list.push(t.quote.font)
  if (t.list.font) list.push(t.list.font)
  if (t.dropCap) list.push(t.dropCap.font)
  if (t.section) list.push(t.section.number.font)
  if (t.section?.meta) list.push(t.section.meta.font)
  if (t.hero) list.push(t.hero.meta.font)
  if (t.form) list.push({ ...t.form.font, weight: 700 }, { ...t.form.font, weight: 900 })
  if (t.quoteCard) list.push(t.quoteCard.source.font)
  const seen = new Set<string>()
  // load every family of a list on its own: Latin face and Chinese fallback
  const flat = list.flatMap((f) => (Array.isArray(f.family) ? f.family.map((family) => ({ ...f, family })) : [f]))
  return flat.filter((f) => {
    const k = `${f.family}|${f.weight}|${f.italic ? 1 : 0}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

const loaded = new Map<string, Set<string>>()

// ~1 MB of @font-face rules: load them after the app shell, not before it
let faces: Promise<unknown> | null = null
export function loadFontFaces() {
  if (!faces) faces = import('../fonts.css').catch(() => undefined)
  return faces
}

/** Resolve once the glyphs for `text` are available in every font the theme uses. */
export async function ensureFonts(theme: Theme, text: string, extra = ''): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  await loadFontFaces()
  const chars = Array.from(new Set(Array.from(text + extra + '0123456789/·—“”年月日 ABCabc「」『』，！？：；〇一二三四五六七八九十')))
  const jobs: Promise<unknown>[] = []
  for (const f of themeFonts(theme)) {
    const key = `${f.family}|${f.weight}|${f.italic ? 1 : 0}`
    let have = loaded.get(key)
    if (!have) loaded.set(key, (have = new Set()))
    const missing = chars.filter((c) => !have!.has(c))
    if (!missing.length) continue
    const sample = missing.join('')
    jobs.push(
      document.fonts
        .load(fontString(f, 40), sample)
        .then(() => missing.forEach((c) => have!.add(c)))
        .catch(() => undefined),
    )
  }
  if (jobs.length) {
    // never hang the UI on a slow network: give up after a while and use fallbacks
    await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 8000))])
  }
}
