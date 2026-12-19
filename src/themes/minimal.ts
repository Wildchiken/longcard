import { fontString } from '../engine/fonts'
import { grain, hexA } from './kit'
import type { Theme } from './types'

const SANS = ['Space Grotesk', 'Noto Sans SC']
const SANS_CN = 'Noto Sans SC'

// ── 素白 Plain ─────────────────────────────────────────────────────────────
// Nothing but type and space. One blue for links and marks.

const P_INK = '#111111'
const P_GREY = '#7A7A7A'
const P_BLUE = '#2D5BFF'

export const plain: Theme = {
  id: 'plain',
  family: 'minimal',
  name: { zh: '素白', en: 'Plain' },
  blurb: { zh: '大留白、黑体、只有一种蓝', en: 'White space, sans serif, one blue' },
  swatch: ['#FFFFFF', P_INK, P_BLUE],
  ink: P_INK,
  padding: { x: 128, top: 170, bottom: 170 },
  cardPadding: { x: 112, top: 150, bottom: 150 },
  body: { font: { family: SANS_CN, weight: 400 }, size: 37, lineHeight: 1.85, color: '#222', paraGap: 34 },
  headings: {
    1: { font: { family: SANS, weight: 700 }, size: 70, lineHeight: 1.3, color: P_INK, before: 30, after: 64 },
    2: { font: { family: SANS, weight: 700 }, size: 46, lineHeight: 1.45, color: P_INK, before: 90, after: 26 },
    3: { font: { family: SANS, weight: 700 }, size: 37, lineHeight: 1.6, color: P_GREY, before: 54, after: 10 },
  },
  bold: { font: { family: SANS, weight: 700 }, color: P_INK },
  italic: { font: { family: ['Instrument Serif', 'Noto Serif SC'], weight: 400, italic: true } },
  mark: { color: hexA(P_BLUE, 0.13), kind: 'box' },
  code: { font: { family: ['JetBrains Mono', SANS_CN], weight: 400 }, color: '#222', bg: '#F4F4F4', inlineBg: '#F0F0F0' },
  link: { color: P_BLUE },
  quote: {
    indent: 48,
    color: '#555',
    paint(ctx, _x, _y, _w, h) {
      ctx.fillStyle = P_INK
      ctx.fillRect(0, 10, 3, h - 20)
    },
  },
  list: {
    indent: 50,
    color: P_GREY,
    font: { family: SANS, weight: 400 },
    marker: (o, i, d) => (o ? `${i}` : d === 0 ? '—' : '·'),
    task(ctx, cx, cy, s, done) {
      ctx.strokeStyle = done ? P_BLUE : '#BBB'
      ctx.fillStyle = P_BLUE
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.roundRect(cx - s / 2, cy - s / 2, s, s, 6)
      if (done) ctx.fill()
      else ctx.stroke()
      if (done) {
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 3.5
        ctx.beginPath()
        ctx.moveTo(cx - s * 0.25, cy)
        ctx.lineTo(cx - s * 0.05, cy + s * 0.2)
        ctx.lineTo(cx + s * 0.28, cy - s * 0.2)
        ctx.stroke()
      }
    },
  },
  hr: {
    height: 30,
    paint(ctx, _x, cy) {
      ctx.fillStyle = P_INK
      ctx.fillRect(0, cy - 1.5, 72, 3)
    },
  },
  image: { radius: 18 },
  cover: {
    title: { font: { family: SANS, weight: 700 }, size: 100, lineHeight: 1.2, color: P_INK, align: 'left' },
    sub: { font: { family: SANS_CN, weight: 400 }, size: 36, lineHeight: 1.75, color: P_GREY },
    valign: 'bottom',
    paint(ctx, w, _h, info) {
      ctx.fillStyle = P_BLUE
      ctx.fillRect(112, 150, 28, 28)
      ctx.fillStyle = P_GREY
      ctx.font = fontString({ family: SANS, weight: 400 }, 26)
      ctx.textAlign = 'right'
      if (info.date) ctx.fillText(info.date, w - 112, 174)
    },
  },
  background(ctx, w, h) {
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, w, h)
  },
  footer: { font: { family: SANS, weight: 400 }, size: 24, color: '#9A9A9A', layout: 'split', numberStyle: 'slash' },
}

// ── 夜读 Night ─────────────────────────────────────────────────────────────
// Warm dark page for late reading, amber accents, soft light from above.

const N_BG = '#16161A'
const N_TEXT = '#D8D3C8'
const N_AMBER = '#E2B15B'

export const night: Theme = {
  id: 'night',
  family: 'minimal',
  name: { zh: '夜读', en: 'Night' },
  blurb: { zh: '深色纸面、琥珀色点缀、宋体', en: 'Dark page, amber accents, serif' },
  swatch: [N_BG, N_TEXT, N_AMBER],
  ink: '#F0EBE0',
  padding: { x: 120, top: 170, bottom: 170 },
  cardPadding: { x: 108, top: 150, bottom: 150 },
  body: { font: { family: ['Noto Serif SC'], weight: 400 }, size: 37, lineHeight: 1.95, color: N_TEXT, paraGap: 32, justify: true },
  headings: {
    1: {
      font: { family: ['Instrument Serif', 'Noto Serif SC'], weight: 400 },
      size: 72,
      lineHeight: 1.3,
      color: '#F4EFE4',
      align: 'center',
      before: 30,
      after: 80,
      paint(ctx, b) {
        ctx.fillStyle = N_AMBER
        ctx.fillRect(b.w / 2 - 24, b.h + 36, 48, 3)
      },
    },
    2: { font: { family: ['Instrument Serif', 'Noto Serif SC'], weight: 400 }, size: 50, lineHeight: 1.45, color: '#F4EFE4', before: 90, after: 28 },
    3: { font: { family: ['Noto Serif SC'], weight: 700 }, size: 38, lineHeight: 1.6, color: N_AMBER, before: 54, after: 12 },
  },
  bold: { font: { family: ['Noto Serif SC'], weight: 700 }, color: '#FFFFFF' },
  italic: { font: { family: ['Instrument Serif', 'LXGW WenKai'], weight: 400, italic: true }, color: '#EAD9B8' },
  mark: { color: hexA(N_AMBER, 0.55), kind: 'under' },
  code: { font: { family: ['JetBrains Mono', 'Noto Sans SC'], weight: 400 }, color: '#E6E0D2', bg: '#202027', inlineBg: '#2A2A33' },
  link: { color: N_AMBER },
  quote: {
    indent: 56,
    color: '#A9A396',
    font: { family: ['Instrument Serif', 'LXGW WenKai'], weight: 400 },
    paint(ctx, _x, _y, _w, h) {
      ctx.fillStyle = hexA(N_AMBER, 0.8)
      ctx.fillRect(0, 12, 2, h - 24)
    },
  },
  list: {
    indent: 52,
    color: N_AMBER,
    marker: (o, i, d) => (o ? `${i}.` : d === 0 ? '•' : '◦'),
    task(ctx, cx, cy, s, done) {
      ctx.strokeStyle = N_AMBER
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(cx, cy, s / 2, 0, Math.PI * 2)
      ctx.stroke()
      if (done) {
        ctx.fillStyle = N_AMBER
        ctx.beginPath()
        ctx.arc(cx, cy, s / 4, 0, Math.PI * 2)
        ctx.fill()
      }
    },
  },
  hr: {
    height: 40,
    paint(ctx, _x, cy, w) {
      ctx.fillStyle = N_AMBER
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath()
        ctx.arc(w / 2 + i * 30, cy, 3.5, 0, Math.PI * 2)
        ctx.fill()
      }
    },
  },
  image: {
    radius: 6,
    after(ctx, x, y, w, h) {
      ctx.save()
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = 'rgba(230,220,200,0.92)'
      ctx.fillRect(x, y, w, h)
      ctx.restore()
    },
  },
  cover: {
    title: { font: { family: ['Instrument Serif', 'Noto Serif SC'], weight: 400 }, size: 104, lineHeight: 1.25, color: '#F4EFE4', align: 'center' },
    sub: { font: { family: ['Instrument Serif', 'LXGW WenKai'], weight: 400, italic: false }, size: 38, lineHeight: 1.75, color: '#A9A396', align: 'center' },
    valign: 'center',
    paint(ctx, w, h, info) {
      // a crescent moon above the title
      ctx.fillStyle = N_AMBER
      ctx.beginPath()
      ctx.arc(w / 2, h * 0.24, 34, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = N_BG
      ctx.beginPath()
      ctx.arc(w / 2 + 16, h * 0.24 - 10, 30, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#8D877B'
      ctx.textAlign = 'center'
      ctx.font = fontString({ family: ['Instrument Serif', 'Noto Serif SC'], weight: 400, italic: true }, 30)
      if (info.date) ctx.fillText(info.date, w / 2, h - 130)
    },
  },
  background(ctx, w, h) {
    ctx.fillStyle = N_BG
    ctx.fillRect(0, 0, w, h)
    const g = ctx.createRadialGradient(w / 2, -200, 50, w / 2, -200, 1400)
    g.addColorStop(0, 'rgba(226,177,91,0.10)')
    g.addColorStop(1, 'rgba(226,177,91,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, Math.min(h, 1400))
  },
  overlay(ctx, w, h, info) {
    grain(ctx, w, h, info.scale, { alpha: 0.05, light: true, seed: 6 })
  },
  footer: { font: { family: ['Instrument Serif', 'Noto Serif SC'], weight: 400, italic: true }, size: 28, color: '#7D776C', layout: 'center', numberStyle: 'roman' },
}
