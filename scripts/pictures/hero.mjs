import { bench, pages, shoot, close, SHADOW, GREY } from './bench.mjs'
import { ESSAY } from './texts.mjs'
const p = await bench()
const SET = {
  zh: { sign: '阿木', raw: '原文', a: ['cover', 0, '海报，长图'], b: ['quote', 0, '引文，长图'], c: ['vertical', 0, '竖排，三张卡片'] },
  en: { sign: 'Amu', raw: 'Your text', a: ['cover', 0, 'Poster, long image'], b: ['rail', 0, 'Rail, long image'], c: ['quote', 0, 'Quote, three cards'] },
}
const fig = (inner, cap, w) => `<figure style="width:${w}px">${inner}<figcaption>${cap}</figcaption></figure>`
for (const lang of process.argv[2]?.split(',') ?? ['zh', 'en']) {
  const S = SET[lang], text = ESSAY[lang].replace(/'/g, '’')
  const get = (s, mode) => pages(p, { sid: s[0], pal: s[1], mode, text, sign: S.sign }, { scale: 0.6, n: 9 })
  const [a, b, c] = [await get(S.a, 'long'), await get(S.b, 'long'), await get(S.c, 'cards')]
  console.log(lang, a[0].full, b[0].full, c.length)
  const raw = text.trim().split('\n\n').map((x) => `<p>${x}</p>`).join('')
  const img = (x, w) => `<img src="${x.url}" style="width:${w}px">`
  const css = `figure{margin:0}img{border-radius:2px;box-shadow:${SHADOW}}figcaption{color:${GREY};font-size:13px;line-height:18px;padding-top:9px}.raw{color:${GREY}}.raw p{margin:0}`
  console.log(await shoot(p, { width: 838, out: `hero-${lang}.webp`, css: css + `main{display:flex;justify-content:space-between;align-items:flex-start;padding:6px 0 12px}.raw{font-size:${lang === 'zh' ? 12 : 12.5}px;line-height:${lang === 'zh' ? 19 : 18}px;margin-top:-3px}.raw p{margin-bottom:9px}.set{display:grid;gap:12px}`,
    html: `<main>${fig(`<div class="raw">${raw}</div>`, '', 180)}${fig(img(a[0], 200), S.a[2], 200)}${fig(img(b[0], 200), S.b[2], 200)}${fig(`<div class="set">${c.map((x) => img(x, 180)).join('')}</div>`, S.c[2], 180)}</main>` }))
  const cw = 100
  console.log(await shoot(p, { width: 324, dpr: 3, out: `hero-phone-${lang}.webp`, css: css + `main{padding:4px 0 12px}.top{display:flex;justify-content:space-between;align-items:flex-start}.raw{font-size:11px;line-height:${lang === 'zh' ? 17 : 15}px;margin-top:-2px}.raw p{margin-bottom:7px}.set{display:flex;justify-content:space-between;margin-top:18px}figcaption{font-size:12px;padding-top:7px}`,
    html: `<main><div class="top">${fig(`<div class="raw">${raw}</div>`, '', 146)}${fig(img(a[0], 160), S.a[2], 160)}</div><div class="set">${c.slice(0, 3).map((x) => img(x, cw)).join('')}</div><figcaption>${S.c[2]}</figcaption></main>` }))
}
await close()
