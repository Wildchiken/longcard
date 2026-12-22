// Seas painted here with code: the page must not carry anyone's photograph.
export async function scene(kind) {
  const K = {
    dusk: { w: 1600, h: 1200, sea: 0.6, sky: [[0, '#2f4a6b'], [0.4, '#7d8ea3'], [0.7, '#e0a985'], [0.9, '#f3c98f'], [1, '#f7dcae']], cloud: ['255,205,165', '205,205,215'], sun: [1060, 0.9, 40, '#fff4d6', 'rgba(255,238,196,.75)'], water: ['#c99a80', '#5f7486', '#152b3d'], glint: '255,222,165', ridges: [[120, 70, 420, 1500, '#a98a86', 2], [210, 120, -500, 900, '#5d5f6d', 1.2], [270, 150, -900, 560, '#26303b', 0.8]], seed: 7 },
    boat: { w: 1200, h: 1600, sea: 0.46, sky: [[0, '#14233a'], [0.5, '#2c4661'], [0.85, '#6d7f8d'], [1, '#a59a90']], cloud: ['150,160,175', '90,105,130'], sun: [820, 0.34, 34, '#f6efd9', 'rgba(230,226,205,.35)'], water: ['#77808a', '#2f4a60', '#0b1826'], glint: '240,232,205', ridges: [[70, 40, -300, 760, '#3d4b5a', 2], [44, 26, 640, 1500, '#4a5867', 2.4]], seed: 23, boat: [430, 0.6, 1] },
    noon: { w: 1400, h: 1000, sea: 0.42, sky: [[0, '#6fa6cf'], [0.6, '#b9d6e6'], [1, '#e9f1ee']], cloud: ['255,255,255', '236,244,250'], sun: null, water: ['#8fc3c6', '#3f8ea6', '#14506e'], glint: '255,255,255', ridges: [[90, 60, 700, 1900, '#7f9aa3', 2], [150, 90, -600, 640, '#4d6b63', 1]], seed: 41, sand: 0.86 },
  }[kind]
  const c = document.createElement('canvas'), w = (c.width = K.w), h = (c.height = K.h), x = c.getContext('2d')
  let s = K.seed
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const sea = Math.round(h * K.sea)
  let g = x.createLinearGradient(0, 0, 0, sea)
  K.sky.forEach(([o, k]) => g.addColorStop(o, k))
  x.fillStyle = g; x.fillRect(0, 0, w, sea)
  x.filter = 'blur(16px)'
  for (let i = 0; i < 130; i++) { const y = sea * (0.13 + r() * 0.57); x.fillStyle = `rgba(${y > sea * 0.46 ? K.cloud[0] : K.cloud[1]},${0.05 + r() * 0.13})`; x.beginPath(); x.ellipse(r() * w, y, 90 + r() * 280, 6 + r() * 20, -0.05, 0, 7); x.fill() }
  if (K.sun) {
    const [sx, sy, sr, col, halo] = K.sun
    x.filter = 'blur(30px)'; x.fillStyle = halo; x.beginPath(); x.arc(sx, sea * sy, sr * 2.4, 0, 7); x.fill()
    x.filter = 'blur(1.5px)'; x.fillStyle = col; x.beginPath(); x.arc(sx, sea * sy, sr, 0, 7); x.fill()
  }
  g = x.createLinearGradient(0, sea, 0, h); g.addColorStop(0, K.water[0]); g.addColorStop(0.2, K.water[1]); g.addColorStop(1, K.water[2])
  x.filter = 'none'; x.fillStyle = g; x.fillRect(0, sea, w, h - sea)
  for (const [base, amp, from, to, col, blur] of K.ridges) {
    x.filter = `blur(${blur}px)`; x.fillStyle = col; x.beginPath(); x.moveTo(from, sea + 3)
    const p = [r() * 6, r() * 6, r() * 6]
    for (let i = from; i <= to; i += 3) { const t = (i - from) / (to - from), e = Math.sin(Math.min(1, t * 1.05) * Math.PI) ** 0.75
      const n = Math.sin(t * 5 + p[0]) * 0.4 + Math.sin(t * 13 + p[1]) * 0.17 + Math.sin(t * 37 + p[2]) * 0.06 + (r() - 0.5) * 0.035
      x.lineTo(i, sea + 3 - e * (base + n * amp)) }
    x.lineTo(to, sea + 3); x.fill()
  }
  x.filter = 'none'
  for (let i = 0; i < 9000; i++) { const t = r() ** 1.5, y = sea + 4 + t * (h - sea), lw = 8 + t * 80 * r(); x.fillStyle = r() > 0.5 ? `rgba(12,28,42,${0.05 + r() * 0.16})` : `rgba(190,200,205,${0.03 + r() * 0.09})`; x.fillRect(r() * w - 40, y, lw, 1 + t * 4 * r()) }
  const gx = K.sun ? K.sun[0] : w * 0.6
  for (let i = 0; i < 1500; i++) { const t = r() ** 1.3, y = sea + 4 + t * (h - sea), sp = (K.sun ? 28 : 300) + t * 190; x.fillStyle = `rgba(${K.glint},${(0.6 - t * 0.42) * r()})`; x.fillRect(gx + (r() + r() + r() - 1.5) * sp, y, 8 + t * 60 * r(), 1.5 + t * 5 * r()) }
  if (K.boat) { // a small boat, one lamp
    const [bx, by, k] = K.boat, y = h * by
    x.save(); x.translate(bx, y); x.scale(k, k)
    x.filter = 'blur(5px)'; x.fillStyle = 'rgba(4,10,18,.55)'; x.beginPath(); x.ellipse(0, 16, 120, 9, 0, 0, 7); x.fill()
    x.filter = 'blur(.8px)'; x.fillStyle = '#0a111b'
    x.beginPath(); x.moveTo(-118, -16); x.quadraticCurveTo(-60, 2, 0, 3); x.quadraticCurveTo(70, 2, 124, -22); x.quadraticCurveTo(96, 18, 52, 19); x.lineTo(-64, 19); x.quadraticCurveTo(-100, 14, -118, -16); x.fill()
    x.fillRect(-3, -120, 5, 122); x.beginPath(); x.arc(38, -34, 9, 0, 7); x.fill(); x.beginPath(); x.moveTo(26, 2); x.quadraticCurveTo(24, -26, 38, -27); x.quadraticCurveTo(54, -26, 52, 2); x.fill()
    x.filter = 'blur(14px)'; x.fillStyle = 'rgba(255,190,96,.75)'; x.beginPath(); x.arc(0, -106, 22, 0, 7); x.fill()
    x.filter = 'none'; x.fillStyle = '#ffe2a8'; x.beginPath(); x.arc(0, -106, 6, 0, 7); x.fill()
    for (let i = 0; i < 130; i++) { const t = r() ** 1.4; x.fillStyle = `rgba(255,196,110,${(0.55 - t * 0.5) * r()})`; x.fillRect((r() - 0.5) * (18 + t * 90), 26 + t * 330, 6 + t * 30 * r(), 2 + t * 3) }
    x.restore()
  }
  if (K.sand) {
    const y0 = h * K.sand; x.filter = 'blur(2px)'; x.fillStyle = '#e9dcc1'; x.beginPath(); x.moveTo(0, h); x.lineTo(0, y0 + 40); for (let i = 0; i <= w; i += 20) x.lineTo(i, y0 + 40 - i * 0.05 + Math.sin(i / 130) * 9 + Math.sin(i / 47) * 3); x.lineTo(w, h); x.fill()
    x.filter = 'blur(3px)'; x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 9; x.beginPath(); for (let i = 0; i <= w; i += 20) x[i ? 'lineTo' : 'moveTo'](i, y0 + 34 - i * 0.05 + Math.sin(i / 130) * 9 + Math.sin(i / 47) * 3); x.stroke(); x.filter = 'none'
  }
  const d = x.getImageData(0, 0, w, h)
  for (let i = 0; i < d.data.length; i += 4) { const n = (r() - 0.5) * 15; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n }
  x.putImageData(d, 0, 0)
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92))
}
