// Three states of the real phone editor. All illustrations, including the
// folding steps, are rendered by the app using the sample manuscript.
import { APP, chrome, close, shoot } from './bench.mjs'

async function pictures(lang) {
  const browser = await chrome()
  const context = await browser.newContext({
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 2,
    colorScheme: 'light',
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    locale: lang === 'zh' ? 'zh-CN' : 'en-US',
  })
  const p = await context.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.clock.setFixedTime(new Date('2026-12-29T10:00:00Z'))
  await p.goto(APP)
  await p.locator('.go-look').tap()
  await p.locator('.mode button').last().tap()
  await p.waitForSelector('.book-reader canvas')
  await p.waitForFunction(() => [...document.querySelectorAll('.book-pages canvas')].every((c) => c.width > 0))
  const take = async () => {
    await p.evaluate(() => document.fonts.ready)
    return 'data:image/png;base64,' + (await p.screenshot({ animations: 'disabled' })).toString('base64')
  }
  const read = await take()
  await p.locator('.book-modes button').nth(1).tap()
  await p.locator('.book-checks button').tap()
  await p.waitForFunction(() => document.querySelector('.book-sheet canvas')?.width > 0)
  const sheet = await take()
  await p.locator('.book-modes button').last().tap()
  await p.locator('.book-track input').fill('4')
  await p.waitForFunction(() => {
    const c = document.querySelector('.book-model canvas')
    return (
      c?.width > 300 &&
      c
        .getContext('2d')
        .getImageData(0, 0, c.width, c.height)
        .data.some((v) => v)
    )
  })
  const fold = await take()
  if (errors.length) throw new Error(errors.join('\n'))
  const css = 'main{display:flex;justify-content:space-between}img{width:31.9%;border-radius:12px}'
  console.log(
    await shoot(p, {
      out: 'book-' + lang + '.webp',
      width: 838,
      height: 1,
      css,
      html: '<main>' + [read, sheet, fold].map((src) => '<img src="' + src + '">').join('') + '</main>',
      q: 92,
    }),
  )
  console.log(
    await shoot(p, {
      out: 'book-phone-' + lang + '.webp',
      width: 324,
      height: 1,
      css: 'img{width:100%;border-radius:12px}',
      html: '<img src="' + fold + '">',
      q: 92,
    }),
  )
  await context.close()
}
try {
  for (const lang of ['zh', 'en']) await pictures(lang)
} finally {
  await close()
}
