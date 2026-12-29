import { clamp, mechanism, range, smooth } from './geometry'
import type { Vec } from './geometry'
export type Rect = { x: number; y: number; w: number; h: number }
type Pt = { x: number; y: number; z: number }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
function lerp(a: Pt, b: Pt, t: number) {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) }
}
function line(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, color: string, width: number, dashed = false) {
  ctx.strokeStyle = color
  ctx.setLineDash(dashed ? [3 * width, 3 * width] : [])
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
  ctx.setLineDash([])
}
function arrow(ctx: CanvasRenderingContext2D, pt: Pt, dx: number, dy: number, w: number) {
  const b = { x: pt.x + dx, y: pt.y + dy, z: 0 }
  const a = Math.atan2(dy, dx)
  for (const p of [
    pt,
    ...[-0.56, 0.56].map((o) => ({
      x: b.x - Math.cos(a + o) * w * 4,
      y: b.y - Math.sin(a + o) * w * 4,
      z: 0,
    })),
  ])
    line(ctx, p, b, '#dc421c', w)
}
export type Source = HTMLCanvasElement | HTMLImageElement
/** Orthographic projection. The reader sees each individual page through its
 * own local transform, including the 180° top row on the flat sheet. */
export function drawFold(ctx: CanvasRenderingContext2D, rect: Rect, t: number, h: number, faces?: Source[], hero = false, orbit = 0) {
  const phase = (a: number, b: number) => smooth(range(t, a, b))
  const pitch = hero ? 0.68 : 0.06 + 0.2 * phase(0, 0.38) - 0.26 * phase(1, 2) + 0.92 * phase(2, 3.28) + 0.18 * phase(4, 5) - 0.99 * phase(5.18, 6)
  const yaw = (hero ? -0.61 : -0.13 * phase(0, 0.6) + 0.13 * phase(1, 2) + 0.28 * phase(2, 3.4) + 0.18 * phase(4, 5) - 0.44 * phase(5.1, 6)) + orbit
  const cos = Math.cos,
    sin = Math.sin
  function camera([x, y, z]: Vec) {
    const depth = x * sin(yaw) + z * cos(yaw)
    return {
      x: cos(yaw) * x - sin(yaw) * z,
      y: -y * cos(pitch) + depth * sin(pitch),
      z: y * sin(pitch) + depth * cos(pitch),
    }
  }
  const polys = mechanism(t, h).map(({ a, b, c, d, page }) => {
    const points = [a, b, c, d].map(camera)
    return { page, points, depth: points.reduce((n, p) => n + p.z, 0) / 4 }
  })
  const all = polys.flatMap((x) => x.points)
  const minX = Math.min(...all.map((p) => p.x)),
    minY = Math.min(...all.map((p) => p.y))
  const maxX = Math.max(...all.map((p) => p.x)),
    maxY = Math.max(...all.map((p) => p.y))
  const scale = Math.min(rect.w / (maxX - minX), rect.h / (maxY - minY))
  const dx = rect.x + rect.w / 2 - ((maxX + minX) * scale) / 2
  const dy = rect.y + rect.h / 2 - ((maxY + minY) * scale) / 2
  all.forEach((p) => {
    p.x = p.x * scale + dx
    p.y = p.y * scale + dy
  })
  ctx.save()
  const thick = faces ? Math.max(0.8, rect.w / 850) : clamp(rect.w / 250, 1, 4)
  const palette = ['#1644bb', '#3868dd', '#93b6fc', '#dae5ff', '#fffefd', '#1644bb', '#86aaff', '#e0eafe']
  const blue = '#10398f'
  const edge = faces ? '#26385180' : blue
  const panels = polys.slice().sort((a, b) => a.depth - b.depth || b.page - a.page)
  for (const { points, page } of panels) {
    const [a, b, c, d] = points
    const u = b.x - a.x,
      v = b.y - a.y,
      r = d.x - a.x,
      s = d.y - a.y
    const area = u * s - v * r
    if (Math.abs(area) < 0.005 || (area < 0 && (t >= 5 || t === 3 || (t > 3 && (page === 4 || page === 1))))) continue
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.lineTo(c.x, c.y)
    ctx.lineTo(d.x, d.y)
    ctx.closePath()
    ctx.fillStyle = area < 0 ? '#eeeff2' : faces ? '#ffffff' : palette[page]
    ctx.fill()
    if (faces && area > 0) {
      const src = faces[page]
      ctx.save()
      ctx.transform(u / src.width, v / src.width, r / src.height, s / src.height, a.x, a.y)
      ctx.drawImage(src, 0, 0)
      ctx.restore()
      if (t > 2 && t < 6) {
        ctx.fillStyle = 'rgba(12,24,45,' + 0.13 * (1 - Math.min(1, area / (scale * scale * h))) + ')'
        ctx.fill()
      }
    }
    ctx.strokeStyle = edge
    ctx.lineWidth = thick
    ctx.lineJoin = 'round'
    ctx.stroke()
    if (hero && area > 0 && page === 0) {
      ctx.transform(u, v, r, s, a.x, a.y)
      ctx.lineWidth = 0.014
      ctx.strokeStyle = '#fffef0'
      ctx.strokeRect(0.12, 0.09, 0.76, 0.82)
      ctx.fillStyle = '#fffef0'
      ctx.fillRect(0.218, 0.2, 0.54, 0.034)
      ctx.fillRect(0.218, 0.272, 0.39, 0.034)
      ctx.fillRect(0.218, 0.786, 0.17, 0.023)
    }
    ctx.restore()
  }
  const get = (n: number) => polys.find((p) => p.page === n)!.points
  const size = thick * (faces ? 2 : 1.6)
  if (t < 2.89) {
    const [a, b] = get(7)
    const [c, d] = get(6)
    if (t < 0.25 || t > 1.78) {
      for (const n of [0, 7, 6]) {
        const [tl, , , bl] = get(n)
        const [, , br] = get(n === 0 ? 1 : 9 - n)
        line(ctx, bl, tl, '#52698e', size, true)
        line(ctx, tl, br, '#52698e', size, true)
      }
      line(ctx, get(5)[0], c, '#52698e', size, true)
      line(ctx, b, get(0)[1], '#52698e', size, true)
    }
    if (t < 0.34 || t > 1.48) line(ctx, c, d, t === 0 && !faces ? '#52698e' : '#ee4a26', size * 1.7, t === 0 && !faces)
    if (t > 0.38 && t < 1.74) line(ctx, a, b, '#bb947d', size, true)
    if (t === 0 && !faces) line(ctx, a, b, '#52698e', size, true)
    else line(ctx, a, lerp(a, b, t > 0.35 ? phase(0.64, 1) : 1), '#ee4a26', size * 1.7)
    if (t !== 0 || faces)
      for (const p of [b, ...(t > 0.38 && t < 1.74 ? [a] : [c])]) {
        ctx.fillStyle = '#e73e18'
        ctx.beginPath()
        ctx.arc(p.x, p.y, size * 1.65, 0, Math.PI * 2)
        ctx.fill()
      }
  }
  if (!faces && !hero && t === 2) {
    for (const {
      page,
      points: [a, b, c, d],
    } of panels) {
      const mid = lerp(lerp(a, b, 0.5), lerp(c, d, 0.5), 0.5)
      ctx.save()
      ctx.translate(mid.x, mid.y)
      if (page >= 1 && page <= 4) ctx.rotate(Math.PI)
      ctx.font = 'bold ' + rect.w * 0.088 + 'px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = [0, 1, 5].includes(page) ? '#fff' : blue
      ctx.fillText(String(page + 1), 0, 0)
      ctx.restore()
    }
  }
  if (!hero && t > 3.15 && t < 4.8) {
    const len = rect.w * 0.095
    for (const [p, f] of [
      [lerp(get(5)[0], get(5)[3], 0.5), 1],
      [lerp(get(0)[1], get(0)[2], 0.5), -1],
    ] as [Pt, number][]) {
      arrow(ctx, { ...p, x: p.x - f * len * 1.3 }, f * len, 0, size * 1.6)
    }
  }
  ctx.restore()
}
export const diagramTimes = [5.3, 0, 1, 2, 3, 4, 5.66]
