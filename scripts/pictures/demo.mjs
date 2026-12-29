// the real app, recorded: paste, pick, save. node demo.mjs desk|phone zh|en
import { APP, OUT, TMP, chrome, close } from './bench.mjs'
import { execFileSync } from 'node:child_process'
import { writeFileSync, rmSync, mkdirSync, statSync } from 'node:fs'
import { ESSAY } from './texts.mjs'
const kind = process.argv[2] ?? 'desk', lang = process.argv[3] ?? 'zh', phone = kind === 'phone', en = lang === 'en'
const essay = ESSAY[lang].replace(/'/g, '’')
const S = phone ? { w: 390, h: 780, k: 648 / 390 } : { w: 1040, h: 760, k: 1676 / 1040 }
const c = await (await chrome()).newContext({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: S.k, locale: en ? 'en-US' : 'zh-CN', ...(phone ? { isMobile: true, hasTouch: true } : {}) })
const p = await c.newPage()
p.errors = []
p.on('pageerror', (e) => p.errors.push(String(e)))
// the clipboard and the share sheet belong to the system: stand-ins, so that nothing of this Mac is touched
await p.addInitScript((t) => {
  const item = { types: ['text/plain'], getType: async () => new Blob([t], { type: 'text/plain' }) }
  Object.defineProperty(navigator, 'clipboard', { value: { read: async () => [item], readText: async () => t, write: async () => {} } })
}, essay)
await p.addInitScript((ph) => { navigator.canShare = () => ph; navigator.share = async () => {} }, phone)
await p.goto(APP); await p.waitForTimeout(2500)
await p.evaluate(async (SIGN) => { const mod = (f) => import(performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes(f)).at(-1) ?? f); const S = (await mod('/src/store/docs.ts')).useDocs; await S.getState().create(''); S.getState().setSettings({ signature: SIGN }) }, en ? 'Amu' : '阿木')
await p.waitForTimeout(900)
const cdp = await p.context().newCDPSession(p)
await cdp.send('Animation.enable')
const frames = [] // { png, x, y, down, ms }
let cur = phone ? { x: 300, y: 560 } : { x: 520, y: 430 }, last
const snap = async () => (last = await p.screenshot({ type: 'png' }))
const hold = (ms, down = 0) => frames.push({ png: last, ...cur, down, ms })
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const to = async (sel, dx = 0, dy = 0) => {
    const b = await (typeof sel === 'string' ? p.locator(sel).first() : sel).boundingBox()
  const a = { ...cur }, z = { x: b.x + b.width / 2 + dx, y: b.y + b.height / 2 + dy }
  const n = Math.max(5, Math.min(11, Math.round(Math.hypot(z.x - a.x, z.y - a.y) / 55)))
  for (let i = 1; i <= n; i++) { const e = ease(i / n); cur = { x: a.x + (z.x - a.x) * e, y: a.y + (z.y - a.y) * e }; hold(40) }
}
const tap = async (sel, { wait = 900, slide = 0 } = {}) => {
  hold(90, 1); hold(60, 0.5)
  if (slide) await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.12 })
  const el = typeof sel === 'string' ? p.locator(sel).first() : sel
  phone ? await el.tap() : await el.click()
  if (slide) { for (let i = 0; i < slide; i++) { await snap(); hold(45) } await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 }) }
  await p.waitForTimeout(wait); await snap()
}
let still
const style = (name) => p.locator('.style-card').filter({ has: p.locator('span', { hasText: new RegExp('^' + name + '$') }) })
await snap(); hold(900)
await to('.start .btn.primary'); await tap('.start .btn.primary', { wait: 2200 }); hold(1500)
if (phone) { await to('.go-look'); await tap('.go-look', { wait: 1500 }); hold(900); if (!(await p.locator('.kit[data-open=style]').count())) { await to('.tabs button:nth-child(1)'); await tap('.tabs button:nth-child(1)', { wait: 900 }) } }
for (const [zh, english, ms] of [['长文', 'Essay', 1300], ['海报', 'Poster', 1200], ['书页', 'Book', 1300]]) {
  const sample = style(en ? english : zh)
  await sample.scrollIntoViewIfNeeded()
  await snap()
  await to(sample); await tap(sample, { wait: 1300 }); hold(ms); still ??= frames.length - 1
}
const shape = '.seg.mode button:nth-child(2)'
await to(shape); await tap(shape, { wait: 1500 }); hold(1400)
await to('.save'); await tap('.save', { wait: 3000, slide: phone ? 6 : 0 }); hold(phone ? 1200 : 1500)
await to('.save-go'); hold(90, 1); hold(1300)
console.log('frames', frames.length, 'length', frames.reduce((a, f) => a + f.ms, 0) / 1000, 's', p.errors)
// pointer drawn on top, then one PNG per frame
const dir = `${TMP}${kind}-${lang}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
const q = await (await chrome()).newPage()
const cache = new Map(), args = []
for (const [i, f] of frames.entries()) {
  if (!cache.has(f.png)) { cache.set(f.png, 1); await q.evaluate(async (u) => { const im = new Image(); im.src = u; await im.decode(); window.im = im }, 'data:image/png;base64,' + f.png.toString('base64')) }
  const url = await q.evaluate(([x, y, down, k, phone]) => {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.scale(k, k); g.translate(x, y)
    if (phone) { g.beginPath(); g.arc(0, 0, down ? 17 : 21, 0, 7); g.fillStyle = `rgba(20,20,18,${down ? 0.34 : 0.17})`; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke() }
    else { if (down) { g.beginPath(); g.arc(0, 0, 15, 0, 7); g.fillStyle = 'rgba(20,20,18,.16)'; g.fill() }
      g.scale(1.25, 1.25); g.beginPath(); for (const [a, b] of [[0, 0], [0, 16.5], [3.9, 12.9], [6.6, 19], [9.3, 17.8], [6.7, 11.9], [12, 11.6]]) g.lineTo(a, b); g.closePath(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 4; g.shadowOffsetY = 2; g.fillStyle = '#111'; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 1.4; g.strokeStyle = '#fff'; g.stroke() }
    g.setTransform(1, 0, 0, 1, 0, 0); g.shadowColor = 'transparent'; g.lineWidth = 2; g.strokeStyle = 'rgba(20,20,18,.2)'; g.strokeRect(1, 1, c.width - 2, c.height - 2) // a hairline: the app is as white as the page
    return c.toDataURL('image/png')
  }, [f.x, f.y, f.down, S.k, phone])
  const n = `${dir}/${String(i).padStart(3, '0')}.png`; writeFileSync(n, Buffer.from(url.split(',')[1], 'base64')); args.push('-d', String(f.ms), n)
}
await close()
const name = `${phone ? '-phone' : ''}-${lang}.webp`
execFileSync('img2webp', ['-loop', '0', '-kmin', '9', '-kmax', '17', '-lossy', '-q', '84', '-m', '4', ...args, '-o', `${OUT}demo${name}`], { stdio: 'ignore' })
// for those who want no movement: the poster, just picked
execFileSync('cwebp', ['-quiet', '-q', '88', '-m', '6', `${dir}/${String(still).padStart(3, '0')}.png`, '-o', `${OUT}demo-still${name}`])
console.log(`demo${name}`, Math.round(statSync(`${OUT}demo${name}`).size / 1024) + ' KB')
