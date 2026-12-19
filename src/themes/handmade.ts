import { fontString } from '../engine/fonts'
import { dotGrid, fibres, grain, handLine, hexA, rng, squiggle, tape, tornRect } from './kit'
import type { Theme } from './types'

const KAI = 'LXGW WenKai'
const HAND = ['Caveat', 'LXGW WenKai']

// ── 手账 Journal ───────────────────────────────────────────────────────────
// Dot-grid notebook, washi tape, highlighter, a polaroid or two.

const J_INK = '#38322C'
const J_PAPER = '#FBF8F0'
const J_TAPE = 'rgba(244,170,150,0.72)'
const J_TAPE2 = 'rgba(150,200,190,0.72)'
const J_HI = 'rgba(255,212,40,0.5)'

export const journal: Theme = {
  id: 'journal',
  family: 'handmade',
  name: { zh: '手账', en: 'Journal' },
  blurb: { zh: '点阵本、和纸胶带、荧光笔', en: 'Dot grid, washi tape, highlighter' },
  swatch: [J_PAPER, J_INK, '#F4AA96'],
  ink: J_INK,
  padding: { x: 110, top: 150, bottom: 170 },
  cardPadding: { x: 100, top: 130, bottom: 150 },
  body: { font: { family: KAI, weight: 400 }, size: 40, lineHeight: 1.9, color: J_INK, paraGap: 30 },
  headings: {
    1: {
      font: { family: KAI, weight: 700 },
      size: 72,
      lineHeight: 1.4,
      color: '#2B2520',
      align: 'center',
      before: 50,
      after: 60,
      paint(ctx, b) {
        const lw = Math.min(b.w, Math.max(...b.lineWidths) + 80)
        tape(ctx, b.w / 2, b.lineHeight * 0.58, lw, b.lineHeight * 0.56, -0.018, J_TAPE, 4, 'rgba(255,255,255,0.28)')
      },
    },
    2: {
      font: { family: KAI, weight: 700 },
      size: 52,
      lineHeight: 1.5,
      color: '#2B2520',
      before: 70,
      after: 28,
      paint(ctx, b) {
        const lw = b.lineWidths[b.lineWidths.length - 1]
        squiggle(ctx, 0, b.h - 4, lw, 4, 46, '#E8806A', 5)
      },
    },
    3: {
      font: { family: KAI, weight: 700 },
      size: 42,
      lineHeight: 1.6,
      color: '#4E7F75',
      before: 46,
      after: 12,
      paint(ctx, b) {
        // a little hand-drawn star before the heading
        const cx = -30
        const cy = b.lineHeight / 2
        ctx.strokeStyle = '#E8A33A'
        ctx.lineWidth = 3
        ctx.lineJoin = 'round'
        ctx.beginPath()
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 6 : 15
          const a = -Math.PI / 2 + (i * Math.PI) / 5
          ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
        }
        ctx.closePath()
        ctx.stroke()
      },
    },
  },
  bold: { font: { family: KAI, weight: 700 }, color: '#201B17' },
  italic: { font: { family: HAND, weight: 500 }, color: '#4E7F75' },
  mark: { color: J_HI, kind: 'band' },
  code: { font: { family: ['JetBrains Mono', KAI], weight: 400 }, color: '#4A433B', bg: 'rgba(230,222,205,0.75)', inlineBg: 'rgba(150,200,190,0.35)' },
  link: { color: '#3D7F9E' },
  quote: {
    indent: 56,
    color: '#4A3F30',
    paint(ctx, _x, _y, w, h) {
      // a sticky note under the quote
      ctx.save()
      ctx.translate(w / 2 + 8, h / 2)
      ctx.rotate(-0.006)
      ctx.shadowColor = 'rgba(80,60,20,0.18)'
      ctx.shadowBlur = 18
      ctx.shadowOffsetY = 8
      ctx.fillStyle = '#FFF1A6'
      ctx.fillRect(-w / 2 + 14, -h / 2 - 26, w - 12, h + 52)
      ctx.restore()
      tape(ctx, w / 2 + 8, -24, 150, 40, 0.04, J_TAPE2, 8)
    },
  },
  list: {
    indent: 54,
    color: '#E8806A',
    marker: (o, i, d) => (o ? `${i}.` : d === 0 ? '✿' : '·'),
    task(ctx, cx, cy, s, done) {
      const r = rng(Math.round(cx * 7 + cy))
      ctx.strokeStyle = J_INK
      ctx.lineWidth = 2.5
      ctx.lineJoin = 'round'
      ctx.beginPath()
      const h = s / 2
      ctx.moveTo(cx - h + r() * 2, cy - h)
      ctx.lineTo(cx + h, cy - h + r() * 2)
      ctx.lineTo(cx + h - r() * 2, cy + h)
      ctx.lineTo(cx - h, cy + h - r() * 2)
      ctx.closePath()
      ctx.stroke()
      if (done) {
        ctx.strokeStyle = '#E8806A'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(cx - h * 0.7, cy)
        ctx.lineTo(cx - h * 0.1, cy + h * 0.7)
        ctx.lineTo(cx + h * 1.2, cy - h * 1.1)
        ctx.stroke()
      }
    },
  },
  hr: {
    height: 50,
    paint(ctx, _x, cy, w) {
      squiggle(ctx, w * 0.2, cy, w * 0.6, 7, 64, '#9BC8BE', 4)
    },
  },
  image: {
    radius: 2,
    space: 56,
    paint(ctx, x, y, w, h, seed) {
      const r = rng(seed)
      ctx.save()
      ctx.translate(x + w / 2, y + h / 2)
      ctx.rotate((r() - 0.5) * 0.02)
      ctx.shadowColor = 'rgba(60,40,20,0.22)'
      ctx.shadowBlur = 24
      ctx.shadowOffsetY = 10
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(-w / 2 - 18, -h / 2 - 18, w + 36, h + 70)
      ctx.restore()
    },
    after(ctx, x, y, w, _h, seed) {
      tape(ctx, x + 40, y - 6, 140, 40, -0.6, J_TAPE, seed + 1, 'rgba(255,255,255,0.25)')
      tape(ctx, x + w - 40, y - 6, 140, 40, 0.6, J_TAPE2, seed + 2)
    },
  },
  cover: {
    title: { font: { family: KAI, weight: 700 }, size: 104, lineHeight: 1.35, color: '#2B2520', align: 'center' },
    sub: { font: { family: KAI, weight: 400 }, size: 38, lineHeight: 1.75, color: '#6A6055', align: 'center' },
    valign: 'center',
    paint(ctx, w, h, info) {
      tape(ctx, w / 2, 150, 300, 64, -0.03, J_TAPE, 21, 'rgba(255,255,255,0.28)')
      tape(ctx, 140, h - 210, 220, 56, 0.5, J_TAPE2, 22)
      ctx.fillStyle = '#6A6055'
      ctx.font = fontString({ family: HAND, weight: 700 }, 46)
      ctx.textAlign = 'center'
      if (info.date) ctx.fillText(info.date, w / 2, 164)
      // a doodled sun in the corner
      ctx.strokeStyle = '#E8A33A'
      ctx.lineWidth = 4
      ctx.lineCap = 'round'
      const cx = w - 170
      const cy = h - 230
      ctx.beginPath()
      ctx.arc(cx, cy, 34, 0, Math.PI * 2)
      ctx.stroke()
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * 48, cy + Math.sin(a) * 48)
        ctx.lineTo(cx + Math.cos(a) * 66, cy + Math.sin(a) * 66)
        ctx.stroke()
      }
    },
  },
  background(ctx, w, h, info) {
    ctx.fillStyle = J_PAPER
    ctx.fillRect(0, 0, w, h)
    fibres(ctx, w, h, info.scale, 'rgba(150,120,80,0.06)', 'rgba(255,255,255,0.4)', 17)
    dotGrid(ctx, w, h, 40, 2.1, 'rgba(120,105,90,0.26)')
  },
  overlay(ctx, w, h, info) {
    grain(ctx, w, h, info.scale, { alpha: 0.035, seed: 4 })
  },
  footer: { font: { family: HAND, weight: 700 }, size: 38, color: '#8A7E70', layout: 'center', numberStyle: 'dash' },
}

// ── 牛皮纸 Kraft ───────────────────────────────────────────────────────────
// Brown kraft stock, rubber-stamp headings, torn paper slips, stitches.

const K_PAPER = '#C8A57A'
const K_INK = '#2A1E14'
const K_STAMP = '#B4302A'
const K_SLIP = '#F1E6CF'

export const kraft: Theme = {
  id: 'kraft',
  family: 'handmade',
  name: { zh: '牛皮纸', en: 'Kraft' },
  blurb: { zh: '牛皮纸、橡皮章、撕纸条、缝线', en: 'Kraft paper, rubber stamps, torn slips' },
  swatch: [K_PAPER, K_INK, K_STAMP],
  ink: K_INK,
  padding: { x: 110, top: 160, bottom: 170 },
  cardPadding: { x: 100, top: 140, bottom: 150 },
  body: { font: { family: ['Noto Serif SC'], weight: 400 }, size: 38, lineHeight: 1.9, color: K_INK, paraGap: 30, justify: true },
  headings: {
    1: {
      font: { family: ['ZCOOL XiaoWei', 'Noto Serif SC'], weight: 400 },
      size: 78,
      lineHeight: 1.35,
      color: K_STAMP,
      align: 'center',
      before: 60,
      after: 72,
      paint(ctx, b) {
        const lw = Math.max(...b.lineWidths) + 90
        ctx.save()
        ctx.translate(b.w / 2, b.h / 2)
        ctx.rotate(-0.025)
        ctx.strokeStyle = K_STAMP
        ctx.lineWidth = 7
        ctx.strokeRect(-lw / 2, -b.h / 2 - 20, lw, b.h + 40)
        ctx.lineWidth = 2
        ctx.strokeRect(-lw / 2 + 12, -b.h / 2 - 8, lw - 24, b.h + 16)
        ctx.restore()
      },
    },
    2: {
      font: { family: ['ZCOOL XiaoWei', 'Noto Serif SC'], weight: 400 },
      size: 54,
      lineHeight: 1.45,
      color: K_INK,
      before: 76,
      after: 26,
      paint(ctx, b) {
        // a paper label tag behind the heading
        const lw = b.lineWidths[0] + 60
        ctx.save()
        ctx.shadowColor = 'rgba(40,20,0,0.25)'
        ctx.shadowBlur = 8
        ctx.shadowOffsetY = 3
        ctx.fillStyle = K_SLIP
        ctx.beginPath()
        ctx.moveTo(-24, 4)
        ctx.lineTo(lw - 30, 4)
        ctx.lineTo(lw, b.lineHeight / 2)
        ctx.lineTo(lw - 30, b.lineHeight - 4)
        ctx.lineTo(-24, b.lineHeight - 4)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
        ctx.fillStyle = K_PAPER
        ctx.beginPath()
        ctx.arc(lw - 30, b.lineHeight / 2, 7, 0, Math.PI * 2)
        ctx.fill()
      },
    },
    3: { font: { family: ['ZCOOL XiaoWei', 'Noto Serif SC'], weight: 400 }, size: 44, lineHeight: 1.55, color: K_STAMP, before: 46, after: 12 },
  },
  bold: { font: { family: ['Noto Serif SC'], weight: 700 }, color: '#1A120B' },
  italic: { font: { family: [KAI], weight: 400 }, color: '#4A3420' },
  mark: { color: hexA(K_STAMP, 0.75), kind: 'under' },
  code: { font: { family: ['JetBrains Mono', 'Noto Sans SC'], weight: 400 }, color: '#2A1E14', bg: 'rgba(241,230,207,0.85)', inlineBg: 'rgba(241,230,207,0.8)' },
  link: { color: K_STAMP },
  quote: {
    indent: 50,
    color: '#3B2A1A',
    font: { family: [KAI], weight: 400 },
    paint(ctx, _x, _y, w, h) {
      ctx.save()
      ctx.shadowColor = 'rgba(40,20,0,0.25)'
      ctx.shadowBlur = 10
      ctx.shadowOffsetY = 4
      ctx.fillStyle = K_SLIP
      tornRect(ctx, 6, -24, w - 6, h + 48, Math.round(h))
      ctx.fill()
      ctx.restore()
      // a paper clip
      ctx.strokeStyle = '#7C7C7C'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.roundRect(10, -50, 26, 76, 13)
      ctx.stroke()
      ctx.beginPath()
      ctx.roundRect(16, -40, 14, 52, 7)
      ctx.stroke()
    },
  },
  list: {
    indent: 54,
    color: K_STAMP,
    marker: (o, i, d) => (o ? `${i}.` : d === 0 ? '✕' : '–'),
    task(ctx, cx, cy, s, done) {
      ctx.strokeStyle = K_INK
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(cx, cy, s / 2, 0, Math.PI * 2)
      ctx.stroke()
      if (done) {
        ctx.strokeStyle = K_STAMP
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(cx - s * 0.45, cy - s * 0.45)
        ctx.lineTo(cx + s * 0.45, cy + s * 0.45)
        ctx.moveTo(cx + s * 0.45, cy - s * 0.45)
        ctx.lineTo(cx - s * 0.45, cy + s * 0.45)
        ctx.stroke()
      }
    },
  },
  hr: {
    height: 50,
    paint(ctx, _x, cy, w) {
      // stitches through the paper
      ctx.strokeStyle = '#F4EAD5'
      ctx.lineWidth = 4
      ctx.lineCap = 'round'
      for (let x = 20; x < w - 20; x += 40) {
        ctx.beginPath()
        ctx.moveTo(x, cy)
        ctx.lineTo(x + 22, cy)
        ctx.stroke()
      }
      ctx.fillStyle = 'rgba(40,20,0,0.35)'
      for (let x = 20; x < w - 20; x += 40) {
        ctx.beginPath()
        ctx.arc(x - 3, cy, 2.4, 0, Math.PI * 2)
        ctx.arc(x + 25, cy, 2.4, 0, Math.PI * 2)
        ctx.fill()
      }
    },
  },
  image: {
    radius: 0,
    space: 28,
    paint(ctx, x, y, w, h) {
      ctx.save()
      ctx.shadowColor = 'rgba(30,15,0,0.35)'
      ctx.shadowBlur = 20
      ctx.shadowOffsetY = 10
      ctx.fillStyle = '#F7F0E2'
      ctx.fillRect(x - 16, y - 16, w + 32, h + 32)
      ctx.restore()
    },
    after(ctx, x, y, w) {
      // a red push pin
      const cx = x + w / 2
      const cy = y - 6
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.beginPath()
      ctx.ellipse(cx + 8, cy + 10, 16, 9, 0, 0, Math.PI * 2)
      ctx.fill()
      const g = ctx.createRadialGradient(cx - 6, cy - 6, 2, cx, cy, 20)
      g.addColorStop(0, '#F26B5E')
      g.addColorStop(1, '#8E1F18')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(cx, cy, 18, 0, Math.PI * 2)
      ctx.fill()
    },
  },
  cover: {
    title: { font: { family: ['ZCOOL XiaoWei', 'Noto Serif SC'], weight: 400 }, size: 108, lineHeight: 1.3, color: K_STAMP, align: 'center' },
    sub: { font: { family: [KAI], weight: 400 }, size: 38, lineHeight: 1.75, color: '#3B2A1A', align: 'center' },
    valign: 'center',
    paint(ctx, w, h, info) {
      // a shipping tag tied with string
      ctx.strokeStyle = '#EFE3C8'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(w / 2, 0)
      ctx.bezierCurveTo(w / 2 - 40, 80, w / 2 + 50, 120, w / 2, 190)
      ctx.stroke()
      ctx.save()
      ctx.shadowColor = 'rgba(40,20,0,0.3)'
      ctx.shadowBlur = 10
      ctx.shadowOffsetY = 4
      ctx.fillStyle = K_SLIP
      ctx.beginPath()
      ctx.moveTo(w / 2 - 110, 210)
      ctx.lineTo(w / 2 - 70, 180)
      ctx.lineTo(w / 2 + 70, 180)
      ctx.lineTo(w / 2 + 110, 210)
      ctx.lineTo(w / 2 + 110, 290)
      ctx.lineTo(w / 2 - 110, 290)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
      ctx.fillStyle = K_PAPER
      ctx.beginPath()
      ctx.arc(w / 2, 202, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = K_INK
      ctx.textAlign = 'center'
      ctx.font = fontString({ family: ['JetBrains Mono', 'Noto Sans SC'], weight: 400 }, 26)
      ctx.fillText(info.date || '—', w / 2, 262)
      if (info.showSignature && info.signature) {
        ctx.font = fontString({ family: [KAI], weight: 400 }, 34)
        ctx.fillText(info.signature, w / 2, h - 170)
      }
      handLine(ctx, w * 0.3, h - 150, w * 0.7, h - 150, { seed: 3, width: 2, color: hexA(K_INK, 0.5) })
    },
  },
  background(ctx, w, h, info) {
    ctx.fillStyle = K_PAPER
    ctx.fillRect(0, 0, w, h)
    fibres(ctx, w, h, info.scale, 'rgba(90,55,20,0.22)', 'rgba(255,240,210,0.28)', 29)
  },
  overlay(ctx, w, h, info) {
    grain(ctx, w, h, info.scale, { alpha: 0.1, seed: 12 })
  },
  footer: { font: { family: ['JetBrains Mono', 'Noto Sans SC'], weight: 400 }, size: 24, color: '#4A3420', layout: 'split', numberStyle: 'slash' },
}
