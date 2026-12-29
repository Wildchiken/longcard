import table from 'virtual:fonts'
import type { FontSpec } from '../themes/types'
import { readCut } from './fonttable'
import type { Letters } from './letters'

// Every font is self-hosted, cut into small files of a few dozen characters
// each (scripts/cut-fonts.mjs). A picture says which letters it sets in which
// font, and only the files holding those are fetched: what is on screen first,
// then the rest of the picture, then the thumbnails.

// The system font by its generic name: asked for "PingFang SC" outright, iOS 26
// paints a box for every character.
const FALLBACK = '-apple-system, system-ui, "Microsoft YaHei", sans-serif'

export function fontString(f: FontSpec, size: number): string {
  const fams = (Array.isArray(f.family) ? f.family : [f.family]).map((x) => `"${x}"`).join(', ')
  return `${f.italic ? 'italic ' : ''}${f.weight} ${Math.round(size * 100) / 100}px ${fams}, ${FALLBACK}`
}

const parsed = new Map<string, { weight: number; families: string[] }>()
function parse(font: string) {
  let p = parsed.get(font)
  if (!p) {
    p = { weight: Number(/\b(\d00) /.exec(font)?.[1] ?? 400), families: [...font.matchAll(/"([^"]+)"/g)].map((m) => m[1]) }
    if (parsed.size > 2000) parsed.clear()
    parsed.set(font, p)
  }
  return p
}

/** 0: on screen, 1: the rest of the picture, 2: thumbnails */
export type Rank = 0 | 1 | 2

interface Piece {
  face: Face
  url: string
  chars: number[]
  state: 'no' | 'waiting' | 'coming' | 'here'
  rank: Rank
  /** when it was first asked for this urgently */
  since: number
  /** somebody stopped waiting for it and used the system's font */
  late: boolean
  done: Promise<void>
  settle: () => void
}

const cuts = new Map<string, { pieces: number[][]; at: Map<number, number> }>()
function cutOf(name: string) {
  let c = cuts.get(name)
  if (!c) {
    const pieces = readCut(table.cuts[name])
    c = { pieces, at: new Map(pieces.flatMap((chars, n) => chars.map((x) => [x, n] as const))) }
    cuts.set(name, c)
  }
  return c
}

const BASE = import.meta.env.BASE_URL + `fonts/${table.dir}/`

class Face {
  readonly family: string
  readonly weight: number
  readonly loose?: boolean
  private files = new Map<number, Piece>()
  private lacks?: Set<number>
  constructor(private spec: (typeof table.faces)[number]) {
    this.family = spec.family
    this.weight = spec.weight
    this.loose = spec.loose
  }
  private get cut() {
    return cutOf(this.spec.cut)
  }
  url(n: number) {
    return `${BASE}${this.spec.dir}/${n}.woff2`
  }
  /** the first `n` files, as far as this font has them */
  urls(n: number) {
    const out: string[] = []
    for (let i = 0; i < Math.min(n, this.cut.pieces.length); i++) if (this.cut.pieces[i].some((c) => this.piece(c))) out.push(this.url(i))
    return out
  }
  get late() {
    return [...this.files.values()].some((p) => p.late && p.state === 'no')
  }
  /** The file with this character, if the font has it. */
  piece(code: number): Piece | undefined {
    const n = this.cut.at.get(code)
    if (n === undefined) return
    if (this.spec.has) {
      if (!this.lacks) {
        const bits = atob(this.spec.has)
        this.lacks = new Set(this.cut.pieces.flat().filter((_, i) => !((bits.charCodeAt(i >> 3) >> (i & 7)) & 1)))
      }
      if (this.lacks.has(code)) return
    }
    let p = this.files.get(n)
    if (!p) {
      p = { face: this, url: this.url(n), chars: this.cut.pieces[n], state: 'no', rank: 2, since: 0, late: false, done: Promise.resolve(), settle: () => {} }
      this.files.set(n, p)
    }
    return p
  }
}

const faces = new Map<string, Face[]>()
for (const f of table.faces) faces.set(f.family, [...(faces.get(f.family) ?? []), new Face(f)])

/** The face a browser would pick for a weight that does not exist. */
function faceFor(family: string, weight: number): Face | undefined {
  const all = faces.get(family)
  if (!all) return
  const near = (list: Face[]) => list.sort((a, b) => Math.abs(a.weight - weight) - Math.abs(b.weight - weight))[0]
  const [up, down] = [all.filter((f) => f.weight >= weight), all.filter((f) => f.weight <= weight)]
  return weight > 500 ? (near(up) ?? near(down)) : (near(down) ?? near(up))
}

const canLoad = () => typeof FontFace !== 'undefined' && typeof document !== 'undefined' && !!document.fonts

/** The files that hold these letters and are not here yet. */
export function missing(letters: Letters): Piece[] {
  const out = new Set<Piece>()
  if (!canLoad()) return []
  for (const [font, set] of letters) {
    const { weight, families } = parse(font)
    const list = families.flatMap((f) => faceFor(f, weight) ?? [])
    for (const c of set) {
      const code = c.codePointAt(0)!
      // the first family that has the letter draws it
      for (const face of list) {
        const p = face.piece(code)
        if (!p) continue
        if (p.state !== 'here') out.add(p)
        break
      }
    }
  }
  return [...out]
}

// ── fetching ──

const asked = new Set<Piece>()
let coming = 0

function ask(p: Piece, rank: Rank) {
  if (p.state === 'here') return
  if (p.state === 'no' || rank < p.rank) {
    p.since = Date.now()
    p.rank = rank
  }
  if (p.state !== 'no') return
  p.state = 'waiting'
  p.done = new Promise((r) => (p.settle = r))
  asked.add(p)
}

/** Everything on screen at once; the rest a few at a time, and only when nothing more urgent is on its way. */
function pump() {
  const waiting = [...asked].filter((p) => p.state === 'waiting')
  const rank = Math.min(...[...asked].map((p) => p.rank))
  for (const p of waiting) if (p.rank === rank && coming < (rank ? 12 : 90)) void bring(p)
}

// A standalone file has no server. The portable build stores each face in
// an inert script, opened only when the document needs one of its letters.
// Discard that script after parsing to avoid retaining two copies.
const embedded = new Map<string, Record<string, string>>()
function embeddedFont(url: string) {
  const [dir, name] = url.slice(BASE.length).split('/')
  let parts = embedded.get(dir)
  if (!parts) {
    const source = document.getElementById('lc-font-' + dir)
    if (!source) throw new Error('Missing embedded font ' + dir)
    parts = JSON.parse(source.textContent!) as Record<string, string>
    embedded.set(dir, parts)
    source.remove()
  }
  const bytes = Uint8Array.from(atob(parts[name]), (c) => c.charCodeAt(0))
  return new Response(bytes, { headers: { 'Content-Type': 'font/woff2' } })
}

/** One lost connection should not leave a few characters of a line in another font. */
async function get(url: string, priority: RequestPriority) {
  if (import.meta.env.MODE === 'portable') return embeddedFont(url)
  for (let last = false; ; last = true) {
    const res = await fetch(url, { priority }).catch(() => null)
    if (res?.ok) return res
    if (last || !navigator.onLine) throw new Error(`${res?.status ?? 'no answer'} ${url}`)
    await new Promise((r) => setTimeout(r, 700))
  }
}

async function bring(p: Piece) {
  p.state = 'coming'
  coming++
  try {
    const res = await get(p.url, p.rank ? 'low' : 'high')
    keep(p.url, res)
    const range = p.chars.map((c) => 'U+' + c.toString(16)).join(',')
    const face = new FontFace(p.face.family, await res.arrayBuffer(), { weight: String(p.face.weight), unicodeRange: range })
    await face.load()
    document.fonts.add(face)
    p.state = 'here'
    if (measured(p)) widths++
    if (p.late) late()
  } catch {
    // no network: the system's font stands in until it is asked for again
    p.state = 'no'
    p.late = true
  }
  coming--
  asked.delete(p)
  p.settle()
  pump()
  if (!asked.size) resting()
}

let restTimer: ReturnType<typeof setTimeout> | undefined
let rested: () => void
/** Resolves once the fonts for the first pictures are all here (or have failed). */
export const quiet = new Promise<void>((r) => (rested = r))
function resting(after = 1500) {
  clearTimeout(restTimer)
  restTimer = setTimeout(() => !asked.size && rested(), after)
}
// an empty text needs no fonts at all
resting(8000)

/**
 * Fetch these files. Resolves when all are here, or when the ones that are not
 * have been waited for long enough: false then, and the picture is set in the
 * system's font until `onLateFonts` says that they have come after all.
 */
export async function getPieces(need: Piece[], rank: Rank, patience: number): Promise<boolean> {
  if (!need.length) return true
  for (const p of need) ask(p, rank)
  pump()
  const now = Date.now()
  const fresh = need.filter((p) => p.state !== 'no' && now - p.since < patience)
  if (fresh.length) {
    const left = Math.max(...fresh.map((p) => p.since)) + patience - now
    let timer: ReturnType<typeof setTimeout>
    await Promise.race([Promise.all(fresh.map((p) => p.done)), new Promise((r) => (timer = setTimeout(r, left)))])
    clearTimeout(timer!)
  }
  const gone = need.filter((p) => p.state !== 'here')
  for (const p of gone) p.late = true
  return !gone.length
}

export const loadLetters = (letters: Letters, rank: Rank = 0, patience = 8000) => getPieces(missing(letters), rank, patience)

const listeners = new Set<() => void>()
let soon: ReturnType<typeof setTimeout> | undefined
function late() {
  clearTimeout(soon)
  soon = setTimeout(() => listeners.forEach((f) => f()), 200)
}
/** Called when a font that a picture went without has arrived, or may arrive now. */
export function onLateFonts(f: () => void) {
  listeners.add(f)
  return () => void listeners.delete(f)
}
if (typeof addEventListener !== 'undefined') addEventListener('online', () => [...faces.values()].flat().some((f) => f.late) && late())

// ── widths ──

/** Characters that fill a square: Chinese, kana, and the punctuation made for them. */
export function isWide(c: number) {
  return (
    (c >= 0x4e00 && c <= 0x9fff) ||
    (c >= 0x3400 && c <= 0x4dbf) ||
    (c >= 0x3001 && c <= 0x3011) ||
    (c >= 0x3041 && c <= 0x3096) ||
    (c >= 0x309b && c <= 0x30fe) ||
    (c >= 0xff01 && c <= 0xff5e) ||
    (c >= 0x20000 && c <= 0x3ffff)
  )
}

const LOOSE = table.faces.filter((f) => f.loose).map((f) => `"${f.family}"`)
/** Are those characters exactly as wide as the type is large? Not in every font, and who knows in an uploaded one. */
export const isSquare = (font: string) => !font.includes('"LC User') && !LOOSE.some((f) => font.includes(f))

/** Has letters whose width is not known before the file is here. */
export const measured = (p: Piece) => !!p.face.loose || p.chars.some((c) => !isWide(c))

let widths = 0
/** Changes whenever a letter may have a new width. */
export const widthsVersion = () => widths
export const newWidths = () => void widths++

// ── keeping them for when there is no network ──

const CACHE = 'longcard-fonts'

/** Files of the common characters (the first ones of a cut): some 4,300, and 1,400. */
const STOCK = { text: 165, heads: 60 }
const stocked = new Set<Face>()

/**
 * A new text brings new characters, and without a network their font cannot be
 * fetched any more. So once everything else is done, lay in the common ones: of
 * the fonts this text is set in, then of those most other styles use.
 */
export async function stock(letters: Letters) {
  const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  if (import.meta.env.MODE === 'portable' || import.meta.env.DEV || typeof caches === 'undefined' || !navigator.serviceWorker?.controller) return
  if (net?.saveData || (net?.effectiveType && net.effectiveType !== '4g')) return
  const count = new Map<Face, number>()
  for (const [font, set] of letters) {
    const { weight, families } = parse(font)
    const face = families.flatMap((f) => faceFor(f, weight) ?? []).find((f) => [...set].some((c) => isWide(c.codePointAt(0)!) && f.piece(c.codePointAt(0)!)))
    if (face) count.set(face, Math.max(count.get(face) ?? 0, set.size))
  }
  const used = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!)
  const text = [used[0], faceFor('Noto Sans SC', 400), faceFor('Noto Serif SC', 400)]
  const list = [...new Set([...used, ...text])].filter((f): f is Face => !!f && !stocked.has(f))
  if (!list.length) return
  for (const f of list) stocked.add(f)
  const cache = await caches.open(CACHE)
  const keys = await cache.keys()
  // files of an earlier set of fonts are of no use any more
  for (const k of keys) if (!k.url.includes(BASE)) void cache.delete(k)
  const have = new Set(keys.map((k) => new URL(k.url).pathname))
  const urls = list.flatMap((f) => f.urls(text.includes(f) ? STOCK.text : STOCK.heads)).filter((u) => !have.has(u))
  for (let i = 0; i < urls.length; i += 4) {
    // whatever a picture needs goes first
    while (asked.size || document.hidden) await new Promise((r) => setTimeout(r, 1000))
    const ok = await Promise.all(urls.slice(i, i + 4).map((u) => fetch(u, { priority: 'low' }).then((r) => r.ok, () => false)))
    if (!ok.includes(true)) return
  }
}

/**
 * The service worker keeps every font file it passes on (vite.config.ts). On
 * the very first visit the fonts are here before it is, so keep those ourselves.
 */
function keep(url: string, res: Response) {
  if (import.meta.env.MODE === 'portable' || import.meta.env.DEV || typeof caches === 'undefined' || navigator.serviceWorker?.controller) return
  const copy = res.clone()
  void caches
    .open(CACHE)
    .then((c) => c.put(url, copy))
    .catch(() => undefined)
}
