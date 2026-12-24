// Procedural textures and hand-made marks shared by themes.
// All randomness is seeded so a page renders the same way every time,
// in the preview and in the exported file.

export function rng(seed: number) {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const tiles = new Map<string, HTMLCanvasElement>()

function tile(key: string, px: number, draw: (c: CanvasRenderingContext2D, px: number) => void) {
  const k = `${key}@${px}`
  let c = tiles.get(k)
  if (!c) {
    c = document.createElement('canvas')
    c.width = c.height = px
    draw(c.getContext('2d')!, px)
    tiles.set(k, c)
  }
  return c
}

/** Fill the page with a tile drawn at device resolution, so grain stays crisp. */
function fillTile(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scale: number,
  key: string,
  unit: number,
  draw: (c: CanvasRenderingContext2D, px: number) => void,
) {
  if (!ctx.canvas.width) return
  // grain finer than ~2 device px is invisible but makes PNGs huge
  const px = Math.max(32, Math.round(unit * Math.min(scale, 1.6)))
  const c = tile(key, px, draw)
  const pat = ctx.createPattern(c, 'repeat')
  if (!pat) return
  const k = unit / px
  pat.setTransform(new DOMMatrix().scale(k, k))
  ctx.fillStyle = pat
  ctx.fillRect(0, 0, w, h)
}

/** Film / print grain. `light` for dark backgrounds. */
export function grain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scale: number,
  opt: { alpha: number; light?: boolean; seed?: number; coarse?: number } = { alpha: 0.06 },
) {
  const coarse = opt.coarse ?? 1
  fillTile(ctx, w, h, scale / coarse, `grain${opt.light ? 'L' : 'D'}${opt.alpha}${opt.seed ?? 0}`, 220, (c, px) => {
    const img = c.createImageData(px, px)
    const r = rng(opt.seed ?? 7)
    for (let i = 0; i < img.data.length; i += 4) {
      const v = r()
      const on = v > 0.5
      const val = opt.light ? 255 : 0
      img.data[i] = img.data[i + 1] = img.data[i + 2] = val
      img.data[i + 3] = on ? Math.round(255 * opt.alpha * (v - 0.5) * 2) : 0
    }
    c.putImageData(img, 0, 0)
  })
}

/** Paper fibres: short faint strokes in two tones. */
export function fibres(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, dark: string, light: string, seed = 3) {
  fillTile(ctx, w, h, scale, `fibre${dark}${light}${seed}`, 360, (c, px) => {
    const r = rng(seed)
    const k = px / 360
    c.lineCap = 'round'
    for (let i = 0; i < 260; i++) {
      const x = r() * px
      const y = r() * px
      const len = (6 + r() * 22) * k
      const a = r() * Math.PI
      c.strokeStyle = r() > 0.5 ? dark : light
      c.lineWidth = (0.4 + r() * 0.8) * k
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (r() - 0.5) * 4 * k, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len)
      c.stroke()
    }
  })
}

export function dotGrid(ctx: CanvasRenderingContext2D, w: number, h: number, step: number, r: number, color: string, ox = 0) {
  ctx.fillStyle = color
  for (let y = step; y < h; y += step) {
    for (let x = ox + step / 2; x < w; x += step) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

/** A line that looks drawn by hand: slight waver, uneven weight. */
export function handLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opt: { seed: number; width: number; color: string; wobble?: number },
) {
  const r = rng(opt.seed)
  const len = Math.hypot(x2 - x1, y2 - y1)
  const n = Math.max(4, Math.round(len / 40))
  const wob = opt.wobble ?? 2.2
  const nx = -(y2 - y1) / len
  const ny = (x2 - x1) / len
  ctx.strokeStyle = opt.color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = opt.width
  ctx.beginPath()
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const o = (r() - 0.5) * wob * 2
    const x = x1 + (x2 - x1) * t + nx * o
    const y = y1 + (y2 - y1) * t + ny * o
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}

/** A wavy underline, like a marker swiped twice. */
export function squiggle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, amp: number, period: number, color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i <= w; i += 4) {
    const yy = y + Math.sin((i / period) * Math.PI * 2) * amp
    if (i === 0) ctx.moveTo(x + i, yy)
    else ctx.lineTo(x + i, yy)
  }
  ctx.stroke()
}

/** Washi tape: translucent strip with torn ends and a printed pattern. */
export function tape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
  color: string,
  seed: number,
  stripe?: string,
) {
  const r = rng(seed)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  ctx.beginPath()
  const teeth = 7
  ctx.moveTo(-w / 2, -h / 2)
  ctx.lineTo(w / 2, -h / 2)
  for (let i = 1; i <= teeth; i++) ctx.lineTo(w / 2 + (i % 2 ? -4 - r() * 4 : 0), -h / 2 + (h * i) / teeth)
  ctx.lineTo(-w / 2, h / 2)
  for (let i = teeth - 1; i >= 0; i--) ctx.lineTo(-w / 2 + (i % 2 ? 4 + r() * 4 : 0), -h / 2 + (h * i) / teeth)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  if (stripe) {
    ctx.clip()
    ctx.strokeStyle = stripe
    ctx.lineWidth = h * 0.12
    for (let x = -w; x < w; x += h * 0.45) {
      ctx.beginPath()
      ctx.moveTo(x, -h)
      ctx.lineTo(x + h, h)
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** Halftone dots that grow along a direction (0..1 from `fade`). */
export function halftone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  step: number,
  color: string,
  size: (u: number, v: number) => number,
) {
  ctx.fillStyle = color
  for (let yy = 0; yy < h; yy += step) {
    const odd = Math.round(yy / step) % 2 ? step / 2 : 0
    for (let xx = odd; xx < w; xx += step) {
      const rad = size(xx / w, yy / h) * step * 0.62
      if (rad < 0.3) continue
      ctx.beginPath()
      ctx.arc(x + xx, y + yy, rad, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

/** Torn paper edge along the top or bottom of a rectangle. */
export function tornRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, tooth = 9) {
  const r = rng(seed)
  ctx.beginPath()
  ctx.moveTo(x, y + r() * 4)
  for (let xx = 0; xx <= w; xx += tooth) ctx.lineTo(x + xx, y + (r() - 0.3) * 6)
  ctx.lineTo(x + w, y + h)
  for (let xx = w; xx >= 0; xx -= tooth) ctx.lineTo(x + xx, y + h + (r() - 0.7) * 6)
  ctx.closePath()
}

export function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

/** Late light through a window on a wall, with the shadow of a branch in it.
 *  Safari cannot blur what is drawn, only its shadow: so everything is drawn
 *  outside of the canvas, and what shows are the shadows. */
export function windowLight(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, c: { light: string; wall: string; shade: string }) {
  const U = w / 360
  ctx.fillStyle = c.wall
  ctx.fillRect(0, 0, w, h)
  const side = ctx.createLinearGradient(0, 0, w, 0)
  side.addColorStop(0, 'rgba(255,255,255,0.1)')
  side.addColorStop(1, 'rgba(0,0,0,0.12)')
  ctx.fillStyle = side
  ctx.fillRect(0, 0, w, h)

  const far = w * 3
  const soft = (color: string, blur: number, draw: () => void) => {
    ctx.save()
    ctx.shadowColor = color
    ctx.shadowBlur = blur * U * scale
    ctx.shadowOffsetX = far * scale
    ctx.fillStyle = '#000'
    draw()
    ctx.restore()
  }
  // two rows of panes, leaning; the last ones go on below the page
  const lean = -34 / 480
  const at = (x: number, y: number, dx: number) => [x * U + (y - 240 * U) * lean - dx, y + (x - 180) * U * 0.1] as const
  const pane = (x0: number, y0: number, x1: number, y1: number, dx: number) => {
    ctx.moveTo(...at(x0, y0, dx))
    ctx.lineTo(...at(x1, y0, dx))
    ctx.lineTo(...at(x1, y1, dx))
    ctx.lineTo(...at(x0, y1, dx))
    ctx.closePath()
  }
  const step = 158 * U
  const panes = (dx: number) => {
    ctx.beginPath()
    for (let y = 34 * U - step * 0.42; y < h + step; y += step)
      for (const x of [26, 188]) pane(x, Math.max(26 * U, y), x + 153, y + step - 9 * U, dx)
  }
  soft(c.light, 9, () => {
    panes(far)
    ctx.fill()
  })

  // twigs that hang in from above, darkest nowhere: one shape, one shadow
  const r = rng(23)
  ctx.save()
  panes(0)
  ctx.clip()
  soft(hexA(c.shade, 0.32), 5, () => {
    ctx.beginPath()
    for (let k = 0; k < 6; k++) {
      let x = (205 + k * 28 + r() * 16) * U
      let y = (-14 + r() * 26) * U
      let a = 1.62 + r() * 0.7
      const n = 6 + Math.floor(r() * 5)
      for (let i = 0; i < n; i++) {
        const gap = (14 + r() * 4) * U
        const [nx, ny] = [x + Math.cos(a) * gap, y + Math.sin(a) * gap]
        const [sx, sy] = [-Math.sin(a) * 0.9 * U, Math.cos(a) * 0.9 * U]
        ctx.moveTo(x - far, y)
        ctx.lineTo(x - far + (nx - x) / 2 - sx, (y + ny) / 2 - sy)
        ctx.lineTo(nx - far, ny)
        ctx.lineTo(x - far + (nx - x) / 2 + sx, (y + ny) / 2 + sy)
        ctx.closePath()
        // the last leaf goes on where the twig ends
        const b = i === n - 1 ? a : a + (i % 2 ? 1 : -1) * (0.62 + r() * 0.35)
        const l = (27 + r() * 13) * U
        const to = (along: number, off: number) => [nx - far + Math.cos(b) * along - Math.sin(b) * off, ny + Math.sin(b) * along + Math.cos(b) * off] as const
        ctx.moveTo(nx - far, ny)
        ctx.quadraticCurveTo(...to(l * 0.42, -l * 0.36), ...to(l, 0))
        ctx.quadraticCurveTo(...to(l * 0.42, l * 0.36), nx - far, ny)
        x = nx
        y = ny
        a += (r() - 0.45) * 0.16
      }
    }
    ctx.fill()
  })
  ctx.restore()
}
