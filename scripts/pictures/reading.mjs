// the four pages for what one has read, side by side
import { bench, pages, shoot, close, SHADOW, GREY } from './bench.mjs'
import { READING, NAMES } from './texts.mjs'
const p = await bench()
for (const lang of ['zh', 'en']) {
  const sign = lang === 'zh' ? '阿木' : 'Amu'
  const im = []
  for (const [sid, text] of Object.entries(READING[lang])) im.push([sid, (await pages(p, { sid, text, sign, mode: 'cards' }, { scale: 0.75 }))[0]])
  for (const [k, W, w, cols, gap, fs] of [['desk', 838, 190, 4, 26, 13], ['phone', 324, 153, 2, 18, 12]]) {
    const html = im.map(([s, a]) => `<figure><img src="${a.url}" style="width:${w}px"><figcaption>${NAMES[lang][s]}</figcaption></figure>`).join('')
    console.log(await shoot(p, { width: W, height: 100, dpr: k === 'desk' ? 2 : 3, q: 84, out: `reading${k === 'desk' ? '' : '-phone'}-${lang}.webp`, html: `<main>${html}</main>`,
      css: `main{display:grid;grid-template-columns:repeat(${cols},${w}px);gap:18px ${gap}px;padding:8px 0 30px}figure{margin:0}figure img{border-radius:2px;box-shadow:${SHADOW}}figcaption{color:${GREY};font-size:${fs}px;line-height:${fs + 5}px;padding-top:8px}` }))
  }
}
await close()
