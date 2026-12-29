// A still life of the booklet at the last fold. Use real printed pages and
// the editor's paper hinges. The shadows are projections onto the desk.
import { readFileSync } from 'node:fs'
import { bench, shoot, close } from './bench.mjs'

const face = readFileSync('node_modules/@fontsource/fraunces/files/fraunces-latin-900-italic.woff2').toString('base64')

async function booklet(p, lang) {
  return p.evaluate(async (lang) => {
    const { compose, complete } = await import('/src/engine/render.ts')
    const { DEFAULT_SETTINGS } = await import('/src/engine/types.ts')
    const { presetById } = await import('/src/style/presets.ts')
    const { sampleFor } = await import('/src/store/sample.ts')
    const { faceCanvas } = await import('/src/book/draw.ts')
    const { sheet, mechanism } = await import('/src/book/geometry.ts')
    const style = presetById('cover')
    const settings = { ...DEFAULT_SETTINGS, mode: 'book', bookMargin: 2, styleId: style.id, style: style.spec, signature: lang === 'zh' ? '阿木' : 'Amu', showDate:false }
    const book = await compose(sampleFor(lang), settings, { date: Date.UTC(2026, 11, 22), seed: 7 })
    if (book.pages.length !== 8 || !await complete(book, 0)) throw new Error('Expected eight printed pages, got ' + book.pages.length)
    const height = 1 / sheet(settings.bookPaper).ratio
    const panels = mechanism(5.33, height)
    const canvas = document.createElement('canvas')
    const size = canvas.width = canvas.height = 1680
    const g = canvas.getContext('2d')
    const yaw = 0.59, pitch = 0.55
    const { cos, sin } = Math
    const project = ([x, y, z]) => {
      const d = x * sin(yaw) + z * cos(yaw)
      return [x * cos(yaw) - z * sin(yaw), d * sin(pitch) - y * cos(pitch), d * cos(pitch) + y * sin(pitch)]
    }
    const all = panels.flatMap(({ a, b, c, d }) => [a, b, c, d].map(project))
    const extent = i => [Math.min(...all.map(p => p[i])), Math.max(...all.map(p => p[i]))]
    const [x0, x1] = extent(0), [y0, y1] = extent(1)
    const k = size * 0.78 / Math.max(x1 - x0, y1 - y0)
    const point = v => {
      const [x, y, z] = project(v)
      return [size * 0.5 + k * (x - (x0 + x1) / 2), size * 0.47 + k * (y - (y0 + y1) / 2), z]
    }
    // Broad indirect shadow, then the narrow contact shadow under each leaf.
    for (const [dx, dz, blur, opacity] of [[0.20,0.27,43,.11],[.06,.11,19,.14],[.014,.02,6,.26]]) {
      g.save()
      g.filter = 'blur(' + blur + 'px)'
      g.fillStyle = 'rgba(54,35,21,' + opacity + ')'
      for (const { a, b, c, d } of panels.filter(p => !(p.page % 2))) {
        g.beginPath()
        for (const [x,y,z] of [a,b,c,d]) {
          const [u,v] = point([x + (height+y)*dx, -height, z + (height+y)*dz])
          g.lineTo(u,v)
        }
        g.fill()
      }
      g.restore()
    }
    const sheets = panels.map(({ a,b,c,d,page }) => {
      const [A,B,C,D] = [a,b,c,d].map(point)
      return { A, B, D, page, depth: (A[2] + C[2])/2 }
    })
    for (const { A:a, B:b, D:d, page } of sheets.sort((l,r)=>l.depth-r.depth)) {
      const w = b[0] - a[0], dy = b[1] - a[1], h = d[1] - a[1]
      if (w <= 0) continue
      const paper = faceCanvas(book, page, 1000)
      g.save()
      g.transform(w,dy,0,h,a[0],a[1])
      g.fillStyle = '#c2b9a7'
      g.fillRect(-0.002,0.001,1.005,1.002)
      g.drawImage(paper,0,0,1,1)
      const root = page % 2 ? 1 : 0
      const crease = g.createLinearGradient(root,0,1-root,0)
      for (const [at,opacity] of [[0,.28],[.018,.15],[.13,.041],[.66,0],[1,.028]]) crease.addColorStop(at,'rgba(51,32,17,'+opacity+')')
      g.fillStyle = crease
      g.fillRect(0,0,1,1)
      g.fillStyle = 'rgba(25,16,7,' + (page === 0 ? 0 : 0.022 + 0.105 * (1-w/k)) + ')'
      g.fillRect(0,0,1,1)
      g.restore()
    }
    return canvas.toDataURL()
  }, lang)
}

async function hero(p, lang) {
  const src = await booklet(p, lang)
  const tagline = lang === 'zh' ? '把文字排成长图、卡片和八页小书' : 'Long images, cards and folded booklets'
  const html = `<main><div><h1><i></i>Longcard</h1><p>${tagline}</p></div><img src="${src}"></main>`
  const css = `
    @font-face{font-family:Fraunces;font-style:italic;font-weight:900;src:url(data:font/woff2;base64,${face})}
    main{overflow:hidden;position:relative;background:#f1efe8;color:#211e19;height:100vh}
    div{position:absolute;left:5.5%;top:50%;transform:translateY(-55%)}
    h1{margin:0;display:flex;align-items:center;gap:17px;font:italic 900 62px/1.12 Fraunces;letter-spacing:-.032em}
    i{width:.58em;height:.58em;transform:rotate(-7deg);background:#df3b1d;border-radius:.09em}
    p{font-size:${lang === 'zh'?19:17}px;line-height:1.52;font-weight:500;margin:14px 0 0 0.1em}
    img{position:absolute;right:-1%;top:52%;width:54%;transform:translateY(-50%)}
    @media(max-width:500px){
      div{left:0;top:9.5%;width:100%;text-align:center;transform:none}
      h1{justify-content:center;gap:11px;font-size:42px}
      p{font-size:${lang === 'zh'?14:13}px;margin:9px 0 0}
      img{top:auto;bottom:-1.5%;width:84%;right:8%;transform:none}
    }`
  for (const phone of [false, true]) {
    const out = 'hero-' + (phone ? 'phone-' : '') + lang + '.webp'
    console.log(await shoot(p, { html, css, out, width: phone ? 324 : 838, height:phone ? 380 : 422, dpr:phone?3:2, q:94 }))
  }
}
try {
  const p = await bench()
  for (const lang of ['zh', 'en']) await hero(p, lang)
} finally { await close() }
