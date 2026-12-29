import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { splitRuns } from '../structure'
import { PAGE_WIDTH, type Block, type Op, type Run } from '../types'
import { cnNumber } from '../vertical'
import { HAN, U, scaled, shift, textOf, type Box, type Kit } from './kit'

// Three pages for every day: a letter, a diary, a few words about a film or a
// book. Each reads what people write anyway: "外婆：" at the top of a letter,
// "12月24日 小雪" over a diary, "8.5 分" under the name of a film.

type Words = Extract<Block, { type: 'paragraph' }>
type Photo = Extract<Block, { type: 'image' }>

const isTitle = (b: Block | undefined): b is Extract<Block, { type: 'heading' }> => b?.type === 'heading' && b.level === 1 && !b.quote
const isPlain = (b: Block | undefined): b is Words => b?.type === 'paragraph' && !b.quote
const long = (s: string) => Array.from(s).reduce((n, c) => n + (HAN.test(c) ? 1 : 0.5), 0)
const chinese = (kit: Kit) => kit.input.blocks.some((b) => 'runs' in b && HAN.test(textOf(b.runs)))

// ── days ──

export interface Day {
  y?: number
  m: number
  d: number
  /** the day of the week, if it was written */
  week?: string
  /** what else is on the line: the weather, mostly */
  rest: string
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const CN = '[一二三四五六七八九十]{1,3}'
const ofCn = (s: string) => {
  if (/\d/.test(s)) return Number(s)
  const [a, b] = s.includes('十') ? s.split('十') : ['', s]
  const one = (c: string) => '一二三四五六七八九'.indexOf(c) + 1
  return (s.includes('十') ? (a ? one(a) : 1) * 10 : 0) + (b ? one(b) : 0)
}

/** "12月24日 星期四 小雪", "2026.12.24", "Dec 24, 2026": a line that begins with a day. */
export function dayIn(line: string): Day | null {
  const s = line.trim()
  let m = new RegExp(`^(?:(\\d{4}|[〇零一二三四五六七八九]{4})\\s*年\\s*)?(\\d{1,2}|${CN})\\s*月\\s*(\\d{1,2}|${CN})\\s*[日号]`).exec(s)
  let day: Day | null = m && { y: m[1] && /\d/.test(m[1]) ? Number(m[1]) : undefined, m: ofCn(m[2]), d: ofCn(m[3]), rest: '' }
  if (!m) {
    m = /^(\d{4})([-./])(\d{1,2})\2(\d{1,2})(?![\d.])/.exec(s)
    if (m) day = { y: Number(m[1]), m: Number(m[3]), d: Number(m[4]), rest: '' }
  }
  if (!m) {
    m = /^(?:(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?,?\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?/i.exec(s)
    if (m) day = { y: m[3] ? Number(m[3]) : undefined, m: MONTHS.findIndex((x) => x.toLowerCase().startsWith(m![1].slice(0, 3).toLowerCase())) + 1, d: Number(m[2]), rest: '' }
  }
  if (!m || !day || day.m < 1 || day.m > 12 || day.d < 1 || day.d > 31) return null
  const cut = (x: string) => x.replace(/^[\s,，、·・|｜/（(]+|[\s)）]+$/g, '')
  let rest = cut(s.slice(m[0].length))
  const w = /^(?:星期|周|礼拜)[一二三四五六日天]/.exec(rest) ?? /^(?:sun|mon|tues|wednes|thurs|fri|satur)day\b/i.exec(rest)
  if (w) {
    day.week = w[0]
    rest = cut(rest.slice(w[0].length))
  }
  // "12月24日的早上": a sentence, not the head of a page
  if (/^[的那这是我他她它去在]/.test(rest)) return null
  return { ...day, rest }
}

const today = (kit: Kit): Day | null => {
  const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(kit.date)
  return m && { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]), rest: '' }
}

// ── a diary ──

/** The number of the day, very large, with month, weekday and weather beside it.
 *  Null where no day is known. */
export function diaryHead(kit: Kit, blocks: Block[]): { boxes: Box[]; rest: Block[] } | null {
  const { T, X, W, s, cards } = kit
  const first = blocks[0]
  const opens = isTitle(first) || isPlain(first) ? first : null
  const runs = opens?.runs ?? []
  const text = textOf(runs)
  // the day on the first line, the text right under it
  const br = text.indexOf('\n')
  const line = br < 0 ? text : text.slice(0, br)
  const written = opens && (isTitle(first) || long(line) <= 20) ? dayIn(line) : null
  const day = written ?? today(kit)
  if (!day) return null
  // the day it was written is on the page: that of the file is another
  void kit.date
  const zh = chinese(kit) || !blocks.length
  const year = day.y ?? Number(kit.input.date?.slice(0, 4))
  const week = new Date(year, day.m - 1, day.d).getDay()

  let head: Run[] | null = null
  let beside = ''
  if (written) {
    if (long(written.rest) <= 6) beside = written.rest
    else head = [{ text: written.rest }]
  } else if (isTitle(first)) {
    if (long(text) <= 6 && br < 0) beside = text
    else head = first.runs
  }
  const C = T.diary!
  const k = cards && kit.settings.ratio === '1:1' ? 0.66 : 1
  const size = 134 * U * k
  const font = fontString(kit.T.figures, size)
  const base = size * 0.7
  const ops: Op[] = []
  let x = X - size * 0.03
  for (const c of String(day.d)) {
    ops.push({ k: 'text', x, y: base, text: c, font, color: C.color })
    x += kit.measure.width(c, font) - size * 0.045
  }
  const small: TextStyle = { ...C.beside, size: C.beside.size * (k < 1 ? 0.9 : 1) }
  const adv = small.size * small.lineHeight
  const lines = [zh ? `${cnNumber(day.m)}月` : MONTHS[day.m - 1], day.week ?? (zh ? `星期${'日一二三四五六'[week]}` : WEEK[week]), beside].filter(Boolean)
  lines.forEach((t, i) => ops.push(...kit.place([{ text: t }], small, x + 20 * U, base - (lines.length - i - 0.5) * adv - small.size * 0.36, W).ops))
  const rule = base + 26 * U * k
  ops.push({ k: 'rect', x: X, y: rule, w: W, h: 1.4 * U, color: C.color })
  const boxes: Box[] = [{ h: rule + 1.4 * U, mt: 0, mb: 20 * U, keep: true, quote: 0, ops, at: first?.at }]
  if (head) {
    const h = scaled(T.headings[1], s)
    boxes.push(...kit.textBoxes(head, h, { x: X, w: W, st: kit.styler(h, { rich: false }), mt: 20 * U, mb: T.headings[1].after * s, keepAll: true, balance: true, quote: 0 }))
  }
  const used = !!written || isTitle(first)
  const under = written && br >= 0 && opens ? [{ ...opens, type: 'paragraph' as const, runs: splitRuns(runs, br, 1)[1] } as Words] : []
  return { boxes, rest: used ? [...under, ...blocks.slice(1)] : blocks }
}

// ── a letter ──

export interface Letter {
  body: Block[]
  /** "外婆：" stands at the edge, not indented */
  greeting: Block | null
  /** what goes to the right at the end: who, and when */
  sign: string[]
}

const GREETS = /^(?:亲爱的|敬爱的|尊敬的|dear\b|hi\b|hello\b)/i
const WISHES = /^(?:此致|敬礼|祝|顺颂|致以|愿)|(?:快乐|安康|安好|顺利)$/

/** Is this how a letter begins? */
export const isGreeting = (b: Block | undefined): b is Words => {
  if (!isPlain(b)) return false
  const t = textOf(b.runs).trim()
  return !t.includes('\n') && long(t) <= 14 && (/[：:]$/.test(t) || (/^dear\b.*,$/i.test(t)) || (GREETS.test(t) && /[，,！!]$/.test(t)))
}

export function letterOf(kit: Kit, blocks: Block[]): Letter {
  const at = isTitle(blocks[0]) ? 1 : 0
  const greeting = isGreeting(blocks[at]) ? blocks[at] : null
  const signature = kit.settings.signature.trim()
  let body = blocks
  let who: string[] = []
  let when: string[] = []
  // signed by hand: a name, a day, or both, each on a line
  for (let n = 0; n < 2 && body.length > at + 1; n++) {
    const last = body[body.length - 1]
    if (!isPlain(last) || last === greeting) break
    const lines = textOf(last.runs).split('\n').map((l) => l.trim())
    const isDay = (l: string) => !!dayIn(l) && !dayIn(l)!.rest
    const isName = (l: string) => l === signature || (!!greeting && long(l) <= 8 && !/[。！？!?…：:；;，]$|^[—–-]/.test(l) && !WISHES.test(l))
    if (lines.length > 3 || !lines.every((l) => isDay(l) || isName(l))) break
    if ((who.length && lines.some((l) => !isDay(l))) || (when.length && lines.some(isDay))) break
    who = [...lines.filter((l) => !isDay(l)), ...who]
    when = [...lines.filter(isDay), ...when]
    body = body.slice(0, -1)
  }
  const name = kit.name
  const day = today(kit)
  const zh = chinese(kit)
  if (!who.length && name) who = [name]
  if (!when.length && day) when = [zh ? `${cnNumber(day.m)}月${cnNumber(day.d)}日` : `${MONTHS[day.m - 1]} ${day.d}, ${day.y}`]
  return { body, greeting, sign: [...who, ...when] }
}

export function letterEnd(kit: Kit, sign: string[], body: TextStyle): Box[] {
  const { X, W } = kit
  const style: TextStyle = { ...body, align: 'right', justify: false, lineHeight: Math.min(body.lineHeight, 1.8) }
  return sign.flatMap((text, i) => {
    const set = kit.textBoxes([{ text }], style, { x: X, w: W, st: kit.styler(style, { rich: false }), mt: i ? 0 : body.size * 1.6, mb: 0, keepAll: i < sign.length - 1, quote: 0 })
    if (!i && set[0]) set[0].foot = true
    return set
  })
}

// ── a review ──

export interface Score {
  /** 8.5, or how many stars of how many */
  value: string
  of?: string
  stars?: [number, number]
}

const MARK = /^(?:(?:我的)?(?:评分|打分|分数)|推荐指数|score|rating)\s*[：:]?\s*/i

/** "8.5", "8.5 分", "评分：8", "4/5", "★★★★☆" */
export function scoreIn(line: string): Score | null {
  const s = line.trim()
  const bare = s.replace(MARK, '')
  const stars = /^([★⭐🌟]\ufe0f?){1,5}[☆✩]{0,4}$/u.exec(bare)
  if (stars) {
    const on = (bare.match(/[★⭐🌟]/gu) ?? []).length
    const off = (bare.match(/[☆✩]/g) ?? []).length
    return on + off <= 5 ? { value: '', stars: [on, 5] } : null
  }
  const m = /^(\d{1,3}(?:\.\d)?)\s*(分)?\s*(?:\/\s*(5|10|100)\s*分?)?$/.exec(bare)
  // a number alone may be anything; one with a point is a score
  if (!m || Number(m[1]) > Number(m[3] ?? 100) || !(m[2] || m[3] || bare !== s || (m[1].includes('.') && Number(m[1]) <= 10))) return null
  return { value: m[1], of: m[3] }
}

/** "夜航船 8.5" */
export function scoreAfter(title: string): { title: string; score: Score } | null {
  const m = /^(.*\S)\s+(\S+(?:\s*分|\s*\/\s*\d+)?)$/.exec(title.trim())
  const score = m && scoreIn(m[2])
  return m && score ? { title: m[1], score } : null
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const q = i % 2 ? r * 0.44 : r
    ctx.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q)
  }
  ctx.closePath()
}

/** The photograph out to the edges, the title rising into it, the score beside it. */
export function reviewHead(kit: Kit, blocks: Block[]): { box: Box; rest: Block[] } | null {
  const { T, X, W, s, cards, pad, pageH, measure } = kit
  const R = T.review!
  const title = isTitle(blocks[0]) ? blocks[0] : null
  let rest = title ? blocks.slice(1) : blocks
  let runs = title?.runs ?? null
  let score: Score | null = null
  const near = runs && runs.length === 1 ? scoreAfter(runs[0].text) : null
  if (near) {
    runs = [{ ...runs![0], text: near.title }]
    score = near.score
  }
  const photo = rest.slice(0, 3).find((b): b is Photo => b.type === 'image' && !b.quote && (kit.input.image(b.src)?.width ?? 0) >= 500) ?? null
  if (photo) rest = rest.filter((b) => b !== photo)
  if (!score) {
    const line = [...rest.slice(0, 3), rest[rest.length - 1]].find((b) => isPlain(b) && scoreIn(textOf(b.runs))) as Words | undefined
    if (line) {
      score = scoreIn(textOf(line.runs))
      rest = rest.filter((b) => b !== line)
    }
  }
  if (!title && !photo && !score) return null

  const square = cards && pageH <= PAGE_WIDTH
  // where only a line or two would fit under the picture, it has the card to itself
  const lines = rest.reduce((n, b) => n + ('runs' in b ? Math.ceil((Array.from(textOf(b.runs)).length * T.body.size * s) / W) : 6), 0)
  const alone = square && !!photo && lines > 2

  let ops: Op[] = []
  let y = 0
  // the score as large as a headline where no picture opens the page
  const big = !photo && !!score?.value
  const size = (big ? (square ? 62 : 92) : 48) * U
  const figures = fontString(kit.T.figures, size)
  const of = fontString(kit.T.figures, size * 0.36)
  const wide = score?.value ? measure.width(score.value, figures) + (score.of ? measure.width('/' + score.of, of) + 5 * U : 0) : 0
  const number = (x: number, base: number) => {
    ops.push({ k: 'text', x, y: base, text: score!.value, font: figures, color: R.color })
    if (score!.of) ops.push({ k: 'text', x: x + measure.width(score!.value, figures) + 5 * U, y: base, text: '/' + score!.of, font: of, color: R.small.color })
  }
  if (big) {
    number(X - size * 0.03, size * 0.72)
    y = size * 0.72 + 18 * U
  }
  if (runs) {
    const w = big || !wide ? W : W - wide - 18 * U
    const style = { ...T.headings[1], size: T.headings[1].size * Math.min(1.15, s) }
    let head = kit.place(runs, style, X, y, w, { balance: true })
    for (let k = 0.9; k > 0.5 && head.lines > 2; k -= 0.1) head = kit.place(runs, { ...style, size: style.size * k }, X, y, w, { balance: true })
    ops.push(...head.ops)
    y += head.h
  } else if (wide && !big) y += 52 * U
  if (wide && !big) {
    const last = ops.findLast((o) => o.k === 'text')
    number(X + W - wide, last && runs ? last.y : y - 10 * U)
  }
  if (score?.stars) {
    const [on, all] = score.stars
    const r = 8.5 * U
    y += 8 * U
    ops.push({
      k: 'fn', x: X, y, h: r * 2,
      fn: (ctx) => {
        for (let i = 0; i < all; i++) {
          star(ctx, r + i * r * 2.5, r, r)
          ctx.fillStyle = i < on ? R.color : R.off
          ctx.fill()
        }
      },
    })
    y += r * 2 + 4 * U
  }
  // Keep the caption with its photo. The byline and date belong to the footer.
  if (photo?.caption) {
    const p = kit.place([{ text: photo.caption }], R.small, X, y + 5 * U, W)
    ops.push(...p.ops)
    y += 5 * U + p.h
  }
  if (photo) {
    const info = kit.input.image(photo.src)!
    const whole = (PAGE_WIDTH * info.height) / info.width
    const upright = info.height > info.width * 1.1
    const most = PAGE_WIDTH * (upright || alone ? 1.05 : 0.68)
    // Reserve the measured title and caption before cropping. On a shallow
    // panorama the title only rises as far as the last quarter of the image.
    const room = cards ? Math.max(32 * U, pageH - pad.bottom - y) : Infinity
    const limit = runs || score?.value ? room + Math.min(44 * U, room / 3) : room - 20 * U
    const h = Math.round(Math.min(whole, most, limit, cards ? pageH * (alone ? 0.86 : rest.length ? 0.52 : 0.7) : Infinity))
    const top = h - pad.top - (runs || score?.value ? Math.min(44 * U, h / 4) : -20 * U)
    ops = [
      { k: 'image', x: 0, y: -pad.top, w: PAGE_WIDTH, h, src: photo.src, ...(h < whole - 1 && { cut: { from: (whole - h) * 0.42, h: whole } }) },
      {
        k: 'fn', x: 0, y: -pad.top, h: h + 2,
        fn: (ctx) => {
          const g = ctx.createLinearGradient(0, h * 0.4, 0, h)
          for (const [at, a] of [[0, 0], [0.35, 0.3], [0.7, 0.82], [1, 1]]) g.addColorStop(at, R.fade(a))
          ctx.fillStyle = g
          ctx.fillRect(0, h * 0.4, PAGE_WIDTH, h * 0.6 + 2)
        },
      },
      ...shift(ops, top),
    ]
    y += top
  }

  // the next card begins with the text
  if (alone) y = Math.max(y, pageH - pad.top - pad.bottom)
  return { box: { h: Math.max(1, y), mt: 0, mb: (square ? 16 : 24) * U, keep: rest.length > 0 && !alone, quote: 0, ops, at: blocks[0]?.at }, rest }
}

/** The last line of a review, if it is a few words and no sentence: "适合一个人看". */
export function verdictOf(blocks: Block[]): Block | null {
  const last = blocks[blocks.length - 1]
  if (blocks.length < 2 || !isPlain(last)) return null
  const t = textOf(last.runs).trim()
  return !t.includes('\n') && long(t) <= 16 && !/[。！？!?.…：:；;，,]$|^[—–-]/.test(t) ? last : null
}
