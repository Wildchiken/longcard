// Draws the app icon with plain rectangles and writes PNG files.
// Run: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const BG = [27, 26, 23], PAPER = [243, 237, 225], LINE = [176, 166, 150], RED = [210, 70, 43]

function crc(buf) {
  let c, crcT = []
  for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0 }
  let x = 0xffffffff
  for (const b of buf) x = crcT[(x ^ b) & 0xff] ^ (x >>> 8)
  return (x ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, c])
}

// shapes in a 100×100 box: [x, y, w, h, color, radius]
function shapes(maskable) {
  const s = maskable ? 0.8 : 1, o = (1 - s) * 50
  const t = (x, y, w, h, c, r = 0) => [o + x * s, o + y * s, w * s, h * s, c, r * s]
  return [
    t(27, 10, 46, 80, PAPER, 3),
    t(35, 24, 30, 3.2, LINE), t(35, 32, 30, 3.2, LINE), t(35, 40, 22, 3.2, LINE),
    t(35, 52, 30, 3.2, LINE), t(35, 60, 26, 3.2, LINE),
    t(53, 70, 12, 12, RED, 1.2),
  ]
}
function inside(px, py, [x, y, w, h, , r]) {
  if (px < x || py < y || px > x + w || py > y + h) return false
  const cx = Math.min(Math.max(px, x + r), x + w - r), cy = Math.min(Math.max(py, y + r), y + h - r)
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r + 1e-9
}
function render(size, maskable) {
  const sh = shapes(maskable), SS = 4
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let j = 0; j < size; j++) {
    raw[j * (size * 3 + 1)] = 0
    for (let i = 0; i < size; i++) {
      let acc = [0, 0, 0]
      for (let a = 0; a < SS; a++) for (let b = 0; b < SS; b++) {
        const px = ((i + (a + 0.5) / SS) / size) * 100, py = ((j + (b + 0.5) / SS) / size) * 100
        let col = BG
        for (const s of sh) if (inside(px, py, s)) col = s[4]
        acc = acc.map((v, k) => v + col[k])
      }
      const o = j * (size * 3 + 1) + 1 + i * 3
      for (let k = 0; k < 3; k++) raw[o + k] = Math.round(acc[k] / (SS * SS))
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
writeFileSync('public/icon-192.png', render(192, false))
writeFileSync('public/icon-512.png', render(512, false))
writeFileSync('public/icon-maskable-512.png', render(512, true))
writeFileSync('public/apple-touch-icon.png', render(180, false))
writeFileSync('public/favicon-64.png', render(64, false))
console.log('icons written')
