import type { PageInfo, Theme } from '../themes/types'
import { fontString } from './fonts'
import { imageSource } from './images'
import type { Op, Page } from './types'

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  if (r > 0) ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2))
  else ctx.rect(x, y, w, h)
}

const looked = new Map<string, number>()

/** How far to the right of the middle of its cell the ink of a mark lies. */
function inkMiddle(ctx: CanvasRenderingContext2D, text: string, { actualBoundingBoxLeft: left, actualBoundingBoxRight: right, width }: TextMetrics) {
  // Safari gives the whole cell of a Chinese mark as its ink: draw it, and look
  if (Math.abs(right - left) > width * 0.02 || left + right < width * 0.9) return (right - left) / 2
  const key = ctx.font + text
  let at = looked.get(key)
  if (at === undefined) {
    const c = document.createElement('canvas')
    const n = (c.width = c.height = Math.ceil(width * 2))
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.font = ctx.font
    g.textAlign = 'center'
    g.fillText(text, n / 2, n * 0.7)
    const { data } = g.getImageData(0, 0, n, n)
    let from = n
    let to = -1
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 60) continue
      const x = (i >> 2) % n
      from = Math.min(from, x)
      to = Math.max(to, x)
    }
    at = to < 0 ? 0 : (from + to + 1 - n) / 2
    looked.set(key, at)
  }
  return at
}

/** Draw a list of ops. `y0`/`y1` cull anything far outside the visible strip. */
export function drawOps(ctx: CanvasRenderingContext2D, ops: Op[], y0 = -Infinity, y1 = Infinity) {
  let font = ''
  ctx.textBaseline = 'alphabetic'
  for (const op of ops) {
    switch (op.k) {
      case 'text': {
        // the letters of a poster reach a thousand units up
        if (op.y < y0 - 300 || op.y > y1 + 1000) break
        if (op.font !== font) {
          ctx.font = op.font
          font = op.font
        }
        ctx.fillStyle = op.color
        ctx.fillText(op.text, op.x, op.y)
        break
      }
      case 'glyph': {
        // a sideways word can be long: its centre may be far from its ends
        if (op.y < y0 - 900 || op.y > y1 + 900) break
        if (op.font !== font) {
          ctx.font = op.font
          font = op.font
        }
        ctx.fillStyle = op.color
        // the middle of the em box sits this far above the baseline
        const mid = op.size * 0.38
        ctx.textAlign = 'center'
        if (op.as === 'up') ctx.fillText(op.text, op.x, op.y + mid)
        else if (op.as === 'side') {
          ctx.save()
          ctx.translate(op.x, op.y)
          ctx.rotate(Math.PI / 2)
          ctx.fillText(op.text, 0, mid)
          ctx.restore()
        } else {
          // horizontal fonts set these marks low and left: move their ink
          const m = ctx.measureText(op.text)
          const ix = inkMiddle(ctx, op.text, m)
          const iy = (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2
          const d = op.as === 'corner' ? op.size * 0.3 : 0
          ctx.fillText(op.text, op.x + d - ix, op.y - d - iy)
        }
        ctx.textAlign = 'left'
        break
      }
      case 'rect':
        if (op.y + op.h < y0 || op.y > y1) break
        ctx.fillStyle = op.color
        roundRect(ctx, op.x, op.y, op.w, op.h, op.r ?? 0)
        ctx.fill()
        break
      case 'image': {
        if (op.y + op.h < y0 || op.y > y1) break
        const img = imageSource(op.src)
        if (!img) break
        ctx.save()
        roundRect(ctx, op.x, op.y, op.w, op.h, op.r ?? 0)
        ctx.clip()
        ctx.drawImage(img, op.x - (op.cut?.left ?? 0), op.y - (op.cut?.from ?? 0), op.cut?.w ?? op.w, op.cut?.h ?? op.h)
        ctx.restore()
        break
      }
      case 'fn':
        if (op.y + op.h + 200 < y0 || op.y - 200 > y1) break
        ctx.save()
        ctx.translate(op.x, op.y)
        op.fn(ctx)
        ctx.restore()
        font = ''
        break
    }
  }
}

function pad2(n: number) {
  return n < 10 ? '0' + n : String(n)
}

function toRoman(n: number) {
  const map: [number, string][] = [
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ]
  let out = ''
  for (const [v, s] of map)
    while (n >= v) {
      out += s
      n -= v
    }
  return n > 0 || out === '' ? String(n) : out
}

function pageLabel(theme: Theme, i: number, total: number) {
  switch (theme.footer.numberStyle) {
    case 'roman':
      return total > 39 ? `${i} / ${total}` : `${toRoman(i)} / ${toRoman(total)}`
    case 'dash':
      return `— ${i} —`
    case 'plain':
      return `${i}`
    default:
      return `${pad2(i)} / ${pad2(total)}`
  }
}

/** Cut a line to a width, with an ellipsis. */
export function shorten(ctx: CanvasRenderingContext2D, text: string, font: string, w: number) {
  ctx.font = font
  if (ctx.measureText(text).width <= w) return text
  let t = Array.from(text)
  while (t.length > 1 && ctx.measureText(t.join('') + '…').width > w) t = t.slice(0, -1)
  return t.join('') + '…'
}

function paintFooter(ctx: CanvasRenderingContext2D, theme: Theme, info: PageInfo) {
  const { page } = info
  const cards = info.mode !== 'long'
  const f = theme.footer
  if (page.cover || (f.hidden && cards)) return
  const pad = cards ? theme.cardPadding : theme.padding
  const x0 = pad.x
  const x1 = page.width - pad.x
  const base = page.height - pad.bottom * 0.42
  // a single card needs no "1"
  const number = cards && info.pageNumbers && page.numTotal > 1 && !page.bare ? pageLabel(theme, page.num, page.numTotal) : ''
  const who = info.showSignature ? info.signature : ''
  const last = f.headed ? undefined : page.unsaid
  const date = last?.date ? info.date : ''
  const running = !cards || f.headed || f.once ? '' : (f.running && info.title) || who
  // Keep dates at the closing edge even when there is a folio.
  const split = f.layout === 'split' && !f.running
  const together = split && number && date
  const right = together ? date + '　' + number : number || date
  const names = [running || (last?.name ? who : ''), !together && (number || f.running) ? date : ''].filter(Boolean).join('　')
  if (!names && !right) return
  ctx.save()
  ctx.font = fontString(f.font, f.size)
  const width = x1 - x0
  const room = split && names ? width - (right ? ctx.measureText(right).width + f.size : 0) : width * 0.7
  const left = names && shorten(ctx, names, ctx.font, room)
  ctx.fillStyle = f.color
  ctx.textBaseline = 'alphabetic'
  if (f.running && cards) {
    // on the page's grid: the number in the rail, the title over the text
    ctx.fillText(left, x0 + (theme.section?.inset ?? 0) + (theme.section?.gap ?? 0), base)
    ctx.fillStyle = theme.ink
    ctx.font = fontString({ ...f.font, weight: 700 }, f.size)
    if (number) ctx.fillText(number, x0, base)
    ctx.restore()
    return
  }
  if (f.rule) {
    ctx.fillStyle = f.rule
    ctx.fillRect(x0, base - f.size * 1.7, x1 - x0, 2)
    ctx.fillStyle = f.color
  }
  if (f.layout === 'split') {
    ctx.textAlign = 'left'
    if (left) ctx.fillText(left, x0, base)
    ctx.textAlign = 'right'
    if (right) ctx.fillText(right, x1, base)
  } else if (f.layout === 'center') {
    ctx.textAlign = 'center'
    ctx.fillText([left, right].filter(Boolean).join('   ·   '), page.width / 2, base)
  } else {
    ctx.textAlign = 'center'
    if (left && right) {
      ctx.fillText(left, page.width / 2, base - f.size * 1.4)
      ctx.fillText(right, page.width / 2, base)
    } else ctx.fillText(left || right, page.width / 2, base)
  }
  ctx.restore()
}

function paintWatermark(ctx: CanvasRenderingContext2D, theme: Theme, info: PageInfo, y0: number, y1: number) {
  const text = info.watermark.trim()
  if (!text) return
  const { width, height } = info.page
  ctx.save()
  ctx.globalAlpha = 0.07
  ctx.fillStyle = theme.ink
  ctx.font = fontString(theme.footer.font, 30)
  ctx.textAlign = 'center'
  const tw = ctx.measureText(text).width + 160
  const stepY = 220
  const lean = Math.PI / 9
  ctx.translate(width / 2, 0)
  ctx.rotate(-lean)
  const span = width + height
  for (let y = -span * 0.2; y < span; y += stepY) {
    const odd = Math.round(y / stepY) % 2 ? tw / 2 : 0
    for (let x = -span; x < span; x += tw) {
      // most of them are far above or below a strip of a long page
      const at = y * Math.cos(lean) - (x + odd) * Math.sin(lean)
      if (at > y0 - tw && at < y1 + tw) ctx.fillText(text, x + odd, y)
    }
  }
  ctx.restore()
}

export interface PaintOptions {
  scale: number
  /** page-unit range to draw (strips of very long pages) */
  y0?: number
  y1?: number
  info: Omit<PageInfo, 'page' | 'scale'>
}

/** Paint one page (or a horizontal strip of it) onto a canvas context. */
export function paintPage(ctx: CanvasRenderingContext2D, page: Page, theme: Theme, opt: PaintOptions) {
  const y0 = opt.y0 ?? 0
  const y1 = opt.y1 ?? page.height
  const info: PageInfo = { ...opt.info, page, scale: opt.scale }
  // opaque canvases show black wherever a fractional clip edge leaves a gap
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = theme.swatch[0]
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.restore()
  ctx.save()
  ctx.scale(opt.scale, opt.scale)
  ctx.translate(0, -y0)
  ctx.beginPath()
  ctx.rect(0, y0, page.width, y1 - y0)
  ctx.clip()
  ctx.save()
  theme.background(ctx, page.width, page.height, info)
  ctx.restore()
  if (page.cover && theme.cover.paint) {
    ctx.save()
    theme.cover.paint(ctx, page.width, page.height, info)
    ctx.restore()
  }
  drawOps(ctx, page.ops, y0, y1)
  if (theme.overlay) {
    ctx.save()
    theme.overlay(ctx, page.width, page.height, info)
    ctx.restore()
  }
  paintFooter(ctx, theme, info)
  paintWatermark(ctx, theme, info, y0, y1)
  ctx.restore()
}
