// the picture a shared link shows: one strip of paper, folded into five cards → public/og.jpg
import { bench, pages, close } from './bench.mjs'
import { BOARD, ESSAY, MODERN } from './texts.mjs'
const W = 1280, H = 640
const p = await bench()
const essay = ESSAY.zh.replace(/'/g, '’'), one = async (o, s = {}) => (await pages(p, { sign: '阿木', ...o }, { scale: 0.7, ...s }))
const card = async (sid, k = 0) => (await one({ sid, mode: 'cards', ratio: '3:4', text: (BOARD.zh[sid] ?? MODERN.zh[sid]).replace(/'/g, '’') }, { from: k }))[0]
const set = [(await one({ sid: 'cover', mode: 'cards', text: essay }))[0], await card('line'), await card('vertical'), await card('steps', 1), await card('talk')]
const mark = (px, fg = '#1a1a18') => `<div style="display:flex;align-items:center;gap:${px * 0.43}px;font:italic 900 ${px}px/1 Fraunces;letter-spacing:-.01em;color:${fg}"><i style="width:${px * 0.62}px;height:${px * 0.62}px;border-radius:${px * 0.1}px;background:#d8361e;transform:rotate(-4deg)"></i>Longcard</div>`
const picture = () => {
  // one strip of paper, folded: each panel is a card, joined at the edges and turned the other way
  const w = Math.round(H * 0.485), h = Math.round((w * 4) / 3), A = 25; let s = ''
  for (let i = set.length - 1; i >= 0; i--) {
    const away = i % 2
    s = `<div style="position:absolute;left:${i ? w - 0.5 : 0}px;top:0;width:${w}px;height:${h}px;transform-origin:0 50%;transform:rotateY(${i ? (away ? -2 * A : 2 * A) : A}deg);transform-style:preserve-3d"><img src="${set[i].url}" style="position:absolute;inset:0;width:${w}px;height:${h}px"><i style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(20,20,18,${away ? 0.13 : 0}),rgba(20,20,18,${away ? 0.03 : 0.02}) 9%,rgba(20,20,18,${away ? 0 : 0.05}) 90%,rgba(20,20,18,${away ? 0 : 0.16}))"></i>${s}</div>`
  }
  const top = Math.round(H * 0.3)
  return `<div style="position:absolute;inset:0;background:#e9e8e3"></div>
  <div style="position:absolute;left:0;right:0;top:${Math.round(H * 0.45)}px;bottom:0;background:linear-gradient(#e9e8e3,#dcdad3)"></div>
  <div style="position:absolute;left:64px;top:${Math.round(H * 0.082)}px;font:900 54px/1.15 'Noto Sans SC';color:#1a1a18">把文字排成长图和卡片</div>
  <div style="position:absolute;left:66px;top:${Math.round(H * 0.082) + 72}px;font:400 24px/1.2 'Noto Sans SC';color:#5d5c56">Turn text into long images or cards</div>
  <div style="position:absolute;right:64px;top:${Math.round(H * 0.082) + 12}px">${mark(38)}</div>
  <div style="position:absolute;left:40px;top:${top + h - 22}px;width:${W + 60}px;height:54px;background:radial-gradient(60% 50% at 50% 50%,rgba(20,20,18,.42),rgba(20,20,18,0));filter:blur(9px)"></div>
  <div style="position:absolute;left:66px;top:${top}px;height:${h}px;perspective:2400px;perspective-origin:560px 26%"><div style="transform-style:preserve-3d">${s}</div></div>`
}
await p.setViewportSize({ width: W, height: H })
await p.evaluate(async () => { const { loadLetters } = await import('/src/engine/fonts.ts'); await loadLetters(new Map([['900 74px "Noto Sans SC"', new Set('把文字排成长图和卡片')], ['400 25px "Noto Sans SC"', new Set('Turn text into long images or cards')], ['italic 900 40px "Fraunces"', new Set('Longcard')]])) })
await p.evaluate(async ([h, W, H]) => { document.body.innerHTML = `<div id="s" style="position:fixed;inset:0;z-index:99999;width:${W}px;height:${H}px;overflow:hidden">${h}</div>`; await Promise.all([...document.images].map((i) => i.decode())); await document.fonts.ready; await new Promise((r) => setTimeout(r, 300)) }, [picture(), W, H])
await p.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: W, height: H } })
await close()
