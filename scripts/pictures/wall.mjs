// every style on one wall, a row for each kind of thing one has to say
import { bench, pages, shoot, close, SHADOW, GREY } from './bench.mjs'
import { BOARD, EVERYDAY, HANDY, MODERN, NAMES, OCCASIONS, READING } from './texts.mjs'
const ROWS = [
  ['一句话', 'A line', ['line', 'excerpt', 'window', 'marked', 'note']],
  ['一篇文章', 'A text', ['essay', 'book', 'letter', 'diary', 'vertical']],
  ['照片', 'Photos', ['film', 'caption', 'collage', 'review', 'trip']],
  ['一条一条的', 'A list', ['tiles', 'roll', 'list', 'steps', 'recipe']],
  ['有事要说', 'An occasion', ['cover', 'invite', 'year', 'talk', 'entry']],
]
const p = await bench()
for (const lang of ['zh', 'en']) {
  const text = { ...BOARD[lang], ...READING[lang], ...EVERYDAY[lang], ...OCCASIONS[lang], ...HANDY[lang], ...MODERN[lang] }
  const im = {}
  for (const [, , ids] of ROWS)
    for (const sid of ids) im[sid] = (await pages(p, { sid, text: text[sid].replace(/'/g, '’'), sign: lang === 'zh' || sid === 'vertical' ? '阿木' : 'Amu', mode: 'cards', settings: { cover: sid === 'cover' } }, { scale: 0.6, from: sid === 'steps' ? 1 : 0 }))[0].url
  for (const [k, W, w, cols, gap, fs] of [['desk', 838, 154, 5, 17, 13], ['phone', 324, 100, 3, 12, 12]]) {
    const html = ROWS.map(([zh, en, ids]) => `<h2>${lang === 'zh' ? zh : en}</h2><section>${ids.map((s) => `<figure><img src="${im[s]}"><figcaption>${NAMES[lang][s]}</figcaption></figure>`).join('')}</section>`).join('')
    console.log(await shoot(p, { width: W, height: 100, dpr: k === 'desk' ? 2 : 3, q: 84, out: `styles${k === 'desk' ? '' : '-phone'}-${lang}.webp`, html,
      css: `body{padding-top:4px}h2{color:${GREY};font-size:${fs + 3}px;line-height:24px;font-weight:600;margin:0 0 10px}section{display:grid;grid-template-columns:repeat(${cols},${w}px);gap:14px ${gap}px;margin-bottom:${k === 'desk' ? 30 : 24}px}figure{margin:0}img{width:${w}px;border-radius:2px;box-shadow:${SHADOW}}figcaption{color:${GREY};font-size:${fs}px;line-height:${fs + 5}px;padding-top:8px}` }))
  }
}
await close()
