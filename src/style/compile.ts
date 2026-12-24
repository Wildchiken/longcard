import { fontString } from '../engine/fonts'
import { shorten } from '../engine/paint'
import { dotGrid, fibres, grain, hexA, rng, squiggle, tape, windowLight } from '../themes/kit'
import { BAND } from '../engine/page/handy'
import type { Op } from '../engine/types'
import type { FontSpec, HeadingStyle, Theme } from '../themes/types'
import { FONT_CHOICES, UNIT as U, type FontKey, type StyleSpec } from './spec'

/** Family list for a font choice; uploaded fonts fall back to the bundled sans. */
export function familyOf(key: FontKey): string[] {
  if (key.startsWith('custom:')) return [customFamily(key.slice(7)), 'Noto Sans SC']
  return FONT_CHOICES.find((f) => f.key === key)?.family ?? ['Noto Sans SC']
}
export const customFamily = (id: string) => `LC User ${id}`

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
export const isDark = (hex: string) => luminance(hex) < 0.25

/** `t` of the way from one colour to another, solid */
function mix(a: string, b: string, t: number) {
  const at = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16)
  return '#' + [1, 3, 5].map((i) => Math.round(at(a, i) * (1 - t) + at(b, i) * t).toString(16).padStart(2, '0')).join('')
}

/** A neighbour on the colour wheel, as strong as the colour itself. */
function turned(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)]
  const d = hi - lo
  if (!d) return hex
  const from = (hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360
  // from yellow to coral, but from red to ochre, not to pink
  const hue = (from + (from % 360 < 28 ? 28 : -28)) % 360
  const at = (n: number) => {
    const k = (n + hue / 60) % 6
    return hi - d * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return '#' + [5, 3, 1].map((n) => Math.round(at(n) * 255).toString(16).padStart(2, '0')).join('')
}

const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** The colour itself, or as little of the way to `to` as it takes to read small print in it on all of `papers`. */
function legible(colour: string, to: string, papers: string[]) {
  for (let t = 0; t < 1; t += 0.02) {
    const c = t ? mix(colour, to, t) : colour
    if (papers.every((p) => contrast(c, p) >= 4.55)) return c
  }
  return to
}

const CN_NUM = '一二三四五六七八九十'
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'
const pad2 = (n: number) => (n < 10 ? '0' + n : String(n))

const cache = new Map<string, Theme>()

export function compileStyle(spec: StyleSpec, id = 'custom'): Theme {
  const key = id + JSON.stringify(spec)
  const hit = cache.get(key)
  if (hit) return hit
  const t = build(spec, id)
  if (cache.size > 60) cache.clear()
  cache.set(key, t)
  return t
}

function build(S: StyleSpec, id: string): Theme {
  const D = S.detail
  // on a board all text but the title is on paper slips: the tape's colour and
  // the label's stay out of it
  const isBoard = D.layout === 'collage'
  const isRail = D.layout === 'rail'
  const isBands = D.layout === 'steps'
  const isTalk = D.layout === 'talk'
  const isForm = D.layout === 'list'
  const isCover = D.layout === 'cover'
  const isExcerpt = D.layout === 'excerpt'
  const isWindow = D.layout === 'window'
  const isQuote = D.layout === 'quote' || isExcerpt || isWindow
  const isMarked = D.layout === 'marked'
  const isNote = D.layout === 'note'
  const isLetter = D.layout === 'letter'
  const isDiary = D.layout === 'diary'
  const isReview = D.layout === 'review'
  const isYear = D.layout === 'year'
  const isInvite = D.layout === 'invite'
  const isRecipe = D.layout === 'recipe'
  const isEntry = D.layout === 'entry'
  const isTrip = D.layout === 'trip'
  const modern = (['line', 'essay', 'caption', 'roll', 'film', 'tiles'] as const).find((k) => k === D.layout)
  /** has a head of its own, on cards too */
  const isOwn = isLetter || isDiary || isReview || isYear || isInvite || isRecipe || isEntry || isTrip || !!modern
  const isVertical = D.layout === 'vertical'
  /** a bound book, with running heads */
  const running = D.masthead === 'running'
  const given = isBoard ? { ...S.colors, heading: S.colors.text, accent: S.colors.text } : S.colors
  const dark = isBoard ? !isDark(given.text) : isDark(given.bg)
  const tinted = mix(given.bg, given.accent, dark ? 0.14 : 0.1)
  const papers = isBands ? [given.bg, tinted] : [given.bg]
  // muted is for small print: author, date, captions, folios
  const C = { ...given, muted: legible(given.muted, isBoard && isDark(given.bg) ? '#FFFFFF' : given.text, papers) }
  /** the accent as the colour of words, not of areas */
  const accentText = legible(C.accent, C.text, papers)
  const z = S.size
  const one = (k: FontKey) => !!FONT_CHOICES.find((f) => f.key === k)?.one
  /** a font of one weight stays as it is, also where others are set bold */
  const [hw, bw] = [S.fonts.heading, S.fonts.body].map((k) => (weight: number) => (one(k) ? 400 : weight))
  /** numbers go with the headings: upright and plain, thin and old, or full of ink */
  const figures: FontSpec = ({ medium: { family: ['Inter Tight Medium'], weight: 400 }, light: { family: ['Noto Sans SC Light'], weight: 400 }, thin: { family: ['Noto Sans SC Thin'], weight: 400 }, song: { family: ['Cormorant Garamond'], weight: 400 }, songthin: { family: ['Cormorant Garamond'], weight: 400 }, fang: { family: ['Cormorant Garamond'], weight: 400 }, sans: { family: ['Inter Tight Medium'], weight: 700 }, inter: { family: ['Inter Tight Medium'], weight: 700 }, jost: { family: ['Jost'], weight: 400 } } as Record<string, FontSpec>)[S.fonts.heading] ?? { family: 'Fraunces', weight: 700 }
  const strong = D.headingBold && !one(S.fonts.heading)
  const hf: FontSpec = { family: familyOf(S.fonts.heading), weight: strong ? 700 : 400 }
  const bf: FontSpec = { family: familyOf(S.fonts.body), weight: 400 }
  const body = z.body * U
  const center = D.titleAlign === 'center'
  const tint = (a: number) => hexA(C.accent, a)
  const faint = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.045)'

  // ── title (first heading of a long image) ──
  const hero = D.titleDeco === 'hero'
  // some pages set their title themselves, without any of these
  const titleColor = (D.titleDeco === 'stamp' || hero) && !isVertical && !isForm && !isQuote && !isOwn && !isNote ? C.bg : C.heading
  const h1: HeadingStyle = {
    font: { ...hf, weight: strong ? 900 : 400 },
    size: z.title * U,
    lineHeight: 1.26,
    color: titleColor,
    align: D.titleAlign,
    before: hero ? 14 * U : 6 * U,
    after:
      (D.meta ? 10 * U : z.titleGap * U) +
      (['rule', 'underline', 'ornament'].includes(D.titleDeco) ? 16 * U : 0) +
      (D.titleDeco === 'box' || D.titleDeco === 'stamp' ? 8 * U : 0) +
      (hero ? 26 * U : 0),
    paint(ctx, b) {
      const lw = Math.max(...b.lineWidths)
      const lx = b.align === 'center' ? (b.w - lw) / 2 : 0
      const r = rng(b.index * 31 + 7)
      switch (D.titleDeco) {
        case 'hero': {
          // a full-width colour block from the top of the page down past the title
          ctx.fillStyle = C.accent
          ctx.fillRect(-z.padX * U - 2, b.first ? -400 * U : -18 * U, 1080 + 4, (b.first ? 400 * U : 18 * U) + b.h + 22 * U)
          b.redraw(ctx, 0, 0, C.bg)
          break
        }
        case 'rule': {
          const w = 24 * U
          ctx.fillStyle = C.accent
          ctx.fillRect(b.align === 'center' ? (b.w - w) / 2 : 0, b.h + 10 * U, w, 1.2 * U)
          break
        }
        case 'underline':
          ctx.fillStyle = hexA(C.heading, 0.5)
          ctx.fillRect(0, b.h + 10 * U, b.w, 0.6 * U)
          break
        case 'bar':
          ctx.fillStyle = C.accent
          ctx.fillRect(b.align === 'center' ? b.w / 2 - 14 * U : 0, -12 * U, 28 * U, 2.4 * U)
          break
        case 'box':
          ctx.strokeStyle = C.heading
          ctx.lineWidth = 0.8 * U
          ctx.strokeRect(lx - 10 * U, -6 * U, lw + 20 * U, b.h + 12 * U)
          break
        case 'stamp':
          ctx.fillStyle = C.accent
          ctx.beginPath()
          ctx.roundRect(lx - 10 * U, -5 * U, lw + 20 * U, b.h + 10 * U, 2 * U)
          ctx.fill()
          b.redraw(ctx, 0, 0, C.bg)
          break
        case 'tape':
          tape(ctx, lx + 18 * U, 2 * U, 44 * U, 11 * U, -0.12 + r() * 0.06, tint(0.45), b.index, hexA('#FFFFFF', 0.35))
          break
        case 'ornament': {
          const cy = b.h + 14 * U
          const cx = b.align === 'center' ? b.w / 2 : 22 * U
          ctx.fillStyle = C.accent
          ctx.save()
          ctx.translate(cx, cy)
          ctx.rotate(Math.PI / 4)
          ctx.fillRect(-2 * U, -2 * U, 4 * U, 4 * U)
          ctx.restore()
          ctx.fillStyle = hexA(C.heading, 0.45)
          ctx.fillRect(cx - 50 * U, cy - 0.3 * U, 40 * U, 0.6 * U)
          ctx.fillRect(cx + 10 * U, cy - 0.3 * U, 40 * U, 0.6 * U)
          break
        }
      }
    },
  }

  // ── section headings ──
  const h2Indent = D.h2 === 'bar' ? 10 * U : 0
  const h2: HeadingStyle = {
    // on a grid only the title is in the heading font: the others stand next to the numbers
    font: isRail ? (one(S.fonts.heading) ? hf : { family: familyOf('sans'), weight: 700 }) : isCover ? { ...hf, weight: 900 } : hf,
    size: z.h2 * U,
    lineHeight: isCover ? 1.25 : 1.45,
    color: D.h2 === 'accent' ? accentText : D.h2 === 'label' && !isRail && !isBands && !isVertical ? C.bg : C.heading,
    align: D.h2 === 'center' ? 'center' : 'left',
    before: Math.max(z.para * 2, 26) * U + (D.h2 === 'number' || D.h2 === 'rule' ? 12 * U : 0),
    after: Math.max(z.para * 0.7, 8) * U + (D.h2 === 'underline' || D.h2 === 'squiggle' ? 6 * U : 0),
    paint(ctx, b) {
      const lw = b.lineWidths[0]
      switch (D.h2) {
        case 'bar':
          ctx.fillStyle = C.accent
          ctx.fillRect(-h2Indent, b.lineHeight * 0.2, 3 * U, b.h - b.lineHeight * 0.4)
          break
        case 'rule':
          ctx.fillStyle = hexA(C.heading, 0.8)
          ctx.fillRect(0, -10 * U, b.w, 0.6 * U)
          break
        case 'label':
          ctx.fillStyle = C.accent
          b.lineWidths.forEach((w, i) => {
            const h = Math.max(b.lineHeight * 0.82, z.h2 * U * 1.3)
            ctx.fillRect(-5 * U, (i + 0.51) * b.lineHeight - h / 2, w + 10 * U, h)
          })
          b.redraw(ctx, 0, 0, C.bg)
          break
        case 'number':
          ctx.fillStyle = C.accent
          ctx.font = fontString({ family: ['Fraunces', ...familyOf(S.fonts.heading)], weight: 700 }, 11 * U)
          ctx.textAlign = 'left'
          ctx.fillText(pad2(b.index), 0, -6 * U)
          ctx.fillRect(22 * U, -9.5 * U, 16 * U, 0.6 * U)
          break
        case 'underline':
          ctx.fillStyle = tint(0.35)
          ctx.fillRect(-1 * U, b.h - b.lineHeight * 0.32, lw + 2 * U, b.lineHeight * 0.22)
          break
        case 'squiggle':
          squiggle(ctx, 0, b.h + 3 * U, Math.min(lw, b.w), 1.4 * U, 9 * U, C.accent, 0.9 * U)
          break
      }
    },
  }
  if (D.h2 === 'label') h2.after += 4 * U

  const h3: HeadingStyle = {
    font: hf,
    // never larger than the headings above it
    size: Math.min(z.body + 1.5, Math.max(z.body, z.h2 - 1)) * U,
    lineHeight: 1.6,
    color: isForm || running ? C.heading : accentText,
    before: Math.max(z.para * 1.4, 18) * U,
    after: Math.max(z.para * 0.4, 4) * U,
  }

  // ── quote ──
  const book = (running || isVertical) && D.quote === 'plain'
  const quoteIndent = book ? body * 2 : { bar: 16, block: 18, marks: 30, corner: 22, plain: 22, note: 18, frame: 18 }[D.quote] * U
  const quote: Theme['quote'] = {
    indent: quoteIndent,
    space: { bar: 2, block: 8, marks: 10, corner: 6, plain: 9, note: 12, frame: 10 }[D.quote] * U,
    color: D.quote === 'plain' && !book && !isForm ? C.muted : C.text,
    font: book || D.quote === 'note' || D.quote === 'marks' ? { family: familyOf('kai'), weight: 400 } : undefined,
    paint(ctx, _x, _y, w, h) {
      const p = 8 * U
      switch (D.quote) {
        case 'bar':
          ctx.fillStyle = C.accent
          ctx.fillRect(0, 2 * U, 1.2 * U, h - 4 * U)
          break
        case 'block':
          ctx.fillStyle = faint
          ctx.beginPath()
          ctx.roundRect(0, -p, w, h + p * 2, 3 * U)
          ctx.fill()
          break
        case 'marks':
          ctx.fillStyle = C.accent
          ctx.font = fontString({ family: ['Fraunces', 'Noto Serif SC'], weight: 900 }, 40 * U)
          ctx.fillText('“', 0, 26 * U)
          break
        case 'corner':
          ctx.fillStyle = C.accent
          ctx.font = fontString(hf, 18 * U)
          ctx.textAlign = 'left'
          ctx.fillText('「', 0, 16 * U)
          ctx.textAlign = 'right'
          ctx.fillText('」', w, h + 2 * U)
          break
        case 'note': {
          ctx.save()
          ctx.translate(w / 2, h / 2)
          ctx.rotate(-0.006)
          ctx.fillStyle = dark ? 'rgba(255,236,160,0.12)' : '#FFF3B8'
          ctx.shadowColor = 'rgba(60,40,0,0.18)'
          ctx.shadowBlur = 8 * U
          ctx.shadowOffsetY = 3 * U
          ctx.fillRect(-w / 2, -h / 2 - p, w, h + p * 2)
          ctx.restore()
          break
        }
        case 'frame':
          ctx.strokeStyle = hexA(C.heading, 0.35)
          ctx.lineWidth = 0.6 * U
          ctx.strokeRect(0, -p, w, h + p * 2)
          break
      }
    },
  }

  // ── divider ──
  const hr: Theme['hr'] = {
    height: (D.hr === 'stars' || D.hr === 'ornament' ? 16 : 10) * U,
    paint(ctx, _x, cy, w) {
      const m = hexA(C.heading, 0.4)
      switch (D.hr) {
        case 'line':
          ctx.fillStyle = m
          ctx.fillRect(0, cy - 0.3 * U, w, 0.6 * U)
          break
        case 'short':
          ctx.fillStyle = C.accent
          ctx.fillRect(w / 2 - 12 * U, cy - 0.6 * U, 24 * U, 1.2 * U)
          break
        case 'dots':
          ctx.fillStyle = C.accent
          for (let i = -1; i <= 1; i++) {
            ctx.beginPath()
            ctx.arc(w / 2 + i * 10 * U, cy, 1.3 * U, 0, Math.PI * 2)
            ctx.fill()
          }
          break
        case 'stars':
          ctx.fillStyle = C.accent
          ctx.font = fontString({ family: ['Noto Serif SC'], weight: 700 }, 14 * U)
          ctx.textAlign = 'center'
          ctx.fillText('*　*　*', w / 2, cy + 6 * U)
          break
        case 'ornament':
          ctx.fillStyle = C.accent
          ctx.save()
          ctx.translate(w / 2, cy)
          ctx.rotate(Math.PI / 4)
          ctx.fillRect(-1.8 * U, -1.8 * U, 3.6 * U, 3.6 * U)
          ctx.restore()
          ctx.fillStyle = m
          ctx.fillRect(w / 2 - 46 * U, cy - 0.3 * U, 36 * U, 0.6 * U)
          ctx.fillRect(w / 2 + 10 * U, cy - 0.3 * U, 36 * U, 0.6 * U)
          break
        case 'wave':
          squiggle(ctx, w / 2 - 30 * U, cy, 60 * U, 1.6 * U, 10 * U, C.accent, 0.9 * U)
          break
        case 'double':
          ctx.fillStyle = m
          ctx.fillRect(0, cy - 1.6 * U, w, 0.5 * U)
          ctx.fillRect(0, cy + 1.1 * U, w, 0.5 * U)
          break
      }
    },
  }

  // ── list ──
  const list: Theme['list'] = {
    indent: 18 * U,
    // paragraphs set solid still leave a little air between items
    gap: Math.max(z.para * 0.3, 2.5) * U,
    color: D.list === 'dash' || D.list === 'dot' ? C.muted : C.accent,
    font: D.list === 'number' ? { family: ['Fraunces', ...familyOf(S.fonts.body)], weight: 700 } : { ...bf, weight: 700 },
    marker(ordered, i, depth, counted) {
      if (D.list === 'cn') return !ordered ? '·' : counted && CN_NUM[i - 1] ? CN_NUM[i - 1] + '、' : `${i}.`
      if (D.list === 'circle') return ordered ? CIRCLED[i - 1] ?? `${i}.` : depth ? '·' : '○'
      if (ordered) return D.list === 'number' ? pad2(i) : `${i}.`
      if (depth) return '·'
      return { dot: '•', dash: '—', number: '—', square: '▪' }[D.list] ?? '•'
    },
    task(ctx, cx, cy, s, done) {
      ctx.strokeStyle = done ? C.accent : C.muted
      ctx.lineWidth = 0.7 * U
      ctx.beginPath()
      ctx.roundRect(cx - s / 2, cy - s / 2, s, s, 1.2 * U)
      ctx.stroke()
      if (done) {
        ctx.strokeStyle = C.accent
        ctx.lineWidth = 1.1 * U
        ctx.beginPath()
        ctx.moveTo(cx - s * 0.28, cy)
        ctx.lineTo(cx - s * 0.06, cy + s * 0.22)
        ctx.lineTo(cx + s * 0.3, cy - s * 0.24)
        ctx.stroke()
      }
    },
  }

  // ── paper ──
  const lineAdv = body * z.line
  const background: Theme['background'] = (ctx, w, h, info) => {
    ctx.fillStyle = C.bg
    ctx.fillRect(0, 0, w, h)
    const pad = info.mode === 'cards' ? cardPadding : padding
    if (running) binding(ctx, w, h, pad.x, info)
    else if (D.masthead !== 'none' && !info.page.cover) masthead(ctx, w, pad.x, info)
    if (isMarked) gutter(ctx, h)
    if (isLetter) folds(ctx, w, h, info.page.ops)
    if (isRecipe) {
      ctx.fillStyle = C.accent
      ctx.fillRect(0, 0, BAND, h)
    }
    if (isInvite) {
      ctx.strokeStyle = C.accent
      for (const [d, lw] of [[14, 1], [18.5, 0.5]]) {
        ctx.lineWidth = lw * U
        ctx.strokeRect(d * U, d * U, w - d * 2 * U, h - d * 2 * U)
      }
    }
    // a poster ends in the ink it began with
    if (isCover && info.mode === 'long') {
      ctx.fillStyle = C.accent
      ctx.fillRect(0, h - 30 * U, w, 30 * U)
    }
    switch (D.paper) {
      case 'dots':
        dotGrid(ctx, w, h, 18 * U, 0.9 * U, hexA(C.muted, 0.35), (w % (18 * U)) / 2)
        break
      case 'grid': {
        ctx.fillStyle = hexA(C.accent, 0.1)
        const st = 18 * U
        for (let x = (w % st) / 2; x < w; x += st) ctx.fillRect(x, 0, 0.5 * U, h)
        for (let y = st; y < h; y += st) ctx.fillRect(0, y, w, 0.5 * U)
        break
      }
      case 'ruled': {
        // a vertical page rules its own columns
        if (isVertical) break
        // a rule under every written line, like handwriting on notebook paper
        if (info.page.cover) break
        ctx.fillStyle = hexA(C.accent, 0.22)
        const x0 = pad.x * 0.55
        const rw = w - pad.x * 1.1
        const off = body * 0.34
        let last = -Infinity
        for (const op of info.page.ops) {
          if (op.k !== 'text' || op.y - last < body * 0.9) continue
          last = op.y
          ctx.fillRect(x0, op.y + off, rw, 0.5 * U)
        }
        const start = last === -Infinity ? pad.top + lineAdv : last + off + lineAdv
        for (let y = start; y < h - pad.bottom * 0.6; y += lineAdv) ctx.fillRect(x0, y, rw, 0.5 * U)
        ctx.fillStyle = hexA('#D9534F', 0.35)
        ctx.fillRect(x0 + 8 * U, 0, 0.5 * U, h)
        break
      }
      case 'fibre':
      case 'kraft':
        fibres(ctx, w, h, info.scale, dark ? 'rgba(255,255,255,0.05)' : 'rgba(80,50,20,0.08)', 'rgba(255,255,255,0.12)', D.paper === 'kraft' ? 9 : 3)
        break
    }
  }

  /** A letter has been folded: creases that run between the lines, never through them. */
  function folds(ctx: CanvasRenderingContext2D, w: number, h: number, ops: Op[]) {
    const taken = ops.flatMap((o): [number, number][] => {
      if (o.k === 'glyph') return [[o.y - o.size, o.y + o.size]]
      if (o.k === 'text') {
        const size = Number(/([\d.]+)px/.exec(o.font)?.[1] ?? body)
        return [[o.y - size * 0.92, o.y + size * 0.2]]
      }
      return [[o.y, o.y + o.h]]
    })
    const free = (y: number, air: number) => taken.every(([a, b]) => y < a - air || y > b + air)
    const n = Math.max(1, Math.min(12, Math.round((h / w) * 0.72)))
    for (let i = 1; i <= n; i++) {
      const want = n === 1 ? h * 0.62 : (h * i) / (n + 1)
      // in an open space if there is one near, or else between two lines
      const near = (air: number, reach: number) => {
        for (let d = 0; d < reach; d += 2) for (const y of [want + d, want - d]) if (y > 30 * U && y < h - 30 * U && free(y, air)) return y
        return null
      }
      const y = near(15 * U, 64 * U) ?? near(5 * U, 60 * U) ?? near(2 * U, 90 * U)
      if (y === null) continue
      const down = ctx.createLinearGradient(0, y, 0, y + 26 * U)
      down.addColorStop(0, 'rgba(70,52,28,0.1)')
      down.addColorStop(1, 'rgba(70,52,28,0)')
      ctx.fillStyle = down
      ctx.fillRect(0, y, w, 26 * U)
      ctx.fillStyle = 'rgba(70,52,28,0.17)'
      ctx.fillRect(0, y, w, 0.8 * U)
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.fillRect(0, y - 0.8 * U, w, 0.8 * U)
    }
  }

  /** the shade where a page goes into the spine */
  function gutter(ctx: CanvasRenderingContext2D, h: number) {
    const fold = 52 * U
    const g = ctx.createLinearGradient(0, 0, fold, 0)
    for (const [at, a] of [[0, 0.3], [0.2, 0.13], [0.55, 0.045], [1, 0]]) g.addColorStop(at, dark ? `rgba(0,0,0,${a * 1.6})` : `rgba(62,44,20,${a})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, fold, h)
  }

  /** A page of a bound book: the fold on the inner side, the edges of the other
   *  pages on the outer one, title and folio in the outer top corner. */
  function binding(ctx: CanvasRenderingContext2D, w: number, h: number, x: number, info: Parameters<Theme['background']>[3]) {
    const cards = info.mode === 'cards'
    // odd pages are on the right, with the fold to their left
    const right = !cards || info.page.cover || info.page.num % 2 === 1
    const fold = 40 * U
    const g = ctx.createLinearGradient(right ? 0 : w, 0, right ? fold : w - fold, 0)
    const ink = (a: number) => (dark ? `rgba(0,0,0,${a * 2.6})` : `rgba(62,48,28,${a})`)
    g.addColorStop(0, ink(0.2))
    g.addColorStop(0.18, ink(0.1))
    g.addColorStop(0.5, ink(0.035))
    g.addColorStop(1, ink(0))
    ctx.fillStyle = g
    ctx.fillRect(right ? 0 : w - fold, 0, fold, h)
    for (let i = 0; i < 4; i++) {
      const ex = (i * 1.7 + 0.6) * U
      ctx.fillStyle = dark ? `rgba(255,255,255,${0.1 - i * 0.02})` : ink(0.24 - i * 0.05)
      ctx.fillRect(right ? w - ex : ex, 0, 0.45 * U, h)
    }
    if (!cards || info.page.cover) return
    const base = 30 * U
    const small = fontString(bf, 10.5 * U)
    const folio = info.pageNumbers && info.page.numTotal > 1 ? String(info.page.num) : ''
    ctx.textAlign = right ? 'right' : 'left'
    ctx.fillStyle = C.heading
    ctx.font = fontString({ ...bf, weight: 700 }, 11.5 * U)
    const edge = right ? w - x : x
    if (folio) ctx.fillText(folio, edge, base)
    const step = folio ? ctx.measureText(folio).width + 10 * U : 0
    // without a title, who wrote it stands with the date at the end
    const title = shorten(ctx, info.title, small, w * 0.66)
    ctx.fillStyle = C.muted
    if (title) ctx.fillText(title, right ? edge - step : edge + step, base)
  }

  function masthead(ctx: CanvasRenderingContext2D, w: number, x: number, info: Parameters<Theme['background']>[3]) {
    const band = D.masthead === 'band'
    // a poster covers it, and says the same
    if (isCover && info.mode === 'long' && info.title) return
    const bh = 30 * U
    const y = band ? 0 : 16 * U
    const cards = info.mode === 'cards'
    const bandFont = fontString({ ...bf, weight: 700 }, 10.5 * U)
    const who = info.showSignature ? info.signature : ''
    const number = band && cards && info.pageNumbers && info.page.numTotal > 1 ? `${info.page.num} / ${info.page.numTotal}` : ''
    // on cards the band runs the title; what no page has said yet comes on the last
    const last = band && cards ? info.page.unsaid : undefined
    const names = band && cards ? [info.title || who, info.title && last?.name ? who : '', number && last?.date ? info.date : ''] : [who]
    const left = shorten(ctx, names.filter(Boolean).join('　'), bandFont, w * 0.7)
    const right = number || (!band || !cards || last?.date ? info.date : '')
    ctx.font = fontString({ ...bf, weight: band ? 700 : 400 }, 10.5 * U)
    if (band) {
      ctx.fillStyle = C.accent
      ctx.fillRect(0, 0, w, bh)
    }
    const base = band ? bh / 2 + 3.8 * U : y + 10 * U
    ctx.fillStyle = band ? C.bg : C.muted
    ctx.textAlign = 'left'
    if (left) ctx.fillText(left, x, base)
    ctx.textAlign = 'right'
    if (right) ctx.fillText(right, w - x, base)
    if (!band) {
      ctx.fillStyle = hexA(C.heading, 0.7)
      ctx.fillRect(x, base + 7 * U, w - x * 2, 0.6 * U)
    }
  }

  const overlay: Theme['overlay'] = (ctx, w, h, info) => {
    if (D.paper === 'grain' || D.paper === 'kraft' || D.paper === 'newsprint')
      grain(ctx, w, h, info.scale, { alpha: D.paper === 'grain' ? 0.05 : 0.08, light: dark, seed: 5, coarse: D.paper === 'newsprint' ? 1.6 : 1 })
    const f = 10 * U
    if (isVertical) return
    switch (D.frame) {
      case 'border':
        ctx.strokeStyle = hexA(C.heading, 0.55)
        ctx.lineWidth = 0.6 * U
        ctx.strokeRect(f, f, w - f * 2, h - f * 2)
        break
      case 'double':
        ctx.strokeStyle = hexA(C.heading, 0.55)
        ctx.lineWidth = 0.5 * U
        ctx.strokeRect(f, f, w - f * 2, h - f * 2)
        ctx.strokeRect(f + 3 * U, f + 3 * U, w - f * 2 - 6 * U, h - f * 2 - 6 * U)
        break
      case 'inset':
        ctx.fillStyle = C.accent
        ctx.fillRect(0, 0, w, 4 * U)
        ctx.fillRect(0, h - 4 * U, w, 4 * U)
        break
    }
  }

  const headRoom = D.masthead === 'none' || running ? 0 : 28 * U
  const padding = { x: z.padX * U, top: z.padY * U + headRoom, bottom: (Math.max(z.padY, 40) + (isCover ? 34 : 0)) * U }
  const cardPadding = { x: z.padX * U, top: Math.max(z.padY * 0.85, 30) * U + headRoom, bottom: Math.max(z.padY * 0.85, 40) * U }

  // ── cover (cards) ──
  const poster = D.cover === 'poster'
  const cover: Theme['cover'] = {
    kind: running ? 'titlepage' : isRail ? 'grid' : isBands ? 'contents' : 'plain',
    frame: running ? C.accent : undefined,
    small: { font: bf, size: 11 * U, lineHeight: 1.65, color: C.muted, align: isRail ? 'left' : D.titleAlign },
    title: {
      font: { ...hf, weight: strong ? 900 : 400 },
      // where the title is set to fill the page, this is as large as it may get
      size: (isRail || isBands ? z.title * 4.4 : isForm ? z.title * 5 : isTalk ? z.title * 3.05 : isBoard ? z.title * 4 : Math.min(62, z.title * (poster ? 1.75 : 1.3))) * U,
      lineHeight: 1.25,
      color: C.heading,
      align: D.titleAlign,
    },
    sub: { font: bf, size: (z.body + 0.5) * U, lineHeight: 1.75, color: isRail || isBands ? C.text : C.muted, align: D.titleAlign },
    valign: D.cover === 'bottom' ? 'bottom' : D.cover === 'top' || poster ? 'top' : 'center',
    paint(ctx, w, h, info) {
      if (D.layout === 'cover' || running || isQuote || isRail || isBands || isTalk || isForm || isBoard || isMarked || isNote || isOwn || (D.layout === 'vertical' && info.page.ops[0]?.k === 'rect')) return
      const x = cardPadding.x
      ctx.fillStyle = C.muted
      ctx.font = fontString(bf, 11 * U)
      ctx.textAlign = center && !poster ? 'center' : 'left'
      const meta = [info.showSignature ? info.signature : '', info.date].filter(Boolean).join('  ·  ')
      const my = D.cover === 'bottom' ? cardPadding.top + 4 * U : h - cardPadding.bottom + 10 * U
      if (meta) ctx.fillText(meta, center && !poster ? w / 2 : x, my)
      ctx.fillStyle = C.accent
      if (poster) ctx.fillRect(0, h - 10 * U, w, 10 * U)
      else if (D.cover === 'bottom') ctx.fillRect(x, h - cardPadding.bottom - 2 * U, 28 * U, 1.5 * U)
      else if (D.cover === 'top') ctx.fillRect(x, cardPadding.top - 2 * U, 28 * U, 1.5 * U)

    },
  }

  // ── page kinds ──
  const heroBlock: Theme['hero'] = isCover
    ? {
        color: C.accent,
        title: C.bg,
        inset: 30 * U,
        kicker: { font: { ...bf, weight: 700 }, size: 11.5 * U, lineHeight: 1.4, color: C.bg },
        meta: { font: { ...bf, weight: 700 }, size: 14 * U, lineHeight: 1.7, color: C.bg },
      }
    : undefined
  const sans = familyOf('sans')

  const section: Theme['section'] = isRail
    ? {
        kind: 'rail',
        inset: 62 * U,
        gap: 12 * U,
        number: { font: S.fonts.heading === 'medium' ? figures : { family: sans, weight: 900 }, size: (z.h2 + 10) * U, color: C.accent },
        line: C.accent,
        rule: 3 * U,
        meta: { font: { family: sans, weight: 400 }, size: 10.5 * U, lineHeight: 1.7, color: C.muted },
        pad: 0,
      }
    : isBands
      ? {
          kind: 'bands',
          inset: 0,
          gap: 0,
          number: { font: S.fonts.heading === 'medium' ? figures : { family: sans, weight: 900 }, size: 104 * U, color: C.accent },
          line: tint(0.22),
          rule: 0,
          tint: tinted,
          pad: 34 * U,
        }
      : undefined

  const loud = isDark(C.accent)
  const talk: Theme['talk'] = isTalk
    ? {
        left: { fill: C.accent, ink: loud ? '#FFFFFF' : dark ? C.bg : C.heading, mark: loud ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.16)', code: loud ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.09)' },
        // words are marked in the colour of the page
        right: { fill: dark ? mix(C.bg, C.text, 0.13) : '#FFFFFF', ink: C.text, mark: dark ? hexA(C.accent, 0.34) : C.bg, code: dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.055)' },
        name: C.heading,
      }
    : undefined
  // paper that suits the text: light, unless someone picks light text
  const collage: Theme['collage'] = isBoard
    ? { print: isDark(C.bg) ? '#EFECE4' : '#FFFFFF', slip: dark ? mix(C.bg, C.text, 0.12) : isDark(C.bg) ? '#EFECE4' : '#FBFAF5', tape: hexA(S.colors.accent, 0.84), label: S.colors.heading, ink: isDark(S.colors.heading) ? '#FBFAF5' : isDark(C.bg) ? C.bg : C.text }
    : undefined
  const form: Theme['form'] = isForm
    ? { font: { ...bf, family: familyOf(S.fonts.heading) }, line: C.heading, paper: C.bg, tick: C.accent }
    : undefined

  // ruled the way each kind of page is printed
  const hair = (a: number): [string, number] => [hexA(C.text, a), 0.5 * U]
  const table: Theme['table'] = running
    ? // three rules, as in books
      { outer: [C.heading, 1.3 * U], under: [C.heading, 0.5 * U] }
    : isCover
      ? { outer: [C.accent, 1.6 * U], row: hair(0.16), head: { fill: C.accent, ink: C.bg }, first: true }
      : isRail
        ? { outer: [C.heading, 1.4 * U], under: [C.heading, 0.6 * U], row: hair(0.2), head: { ink: C.muted, font: { family: familyOf('sans'), weight: 700 } }, first: true }
        : isBands
          ? { outer: [C.accent, 1.6 * U], under: [C.accent, 0.8 * U], row: [tint(0.25), 0.8 * U], head: { ink: accentText }, first: true }
          : isTalk
            ? { under: [C.text, 0.8 * U], row: hair(0.18), first: true }
          : isForm
            ? { under: [C.heading, 1 * U], row: hair(0.3) }
            : { outer: [C.text, 1.2 * U], under: [C.text, 0.6 * U], row: hair(0.25) }

  const vertical: Theme['vertical'] = isVertical
    ? {
        line: hexA(C.accent, dark ? 0.45 : 0.5),
        edge: hexA(C.accent, dark ? 0.75 : 0.88),
        ruled: D.paper === 'ruled',
        frame: D.frame === 'inset' ? 'border' : D.frame,
        cover: dark ? '#22262C' : C.accent,
        thread: hexA('#F6EFDF', 0.72),
        slip: dark ? '#E9E1CF' : C.bg,
        slipInk: dark ? '#1C1A17' : C.heading,
        seal: '#B23A2A',
      }
    : undefined

  const theme: Theme = {
    id,
    section,
    vertical,
    talk,
    form,
    collage,
    hero: heroBlock,
    sink: D.titleDeco === 'sunk' ? 44 * U : undefined,
    colophon: running ? { font: bf, size: 14 * U, lineHeight: 1.6, color: C.text, align: 'right' } : undefined,
    swatch: [C.bg, C.text, C.accent],
    ink: C.heading,
    figures,
    padding,
    cardPadding,
    body: { font: bf, size: body, lineHeight: z.line, color: C.text, justify: D.justify, paraGap: z.para * U, indent: D.indent ? 2 : 0 },
    headings: { 1: h1, 2: h2, 3: h3 },
    bold: { font: { ...bf, weight: 700 }, color: C.heading },
    italic: { font: { family: familyOf('kai'), weight: 400 }, color: C.text },
    mark: {
      color: isBoard && D.mark !== 'invert' ? hexA(S.colors.accent, 0.7) : isMarked && D.mark === 'under' ? C.accent : { band: tint(0.24), under: isRail ? C.accent : tint(isForm ? 1 : 0.55), box: tint(0.14), invert: C.accent }[D.mark],
      kind: isMarked && D.mark === 'under' ? 'line' : D.mark,
      ink: isMarked && D.mark !== 'invert' ? C.heading : undefined,
      text: collage?.slip ?? C.bg,
    },
    code: { font: { family: familyOf('mono'), weight: 400 }, color: C.text, bg: mix(collage?.slip ?? C.bg, dark ? '#FFFFFF' : '#000000', dark ? 0.07 : 0.05), inlineBg: faint, size: (z.body - 1.5) * U },
    link: { color: accentText },
    quote,
    list,
    table,
    hr,
    // printed photographs have square corners
    image: { radius: isTalk ? 14 * U : 0 },
    dropCap: D.dropCap && !isQuote ? { font: { ...hf, weight: 900 }, color: C.accent, lines: 2 } : undefined,
    meta: D.meta && !isCover && !isQuote && !isRail
      ? running
        ? // under the title of a book stands who wrote it, and nothing else
          { font: { family: familyOf('kai'), weight: 400 }, size: 14 * U, lineHeight: 1.6, color: C.text, align: D.titleAlign, after: z.titleGap * U, only: 'name' }
        : { font: bf, size: 11.5 * U, lineHeight: 1.6, color: C.muted, align: D.titleAlign, after: z.titleGap * U + (hero ? 6 * U : 0), only: D.masthead !== 'none' ? 'time' : undefined }
      : undefined,
    lead: D.lead
      ? { font: { ...bf, weight: 400 }, size: (z.body + 2) * U, lineHeight: Math.min(z.line, 1.8), color: C.heading, justify: D.justify, align: 'left' }
      : undefined,
    endMark: D.endMark === 'none' || isQuote ? undefined : { kind: D.endMark, color: D.endMark === 'square' ? C.accent : C.muted, font: bf },
    cover,
    background,
    overlay,
    footer: {
      font: bf,
      size: 10.5 * U,
      color: C.muted,
      layout: D.footer,
      numberStyle: D.number,
      headed: D.masthead !== 'none',
      once: isCover || isOwn || isQuote || isVertical || D.meta,
      running: isRail,
      // the running head or the band already carries the number
      hidden: running || D.masthead === 'band',
    },
  }
  if (isLetter) return { ...theme, letter: true, minAspect: 4 / 3 }
  if (isDiary) return { ...theme, minAspect: 4 / 3, diary: { color: C.accent, beside: { font: { ...bf, weight: 700 }, size: 16 * U, lineHeight: 1.72, color: accentText } } }
  if (isReview)
    return {
      ...theme,
      minAspect: 4 / 3,
      review: { color: accentText, off: hexA(C.text, 0.22), small: { font: bf, size: 13 * U, lineHeight: 1.5, color: C.muted }, fade: (a) => hexA(C.bg, a) },
    }
  if (isYear)
    return {
      ...theme,
      minAspect: 4 / 3,
      // without any numbers it is a page like others, and has a title of their size
      headings: { ...theme.headings, 1: { ...h1, size: z.title * 1.7 * U } },
      year: {
        colors: [accentText, C.heading, legible(turned(C.accent), C.text, papers)],
        line: mix(C.bg, C.muted, 0.42),
        title: { font: hf, size: z.title * U, lineHeight: 1.4, color: C.muted },
        label: { font: { ...bf, weight: 700 }, size: 18 * U, lineHeight: 1.4, color: C.heading },
        small: C.muted,
      },
    }
  if (isInvite) {
    const room = (p: typeof padding) => ({ ...p, bottom: p.bottom + 20 * U })
    return {
      ...theme,
      minAspect: 4 / 3,
      padding: room(theme.padding),
      cardPadding: room(theme.cardPadding),
      body: { ...theme.body, align: 'center', justify: false, indent: 0 },
      headings: { ...theme.headings, 2: { ...theme.headings[2], align: 'center' }, 3: { ...theme.headings[3], align: 'center' } },
      dropCap: undefined,
      invite: {
        line: C.accent,
        over: { font: { ...bf, weight: 700 }, size: 15 * U, lineHeight: 1.5, color: accentText },
        host: { font: { ...bf, weight: 700 }, size: 16.5 * U, lineHeight: 1.6, color: accentText, align: 'center' },
      },
    }
  }
  if (isRecipe) {
    const ink = legible(C.bg, isDark(C.accent) ? '#FFFFFF' : '#000000', [C.accent])
    return {
      ...theme,
      minAspect: 4 / 3,
      headings: { ...theme.headings, 1: { ...h1, color: ink } },
      recipe: {
        ink,
        color: accentText,
        line: mix(C.bg, C.muted, 0.36),
        facts: { font: { ...bf, weight: 700 }, size: 13 * U, lineHeight: 1.65, color: ink },
        small: { font: bf, size: 10.5 * U, lineHeight: 1.6, color: legible(mix(C.accent, ink, 0.8), ink, [C.accent]) },
      },
    }
  }
  if (isEntry)
    return {
      ...theme,
      minAspect: 4 / 3,
      headings: { ...theme.headings, 1: { ...h1, size: z.title * 1.5 * U, lineHeight: 1.18 } },
      entry: {
        sound: { font: bf, size: 17 * U, lineHeight: 1.5, color: accentText },
        tag: { font: { ...bf, weight: 700 }, size: 12.5 * U, lineHeight: 1.5, color: C.heading },
        line: C.heading,
        remark: C.muted,
      },
    }
  if (isTrip)
    return {
      ...theme,
      minAspect: 4 / 3,
      trip: {
        color: accentText,
        paper: C.bg,
        name: { font: { ...hf, weight: hw(900) }, size: (z.body + 2) * U, lineHeight: 1.45, color: C.heading },
        note: { font: bf, size: (z.body - 1.5) * U, lineHeight: 1.6, color: C.muted },
      },
    }
  if (modern) {
    const onAccent = legible(C.bg, isDark(C.accent) ? '#FFFFFF' : '#000000', [C.accent])
    const small = { font: { ...hf, weight: hw(700) }, size: 12.5 * U, lineHeight: 1.6, color: C.heading }
    const sized = { ...theme, minAspect: 4 / 3, headings: { ...theme.headings, 1: { ...h1, size: z.title * U * (modern === 'film' ? 1.5 : 1), lineHeight: 1.16, color: modern === 'essay' ? accentText : C.heading } } }
    // a text of another kind: the same type, set as an article
    const article: Theme = { ...sized, headings: { ...sized.headings, 1: { ...sized.headings[1], size: z.title * (modern === 'line' ? 0.75 : 1) * U } } }
    const words = { kind: modern, small, soft: modern === 'line' ? mix(C.bg, C.muted, 0.9) : C.muted, accent: C.accent, onAccent, fill: mix(C.bg, C.text, dark ? 0.13 : 0.085) }
    return { ...sized, modern: { ...words, article: { ...article, modern: { ...words, kind: 'essay', article } } } }
  }
  if (isMarked) return { ...theme, faded: C.muted, minAspect: 4 / 3 }
  if (isNote) {
    const loud = legible(C.bg, isDark(C.accent) ? '#FFFFFF' : '#000000', [C.accent])
    return {
      ...theme,
      minAspect: 4 / 3,
      note: {
        fill: C.accent,
        ink: loud,
        mark: mix(C.accent, loud, 0.62),
        words: { font: { ...hf, weight: hw(700) }, size: 21 * U * (z.body / 16), lineHeight: 1.7, color: loud },
        source: { font: bf, size: 13 * U, lineHeight: 1.6, color: legible(mix(C.accent, loud, 0.75), loud, [C.accent]) },
      },
    }
  }
  if (!isQuote) return theme
  const look = isExcerpt ? ('marks' as const) : isWindow ? ('bare' as const) : ('corners' as const)
  // small print must also be read where a bar of the window crosses it
  const small = isWindow ? mix(C.text, C.muted, 0.35) : C.muted
  const brackets = { look, color: C.accent, thick: 9 * U, source: { font: bf, size: 12 * U, lineHeight: 1.6, color: small } }
  // the size of a quote is far too large to read an article in
  const text = body * 0.66
  const article: Theme = {
    ...theme,
    brackets,
    body: { ...theme.body, font: S.fonts.body === 'medium' ? { family: familyOf('inter'), weight: 400 } : bf, size: text, lineHeight: 1.85, paraGap: z.para * 0.9 * U },
    headings: {
      1: { ...h1, size: body * 1.66, lineHeight: 1.32, font: { ...hf, weight: hw(900) } },
      2: { ...h2, size: z.h2 * 0.72 * U, font: { ...hf, weight: hw(900) } },
      3: { ...h3, size: text * 1.06, color: C.heading },
    },
    code: { ...theme.code, size: text * 0.9 },
  }
  // in the light of a window one reads a few lines; an article gets plain paper
  if (isWindow) article.brackets = { ...brackets, look: 'marks' }
  return {
    ...theme,
    ...(isWindow && { background: ((ctx, w, h, info) => (info.page.article ? background(ctx, w, h, info) : windowLight(ctx, w, h, info.scale, { light: C.bg, wall: C.accent, shade: C.heading }))) as Theme['background'] }),
    quoteCard: { ...brackets, article, attribution: { font: bf, size: look === 'corners' ? body * 0.72 : 14 * U, lineHeight: 1.6, color: look === 'corners' ? C.text : small } },
    minAspect: 4 / 3,
    body: { ...theme.body, font: { ...bf, weight: bw(700) }, justify: false, indent: 0, align: isExcerpt && center ? 'center' : undefined },
    bold: { ...theme.bold, font: { ...bf, weight: one(S.fonts.body) ? 700 : 900 } },
  }
}
