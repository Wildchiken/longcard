import type { TextStyle } from '../../themes/types'
import { fontString } from '../fonts'
import { splitRuns } from '../structure'
import { PAGE_WIDTH, type Block, type Op, type Run } from '../types'
import { HAN, U, baselineIn, scaled, textOf, type Box, type Kit } from './kit'

// Three pages to look something up in: a recipe, a word, the plan of a day. All
// are read from lines as people type them: "番茄 2 个", "luò sū 名词",
// "06:40 码头看日出".

type Words = Extract<Block, { type: 'paragraph' }>
type Item = Extract<Block, { type: 'listItem' }>
type Photo = Extract<Block, { type: 'image' }>

const isTitle = (b: Block | undefined): b is Extract<Block, { type: 'heading' }> => b?.type === 'heading' && b.level === 1 && !b.quote
const isPlain = (b: Block | undefined): b is Words => b?.type === 'paragraph' && !b.quote
const long = (s: string) => Array.from(s).reduce((n, c) => n + (HAN.test(c) ? 1 : 0.5), 0)

export function linesOf(runs: Run[]): Run[][] {
  const out: Run[][] = []
  let rest = runs
  for (let br = textOf(rest).indexOf('\n'); br >= 0; br = textOf(rest).indexOf('\n')) {
    const [a, z] = splitRuns(rest, br, 1)
    out.push(a)
    rest = z
  }
  return [...out, rest].filter((l) => textOf(l).trim())
}

/** What a page of its own kind makes of a text: the blocks still to be set, and
 *  for some of them the boxes, ready made. */
export interface Made {
  boxes: Box[]
  rest: Block[]
  own: Map<Block, Box[]>
}

// ── a recipe ──

const COUNT = '(?:约|各|每)?\\s*(?:\\d[\\d./½¼¾～~–-]*\\s*[^\\s\\d，,。；;、]{0,6}|[½¼¾]\\s*\\S{0,6}|[半一两三四五六七八九十]{1,2}\\s?[个只颗枚根棵把块片勺匙碗杯克斤瓣粒条段滴撮盒包袋罐朵头尾匹捆束]\\S{0,2}|少许|少量|适量|若干|一点|几[^\\s，,。]{1,2})'
const AMOUNT = new RegExp(`^(.{1,16}?)(?:\\s*[：:]\\s*|\\s*[，,]\\s*|\\s+|(?=\\d))(${COUNT}|(?:a pinch|to taste|some|a little|half an?|one|two|three)\\b.{0,16})$`, 'i')

/** "番茄 2 个", "盐：少许", "Flour 200 g" */
export function amountIn(line: string): { name: string; amount: string } | null {
  const m = AMOUNT.exec(line.trim())
  if (!m || /[。！？!?；;：:]/.test(m[1]) || /^\d/.test(m[1])) return null
  // "加热 10 分钟": how long, not how much
  if (/(?:分钟|小时|秒|点|月|日|号|年|天|度|℃|°|min(?:ute)?s?|h(?:ou)?rs?)$/i.test(m[2])) return null
  return { name: m[1].trim(), amount: m[2].trim() }
}

const FACT = /(?:人份?|分钟|小时|份|千卡|大卡|kcal|serves|servings?|people|min(?:ute)?s?|h(?:ou)?rs?|难度|简单|中等)/i

/** "2 人份 · 10 分钟" */
export function factsIn(text: string): string[] | null {
  const parts = text.split(/\s*[·・|｜/，,、　\n]\s*|(?<=[\u3400-\u9fff])\s+(?=\d)/).map((p) => p.trim()).filter(Boolean)
  return parts.length && parts.length <= 4 && parts.every((p) => long(p) <= 8 && FACT.test(p) && !/[。！？!?]/.test(p)) ? parts : null
}

/** The band at the left: how wide, and how far the text stands from it. */
export const BAND = 122 * U
const GUTTER = 24 * U
export const besideBand = (kit: Kit) => ({ x: BAND + GUTTER, w: PAGE_WIDTH - BAND - GUTTER - kit.X })

/** The name of a dish down a band, letter under letter; Latin words lie on their side. */
function bandTitle(kit: Kit, title: string, room: number): { ops: Op[]; h: number } {
  const { T, measure, pad } = kit
  const style = T.headings[1]
  type Bit = { text: string; side: boolean }
  const bits = (t: string): Bit[] => (HAN.test(t) ? (t.match(/[\p{Script=Latin}\d][\p{Script=Latin}\d.'’ -]*|\S/gu) ?? []).map((x) => ({ text: x.trim(), side: Array.from(x.trim()).length > 1 })) : [{ text: t.trim(), side: true }])
  const tall = (line: Bit[], size: number) => line.reduce((h, b) => h + (b.side ? measure.width(b.text, fontString(style.font, size * 0.86)) + size * 0.2 : size * 1.1), 0)
  let lines = [bits(title)]
  if (tall(lines[0], style.size * 0.78) > room) {
    // two columns: at a space or a mark near the middle, or in the middle
    const chars = Array.from(title)
    const middle = chars.length / 2
    const at = chars.map((c, i) => (/[\s，、：:]/.test(c) ? i + 1 : 0)).filter((i) => i > 1 && i < chars.length - 1).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0]
    const cut = at && Math.abs(at - middle) < middle * 0.6 ? at : Math.ceil(middle)
    lines = [chars.slice(0, cut), chars.slice(cut)].map((l) => bits(l.join('').replace(/[，、：:]\s*$/, '')))
  }
  const most = lines.length > 1 ? Math.min(style.size, (BAND - 28 * U) / 2.16) : Math.min(style.size, BAND - 36 * U)
  const size = Math.max(16 * U, Math.min(most, (most * room) / Math.max(...lines.map((l) => tall(l, most)))))
  const ops: Op[] = []
  lines.forEach((line, i) => {
    // the first column is the one on the right
    const x = BAND / 2 + ((lines.length - 1) / 2 - i) * size * 1.12
    let y = -pad.top + 30 * U
    for (const b of line) {
      const em = b.side ? size * 0.86 : size
      const h = b.side ? measure.width(b.text, fontString(style.font, em)) + size * 0.2 : size * 1.1
      ops.push({ k: 'glyph', x, y: y + h / 2, text: b.text, font: fontString(style.font, em), size: em, color: T.recipe!.ink, as: b.side ? 'side' : /[，。、]/.test(b.text) ? 'corner' : /[：；！？·]/.test(b.text) ? 'mid' : /[（）《》“”「」—…]/.test(b.text) ? 'side' : 'up' })
      y += h
    }
  })
  return { ops, h: Math.max(...lines.map((l) => tall(l, size))) }
}

export function recipe(kit: Kit, blocks: Block[]): Made {
  const { T, s, cards, pageH, measure } = kit
  const R = T.recipe!
  const col = besideBand(kit)
  const own: Made['own'] = new Map()
  let rest = blocks
  const title = isTitle(rest[0]) ? rest[0] : null
  if (title) rest = rest.slice(1)
  let facts: string[] = []
  const about = rest.slice(0, 3).find((b): b is Words => isPlain(b) && !!factsIn(textOf(b.runs)))
  if (about) {
    facts = factsIn(textOf(about.runs))!
    rest = rest.filter((b) => b !== about)
  }

  // at the foot of the band: for how many, how long, and whose it is
  const lines = facts.map((text) => ({ text, style: R.facts }))
  if (kit.name) lines.push({ text: kit.name, style: R.small })
  let h = 0
  const foot: Op[] = []
  for (const { text, style } of lines) {
    if (style === R.small && facts.length) h += 7 * U
    const p = kit.place([{ text }], style, 20 * U, h, BAND - 32 * U)
    foot.push(...p.ops)
    h += p.h
  }
  const down = h + 26 * U
  const sheet = cards ? pageH : (PAGE_WIDTH * 4) / 3
  const name = title ? bandTitle(kit, textOf(title.runs).trim(), sheet - 30 * U - down - 22 * U) : { ops: [], h: 0 }
  const boxes: Box[] = [{ h: 0, mt: 0, mb: 0, keep: true, quote: 0, ops: name.ops, at: title?.at, base: { ops: foot.map((o) => ({ ...o, y: o.y - down })), least: sheet } }]

  const body = scaled(T.body, s)
  const strong = fontString(T.bold.font, body.size)
  const row = (line: Run[], last: boolean): Box => {
    const { name: what, amount } = amountIn(textOf(line)) ?? { name: textOf(line).trim(), amount: '' }
    const w = amount ? measure.width(amount, strong) : 0
    const style = { ...body, lineHeight: 1.45, justify: false }
    const room = col.w - w - (amount ? 10 * U : 0)
    // On a narrow page, give a long quantity its own line under the ingredient.
    const stacked = room < col.w * 0.4 && measure.width(what, fontString(body.font, body.size)) > room
    const p = kit.place([{ text: what }], style, col.x, 6 * U * s, stacked ? col.w : room)
    const ops = [...p.ops]
    let height = p.h + 12.5 * U * s
    if (amount) {
      const q = kit.place([{ text: amount }], { ...style, font: T.bold.font, color: T.bold.color ?? body.color, align: 'right' }, col.x, 6 * U * s + (stacked ? p.h : 0), col.w)
      ops.push(...q.ops)
      if (stacked) height += q.h
    }
    ops.push({ k: 'rect', x: col.x, y: height - 1 * U, w: col.w, h: 0.8 * U, color: R.line })
    return { h: height, mt: 0, mb: last ? 18 * U * s : 0, keep: false, quote: 0, ops }
  }

  const steps = rest.findIndex((b) => b.type === 'listItem' && b.ordered && !b.quote)
  const isAmount = (b: Block | undefined) => !!b && 'runs' in b && !b.quote && (b.type === 'listItem' ? !b.ordered && !b.depth && b.task === null : b.type === 'paragraph') && linesOf(b.runs).length > 0 && linesOf(b.runs).every((l) => amountIn(textOf(l)))
  const listed = new Set<Block>()
  rest.forEach((b, i) => {
    if (steps >= 0 && i > steps) return
    if (isAmount(b)) listed.add(b)
    // "葱花" between two that say how much
    else if (b.type === 'listItem' && !b.ordered && !b.depth && !b.quote && b.task === null && long(textOf(b.runs)) <= 12 && (isAmount(rest[i - 1]) || isAmount(rest[i + 1]) || listed.has(rest[i - 1]))) listed.add(b)
  })
  const figure = fontString(T.figures, body.size * 1.7)
  rest.forEach((b, i) => {
    if (listed.has(b)) {
      const all = linesOf((b as Words).runs)
      own.set(b, all.map((l, k) => row(l, k === all.length - 1 && !listed.has(rest[i + 1]))))
    } else if (b.type === 'listItem' && b.ordered && !b.depth && !b.quote) {
      const step = b as Item
      const inset = Math.max(26 * U * s, measure.width(String(step.index), figure) + 9 * U)
      const left: TextStyle = { ...body, justify: false }
      own.set(
        b,
        kit.textBoxes(step.runs, left, {
          x: col.x + inset, w: col.w - inset, st: kit.styler(left, { rich: true }), mt: 6 * U * s, mb: 6 * U * s, quote: 0,
          firstExtra: () => [{ k: 'text', x: col.x, y: baselineIn(0, body.size * body.lineHeight, body.size) + body.size * 0.16, text: String(step.index), font: figure, color: R.color }],
        }),
      )
    }
  })
  return { boxes, rest, own }
}

// ── a word ──

const KIND = /^[〔【[（(<]?(?:名词?|动词?|形容词?|形|副词?|代词?|量词?|介词?|连词|叹词|助词|拟声词|成语|俗语|谚语|歇后语|方言|俚语|网络用语|行话|术语|词组|短语|n|v|vt|vi|adj|adv|prep|conj|pron|int|noun|verb|adjective|adverb|phrase|idiom|slang)\.?[〕】\]）)>]?$/i
const SOUND = /^[\p{Script=Latin}\p{M}\u0250-\u02ff\u3100-\u312fθβχ'’.\-/[\]ˈˌ\s]+$/u
const TONES = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ\u0250-\u02ff\u3100-\u312f]|^[/[]/i

/** "luò sū 名词", "/ˈpetrɪkɔː/ noun" → how it sounds, and what kind of word it is. */
export function soundIn(line: string): { sound: string; kinds: string[] } | null {
  const words = line.trim().split(/[\s·|｜，,　]+/).filter(Boolean)
  const kinds = words.filter((w) => KIND.test(w)).map((w) => w.replace(/^[〔【[（(<]|[〕】\]）)>]$/g, ''))
  const sound = words.filter((w) => !KIND.test(w)).join(' ')
  if (long(line) > 24 || (!sound && !kinds.length) || (sound && !SOUND.test(sound))) return null
  return !sound || TONES.test(sound) || (kinds.length && sound.length <= 24) ? { sound, kinds } : null
}

export function entry(kit: Kit, blocks: Block[]): Made {
  const { T, X, W, s, measure, cards, settings } = kit
  const E = T.entry!
  const own: Made['own'] = new Map()
  const title = isTitle(blocks[0]) ? blocks[0] : null
  if (!title) return { boxes: [], rest: blocks, own }
  let rest = blocks.slice(1)
  let runs = title.runs
  let said: ReturnType<typeof soundIn> = null
  // "落苏 luò sū", "落苏（luò sū）"
  const near = /^([\u3400-\u9fff]+)\s*[（(]?\s*([^\u3400-\u9fff]+?)\s*[）)]?$/.exec(textOf(runs).trim())
  if (near && TONES.test(near[2]) && SOUND.test(near[2])) {
    runs = [{ text: near[1] }]
    said = { sound: near[2], kinds: [] }
  }
  const first = rest[0]
  if (isPlain(first)) {
    const br = textOf(first.runs).indexOf('\n')
    const found = soundIn(br < 0 ? textOf(first.runs) : textOf(first.runs).slice(0, br))
    if (found) {
      said = { sound: found.sound || said?.sound || '', kinds: found.kinds }
      rest = br < 0 ? rest.slice(1) : [{ ...first, runs: splitRuns(first.runs, br, 1)[1] }, ...rest.slice(1)]
    }
  }

  const square = cards && settings.ratio === '1:1'
  const base: TextStyle = { ...T.headings[1], size: T.headings[1].size * Math.min(1.2, s) * (square ? 0.72 : 1) }
  const text = textOf(runs)
  const wide = measure.width(text, fontString(base.font, base.size))
  // a word fills the line; what is longer than that takes two
  const k = Math.max(HAN.test(text) ? (Array.from(text).length <= 7 ? 0.4 : 0.44) : 0.46, Math.min(1, (W * 0.96) / wide))
  let head = kit.place(runs, { ...base, size: base.size * k }, X - base.size * k * 0.02, 0, W, { balance: true })
  for (let z = k - 0.04; head.lines > 3 && z > 0.24; z -= 0.04) head = kit.place(runs, { ...base, size: base.size * z }, X, 0, W, { balance: true })
  const ops = [...head.ops]
  let y = head.h
  if (said) {
    const style = scaled(E.sound, Math.min(1.2, s))
    const adv = style.size * 1.5
    y += 6 * U
    let x = X
    if (said.sound) {
      const p = kit.place([{ text: said.sound }], { ...style, lineHeight: 1.5 }, X, y, W)
      ops.push(...p.ops)
      y += Math.max(0, p.h - adv)
      x += p.lines > 1 ? W : measure.width(said.sound, fontString(style.font, style.size)) + 14 * U
    }
    const tag = scaled(E.tag, Math.min(1.2, s))
    const font = fontString(tag.font, tag.size)
    for (const kind of said.kinds) {
      const w = measure.width(kind, font) + 14 * U
      if (x + w > X + W) {
        x = X
        y += adv
      }
      const h = tag.size * 1.62
      const top = y + (adv - h) / 2 + 0.5 * U
      const t = 0.9 * U
      ops.push(
        { k: 'rect', x, y: top, w, h: t, color: tag.color },
        { k: 'rect', x, y: top + h - t, w, h: t, color: tag.color },
        { k: 'rect', x, y: top, w: t, h, color: tag.color },
        { k: 'rect', x: x + w - t, y: top, w: t, h, color: tag.color },
        { k: 'text', x: x + 7 * U, y: baselineIn(top, h, tag.size), text: kind, font, color: tag.color },
      )
      x += w + 7 * U
    }
    y += adv
  }
  y += 14 * U
  ops.push({ k: 'rect', x: X, y, w: W, h: 1 * U, color: E.line })
  const boxes: Box[] = [{ h: y + 1 * U, mt: 0, mb: 18 * U * Math.min(1, s), keep: rest.length > 0, quote: 0, ops, at: title.at }]

  // what is said after the example is a remark, in smaller print
  const quoted = rest.findIndex((b) => b.quote > 0)
  if (quoted > 0 && rest.length <= 8 && !rest.some((b) => b.type === 'heading')) {
    const small: TextStyle = { ...scaled(T.body, s * 0.88), color: E.remark }
    rest.forEach((b, i) => {
      if (i > quoted && isPlain(b)) own.set(b, kit.textBoxes(b.runs, small, { x: X, w: W, st: kit.styler(small, { rich: true }), mt: T.body.paraGap * s, mb: T.body.paraGap * s, quote: 0 }))
    })
  }
  return { boxes, rest, own }
}

// ── the plan of a day ──

const CLOCK = '(?:[01]?\\d|2[0-4])[:：][0-5]\\d(?:\\s*[ap]\\.?m\\.?)?'
const HOUR = new RegExp(`^(${CLOCK})(?:\\s*(?:[-–—~～]|至|到)\\s*(${CLOCK}))?(?=\\D|$)\\s*[：:，,、·|｜-]?\\s*`, 'i')
const PART = /^((?:凌晨|清晨|早上|早晨|上午|中午|午后|下午|傍晚|晚上|夜里|深夜|早|中|晚)|\d{1,2}\s?[ap]m|(?:early |late )?(?:morning|noon|afternoon|evening|night)|第[一二三四五六七八九十\d]{1,2}天|day\s?\d{1,2})(?:\s*[：:，,|｜]\s*|\s+)/i

export interface Stop {
  time: string
  until: string
  /** how many letters of the line it takes */
  n: number
}

/** "06:40 码头看日出", "9:00-10:30 早饭", "傍晚：灯塔" */
export function stopIn(line: string): Stop | null {
  const s = line.trimStart()
  const lead = line.length - s.length
  const clock = HOUR.exec(s)
  if (clock) return s.length > clock[0].length ? { time: clock[1].replace('：', ':'), until: (clock[2] ?? '').replace('：', ':'), n: lead + clock[0].length } : null
  const part = PART.exec(s)
  return part && s.length > part[0].length && long(s) <= 40 ? { time: part[1], until: '', n: lead + part[0].length } : null
}

const stopsOf = (b: Block) => ('runs' in b && !b.quote && (b.type === 'paragraph' || (b.type === 'listItem' && !b.depth)) ? linesOf(b.runs).filter((l) => stopIn(textOf(l))).length : 0)
/** How many lines of a text begin with an hour. */
export const countStops = (blocks: Block[]) => blocks.reduce((n, b) => n + stopsOf(b), 0)

const RAIL = 66 * U
const INSET = 88 * U

export function trip(kit: Kit, blocks: Block[]): Made & { beside: Set<Block>; at: { x: number; w: number } } {
  const { T, X, W, s, cards, pad, pageH, measure } = kit
  const square = cards && kit.settings.ratio === '1:1'
  const J = T.trip!
  const own: Made['own'] = new Map()
  const at = { x: X + INSET, w: W - INSET }
  let rest = blocks
  const boxes: Box[] = []
  const title = isTitle(rest[0]) ? rest[0] : null
  if (title) rest = rest.slice(1)
  const photo = rest.slice(0, 2).find((b): b is Photo => b.type === 'image' && !b.quote && (kit.input.image(b.src)?.width ?? 0) >= 500) ?? null
  if (photo) rest = rest.filter((b) => b !== photo)
  const style = title && { ...T.headings[1], size: T.headings[1].size * Math.min(1.2, s) }
  if (photo) {
    const info = kit.input.image(photo.src)!
    const whole = (PAGE_WIDTH * info.height) / info.width
    const upright = info.height > info.width * 1.1
    const h = Math.round(Math.min(whole, PAGE_WIDTH * (upright ? 0.72 : 0.46), cards ? pageH * (rest.length ? (square ? 0.28 : 0.33) : 0.7) : Infinity))
    const ops: Op[] = [{ k: 'image', x: 0, y: -pad.top, w: PAGE_WIDTH, h, src: photo.src, ...(h < whole - 1 && { cut: { from: (whole - h) * 0.42, h: whole } }) }]
    let y = h - pad.top
    if (title && style) {
      let head = kit.place(title.runs, { ...style, color: '#FFFFFF' }, X, 0, W, { balance: true })
      for (let k = 0.92; k > 0.5 && (head.lines > 2 || head.h > h * 0.66); k -= 0.08) head = kit.place(title.runs, { ...style, size: style.size * k, color: '#FFFFFF' }, X, 0, W, { balance: true })
      if (head.h + 24 * U > h) {
        // Panoramas can be too shallow even for a single line of white text.
        const below = kit.place(title.runs, style, X, y + 12 * U, W, { balance: true })
        ops.push(...below.ops)
        y += 12 * U + below.h
      } else {
        const top = h - pad.top - head.h - 12 * U
        const from = Math.max(0, h - head.h - 70 * U)
        ops.push(
          {
            k: 'fn', x: 0, y: -pad.top, h,
            fn: (ctx) => {
              const g = ctx.createLinearGradient(0, from, 0, h)
              g.addColorStop(0, 'rgba(8,24,32,0)')
              g.addColorStop(1, 'rgba(8,24,32,0.56)')
              ctx.fillStyle = g
              ctx.fillRect(0, from, PAGE_WIDTH, h - from)
            },
          },
          ...head.ops.map((o) => ({ ...o, y: o.y + top })),
        )
      }
    }
    if (photo.caption) {
      const p = kit.place([{ text: photo.caption }], J.note, X, y + 8 * U, W)
      ops.push(...p.ops)
      y += 8 * U + p.h
    }
    boxes.push({ h: Math.max(1, y), mt: 0, mb: (square ? 18 : 26) * U, keep: rest.length > 0, quote: 0, ops, at: title?.at ?? photo.at })
  } else if (title && style) {
    const p = kit.place(title.runs, style, X, 0, W, { balance: true })
    boxes.push({ h: p.h, mt: 0, mb: T.headings[1].after * s, keep: rest.length > 0, quote: 0, ops: p.ops, at: title.at })
  }

  // every line with an hour is a stop; what follows it, up to the next, is about it
  interface Found { stop: Stop; head: Run[]; notes: Run[][]; block: Block }
  const out: Block[] = []
  const found = new Map<Block, Found>()
  let open: Found | null = null
  let apart = false
  const last = rest.findLastIndex((b) => stopsOf(b) > 0)
  rest.forEach((b, i) => {
    const said = 'runs' in b && !b.quote && (b.type === 'paragraph' || b.type === 'listItem') ? linesOf(b.runs) : null
    if (said && stopsOf(b)) {
      let plain: Run[] = []
      let begun = false
      for (const l of said) {
        const stop = stopIn(textOf(l))
        if (stop) {
          let head = splitRuns(l, stop.n, 0)[1]
          const notes: Run[][] = []
          // "环岛骑车，一圈 14 公里": the first words are the place
          const words = textOf(head)
          const cut = words.search(/[，,（(。]/)
          if (cut > 0 && cut < words.length - 1 && long(words.slice(0, cut)) <= 12) {
            const mark = words[cut]
            let [a, z] = splitRuns(head, cut, 1)
            if (/[（(]/.test(mark) && /[）)]$/.test(textOf(z))) z = splitRuns(z, textOf(z).length - 1, 1)[0]
            else if (/[（(]/.test(mark)) [a, z] = [head, []]
            head = a
            if (z.length) notes.push(z)
          }
          const block: Block = { type: 'paragraph', runs: l, quote: 0, at: begun ? undefined : b.at }
          open = { stop, head, notes, block }
          found.set(block, open)
          out.push(block)
          begun = true
        } else if (open && (begun || b.type === 'listItem')) open.notes.push(l)
        else plain = plain.length ? [...plain, { text: '\n' }, ...l] : l
        if (plain.length && !begun && l === said.findLast((x) => !stopIn(textOf(x)) && said.indexOf(x) < said.findIndex((y) => stopIn(textOf(y))))) {
          out.push({ type: 'paragraph', runs: plain, quote: 0, at: b.at })
          plain = []
        }
      }
      return
    }
    const words = said ? textOf((b as Words).runs) : ''
    const nested = b.type === 'listItem' && b.depth > 0
    if (open && said && (nested || (b.type === 'paragraph' && long(words) <= 40 && out[out.length - 1] === open.block && (i < last || apart)))) {
      open.notes.push(...said)
      if (!nested) apart = true
      return
    }
    out.push(b)
    if (b.type === 'heading' || b.type === 'hr' || b.type === 'pagebreak') open = null
  })

  // stretches of the line: a heading or a divider begins another
  const beside = new Set<Block>()
  const ends = (b: Block) => b.type === 'heading' || b.type === 'hr' || b.type === 'pagebreak'
  let id = 7000
  for (let i = 0; i < out.length; i++) {
    if (!found.has(out[i])) continue
    let to = i
    for (let k = i; k < out.length && !ends(out[k]); k++) if (found.has(out[k])) to = k
    id++
    const name = scaled(J.name, s)
    const note = scaled(J.note, s)
    const ring = name.size * name.lineHeight * 0.5
    let tail = 0
    for (let k = i; k <= to; k++) {
      const f = found.get(out[k])
      if (!f) {
        beside.add(out[k])
        continue
      }
      // A long route description can cross a card edge. Only the first line
      // carries the time and the marker, and short stops still stay together.
      const set = kit.textBoxes(f.head, name, { ...at, st: kit.styler(name, { rich: false }), mt: 0, mb: 0, balance: true, quote: 0 })
      for (const n of f.notes) set.push(...kit.textBoxes(n, note, { ...at, st: kit.styler(note, { rich: true }), mt: U, mb: 0, quote: 0 }))
      if (!set.length) continue
      const ops = set[0].ops
      const digits = /\d[:：]\d/.test(f.stop.time)
      const time = (text: string, size: number, base: number, color: string) => {
        const face = digits ? T.figures : name.font
        const w = measure.width(text, fontString(face, size))
        const em = Math.min(size, (size * (RAIL - 10 * U)) / w)
        ops.push({ k: 'text', x: X, y: base, text, font: fontString(face, em), color })
      }
      const line = name.size * name.lineHeight
      time(f.stop.time, name.size * (digits ? 0.98 : 0.92), baselineIn(0, line, name.size), J.color)
      if (f.stop.until) time('–' + f.stop.until, name.size * 0.76, baselineIn(line * 0.86, line, name.size * 0.76), J.color)
      const r = 5.6 * U
      ops.push({ k: 'rect', x: X + RAIL - r, y: ring - r, w: r * 2, h: r * 2, r, color: J.color }, { k: 'rect', x: X + RAIL - r + 2.6 * U, y: ring - r + 2.6 * U, w: r * 2 - 5.2 * U, h: r * 2 - 5.2 * U, r: r - 2.6 * U, color: J.paper })
      const h = set.reduce((total, box) => total + box.mt + box.h, 0)
      if (f.stop.until) set[set.length - 1].h += Math.max(0, line * 1.8 - h)
      for (let j = 0; j < set.length - 1; j++) if (j === 0 || h <= pageH / 2) set[j].keep = true
      set[set.length - 1].mb = (square ? 14 : 22) * U * s
      if (k === to) tail = set[0].h
      own.set(out[k], set)
    }
    const count = to - i
    const paint: NonNullable<Box['panel']>['paint'] = (ctx, h, above, below) => {
      const y0 = above ? 0 : ring
      const y1 = below ? h : h - tail + ring
      ctx.fillStyle = J.color
      if (count) ctx.fillRect(RAIL - 0.8 * U, y0, 1.6 * U, Math.max(0, y1 - y0))
    }
    // The line ends at the last marker, even when its note goes on overleaf.
    for (let k = i; k <= to; k++) {
      for (const [j, box] of (own.get(out[k]) ?? []).entries()) {
        if (k === to && j > 0) break
        box.panel = { id, inside: k > i || j > 0, x: X, w: W, bleed: 0, paint }
      }
    }
    // what stands between two stops is on the same line
    for (let k = i; k <= to; k++) if (beside.has(out[k])) lineOf.set(out[k], { id, inside: true, x: X, w: W, bleed: 0, paint })
    i = to
  }
  return { boxes, rest: out, own, beside, at }
}

/** The line that runs past a picture or a list between two stops. */
export const lineOf = new WeakMap<Block, NonNullable<Box['panel']>>()
