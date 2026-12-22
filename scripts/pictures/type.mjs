import { bench, shoot, close, SHADOW, GREY } from './bench.mjs'
const T = { title: '签合同前要问清的八件事', body: '房东说：“押金住满就退。”我问：“多久算住满？”他想了想，说：“12个月。”我把这句话写进合同，又用iPhone拍下水表。退房那天，押金一分没少。' }
const p = await bench()
const set = (fs, dpr) => p.evaluate(async ({ T, fs, dpr }) => {
  const { loadLetters } = await import('/src/engine/fonts.ts')
  const F = "'Noto Serif SC'", w = 14 * fs + fs * 0.4, ts = fs * 1.5, lh = fs * 1.78, tl = ts * 1.34, gap = fs * 0.7
  await loadLetters(new Map([[`400 ${fs}px "Noto Serif SC"`, new Set(T.body)], [`700 ${ts}px "Noto Serif SC"`, new Set(T.title)]]))
  document.body.innerHTML = `<div id="raw" style="position:absolute;left:0;top:0;width:${w}px;text-spacing-trim:space-all;text-autospace:no-autospace"><div id="t" style="font:700 ${ts}px/${tl}px ${F};margin-bottom:${gap}px">${T.title}</div><div id="b" style="font:400 ${fs}px/${lh}px ${F}">${T.body}</div></div>`
  await new Promise((r) => setTimeout(r, 200))
  const c = document.createElement('canvas'), g = c.getContext('2d'), pad = fs
  const spots = {}
  const rects = (el) => { const n = el.firstChild, o = []; for (let i = 0; i < n.length; i++) { const q = document.createRange(); q.setStart(n, i); q.setEnd(n, i + 1); const b = q.getBoundingClientRect(); o.push({ c: n.data[i], x: b.left, y: b.top + b.height / 2, w: b.width }) } return o }
  const t = rects(document.querySelector('#t')), b = rects(document.querySelector('#b'))
  // the browser's own places, painted on canvas so that both halves have the same ink
  const paint = (H, f) => { c.width = Math.ceil((w + pad * 2) * dpr); c.height = Math.ceil(H * dpr); g.setTransform(dpr, 0, 0, dpr, pad * dpr, 0); g.fillStyle = '#1b1a17'; f(); return c.toDataURL() }
  const Hraw = document.querySelector('#raw').offsetHeight
  const raw = paint(Hraw, () => { g.font = `700 ${ts}px ${F}`; for (const x of t) g.fillText(x.c, x.x, x.y + ts * 0.36); g.font = `400 ${fs}px ${F}`; for (const x of b) g.fillText(x.c, x.x, x.y + fs * 0.36) })
  const { breakLines, breakBalanced } = await import('/src/engine/linebreak.ts'); const { canvasMeasurer } = await import('/src/engine/measure.ts')
  const measure = canvasMeasurer(), run = (s) => [{ text: s }]
  const lt = breakBalanced(run(T.title), { maxWidth: w, size: ts, fontOf: () => `700 ${ts}px ${F}`, measure })
  const lb = breakLines(run(T.body), { maxWidth: w, size: fs, justify: true, fontOf: () => `400 ${fs}px ${F}`, measure })
  const Hour = lt.length * tl + gap + lb.length * lh
  const ours = paint(Hour, () => { let y = 0; for (const [ls, s, h, W] of [[lt, ts, tl, 700], [lb, fs, lh, 400]]) { g.font = `${W} ${s}px ${F}`; for (const l of ls) { for (const a of l.atoms) g.fillText(a.text, a.x, y + h / 2 + s * 0.36); y += h } y += gap } })
  return { w, pad, t, b, raw, ours, Hraw, Hour, fs, ts, lines: lb.map((l) => l.atoms.map((a) => a.text).join('')) }
}, { T, fs, dpr })
// red pencil: a wobbling line that never quite closes
let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
const ring = (cx, cy, rx, ry, from = -2.3) => { let d = ''; const n = 44, turn = 6.9, a = r() * 6, b = r() * 6; for (let i = 0; i <= n; i++) { const t = from + (turn * i) / n, k = 1 + 0.035 * Math.sin(t * 2 + a) + 0.02 * Math.sin(t * 3 + b) + (i / n - 0.5) * 0.09; d += `${i ? 'L' : 'M'}${(cx + Math.cos(t) * rx * k).toFixed(1)} ${(cy + Math.sin(t) * ry * k).toFixed(1)}` } return d }
const line = (pts) => { let d = ''; pts.forEach(([x, y], i) => { d += `${i ? 'L' : 'M'}${(x + (r() - 0.5) * 1.2).toFixed(1)} ${(y + (r() - 0.5) * 1.2).toFixed(1)}` }); return d }
function marks(q) {
  const { t, b, fs, ts, w, pad } = q, o = [], num = []
  const at = (str, k = 0) => { const s = b.map((x) => x.c).join(''); let i = -1; for (let n = 0; n <= k; n++) i = s.indexOf(str, i + 1); return b[i] && { a: b[i], z: b[i + str.length - 1] } }
  const N = (n, x, y) => num.push(`<text x="${x}" y="${y}">${n}</text>`)
  // 1 the title: "八 / 件事"
  const e = t[8], f1 = t[9], f2 = t[10]
  o.push(ring(e.x + e.w / 2, e.y, ts * 0.62, ts * 0.6), ring((f1.x + f2.x + f2.w) / 2, f1.y, ts * 1.2, ts * 0.6, -2)); N(1, f2.x + f2.w + ts * 0.42, f1.y + fs * 0.34)
  // 2 two marks side by side: a hole
  for (const [str, k] of [['：“', 0], ['。”', 0], ['：“', 1], ['？”', 0], ['：“', 2], ['。”', 1]]) { const m = at(str, k); if (m && Math.abs(m.a.y - m.z.y) < 2) o.push(ring((m.a.x + m.z.x + m.z.w) / 2, m.a.y, fs * 0.98, fs * 0.56)) }
  const m2 = at('：“', 0); N(2, (m2.a.x + m2.z.x + m2.z.w) / 2 - fs * 0.22, m2.a.y - fs * 0.72)
  // 3 the right edge: where it should be, and how far off the lines stop
  const rows = [...new Set(b.map((x) => Math.round(x.y)))], ends = rows.map((y) => { const L = b.filter((x) => Math.round(x.y) === y); const z = L.at(-1); return { y, r: z.x + z.w } })
  const xr = w + fs * 0.28; o.push(line(Array.from({ length: 13 }, (_, i) => [xr + Math.sin(i / 2) * 0.8, rows[0] - fs * 0.6 + (i * (rows[4] - rows[0] + fs * 1.2)) / 12])))
  for (const z of ends.slice(0, 5)) if (w - z.r > fs * 0.6) { o.push(line([[z.r + fs * 0.1, z.y], [xr - fs * 0.16, z.y]]), line([[xr - fs * 0.42, z.y - fs * 0.18], [xr - fs * 0.14, z.y], [xr - fs * 0.42, z.y + fs * 0.18]])) }
  N(3, xr + fs * 0.2, rows[2] + fs * 0.3)
  // 4 Chinese against Latin: a little air wanted
  const v = (x, y) => o.push(line([[x - fs * 0.2, y + fs * 0.92], [x, y + fs * 0.52], [x + fs * 0.2, y + fs * 0.92]]))
  const ip = at('iPhone'), tw = at('12'); v(ip.a.x, ip.a.y); v(ip.z.x + ip.z.w, ip.z.y); v(tw.z.x + tw.z.w, tw.z.y); N(4, ip.a.x + fs * 0.42, ip.a.y + fs * 1.12)
  // 5 one character left over
  const z = at('少。'); o.push(ring(z.a.x + fs * 0.62, z.a.y, fs * 0.95, fs * 0.66)); N(5, z.a.x + fs * 1.78, z.a.y + fs * 0.32)
  return `<svg width="${w + pad * 2}" height="${q.Hraw + pad}" viewBox="${-pad} 0 ${w + pad * 2} ${q.Hraw + pad}" style="position:absolute;left:0;top:0;overflow:visible"><defs><filter id="p" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="1.6"/></filter></defs><g filter="url(#p)" fill="none" stroke="#d2321f" stroke-width="${(fs * 0.088).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity=".92">${o.map((d) => `<path d="${d}"/>`).join('')}</g><g filter="url(#p)" fill="#d2321f" font-family="Bradley Hand, Chalkboard SE, Comic Sans MS" font-weight="700" font-size="${fs * 0.95}">${num.join('')}</g></svg>`
}
const CAP = { zh: ['同一款字体，Safari 默认排的', 'Longcard 排的'], en: ['The same font, as Safari sets it', 'As Longcard sets it'] }
for (const [k, W, fs, dpr, dir] of [['', 838, 23, 2, 'row'], ['-phone', 324, 18.5, 3, 'column']]) {
  const q = await set(fs, dpr), px = Math.round(fs * 0.95), box = q.w + q.pad * 2
  if (!k) console.log(q.lines)
  for (const lang of ['zh', 'en']) {
    const sheet = (img, H, over, cap) => `<figure><div class="paper"><div style="position:relative;width:${box}px;height:${Math.max(q.Hraw, q.Hour)}px"><img src="${img}" style="width:${box}px;position:absolute;left:0;top:0">${over}</div></div><figcaption>${cap}</figcaption></figure>`
    console.log(await shoot(p, { width: W, dpr, q: 88, out: `type${k}-${lang}.webp`,
      css: `main{display:flex;flex-direction:${dir};justify-content:space-between;gap:20px;padding:6px 0 12px}figure{margin:0}.paper{background:#fbfaf6;border-radius:2px;box-shadow:${SHADOW};width:${W === 838 ? 405 : 324}px;padding:${px}px 0 ${px}px;display:flex;justify-content:center}figcaption{color:${GREY};font-size:13px;line-height:18px;padding-top:9px}`,
      html: `<main>${sheet(q.raw, q.Hraw, marks(q), CAP[lang][0])}${sheet(q.ours, q.Hour, '', CAP[lang][1])}</main>` }))
  }
}
await close()
