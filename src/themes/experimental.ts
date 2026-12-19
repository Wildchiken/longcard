import { fontString } from '../engine/fonts'
import { grain, halftone, hexA } from './kit'
import type { Theme } from './types'

const BLACK = ['Archivo Black', 'Noto Sans SC']

// ── 海报 Poster ────────────────────────────────────────────────────────────
// Signal yellow, black blocks, a red misprint shadow. Loud on purpose.

const Y = '#FFD60A'
const K = '#111111'
const R = '#FF3B1F'

export const poster: Theme = {
  id: 'poster',
  family: 'experimental',
  name: { zh: '海报', en: 'Poster' },
  blurb: { zh: '信号黄、黑色色块、红色错位投影', en: 'Signal yellow, black blocks, red shadow' },
  swatch: [Y, K, R],
  ink: K,
  padding: { x: 90, top: 140, bottom: 170 },
  cardPadding: { x: 84, top: 120, bottom: 150 },
  body: { font: { family: ['Space Grotesk', 'Noto Sans SC'], weight: 400 }, size: 39, lineHeight: 1.72, color: K, paraGap: 30 },
  headings: {
    1: {
      font: { family: BLACK, weight: 900 },
      size: 132,
      lineHeight: 1.02,
      color: K,
      before: 40,
      after: 60,
      upper: true,
      paint(ctx, b) {
        b.redraw(ctx, 8, 8, R)
      },
    },
    2: {
      font: { family: BLACK, weight: 900 },
      size: 54,
      lineHeight: 1.5,
      color: Y,
      before: 80,
      after: 30,
      upper: true,
      paint(ctx, b) {
        ctx.fillStyle = K
        b.lineWidths.forEach((lw, i) => ctx.fillRect(-16, i * b.lineHeight + 4, lw + 32, b.lineHeight - 8))
      },
    },
    3: {
      font: { family: BLACK, weight: 900 },
      size: 42,
      lineHeight: 1.5,
      color: K,
      before: 50,
      after: 14,
      paint(ctx, b) {
        ctx.fillStyle = R
        ctx.fillRect(0, b.h - 6, b.lineWidths[b.lineWidths.length - 1], 9)
      },
    },
  },
  bold: { font: { family: ['Space Grotesk', 'Noto Sans SC'], weight: 900 } },
  italic: { font: { family: ['Space Grotesk', 'Noto Sans SC'], weight: 700 }, color: R },
  mark: { color: K, kind: 'invert', text: Y },
  code: { font: { family: ['JetBrains Mono', 'Noto Sans SC'], weight: 400 }, color: Y, bg: K, inlineBg: 'rgba(17,17,17,0.14)' },
  link: { color: R },
  quote: {
    indent: 96,
    color: K,
    font: { family: ['Space Grotesk', 'Noto Sans SC'], weight: 700 },
    paint(ctx, _x, _y, _w, h) {
      ctx.fillStyle = K
      ctx.font = fontString({ family: 'Archivo Black', weight: 400 }, 170)
      ctx.fillText('“', -8, 128)
      ctx.fillRect(4, 136, 14, Math.max(0, h - 140))
    },
  },
  list: {
    indent: 62,
    color: K,
    font: { family: BLACK, weight: 900 },
    marker: (o, i, d) => (o ? String(i).padStart(2, '0') : d === 0 ? '→' : '•'),
    task(ctx, cx, cy, s, done) {
      ctx.fillStyle = K
      ctx.fillRect(cx - s / 2, cy - s / 2, s, s)
      if (!done) {
        ctx.fillStyle = Y
        ctx.fillRect(cx - s / 2 + 5, cy - s / 2 + 5, s - 10, s - 10)
      } else {
        ctx.fillStyle = R
        ctx.fillRect(cx - s / 4, cy - s / 4, s / 2, s / 2)
      }
    },
  },
  hr: {
    height: 40,
    paint(ctx, _x, cy, w) {
      ctx.fillStyle = K
      for (let x = 10; x < w; x += 36) {
        ctx.beginPath()
        ctx.arc(x, cy, 9, 0, Math.PI * 2)
        ctx.fill()
      }
    },
  },
  image: {
    radius: 0,
    space: 20,
    paint(ctx, x, y, w, h) {
      ctx.fillStyle = K
      ctx.fillRect(x + 16, y + 16, w, h)
      ctx.fillRect(x - 6, y - 6, w + 12, h + 12)
    },
  },
  cover: {
    title: { font: { family: BLACK, weight: 900 }, size: 168, lineHeight: 1.0, color: K, align: 'left' },
    sub: { font: { family: ['Space Grotesk', 'Noto Sans SC'], weight: 700 }, size: 40, lineHeight: 1.6, color: K },
    valign: 'bottom',
    upper: true,
    paint(ctx, w, _h, info) {
      ctx.fillStyle = K
      ctx.beginPath()
      ctx.arc(w - 120, 260, 300, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = R
      ctx.beginPath()
      ctx.arc(w - 300, 470, 90, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = K
      ctx.font = fontString({ family: BLACK, weight: 900 }, 30)
      ctx.textAlign = 'left'
      if (info.date) ctx.fillText(info.date, 84, 160)
      if (info.showSignature && info.signature) ctx.fillText(info.signature.toUpperCase(), 84, 204)
    },
  },
  background(ctx, w, h) {
    ctx.fillStyle = Y
    ctx.fillRect(0, 0, w, h)
  },
  overlay(ctx, w, h, info) {
    grain(ctx, w, h, info.scale, { alpha: 0.09, seed: 31, coarse: 1.6 })
  },
  footer: { font: { family: BLACK, weight: 900 }, size: 26, color: K, layout: 'split', rule: K, numberStyle: 'slash' },
}

// ── 孔版 Riso ──────────────────────────────────────────────────────────────
// Two-ink risograph print: blue and fluorescent pink, off-register.

const PAPER = '#F2EDE3'
const BLUE = '#2E4FA8'
const PINK = '#FF4FA7'
const SERIF = ['Fraunces', 'Noto Serif SC']

export const riso: Theme = {
  id: 'riso',
  family: 'experimental',
  name: { zh: '孔版', en: 'Riso' },
  blurb: { zh: '双色孔版印刷：蓝与荧光粉，套色错位', en: 'Blue and fluoro pink, slightly off-register' },
  swatch: [PAPER, BLUE, PINK],
  ink: BLUE,
  padding: { x: 110, top: 160, bottom: 170 },
  cardPadding: { x: 100, top: 140, bottom: 150 },
  body: { font: { family: SERIF, weight: 400 }, size: 38, lineHeight: 1.88, color: BLUE, paraGap: 30, justify: true },
  headings: {
    1: {
      font: { family: SERIF, weight: 900 },
      size: 92,
      lineHeight: 1.18,
      color: BLUE,
      before: 40,
      after: 64,
      paint(ctx, b) {
        ctx.globalCompositeOperation = 'multiply'
        b.redraw(ctx, -7, 6, PINK)
      },
    },
    2: {
      font: { family: SERIF, weight: 900 },
      size: 54,
      lineHeight: 1.4,
      color: BLUE,
      before: 80,
      after: 28,
      paint(ctx, b) {
        ctx.globalCompositeOperation = 'multiply'
        b.redraw(ctx, -4, 3, PINK)
      },
    },
    3: { font: { family: SERIF, weight: 700 }, size: 42, lineHeight: 1.55, color: PINK, before: 50, after: 12 },
  },
  bold: { font: { family: SERIF, weight: 700 }, color: '#1E3780' },
  italic: { font: { family: ['Fraunces', 'LXGW WenKai'], weight: 400, italic: true }, color: '#D93A8C' },
  mark: { color: hexA(PINK, 0.42), kind: 'band' },
  code: { font: { family: ['JetBrains Mono', 'Noto Sans SC'], weight: 400 }, color: BLUE, bg: hexA(PINK, 0.14), inlineBg: hexA(PINK, 0.18) },
  link: { color: PINK },
  quote: {
    indent: 60,
    color: '#25428F',
    font: { family: ['Fraunces', 'LXGW WenKai'], weight: 400 },
    paint(ctx, _x, _y, w, h) {
      ctx.save()
      ctx.globalCompositeOperation = 'multiply'
      halftone(ctx, -20, -18, w + 20, h + 36, 14, hexA(PINK, 0.32), (u) => 0.62 - u * 0.58)
      ctx.restore()
    },
  },
  list: {
    indent: 54,
    color: PINK,
    font: { family: SERIF, weight: 900 },
    marker: (o, i, d) => (o ? `${i}` : d === 0 ? '●' : '○'),
    task(ctx, cx, cy, s, done) {
      ctx.strokeStyle = BLUE
      ctx.lineWidth = 3
      ctx.strokeRect(cx - s / 2, cy - s / 2, s, s)
      if (done) {
        ctx.globalCompositeOperation = 'multiply'
        ctx.fillStyle = PINK
        ctx.fillRect(cx - s / 2 + 4, cy - s / 2 - 2, s - 2, s - 2)
      }
    },
  },
  hr: {
    height: 44,
    paint(ctx, _x, cy, w) {
      ctx.strokeStyle = PINK
      ctx.lineWidth = 5
      ctx.lineJoin = 'miter'
      ctx.beginPath()
      for (let x = 0, i = 0; x <= w; x += 22, i++) ctx.lineTo(x, cy + (i % 2 ? -9 : 9))
      ctx.stroke()
    },
  },
  image: {
    radius: 0,
    after(ctx, x, y, w, h) {
      // print the photo in our two inks
      ctx.save()
      ctx.globalCompositeOperation = 'saturation'
      ctx.fillStyle = '#808080'
      ctx.fillRect(x, y, w, h)
      ctx.globalCompositeOperation = 'screen'
      ctx.fillStyle = hexA(BLUE, 0.55)
      ctx.fillRect(x, y, w, h)
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = hexA(PINK, 0.35)
      ctx.fillRect(x + 6, y - 4, w, h)
      ctx.restore()
    },
  },
  cover: {
    title: { font: { family: SERIF, weight: 900 }, size: 124, lineHeight: 1.12, color: BLUE, align: 'left' },
    sub: { font: { family: ['Fraunces', 'LXGW WenKai'], weight: 400 }, size: 40, lineHeight: 1.65, color: BLUE },
    valign: 'bottom',
    paint(ctx, w, _h, info) {
      ctx.save()
      ctx.globalCompositeOperation = 'multiply'
      halftone(ctx, w * 0.25, 120, w * 0.8, w * 0.8, 26, PINK, (u, v) => {
        const d = Math.hypot(u - 0.5, v - 0.5) * 2
        return d > 1 ? 0 : 1 - d * 0.85
      })
      ctx.fillStyle = hexA(BLUE, 0.9)
      ctx.beginPath()
      ctx.arc(w * 0.42, 420, 120, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      ctx.fillStyle = BLUE
      ctx.font = fontString({ family: ['Space Grotesk', 'Noto Sans SC'], weight: 700 }, 26)
      ctx.textAlign = 'left'
      if (info.date) ctx.fillText(info.date, 100, 130)
    },
  },
  background(ctx, w, h) {
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, w, h)
  },
  overlay(ctx, w, h, info) {
    ctx.save()
    ctx.globalCompositeOperation = 'multiply'
    halftone(ctx, w - 260, 0, 260, 260, 18, hexA(PINK, 0.8), (u, v) => Math.max(0, u + (1 - v) - 1.1))
    ctx.restore()
    grain(ctx, w, h, info.scale, { alpha: 0.11, seed: 41, coarse: 1.3 })
  },
  footer: { font: { family: ['Space Grotesk', 'Noto Sans SC'], weight: 700 }, size: 24, color: PINK, layout: 'split', numberStyle: 'slash' },
}
