import { bench, pages, shoot, close, SHADOW, GREY } from './bench.mjs'
import { NINE, NAMES } from './texts.mjs'
const p = await bench()
const EN = [['cover', 'rail', 'quote'], ['book', 'steps', 'vertical'], ['collage', 'list', 'talk']]
const COL = { desk: [['cover', 'list', 'talk'], ['book', 'collage', 'rail'], ['quote', 'vertical', 'steps']], phone: [['cover', 'book', 'vertical', 'collage'], ['quote', 'steps', 'talk', 'list', 'rail']] }
for (const lang of process.argv[2]?.split(',') ?? ['zh', 'en']) {
  const im = {}
  for (const sid of Object.keys(NAMES.zh)) { const [a] = await pages(p, { sid, text: NINE[lang][sid].replace(/'/g, '’'), sign: lang === 'zh' || sid === 'vertical' ? '阿木' : 'Amu' }, { scale: 0.75 }); im[sid] = a }
  console.log(lang, Object.entries(im).map(([k, a]) => k + ' ' + a.full).join(', '))
  for (const [k, W, w, gap, vg, fs] of [['desk', 838, 258, 32, 26, 13], ['phone', 324, 153, 18, 16, 12]]) {
    const set = lang === 'en' && k !== 'phone' ? EN : COL[k]
    const cols = set.map((c) => `<div>${c.map((s) => `<figure><img src="${im[s].url}" style="width:${w}px"><figcaption>${NAMES[lang][s]}</figcaption></figure>`).join('')}</div>`).join('')
    const sum = set.map((c) => Math.round(c.reduce((t, s) => t + (im[s].full * w) / 1080 + vg + fs + 13, 0)))
    console.log(k, sum, await shoot(p, { width: W, dpr: k === 'desk' ? 2 : 3, q: 84, out: `nine${k === 'desk' ? '' : '-phone'}-${lang}.webp`, html: `<main>${cols}</main>`,
      css: `main{display:flex;justify-content:space-between;padding:8px 0 10px}figure{margin:0 0 ${vg}px;width:${w}px}figure img{border-radius:2px;box-shadow:${SHADOW}}figcaption{color:${GREY};font-size:${fs}px;line-height:${fs + 5}px;padding-top:8px}` }))
  }
}
await close()
