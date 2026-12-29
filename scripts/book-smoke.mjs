// Run against the built app in isolated browser contexts. Nothing goes to
// the network or a real printer. Set CHROMIUM_BIN / WEBKIT_BIN if necessary.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
import { chromium, webkit } from 'playwright-core'

const portable = process.env.BOOK_PORTABLE === '1'
const folder = portable ? '.verification/portable' : '.verification/book'
await mkdir(folder, { recursive: true })
const root = resolve('dist')
const origin = 'http://127.0.0.1:5954'

async function open(browser, locale = 'zh-CN', share = false, extra = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale,
    reducedMotion: 'reduce',
    serviceWorkers: portable ? 'allow' : 'block',
    offline: portable,
    acceptDownloads: true,
    ...extra,
  })
  const errors = []
  await ctx.route(/^https?:/, async (route) => {
    const u = new URL(route.request().url())
    if (portable || u.origin !== origin) {
      errors.push(u.origin)
      return route.abort()
    }
    const path = resolve(root, u.pathname.replace(/^\/(longcard\/)?/, '') || 'index.html')
    if (!path.startsWith(root + sep)) return route.abort()
    try {
      await route.fulfill({ path })
    } catch {
      await route.fulfill({ status: 404 })
    }
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(12000)
  p.on('pageerror', (e) => errors.push(e.message))
  if (share)
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: ({ files }) => files?.length > 0 })
      Object.defineProperty(navigator, 'share', {
        value: async ({ files }) => {
          window.shareProbe = { active: navigator.userActivation?.isActive, type: files[0].type, bytes: files[0].size }
        },
      })
    })
  await p.goto(portable ? pathToFileURL(resolve('Longcard.html')).href : origin + '/longcard/')
  await p.waitForSelector(extra.isMobile === false ? '.tools-main .mode' : '.pbar')
  return { ctx, p, errors }
}

const launch = (engine) =>
  (engine === 'webkit' ? webkit : chromium).launch({ headless: true, executablePath: process.env[engine.toUpperCase() + '_BIN'] || undefined })
const button = (p, name) => p.getByRole('button', { name, exact: true }).first()
const reader = async (p) => {
  await p.locator('.book-reader canvas').first().waitFor()
  await p.waitForSelector('.foot .save:enabled, .tools-foot .save:enabled')
}
const download = async (p, name) => {
  const go = p.locator('.save-go:enabled')
  await go.waitFor({ timeout: 30000 })
  // A touch browser that supports file sharing offers it first. Always
  // choose the explicit file action here. The share path is tested in sizes().
  const direct = p.locator('.sheet-foot button:not(.save-go)').filter({ hasText: /存为文件|Save as a file|存为一个 ZIP|Save as one ZIP/ })
  const action = (await direct.count()) ? direct.first() : go
  const [file] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), action.tap()])
  await file.saveAs(folder + '/' + name)
  return readFile(folder + '/' + name)
}
const pageCount = (data) => data.toString('latin1').match(/\/Type \/Page\s/g)?.length
const record = (name, ...rest) => console.log(name, ...rest)
async function exercise(browser, engine) {
  const { ctx, p, errors } = await open(browser)
  const original = await p.locator('.rich').innerText()
  const sourceText = await p.locator('.rich').textContent()
  await p.locator('.pbar button').last().tap()
  await p.locator('.mode button').nth(1).tap()
  await p.locator('.card-face').first().waitFor()
  await p.locator('.tabs button').nth(3).tap()
  await p.locator('.shapes button').last().tap()
  await p.locator('.mode button').last().tap()
  await reader(p)
  if (portable) await p.waitForFunction(() => document.fonts.size > 2)
  const count = p.locator('.book-pages button')
  assert.equal(await count.count(), 8)
  assert.equal(await p.locator('.book-pages canvas').count(), 8)
  const current = () => p.locator('.book-pages [aria-current]').first().innerText()
  assert.equal(await current(), '1')
  const thumbRects = await count.evaluateAll((items) => items.map((el) => el.getBoundingClientRect().right))
  assert.ok(thumbRects.every((x) => x > 0 && x <= 390))
  await button(p, '下一页').tap()
  assert.equal(await current(), '2')
  await button(p, '双页').tap()
  assert.equal(await p.locator('.book-leaf').count(), 2)
  await button(p, '下一页').tap()
  assert.equal(await current(), '4')
  await button(p, '单页').tap()
  const leaf = p.locator('.book-leaf').first()
  const rect = await leaf.boundingBox()
  if (engine === 'chromium') {
    const c = await ctx.newCDPSession(p)
    const touch = async (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: rect.y + 80 }] : [] })
    await touch('touchStart', 255)
    for (const x of [213, 172, 114]) await touch('touchMove', x)
    await touch('touchEnd')
    await c.detach()
  } else {
    await p.mouse.move(256, rect.y + 80)
    await p.mouse.down()
    await p.mouse.move(92, rect.y + 80, { steps: 6 })
    await p.mouse.up()
  }
  assert.equal(await current(), '5')
  await p.locator('.top-end button').tap()
  await p.waitForSelector('.break-bar')
  await p.waitForFunction(() => {
    const r = document.querySelector('[data-page="4"]')?.getBoundingClientRect()
    return r && r.top >= 0 && r.top < innerHeight / 2
  })
  await p.locator('.break-bar button').tap()
  await reader(p)
  assert.equal(await current(), '5')
  await p.locator('.tabs button').nth(3).tap()
  await p.locator('.book-options .switch').click()
  await p.waitForFunction(() => document.querySelectorAll('.book-pages canvas').length < 8)
  await p.locator('.book-options .switch').click()
  await p.waitForFunction(() => document.querySelectorAll('.book-pages canvas').length === 8)
  await p.locator('.tabs button').nth(3).tap()
  await p.locator('.book-modes button').nth(1).tap()
  assert.deepEqual(
    await p.locator('.book-grid button').evaluateAll((x) => x.map((b) => Number(b.getAttribute('aria-label').match(/\d+/)[0]))),
    [5, 4, 3, 2, 6, 7, 8, 1],
  )
  await button(p, '对照页序').tap()
  assert.deepEqual(await p.locator('.book-grid button').allInnerTexts(), ['5↓', '4↓', '3↓', '2↓', '6↑', '7↑', '8↑', '1↑'])
  await p.locator('.book-grid button').nth(1).tap()
  assert.equal(await current(), '4')
  await p.locator('.book-leaf').tap()
  await p.waitForSelector('[data-step="write"]')
  await p.waitForTimeout(290)
  await p.waitForFunction(() => document.activeElement === document.querySelector('.rich'), null, { timeout: 1000 })
  assert.equal(await p.locator('.rich').innerText(), original)
  const block = await p.evaluate(() => getSelection().focusNode?.textContent)
  assert.match(block, /冬天/)
  await p.locator('.pbar button').last().tap()
  await reader(p)
  await p.locator('.book-modes button').last().tap()
  await p.locator('.book-track input').fill('4')
  await button(p, '下一步').tap()
  assert.equal(await p.locator('.book-explain strong').innerText(), '折成十字')
  await button(p, '下一步').tap()
  assert.equal(await p.locator('.book-explain strong').innerText(), '合上小书')
  record(engine, '阅读、手势、换页、折叠、书页回到原文和分布开关通过')

  await p.locator('.foot .save').tap()
  const print = await download(p, engine + '-print.pdf')
  assert.equal(pageCount(print), 1)
  assert.ok(print.includes(Buffer.from('/PrintScaling /None')))
  if (engine === 'chromium') {
    await p.evaluate(() => {
      window.print = () => {
        window.wouldPrint = true
      }
    })
    await button(p, '打印').tap()
    assert.ok(await p.evaluate(() => window.wouldPrint))
    await p.pdf({ path: folder + '/system-print.pdf', printBackground: true, preferCSSPageSize: true })
    await p.evaluate(() => window.dispatchEvent(new Event('afterprint')))
    await p.pdf({ path: folder + '/menu-print.pdf', printBackground: true, preferCSSPageSize: true })
  }
  await p.locator('.book-format button').nth(1).tap()
  const read = await download(p, engine + '-read.pdf')
  assert.equal(pageCount(read), 8)
  await p.locator('.book-format button').last().tap()
  const png = await download(p, engine + '-png.png')
  assert.equal(png.readUInt32BE(16), 3508)
  assert.equal(png.readUInt32BE(20), 2480)
  assert.equal(png.readUInt32BE(png.indexOf('pHYs') + 4), 11811)
  await p.locator('.book-format button').first().tap()
  const groups = p.locator('.book-output .book-options .seg')
  await groups.nth(0).locator('button').last().tap()
  await groups.nth(1).locator('button').last().tap()
  await groups.nth(2).locator('button').last().tap()
  const letter = await download(p, engine + '-letter.pdf')
  assert.ok(letter.includes(Buffer.from('/MediaBox [0 0 792 612]')))
  assert.equal(letter.includes(Buffer.from('l S\n')), false)
  await p.locator('.book-credit summary').tap()
  await p.locator('.book-credit input#sig').fill('冬日')
  await p.locator('.book-credit input:not(#sig)').last().fill('私印')
  await p.locator('.book-credit input:not(#sig)').last().blur()
  await p.locator('.save-go:enabled').waitFor()
  assert.match(await p.locator('.book-credit summary').innerText(), /冬日 · 私印/)
  await p.locator('.sheet-head button').last().tap()
  await p.waitForSelector('.sheet', { state: 'detached' })
  await p.locator('.mode button').nth(1).tap()
  await p.locator('.tabs button').nth(3).tap()
  assert.equal(await p.locator('.shapes button[aria-checked=true]').innerText(), '9:16')
  await p.locator('.mode button').first().tap()
  await p.waitForSelector('.sheet-long canvas')
  await p.locator('.mode button').last().tap()
  await reader(p)
  assert.equal(await p.locator('.book-paging small').innerText(), 'Letter')
  await p.waitForTimeout(650)
  await p.reload()
  await reader(p)
  assert.equal(await p.locator('.book-paging small').innerText(), 'Letter')
  await p.locator('.top-end button').tap()
  await p.waitForSelector('.break-bar')
  await p.locator('.breaks button').first().tap()
  await p.waitForSelector('.card figcaption button')
  await p.locator('.card figcaption button').first().tap()
  await p.waitForSelector('.card figcaption button', { state: 'detached' })
  await p.locator('.break-bar button').tap()
  await reader(p)
  assert.equal(await p.locator('.rich').textContent(), sourceText)
  assert.deepEqual(errors, [])
  record(engine, 'PDF、PNG、Letter、切换、还原书稿和手动分页通过')
  await ctx.close()
}
async function many(browser, engine) {
  const { ctx, p, errors } = await open(browser)
  const words = Array.from({ length: 19 }, (_, i) => '第' + (i + 1) + '段的第一句话，下一段另起一页。').join('\n\n+++\n\n')
  await p.locator('.sample-strip button').first().tap()
  await p.waitForSelector('.rich.empty')
  await p.locator('.rich').evaluate((el, src) => {
    const data = new DataTransfer()
    data.setData('text/plain', src)
    el.focus()
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, cancelable: true, bubbles: true }))
  }, words)
  await p.waitForFunction(() => document.querySelector('.rich')?.innerText.includes('第19段'))
  await p.locator('.pbar button').last().tap()
  await p.locator('.mode button').last().tap()
  await reader(p)
  const select = p.locator('.book-switch select')
  assert.equal(await select.locator('option').count(), 3)
  await select.selectOption('2')
  assert.equal(await p.locator('.book-pages [aria-current]').innerText(), '17')
  assert.equal(await p.locator('.book-pages canvas').count(), 3)
  await p.locator('.book-modes button').nth(1).tap()
  await p.locator('.book-grid button').nth(2).tap()
  assert.equal(await p.locator('.book-pages [aria-current]').innerText(), '19')
  await p.locator('.foot .save').tap()
  await p.locator('.book-proof select').selectOption('2')
  assert.equal(pageCount(await download(p, engine + '-many.pdf')), 3)
  await p.locator('.book-format button').nth(1).tap()
  assert.equal(pageCount(await download(p, engine + '-many-read.pdf')), 24)
  assert.equal(await p.locator('.book-proof select').inputValue(), '2')
  assert.equal(await p.locator('.book-grid-proof canvas').count(), 8)
  const left = await p.locator('.book-grid-proof canvas').evaluateAll((canvases) =>
    canvases.map((c) =>
      c
        .getContext('2d')
        .getImageData(0, 0, c.width, c.height)
        .data.some((v) => v !== 255),
    ),
  )
  assert.deepEqual(left, [true, true, true, false, false, false, false, false])
  await p.locator('.book-format button').last().tap()
  const zip = unzipSync(await download(p, engine + '-many.zip'))
  assert.equal(Object.keys(zip).length, 3)
  for (const output of Object.values(zip)) assert.equal(Buffer.from(output).readUInt32BE(16), 3508)
  await p.locator('.sheet-head button').last().tap()
  await p.waitForSelector('.sheet', { state: 'detached' })
  await p.locator('.book-pages button').last().tap()
  await p.locator('.book-empty').tap()
  await p.waitForSelector('[data-step="write"]')
  await p.waitForFunction(() => document.activeElement === document.querySelector('.rich'))
  assert.ok(
    await p.evaluate(() => {
      const root = document.querySelector('.rich')
      const s = getSelection()
      const r = document.createRange()
      r.selectNodeContents(root)
      r.setStart(s.focusNode, s.focusOffset)
      return s.isCollapsed && r.toString() === '' && root.innerText.includes('第19段')
    }),
  )
  assert.deepEqual(errors, [])
  record(engine, '19 页原稿自动分成 3 册，末册补 5 个空白页')
  await ctx.close()
}
async function imported(browser, engine) {
  const { ctx, p, errors } = await open(browser)
  // Start with a manuscript so that a broken file can never replace it.
  const original = await p.locator('.rich').innerText()
  await button(p, '文稿').tap()
  const openFile = async (file) => {
    const [picker] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.docs-open-file').tap()])
    await picker.setFiles(file)
  }
  const payload = (book) => ({ name: '海边.foldpaper', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(book)) })
  const pages = Array.from({ length: 8 }, () => ({ title: '', body: '', graphic: -1, image: '' }))
  const data = { version: 1, paper: 'A4', name: '海边', numbers: true, pages }
  await openFile(payload({ ...data, version: 4 }))
  await p
    .getByText(/无法打开这份折页/)
    .first()
    .waitFor()
  assert.equal(await p.locator('.rich').innerText(), original)
  pages[0].title = '海边'
  pages[1].body = '## 风\n\n海面反光。'
  pages[2].body = '## 云\n**水汽**升起'
  pages[3].image = 'data:image/png;base64,' + (await readFile('public/favicon-64.png')).toString('base64')
  // Optionally use a real file from the standalone app for this pass.
  await openFile(process.env.FOLDPAPER_PATH || payload(data))
  await p.waitForSelector('.sheet', { state: 'detached' })
  await p.waitForFunction(() => document.querySelector('.rich img')?.naturalWidth > 0)
  assert.equal(await p.locator('.rich h1').innerText(), '海边')
  assert.equal(await p.locator('.rich h2').count(), 2)
  assert.equal(await p.locator('.rich strong,.rich b').first().innerText(), '水汽')
  assert.equal(await p.locator('.rich hr[data-break]').count(), 3)
  assert.equal(await p.locator('.rich img[data-lc]').count(), 1)
  const md = await p.locator('.rich').innerText()
  await p.locator('.pbar button').last().tap()
  await reader(p)
  assert.equal(await p.locator('.book-pages canvas').count(), 4)
  await p.locator('.book-pages button').nth(3).tap()
  await p.locator('.foot .save').tap()
  const pdf = await download(p, engine + '-project.pdf')
  assert.ok(pageCount(pdf) === 1 && pdf.length > 5000)
  await p.locator('.sheet-head button').last().tap()
  await p.waitForSelector('.sheet', { state: 'detached' })
  await p.reload()
  await reader(p)
  assert.equal(await p.locator('.book-pages canvas').count(), 4)
  await p.locator('.mode button').first().tap()
  await p.waitForSelector('.sheet-long canvas')
  await p.locator('.foot .save').tap()
  const long = await download(p, engine + '-project-long.png')
  assert.equal(long.toString('ascii', 1, 4), 'PNG')
  await p.locator('.sheet-head button').last().tap()
  await p.waitForSelector('.sheet', { state: 'detached' })
  await p.locator('.mode button').nth(1).tap()
  await p.locator('.card-face').first().waitFor()
  await p.locator('.foot .save').tap()
  await p.getByRole('radio', { name: 'PDF', exact: true }).tap()
  const cards = await download(p, engine + '-project-cards.pdf')
  assert.equal(cards.toString('ascii', 0, 5), '%PDF-')
  await p.locator('.sheet-head button').last().tap()
  await p.waitForSelector('.sheet', { state: 'detached' })
  await button(p, '写作').tap()
  await p.waitForSelector('[data-step="write"]')
  assert.equal(await p.locator('.rich').innerText(), md)
  await button(p, '文稿').tap()
  await p.locator('.doc-open').filter({ hasText: '楼下那家面馆' }).tap()
  await p.waitForSelector('.sheet', { state: 'detached' })
  assert.equal(await p.locator('.rich').innerText(), original)
  assert.deepEqual(errors, [])
  record(engine, '工程导入、保留旧稿、格式与本地图片、重开和三种输出切换通过')
  await ctx.close()
}
async function mobile(browser, engine) {
  const { ctx, p, errors } = await open(browser, 'zh-CN', false, {
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
    viewport: { width: 320, height: 568 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0',
  })
  await p.locator('.go-look').tap()
  await p.locator('.mode button').last().tap()
  await reader(p)
  await p.waitForSelector('html[data-scheme=dark]')
  await p.locator('.book-pages button').nth(2).tap()
  await p.locator('.book-leaf[data-face="2"]').tap()
  await p.waitForSelector('[data-step=write]')
  await p.waitForFunction(() => document.activeElement === document.querySelector('.rich'))
  assert.match(await p.evaluate(() => getSelection().focusNode?.textContent), /老板每天/)
  await p.locator('.go-look').tap()
  await reader(p)
  await p.locator('.book-modes button').nth(1).tap()
  await p.locator('.book-checks button').tap()
  await p.locator('.book-modes button').last().tap()
  await p.locator('.book-track button').first().tap()
  await p.waitForFunction(() => Number(document.querySelector('.book-track input').value) > 0.2)
  await p.locator('.book-track button').first().tap()
  const elapsed = await p.locator('.book-track input').inputValue()
  await p.waitForTimeout(160)
  assert.equal(await p.locator('.book-track input').inputValue(), elapsed)
  await p.locator('.book-modes button').first().tap()
  await p.locator('.tabs button').nth(3).tap()
  await p.locator('.book-options .seg').first().locator('button').nth(1).tap()
  await p.waitForFunction(() => document.querySelector('.book-paging small')?.textContent === 'A3')
  await p.locator('.tabs button').nth(3).tap()
  await p.locator('.foot .save').tap()
  await p.waitForFunction(() => document.querySelector('.hold img')?.naturalWidth > 0, null, { timeout: 45000 })
  assert.deepEqual(await p.locator('.hold img').evaluate((img) => [img.naturalWidth, img.naturalHeight]), [4961, 3508])
  assert.equal(await p.locator('.book-format').count(), 0)
  assert.equal(await p.locator('.save-go').count(), 0)
  assert.deepEqual(errors, [])
  record(engine, '320px 深色模式、动效与暂停、A3 大图和内置浏览器长按保存界面通过')
  await ctx.close()
}

async function desktop(browser, engine) {
  const { ctx, p, errors } = await open(browser, 'zh-CN', false, {
    viewport: { width: 1440, height: 900 },
    isMobile: false,
    hasTouch: false,
  })
  const rich = p.locator('.rich')
  const original = await rich.innerText()
  await p.locator('.mode button').last().click()
  await reader(p)
  await p.locator('.book-pages button').nth(2).click()
  await p.locator('.book-leaf[data-face="2"]').click()
  await p.waitForFunction(() => document.activeElement === document.querySelector('.rich'))
  assert.match(await p.evaluate(() => getSelection().focusNode?.textContent), /老板每天/)
  await p.keyboard.insertText('原稿校对')
  await p.waitForFunction(() => document.querySelector('.rich').textContent.includes('原稿校对'))
  await p.keyboard.press('Control+z')
  await p.waitForFunction((s) => document.querySelector('.rich').innerText === s, original)
  await reader(p)
  await p.locator('.book-pages button').first().focus()
  await p.keyboard.press('Enter')
  await p.keyboard.press('ArrowRight')
  await p.locator('.book-leaf[data-face="1"]').waitFor()
  await p.keyboard.press('ArrowLeft')
  await p.locator('.book-leaf[data-face="0"]').waitFor()
  await p.keyboard.press('Control+e')
  await p.waitForSelector('.book-output .book-format')
  await p.waitForSelector('.save-go:enabled', { timeout: 30000 })
  await p.keyboard.press('Escape')
  await p.waitForSelector('.tools-page.is-save', { state: 'detached' })
  await p.locator('.tools-main .book-options .seg').first().locator('button').nth(1).click()
  await p.waitForFunction(() => document.querySelector('.book-paging small')?.textContent === 'A3')
  await reader(p)
  const dims = await p.evaluate(() => {
    window.dispatchEvent(new Event('beforeprint'))
    const canvas = document.querySelector('#lc-book-print canvas')
    const size = canvas && [canvas.width, canvas.height, canvas.style.width, canvas.style.height]
    window.dispatchEvent(new Event('afterprint'))
    return size
  })
  assert.ok(dims && dims[0] > 4000 && dims[1] > 3000 && dims[0] * dims[1] <= 16e6, JSON.stringify(dims))
  assert.deepEqual(dims.slice(2), ['420mm', '297mm'])
  assert.equal(await p.locator('#lc-book-print').count(), 0)
  await p.locator('.book-modes button').nth(1).click()
  await p.locator('.book-grid button').last().click()
  await reader(p)
  assert.equal(await rich.innerText(), original)
  assert.deepEqual(errors, [])
  record(engine, '电脑点击回写、撤销、键盘翻页、快捷导出和 A3 打印清理通过')
  await ctx.close()
}

async function typing(browser, engine) {
  const { ctx, p, errors } = await open(browser, 'zh-CN', false, {
    viewport: { width: 1280, height: 800 },
    isMobile: false,
    hasTouch: false,
  })
  await p.locator('.mode button').last().click()
  await reader(p)
  const rich = p.locator('.rich')
  const original = await rich.innerText()
  // Force input and undo into one task, even on a slow test machine.
  await rich.evaluate((el) => {
    el.focus()
    getSelection().collapse(el.firstElementChild, 0)
    document.execCommand('insertText', false, '速记')
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }))
  })
  await p.waitForFunction((old) => document.querySelector('.rich').innerText === old, original)
  await reader(p)
  await p.keyboard.press('Control+Shift+z')
  await p.waitForFunction(() => document.querySelector('.rich').innerText.includes('速记'))
  await p.keyboard.press('Control+z')
  await p.waitForFunction((old) => document.querySelector('.rich').innerText === old, original)
  await reader(p)
  // A composing key belongs to the IME. Immediately after accepting the
  // candidate, the export shortcut must pick up the newly edited title.
  const accepted = await rich.evaluate((el) => {
    el.focus()
    getSelection().collapse(el.firstElementChild, 0)
    const key = (isComposing) =>
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', metaKey: true, isComposing, bubbles: true, cancelable: true }))
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    const during = key(true)
    document.execCommand('insertText', false, '初稿')
    el.dispatchEvent(new CompositionEvent('compositionend', { data: '初稿', bubbles: true }))
    return [during, key(false)]
  })
  assert.deepEqual(accepted, [true, false])
  await p.waitForSelector('.save-go:enabled', { timeout: 30000 })
  const [file] = await Promise.all([p.waitForEvent('download'), p.locator('.save-go').click()])
  assert.match(file.suggestedFilename(), /初稿楼下那家面馆.*A4\.pdf/)
  assert.equal(await file.failure(), null)
  assert.deepEqual(errors, [])
  record(engine, '立即撤销与重做、模拟中文组词、上屏即导出最新稿通过')
  await ctx.close()
}

async function sizes(browser, engine) {
  const { ctx, p, errors } = await open(browser, 'en-US', true)
  await p.locator('.pbar button').last().tap()
  await p.locator('.mode button').last().tap()
  await reader(p)
  await p.locator('.foot .save').tap()
  await p.locator('.save-go:enabled').tap({ timeout: 30000 })
  const shared = await p.evaluate(() => window.shareProbe)
  assert.equal(shared?.type, 'application/pdf')
  assert.ok(shared.bytes > 1000 && shared.active !== false)
  await p.locator('.sheet-head button').last().tap()
  await p.waitForSelector('.sheet', { state: 'detached' })
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [568, 320],
    [667, 375],
    [844, 390],
    [932, 430],
    [768, 1024],
    [890, 730],
    [1024, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(150)
    const metrics = await p.evaluate(() => {
      const q = (s) => document.querySelector(s)
      const all = (s) => [...document.querySelectorAll(s)]
      const r = q('.book-leaf').getBoundingClientRect()
      const clipped = all(
        '.book-switch button,.mode button,.book-options button,.top button,.book-stage button,.tools-foot button,.tools-pair button',
      )
        .filter((x) => x.clientWidth && x.scrollWidth - x.clientWidth > 2)
        .map((x) => x.textContent)
      return {
        scroll: document.documentElement.scrollWidth,
        actual: innerWidth,
        clipped,
        ratio: r.width / r.height,
        w: r.width,
        h: r.height,
        thumbs: all('.book-pages button').every((b) => b.getBoundingClientRect().right <= innerWidth + 1),
      }
    })
    assert.equal(metrics.scroll, metrics.actual, 'overflow at ' + width)
    assert.ok(metrics.w > 85 && metrics.h > 120 && Math.abs(metrics.ratio - 74.25 / 105) < 0.002, JSON.stringify({ width, metrics }))
    assert.ok(metrics.thumbs)
    assert.deepEqual(metrics.clipped, [], 'clipping ' + width + ': ' + metrics.clipped)
  }
  assert.deepEqual(errors, [])
  record(engine, '13 种屏幕尺寸、英文和系统分享模拟通过')
  await ctx.close()
}

for (const name of process.argv.length > 2 ? process.argv.slice(2) : ['chromium', 'webkit']) {
  const browser = await launch(name)
  try {
    const suite = process.env.BOOK_CASE || 'all'
    if (suite === 'all' || suite === 'reading') await exercise(browser, name)
    if (suite === 'all' || suite === 'volumes') await many(browser, name)
    if (suite === 'all' || suite === 'import') await imported(browser, name)
    if (suite === 'all' || suite === 'mobile') await mobile(browser, name)
    if (suite === 'all' || suite === 'sizes') await sizes(browser, name)
    if (suite === 'all' || suite === 'desktop') await desktop(browser, name)
    if (suite === 'all' || suite === 'typing') await typing(browser, name)
  } finally {
    await browser.close()
  }
}
