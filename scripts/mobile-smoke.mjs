// Run against the portable build. CHROMIUM_BIN and WEBKIT_BIN can override
// Playwright's executables. Each phone gets its own offline, empty profile.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright-core'

const portable = pathToFileURL(resolve('Longcard.html')).href
const sizes = [{ width: 320, height: 568 }, { width: 390, height: 844 }]
const languages = [
  { locale: 'zh-CN', colorScheme: 'light', essay: '长文' },
  { locale: 'en-US', colorScheme: 'dark', essay: 'Essay' },
]

async function checkCard(page, ratio, number = 1, widerThan = 1) {
  const [w, h] = ratio.split(':').map(Number)
  // Wait for the actual snap point and the resized canvas. The page counter
  // changes halfway through the gesture, before the card stops moving.
  await page.waitForFunction(({ w, h, number, widerThan }) => {
    const view = document.querySelector('.scroller[data-deck]')
    const card = document.querySelectorAll('.card-face canvas')[number - 1]
    const total = document.querySelectorAll('.card-face').length
    const counter = document.querySelector('.card-pager span')
    if (!view || !card?.width || document.querySelector('.busy.on')) return false
    if (Math.abs(view.scrollLeft - (number - 1) * view.clientWidth) > 1) return false
    if (total > 1 && counter?.textContent !== number + ' / ' + total) return false
    const r = card.getBoundingClientRect()
    return r.width > widerThan && r.height <= view.clientHeight && Math.abs(r.height - r.width * h / w) <= 1
  }, { w, h, number, widerThan })

  const boxes = await page.evaluate((number) => {
    const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect().toJSON()
    const buttons = document.querySelectorAll('.top button, .card-pager button, .kit-actions button, .shapes button')
    const clipped = Array.from(buttons).filter((button) => {
      const r = button.getBoundingClientRect()
      return r.left < -1 || r.right > innerWidth + 1 || button.scrollWidth > button.clientWidth + 1
    })
    return {
      card: rect('.card-face[data-page="' + (number - 1) + '"] canvas'),
      header: rect('.top'),
      view: rect('.scroller'),
      pager: rect('.card-pager'),
      tools: rect('.foot'),
      actions: rect('.kit-actions'),
      clipped: clipped.map((el) => el.ariaLabel || el.textContent),
      width: innerWidth,
      height: innerHeight,
    }
  }, number)
  const { card, header, view, pager, tools, actions, clipped, width, height } = boxes
  const context = JSON.stringify({ ratio, number, ...boxes })
  assert.deepEqual(clipped, [])
  assert.ok(header.bottom <= view.top + 1 && view.bottom <= pager.top + 1, context)
  assert.ok(card.top >= view.top - 1 && card.bottom <= view.bottom + 1, context)
  assert.ok(card.left >= 0 && card.right <= width && pager.bottom <= height + 1, context)
  if (tools) {
    assert.ok(pager.bottom <= tools.top + 1 && actions.bottom <= height + 1, context)
    assert.ok(actions.left >= 0 && actions.right <= width + 1, context)
  }
  return card.width
}

async function swipeBack(page) {
  const view = await page.locator('.scroller').boundingBox()
  const client = await page.context().newCDPSession(page)
  const touch = (type, fraction) => client.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: fraction ? [{ x: view.x + view.width * fraction, y: view.y + view.height / 2 }] : [],
  })
  try {
    await touch('touchStart', 0.12)
    for (const x of [0.2, 0.34, 0.48, 0.62, 0.76, 0.88]) await touch('touchMove', x)
    await touch('touchEnd')
  } finally {
    await client.detach()
  }
}

async function exercise(page, engine, { essay, colorScheme }) {
  await page.goto(portable)
  await page.locator('.go-look').tap()
  assert.equal(await page.locator('html').getAttribute('data-scheme'), colorScheme)
  const long = await page.locator('.sheet-long').boundingBox()
  await page.locator('.top-end button').tap()
  await page.waitForFunction((width) => {
    const canvas = document.querySelector('.app[data-reader] .sheet-long canvas')
    return canvas?.width && canvas.clientWidth > width
  }, long.width)
  assert.equal(await page.locator('.foot').count(), 0)
  await page.locator('.reader-head button').tap()
  await page.locator('.mode button').nth(1).tap()
  await page.locator('.foot .save:enabled').waitFor()
  await page.locator('.all-styles').tap()
  const styles = page.locator('.catalog .style-card')
  await styles.first().waitFor()
  assert.equal(new Set(await styles.allTextContents()).size, 25)
  assert.equal(await styles.count(), 25)
  await page.locator('.catalog').getByRole('radio', { name: essay, exact: true }).tap()
  await page.locator('.sheet').waitFor({ state: 'detached' })
  assert.equal(await page.locator('.kit .style-card[aria-checked=true] span').innerText(), essay)

  await page.locator('.tabs button').nth(3).tap()
  assert.equal(await page.locator('.shapes button').count(), 4)
  for (const ratio of ['3:4', '4:5', '1:1', '9:16']) {
    await page.locator('.shapes').getByRole('radio', { name: ratio, exact: true }).tap()
    await checkCard(page, ratio)
  }
  await page.locator('.tabs button').first().tap()
  await page.locator('.kit[data-open=style]').waitFor()
  await checkCard(page, '9:16')
  const total = await page.locator('.card-face').count()
  assert.ok(total >= 2, 'The sample must span multiple cards')
  const arrows = page.locator('.card-pager > div button')
  await arrows.last().tap()
  await checkCard(page, '9:16', 2)
  if (engine === 'chromium') await swipeBack(page)
  else await arrows.first().tap()
  await checkCard(page, '9:16')

  await page.locator('.card-pager [aria-haspopup=dialog]').tap()
  const pages = page.locator('.page-grid button')
  await pages.first().waitFor()
  assert.equal(await pages.count(), total)
  assert.equal(await pages.first().getAttribute('aria-current'), 'page')
  await pages.last().tap()
  await page.locator('.sheet').waitFor({ state: 'detached' })
  await checkCard(page, '9:16', total)
  await page.locator('.top-end button').tap()
  await page.waitForFunction(() => {
    const box = document.querySelector('.scroller[data-breaking]')?.getBoundingClientRect()
    const last = [...document.querySelectorAll('.card-face')].at(-1)?.getBoundingClientRect()
    return box && last && last.top < box.top + box.height / 2
  })
  await page.locator('.break-bar button').tap()
  const previewWidth = await checkCard(page, '9:16', total)
  await page.locator('.card-pager > button').last().tap()
  await page.locator('.reader-head').waitFor()
  assert.equal(await page.locator('.foot').count(), 0)
  await checkCard(page, '9:16', total, previewWidth)
  await page.locator('.reader-head button').tap()
  await page.locator('.foot').waitFor()
  await checkCard(page, '9:16', total)

  await page.locator('.foot .save:enabled').tap()
  const range = page.locator('.save-range button')
  assert.equal(await range.first().getAttribute('aria-checked'), 'true')
  assert.ok((await range.last().innerText()).includes(String(total)))
  await range.last().tap()
  await page.locator('.save-look canvas:only-child').waitFor()
  assert.equal(await range.last().getAttribute('aria-checked'), 'true')
  const date = page.locator('.save-sign .toggle .switch')
  const was = await date.isChecked()
  await date.tap()
  assert.equal(await date.isChecked(), !was)
  await date.tap()
  await page.locator('.sheet-head button').last().tap()
  await page.locator('.sheet').waitFor({ state: 'detached' })
  await checkCard(page, '9:16', total)

  await page.locator('.card-face').last().tap()
  await page.locator('.reader-head').waitFor()
  await checkCard(page, '9:16', total, previewWidth)
  await page.locator('.card-face').last().tap()
  await page.locator('.app[data-step=write] .rich:focus').waitFor()
  assert.ok(await page.locator('.rich').evaluate((editor) => {
    const caret = getSelection()
    return caret?.isCollapsed && editor.contains(caret.anchorNode) && !editor.firstElementChild.contains(caret.anchorNode)
  }), 'Expected a caret on the selected page, below the title')
  return total
}

async function test(browser, engine, viewport, language) {
  const { locale, colorScheme } = language
  const label = [engine, viewport.width + '×' + viewport.height, locale, colorScheme].join(' ')
  const ctx = await browser.newContext({
    viewport, locale, colorScheme, isMobile: true, hasTouch: true,
    deviceScaleFactor: 2, offline: true, reducedMotion: 'reduce',
  })
  const errors = []
  try {
    await ctx.route(/^https?:/, (route) => {
      errors.push(route.request().url())
      return route.abort()
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(12000)
    page.on('pageerror', (e) => errors.push(e.message))
    const total = await exercise(page, engine, language)
    assert.deepEqual(errors, [])
    console.log(label, 'OK · 25 styles · 4 ratios ·', total, 'cards')
  } catch (error) {
    console.error(label, errors)
    throw error
  } finally {
    await ctx.close()
  }
}

for (const name of process.argv.length > 2 ? process.argv.slice(2) : ['chromium', 'webkit']) {
  const engine = { chromium, webkit }[name]
  const browser = await engine.launch({ headless: true, executablePath: process.env[name.toUpperCase() + '_BIN'] || undefined })
  try {
    for (const viewport of sizes) for (const language of languages) await test(browser, name, viewport, language)
  } finally {
    await browser.close()
  }
}
