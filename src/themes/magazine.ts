import { fontString } from '../engine/fonts'
import { fibres, grain, halftone, hexA } from './kit'
import type { Theme } from './types'

const SERIF = ['Fraunces', 'Noto Serif SC']
const SERIF_CN = 'Noto Serif SC'
const SANS = ['Space Grotesk', 'Noto Sans SC']

// ── 书页 Folio ─────────────────────────────────────────────────────────────
// A page from a well-made book: cream stock, red drop cap, quiet rules.

const F_INK = '#221D17'
const F_RED = '#A1342A'
const F_PAPER = '#F3EDE1'

export const folio: Theme = {
  id: 'folio',
  family: 'magazine',
  name: { zh: '书页', en: 'Folio' },
  blurb: { zh: '米色书纸、红色首字下沉、两端对齐', en: 'Cream stock, red drop cap, justified text' },
  swatch: [F_PAPER, F_INK, F_RED],
  ink: F_INK,
  padding: { x: 120, top: 150, bottom: 170 },
  cardPadding: { x: 108, top: 130, bottom: 150 },
  body: { font: { family: SERIF, weight: 400 }, size: 38, lineHeight: 1.9, color: F_INK, justify: true, paraGap: 30 },
  headings: {
    1: {
      font: { family: SERIF, weight: 900 },
      size: 74,
      lineHeight: 1.32,
      color: F_INK,
      align: 'center',
      before: 40,
      after: 96,
      paint(ctx, b) {
        const cy = b.h + 46
        ctx.fillStyle = F_RED
        ctx.save()
        ctx.translate(b.w / 2, cy)
        ctx.rotate(Math.PI / 4)
        ctx.fillRect(-6, -6, 12, 12)
        ctx.restore()
        ctx.fillStyle = hexA(F_INK, 0.55)
        ctx.fillRect(b.w / 2 - 150, cy - 1, 124, 2)
        ctx.fillRect(b.w / 2 + 26, cy - 1, 124, 2)
      },
    },
    2: {
      font: { family: SERIF, weight: 700 },
      size: 50,
      lineHeight: 1.45,
      color: F_INK,
      before: 86,
      after: 34,
      paint(ctx) {
        ctx.fillStyle = F_RED
        ctx.fillRect(0, -26, 44, 4)
      },
    },
    3: { font: { family: SERIF, weight: 700 }, size: 40, lineHeight: 1.6, color: F_RED, before: 56, after: 18 },
  },
  bold: { font: { family: SERIF, weight: 700 }, color: '#000' },
  italic: { font: { family: ['Fraunces', 'LXGW WenKai'], weight: 400, italic: true } },
  mark: { color: hexA(F_RED, 0.28), kind: 'under' },
  code: { font: { family: ['JetBrains Mono', 'Noto Sans SC'], weight: 400 }, color: '#3B3128', bg: '#E9E1D2', inlineBg: '#E6DDCB' },
  link: { color: F_RED },
  quote: {
    indent: 64,
    color: '#5E5346',
    font: { family: ['Fraunces', 'LXGW WenKai'], weight: 400, italic: false },
    paint(ctx, _x, _y, _w, h) {
      ctx.fillStyle = F_RED
      ctx.font = fontString({ family: 'Fraunces', weight: 900 }, 120)
      ctx.fillText('“', -6, 84)
      ctx.fillStyle = hexA(F_INK, 0.25)
      ctx.fillRect(14, 96, 2, Math.max(0, h - 96))
    },
  },
  list: {
    indent: 56,
    color: F_RED,
    font: { family: SERIF, weight: 700 },
    marker: (o, i, d) => (o ? `${i}.` : d === 0 ? '◆' : '◇'),
    task(ctx, cx, cy, s, done) {
      ctx.strokeStyle = F_INK
      ctx.lineWidth = 2
      ctx.strokeRect(cx - s / 2, cy - s / 2, s, s)
      if (done) {
        ctx.fillStyle = F_RED
        ctx.fillRect(cx - s / 2 + 6, cy - s / 2 + 6, s - 12, s - 12)
      }
    },
  },
  hr: {
    height: 60,
    paint(ctx, _x, cy, w) {
      ctx.fillStyle = F_RED
      ctx.font = fontString({ family: SERIF_CN, weight: 700 }, 34)
      ctx.textAlign = 'center'
      ctx.fillText('＊　＊　＊', w / 2, cy + 12)
    },
  },
  image: {
    radius: 0,
    after(ctx, x, y, w, h) {
      ctx.strokeStyle = hexA(F_INK, 0.8)
      ctx.lineWidth = 2
      ctx.strokeRect(x + 14, y + 14, w - 28, h - 28)
    },
  },
  dropCap: { font: { family: SERIF_CN, weight: 900 }, color: F_RED, lines: 3 },
  cover: {
    title: { font: { family: SERIF, weight: 900 }, size: 104, lineHeight: 1.25, color: F_INK, align: 'center' },
    sub: { font: { family: ['Fraunces', 'LXGW WenKai'], weight: 400 }, size: 38, lineHeight: 1.7, color: '#6B5F50', align: 'center' },
    valign: 'center',
    paint(ctx, w, h, info) {
      ctx.fillStyle = F_INK
      ctx.fillRect(108, 150, w - 216, 3)
      ctx.fillRect(108, 160, w - 216, 1)
      ctx.fillRect(108, h - 160, w - 216, 1)
      ctx.fillRect(108, h - 153, w - 216, 3)
      ctx.font = fontString({ family: 'Fraunces', weight: 400, italic: true }, 28)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#6B5F50'
      if (info.date) ctx.fillText(info.date, w / 2, 118)
      if (info.showSignature && info.signature) ctx.fillText(info.signature, w / 2, h - 104)
      ctx.fillStyle = F_RED
      ctx.save()
      ctx.translate(w / 2, h / 2 - 300)
      ctx.rotate(Math.PI / 4)
      ctx.fillRect(-9, -9, 18, 18)
      ctx.restore()
    },
  },
  background(ctx, w, h, info) {
    ctx.fillStyle = F_PAPER
    ctx.fillRect(0, 0, w, h)
    fibres(ctx, w, h, info.scale, 'rgba(120,90,50,0.10)', 'rgba(255,255,255,0.35)', 11)
  },
  overlay(ctx, w, h, info) {
    grain(ctx, w, h, info.scale, { alpha: 0.05, seed: 2 })
  },
  footer: { font: { family: ['Fraunces', 'Noto Serif SC'], weight: 400, italic: true }, size: 26, color: '#7A6C5B', layout: 'split', numberStyle: 'roman' },
}

// ── 周刊 Weekly ────────────────────────────────────────────────────────────
// Newsprint: heavy black headlines, signal red, halftone and rules.

const W_INK = '#141414'
const W_RED = '#E0331C'
const W_PAPER = '#ECE9E1'

export const weekly: Theme = {
  id: 'weekly',
  family: 'magazine',
  name: { zh: '周刊', en: 'Weekly' },
  blurb: { zh: '新闻纸、粗黑标题、信号红', en: 'Newsprint, heavy headlines, signal red' },
  swatch: [W_PAPER, W_INK, W_RED],
  ink: W_INK,
  padding: { x: 96, top: 130, bottom: 170 },
  cardPadding: { x: 90, top: 120, bottom: 150 },
  body: { font: { family: SERIF, weight: 400 }, size: 37, lineHeight: 1.85, color: '#1E1E1E', justify: true, paraGap: 28, indent: 2 },
  headings: {
    1: {
      font: { family: ['Archivo Black', 'Noto Sans SC'], weight: 900 },
      size: 88,
      lineHeight: 1.16,
      color: W_INK,
      before: 50,
      after: 60,
      paint(ctx, b) {
        ctx.fillStyle = W_INK
        ctx.fillRect(0, -34, b.w, 10)
        ctx.fillRect(0, -18, b.w, 2)
        ctx.fillRect(0, b.h + 26, b.w, 2)
      },
    },
    2: {
      font: { family: ['Archivo Black', 'Noto Sans SC'], weight: 900 },
      size: 50,
      lineHeight: 1.3,
      color: W_INK,
      before: 80,
      after: 30,
      paint(ctx) {
        ctx.fillStyle = W_RED
        ctx.fillRect(0, -30, 120, 8)
      },
    },
    3: { font: { family: ['Space Grotesk', 'Noto Sans SC'], weight: 700 }, size: 38, lineHeight: 1.5, color: W_RED, before: 50, after: 14, upper: true },
  },
  bold: { font: { family: ['Space Grotesk', 'Noto Sans SC'], weight: 700 } },
  italic: { font: { family: ['Fraunces', 'Noto Serif SC'], weight: 400, italic: true } },
  mark: { color: W_INK, kind: 'invert', text: W_PAPER },
  code: { font: { family: ['JetBrains Mono', 'Noto Sans SC'], weight: 400 }, color: W_PAPER, bg: W_INK, inlineBg: '#D8D4CA' },
  link: { color: W_RED },
  quote: {
    indent: 70,
    color: W_INK,
    font: { family: SANS, weight: 700 },
    paint(ctx, _x, _y, _w, h) {
      ctx.fillStyle = W_RED
      ctx.fillRect(0, 6, 12, h - 12)
    },
  },
  list: {
    indent: 58,
    color: W_RED,
    font: { family: ['Archivo Black', 'Noto Sans SC'], weight: 900 },
    marker: (o, i, d) => (o ? String(i).padStart(2, '0') : d === 0 ? '■' : '□'),
    task(ctx, cx, cy, s, done) {
      ctx.fillStyle = done ? W_RED : 'transparent'
      ctx.strokeStyle = W_INK
      ctx.lineWidth = 3
      ctx.fillRect(cx - s / 2, cy - s / 2, s, s)
      ctx.strokeRect(cx - s / 2, cy - s / 2, s, s)
    },
  },
  hr: {
    height: 36,
    paint(ctx, _x, cy, w) {
      ctx.fillStyle = W_INK
      ctx.fillRect(0, cy - 5, w, 4)
      ctx.fillRect(0, cy + 3, w, 1.5)
    },
  },
  image: {
    radius: 0,
    paint(ctx, x, y, w, h) {
      ctx.fillStyle = W_INK
      ctx.fillRect(x - 4, y - 4, w + 8, h + 8)
    },
    after(ctx, x, y, w, h) {
      ctx.save()
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = 'rgba(236,233,225,0.18)'
      ctx.fillRect(x, y, w, h)
      ctx.restore()
    },
  },
  cover: {
    title: { font: { family: ['Archivo Black', 'Noto Sans SC'], weight: 900 }, size: 128, lineHeight: 1.08, color: W_INK, align: 'left' },
    sub: { font: { family: SERIF, weight: 400 }, size: 38, lineHeight: 1.7, color: '#333' },
    valign: 'bottom',
    paint(ctx, w, _h, info) {
      ctx.fillStyle = W_INK
      ctx.fillRect(90, 110, w - 180, 14)
      ctx.fillRect(90, 132, w - 180, 3)
      ctx.font = fontString({ family: ['Space Grotesk', 'Noto Sans SC'], weight: 700 }, 28)
      ctx.textAlign = 'left'
      if (info.signature && info.showSignature) ctx.fillText(info.signature.toUpperCase(), 90, 190)
      ctx.textAlign = 'right'
      if (info.date) ctx.fillText(info.date, w - 90, 190)
      // red halftone sun
      halftone(ctx, w * 0.36, 260, w * 0.56, w * 0.56, 22, W_RED, (u, v) => {
        const d = Math.hypot(u - 0.5, v - 0.5) * 2
        return d > 1 ? 0 : 1 - d * 0.7
      })
    },
  },
  background(ctx, w, h, info) {
    ctx.fillStyle = W_PAPER
    ctx.fillRect(0, 0, w, h)
    fibres(ctx, w, h, info.scale, 'rgba(60,60,60,0.07)', 'rgba(255,255,255,0.3)', 5)
  },
  overlay(ctx, w, h, info) {
    grain(ctx, w, h, info.scale, { alpha: 0.08, seed: 9 })
  },
  footer: { font: { family: ['Space Grotesk', 'Noto Sans SC'], weight: 700 }, size: 24, color: W_INK, layout: 'split', rule: W_INK, numberStyle: 'slash' },
}
