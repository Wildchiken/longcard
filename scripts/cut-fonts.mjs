// Cuts the fonts into small files, and writes down which file holds which characters.
//
// The font packages split a Chinese font into about a hundred files of 150 to 200
// characters, the common ones in the files with the highest numbers. A heading of
// ten words still touches a dozen of them, 30 KB each. So every file is cut again:
// about 24 characters where they are common, a few more where they are rare.
//
// vite.config.ts uses this through scripts/fonts.ts; the cutting itself runs in
// worker threads, and its results are kept in node_modules/.cache.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { availableParallelism } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { brotliDecompressSync } from 'node:zlib'

const HERE = fileURLToPath(import.meta.url)
const MODULES = resolve(dirname(HERE), '../node_modules')

/** Change this when the cutting changes: every file then gets a new address. */
const SCHEME = 1
const COMMON = 24
const RARE = 36

// partial: lacks some characters of its cut. loose: its Chinese characters are
// not exactly as wide as the type is large, so they have to be measured.
// same: the files of another face. Latin fonts leave quotes and dashes to the
// Chinese font beside them, or they would come out narrow between its characters.
// A light or a medium cut is a family of its own, with a bold that is not far away.
const noto = (family, id, cut) => [400, 700, 900].map((weight) => ({ family, weight, cut, css: `@fontsource/${id}/${weight}.css` }))
const latin = (family, id, weights) => Object.entries(weights).map(([weight, file]) => ({ family, weight: Number(weight), cut: id, css: `@fontsource/${id}/${file}.css`, latin: true }))
const FACES = [
  ...noto('Noto Serif SC', 'noto-serif-sc', 'han'),
  ...noto('Noto Sans SC', 'noto-sans-sc', 'han'),
  { family: 'ZCOOL XiaoWei', weight: 400, cut: 'han', css: '@fontsource/zcool-xiaowei/400.css', partial: true, loose: true },
  { family: 'LXGW WenKai', weight: 400, cut: 'kai', css: 'lxgw-wenkai-webfont/lxgwwenkai-regular.css' },
  { family: 'LXGW WenKai', weight: 700, cut: 'kai', css: 'lxgw-wenkai-webfont/lxgwwenkai-bold.css' },
  ...noto('Fraunces', 'fraunces', 'fraunces'),
  { family: 'JetBrains Mono', weight: 400, cut: 'mono', css: '@fontsource/jetbrains-mono/400.css' },
  { family: 'Noto Serif SC Thin', weight: 400, cut: 'han', css: '@fontsource/noto-serif-sc/200.css' },
  { family: 'Noto Serif SC Thin', weight: 700, cut: 'han', same: 'noto-serif-sc-400' },
  { family: 'Noto Serif SC Light', weight: 400, cut: 'han', css: '@fontsource/noto-serif-sc/300.css' },
  { family: 'Noto Serif SC Light', weight: 700, cut: 'han', same: 'noto-serif-sc-700' },
  { family: 'Noto Sans SC Thin', weight: 400, cut: 'han', css: '@fontsource/noto-sans-sc/200.css' },
  { family: 'Noto Sans SC Thin', weight: 700, cut: 'han', same: 'noto-sans-sc-400' },
  { family: 'Noto Sans SC Light', weight: 400, cut: 'han', css: '@fontsource/noto-sans-sc/300.css' },
  { family: 'Noto Sans SC Light', weight: 700, cut: 'han', same: 'noto-sans-sc-700' },
  { family: 'Noto Sans SC Medium', weight: 400, cut: 'han', css: '@fontsource/noto-sans-sc/500.css' },
  { family: 'Noto Sans SC Medium', weight: 700, cut: 'han', same: 'noto-sans-sc-700' },
  { family: 'LXGW WenKai Light', weight: 400, cut: 'kai', css: 'lxgw-wenkai-webfont/lxgwwenkai-light.css' },
  { family: 'LXGW WenKai Light', weight: 700, cut: 'kai', same: 'lxgw-wenkai-700' },
  { family: 'Zhuque Fangsong', weight: 400, cut: 'han', ttf: '@fontpkg/zhuque-fangsong-technical-preview/ZhuqueFangsong-Regular.ttf', partial: true, loose: true },
  { family: 'Zhuque Fangsong', weight: 700, cut: 'han', same: 'noto-serif-sc-700', loose: true },
  ...latin('Inter', 'inter', { 400: 400, 700: 700 }),
  // drawn closer, for headings
  ...latin('Inter Tight Medium', 'inter-tight', { 400: 500, 700: 700 }),
  ...latin('Jost', 'jost', { 400: 300, 700: 500 }),
  ...latin('Bodoni Moda', 'bodoni-moda', { 400: 400, 700: 700 }),
  ...latin('Cormorant Garamond', 'cormorant-garamond', { 400: 500, 700: 700 }),
]
const PACKAGES = ['@fontsource/noto-serif-sc', '@fontsource/noto-sans-sc', '@fontsource/zcool-xiaowei', 'lxgw-wenkai-webfont', '@fontsource/fraunces', '@fontsource/jetbrains-mono', '@fontpkg/zhuque-fangsong-technical-preview', '@fontsource/inter', '@fontsource/inter-tight', '@fontsource/jost', '@fontsource/bodoni-moda', '@fontsource/cormorant-garamond']

// ── which characters a woff2 file has ──

const TAGS = 'cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'.match(/.{4}(?= |$)/g)

/** Its cmap table, read straight from the file. */
function charactersOf(file) {
  const b = readFileSync(file)
  if (file.endsWith('.ttf')) {
    for (let i = 0; i < b.readUInt16BE(4); i++) if (b.toString('latin1', 12 + i * 16, 16 + i * 16) === 'cmap') return mapped(b.subarray(b.readUInt32BE(12 + i * 16 + 8)))
    throw new Error('no characters in ' + file)
  }
  if (b.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a woff2 file: ' + file)
  let p = 48
  const number = () => {
    for (let v = 0, i = 0; i < 5; i++) {
      const c = b[p++]
      v = v * 128 + (c & 127)
      if (!(c & 128)) return v
    }
  }
  let skip = 0
  let found = false
  const tables = b.readUInt16BE(12)
  for (let i = 0; i < tables; i++) {
    const flags = b[p++]
    let tag = TAGS[flags & 63]
    if ((flags & 63) === 63) tag = b.toString('latin1', p, (p += 4))
    let length = number()
    // glyf and loca are stored in another form unless marked, the rest only if marked
    if (tag === 'glyf' || tag === 'loca' ? flags >> 6 === 0 : flags >> 6 !== 0) length = number()
    if (tag === 'cmap') found = true
    if (!found) skip += length
  }
  return mapped(brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20))).subarray(skip))
}

/** The characters of a cmap table. */
function mapped(c) {
  const has = new Set()
  for (let i = 0, n = c.readUInt16BE(2); i < n; i++) {
    const o = c.readUInt32BE(4 + i * 8 + 4)
    const format = c.readUInt16BE(o)
    if (format === 12) {
      for (let k = 0, m = c.readUInt32BE(o + 12); k < m; k++) for (let x = c.readUInt32BE(o + 16 + k * 12); x <= c.readUInt32BE(o + 20 + k * 12); x++) has.add(x)
    } else if (format === 4) {
      const n2 = c.readUInt16BE(o + 6)
      for (let k = 0; k < n2; k += 2) {
        const end = c.readUInt16BE(o + 14 + k)
        const start = c.readUInt16BE(o + 16 + n2 + k)
        const delta = c.readUInt16BE(o + 16 + n2 * 2 + k)
        const at = o + 16 + n2 * 3 + k
        const offset = c.readUInt16BE(at)
        for (let x = start; x <= end && x < 0xffff; x++) {
          const g = offset ? c.readUInt16BE(at + offset + (x - start) * 2) : x + delta
          if (g & 0xffff) has.add(x)
        }
      }
    }
  }
  return has
}

/** The files of one stylesheet, by the name of the part they hold. */
function parts(css) {
  const path = join(MODULES, css)
  return [...readFileSync(path, 'utf8').matchAll(/url\(['"]?([^)'"]+\.woff2)['"]?\)/g)].map(([, url]) => {
    const file = resolve(dirname(path), url)
    return { file, name: /(?:subset|sc|xiaowei|fraunces|mono|inter|tight|jost|moda|garamond)-([a-z\d]+(?:-ext)?)(?:-\d00-normal)?\.woff2$/.exec(url)[1], has: charactersOf(file) }
  })
}

// ── cutting ──

const LATIN = (x) => (x >= 0x20 && x < 0x7f) || x === 0xa0 || x === 0xb7 || (x >= 0x2010 && x <= 0x2026)

/** Quotes, dashes and dots that Chinese sets wider. */
const WIDER = (x) => x === 0xb7 || (x >= 0x2010 && x <= 0x2027)

function pieces(chars, size) {
  const n = Math.max(1, Math.round(chars.length / size))
  return Array.from({ length: n }, (_, i) => chars.slice(Math.round((i * chars.length) / n), Math.round(((i + 1) * chars.length) / n)))
}

/** Common characters first, so that "the first hundred files" are the useful ones. */
function cut(list) {
  const taken = new Set()
  const rank = (name) => (/^\d+$/.test(name) ? Number(name) : name === 'latin' ? 1000 : -1)
  const out = []
  // as in a stylesheet: of two files with the same character, the later one counts
  const mine = new Map([...list].reverse().map((p) => [p, [...p.has].filter((x) => !taken.has(x) && taken.add(x)).sort((a, b) => a - b)]))
  for (const p of [...list].sort((a, b) => rank(b.name) - rank(a.name))) {
    const chars = mine.get(p)
    const latin = chars.filter(LATIN)
    const rest = chars.filter((x) => !LATIN(x))
    if (latin.length) out.push({ from: p.name, chars: latin })
    if (rest.length) for (const chars of pieces(rest, rank(p.name) >= 100 ? COMMON : RARE)) out.push({ from: p.name, chars })
  }
  return out
}

/** Characters as distances from one to the next, in base 36; "-n": and the n after it. */
function encode(list) {
  return list
    .map(({ chars }) => {
      const out = []
      let last = 0
      for (let i = 0; i < chars.length; i++) {
        let run = 0
        while (chars[i + run + 1] === chars[i] + run + 1) run++
        out.push((chars[i] - last).toString(36) + (run ? '-' + run.toString(36) : ''))
        i += run
        last = chars[i]
      }
      return out.join(' ')
    })
    .join(';')
}

const slug = (f) => `${f.family.toLowerCase().replace(/[^a-z]+/g, '-')}-${f.weight}`

/** { table: what the app needs to know, files: every file and what to cut it from } */
export function plan() {
  const versions = PACKAGES.map((p) => p + '@' + JSON.parse(readFileSync(join(MODULES, p, 'package.json'), 'utf8')).version)
  const dir = createHash('sha256').update(JSON.stringify([SCHEME, COMMON, RARE, versions])).digest('hex').slice(0, 8)
  const cuts = {}
  const files = []
  const faces = FACES.map((f) => {
    if (f.same) return { family: f.family, weight: f.weight, cut: f.cut, dir: f.same, loose: f.loose }
    const whole = f.ttf && { file: join(MODULES, f.ttf), has: charactersOf(join(MODULES, f.ttf)) }
    const list = whole ? [] : parts(f.css)
    if (f.latin) for (const p of list) p.has = new Set([...p.has].filter((x) => !WIDER(x)))
    const plan = (cuts[f.cut] ??= cut(list))
    const by = new Map(list.map((p) => [p.name, p]))
    const has = []
    plan.forEach(({ from, chars }, n) => {
      const p = whole || by.get(from)
      const mine = chars.filter((x) => p?.has.has(x))
      if (f.partial) for (const x of chars) has.push(p?.has.has(x) ? 1 : 0)
      else if (!mine.length) throw new Error(`${slug(f)} has nothing for piece ${n}`)
      if (mine.length) files.push({ path: `${slug(f)}/${n}.woff2`, from: p.file, text: String.fromCodePoint(...mine) })
    })
    const bits = f.partial ? Buffer.from(Array.from({ length: Math.ceil(has.length / 8) }, (_, i) => has.slice(i * 8, i * 8 + 8).reduce((a, b, k) => a | (b << k), 0))).toString('base64') : undefined
    return { family: f.family, weight: f.weight, cut: f.cut, dir: slug(f), has: bits, loose: f.loose }
  })
  return { table: { dir, cuts: Object.fromEntries(Object.entries(cuts).map(([k, v]) => [k, encode(v)])), faces }, files }
}

const cacheOf = (dir) => join(MODULES, '.cache/longcard-fonts', dir)

/** One small font file, from the cache or cut now. */
export async function piece(dir, file) {
  const at = join(cacheOf(dir), file.path)
  if (existsSync(at)) return readFileSync(at)
  const subset = createRequire(HERE)('subset-font')
  const data = await subset(readFileSync(file.from), file.text, { targetFormat: 'woff2' })
  mkdirSync(dirname(at), { recursive: true })
  // whole or not at all, also when the build is stopped half way
  writeFileSync(at + '.part', data)
  renameSync(at + '.part', at)
  return data
}

/** Cut whatever is not in the cache yet, on all cores. */
export async function cutAll({ table: { dir }, files }) {
  const todo = files.filter((f) => !existsSync(join(cacheOf(dir), f.path)))
  if (!todo.length) return 0
  const n = Math.max(1, Math.min(availableParallelism() - 1, 8, Math.ceil(todo.length / 40)))
  await Promise.all(
    Array.from({ length: n }, (_, i) => new Promise((done, fail) => {
      const w = new Worker(HERE, { workerData: { dir, files: todo.filter((_, k) => k % n === i) } })
      w.once('error', fail)
      w.once('exit', (code) => (code ? fail(new Error('cutting fonts failed')) : done()))
    })),
  )
  return todo.length
}

if (!isMainThread && workerData?.files) {
  for (const f of workerData.files) await piece(workerData.dir, f)
  parentPort.close()
}
