// pages straight from the engine: only the repo's own src/ is used, nothing from dev/
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
/** make.mjs starts the app and says where it is */
export const APP = process.env.APP ?? 'http://localhost:5317/'
export const OUT = 'docs/readme/'
/** what is only needed on the way */
export const TMP = 'node_modules/.cache/pictures/'
mkdirSync(OUT, { recursive: true })
mkdirSync(TMP, { recursive: true })

let b
/** the Chrome of this computer, or the one that CHROME names */
export const chrome = async () => (b ??= await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }))
export const close = () => b?.close()

export async function bench() {
  const c = await (await chrome()).newContext({ viewport: { width: 1200, height: 800 } })
  const p = await c.newPage()
  p.on('pageerror', (e) => console.log('ERR', String(e)))
  await p.goto(APP)
  await p.evaluate(async (src) => {
    const { compose, renderToCanvas } = await import('/src/engine/render.ts')
    const { openImages } = await import('/src/engine/images.ts')
    const { DEFAULT_SETTINGS } = await import('/src/engine/types.ts')
    const { presetById } = await import('/src/style/presets.ts')
    const { mergeSpec } = await import('/src/style/spec.ts')
    const { scene } = await import(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })))
    window.LC = {
      async pages(j, { scale = 0.5, from = 0, n = 1, y0 = 0, y1 = 1e9 } = {}) {
        const P = presetById(j.sid), base = { ...P.spec, colors: P.palettes[j.pal ?? 0].colors }
        openImages(j.text)
        const c = await compose(j.text, { ...DEFAULT_SETTINGS, styleId: j.sid, style: j.patch ? mergeSpec(base, j.patch) : base, mode: j.mode ?? 'long', ratio: j.ratio ?? '3:4', signature: j.sign ?? '', ...j.settings }, { date: Date.UTC(2026, 11, 22), seed: 7, resolveBlob: scene })
        return c.pages.slice(from, from + n).map((pg) => { const k = renderToCanvas(c, pg, scale, y0, Math.min(pg.height, y1)); return { w: k.width, h: k.height, full: pg.height, total: c.pages.length, bg: c.theme.swatch[0], url: k.toDataURL('image/png') } })
      },
      scene,
    }
  }, readFileSync(new URL('scenes.js', import.meta.url), 'utf8'))
  return p
}
export const pages = (p, j, o) => p.evaluate(([j, o]) => LC.pages(j, o), [j, o])
/** an html body → a picture with a see-through ground, twice the css size */
export async function shoot(p, { html, css = '', width, dpr = 2, out, q = 86, bg, height = 400 }) {
  const c = await p.context().browser().newContext({ viewport: { width, height }, deviceScaleFactor: dpr })
  const t = await c.newPage()
  await t.setContent(`<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;background:${bg ?? 'transparent'}}body{width:${width}px;font:400 13px/19px -apple-system,"PingFang SC",sans-serif}img{display:block}${css}</style>${html}`)
  await t.waitForTimeout(250)
  const png = TMP + out.replace(/\.\w+$/, '.png')
  await t.screenshot({ path: png, fullPage: true, omitBackground: !bg })
  await c.close()
  if (out.endsWith('.webp')) execFileSync('cwebp', ['-quiet', '-q', String(q), '-alpha_q', '90', '-m', '6', png, '-o', OUT + out])
  return [out, Math.round(statSync(OUT + out).size / 1024) + ' KB']
}
export const SHADOW = '0 0 0 .5px rgba(20,20,18,.2),0 1px 2px rgba(20,20,18,.16),0 16px 22px -12px rgba(20,20,18,.34)'
/** one grey that reads equally well on GitHub's white and near-black (4.3:1 on both) */
export const GREY = '#757a80'
