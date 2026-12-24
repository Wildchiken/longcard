// the pages for what one has read, and those for ordinary days: each set side by side
import { bench, pages, shoot, close, SHADOW, GREY } from './bench.mjs'
import { EVERYDAY, HANDY, MODERN, NAMES, OCCASIONS, READING } from './texts.mjs'
const p = await bench()
for (const [name, texts, wide] of [['modern', MODERN, 258], ['reading', READING, 190], ['everyday', EVERYDAY, 258], ['occasions', OCCASIONS, 258], ['handy', HANDY, 258]])
  for (const lang of ['zh', 'en']) {
    const sign = lang === 'zh' ? '阿木' : 'Amu'
    const im = []
    for (const [sid, text] of Object.entries(texts[lang])) im.push([sid, (await pages(p, { sid, text, sign, mode: 'cards' }, { scale: 0.75 }))[0]])
    const n = im.length
    for (const [k, W, w, cols, gap, fs] of [['desk', 838, wide, n > 4 ? 3 : n, n > 4 ? 32 : n > 2 ? (838 - wide * n) / (n - 1) : 32, 13], ['phone', 324, 153, 2, 18, 12]]) {
      const html = im.map(([s, a]) => `<figure><img src="${a.url}" style="width:${w}px"><figcaption>${NAMES[lang][s]}</figcaption></figure>`).join('')
      console.log(await shoot(p, { width: W, height: 100, dpr: k === 'desk' ? 2 : 3, q: 84, out: `${name}${k === 'desk' ? '' : '-phone'}-${lang}.webp`, html: `<main>${html}</main>`,
        css: `main{display:grid;grid-template-columns:repeat(${cols},${w}px);gap:18px ${gap}px;padding:8px 0 30px}figure{margin:0}figure img{border-radius:2px;box-shadow:${SHADOW}}figcaption{color:${GREY};font-size:${fs}px;line-height:${fs + 5}px;padding-top:8px}` }))
    }
  }
await close()
