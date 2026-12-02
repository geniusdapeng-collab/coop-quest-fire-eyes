import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const origin = process.env.FIRE_BASE_URL || 'http://localhost:3000'
const shots = process.env.FIRE_STOREFRONT_SHOTS
if (shots) await mkdir(shots, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})

async function visit(viewport, options, { disableWebGL = false } = {}) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', ...options })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.url().startsWith(origin) && response.status() >= 400) errors.push(`${response.status()} ${response.url()}`)
  })
  if (disableWebGL) await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith('webgl') ? null : getContext.call(this, type, ...args)
    }
  })
  await page.goto(origin)
  await page.locator('.splash-cta').click()
  await page.getByRole('button', { name: '静音', exact: true }).click()
  await page.getByRole('button', { name: '开始无限买买买', exact: true }).click()
  await page.waitForFunction(() => window.__fireRunDebug?.().screen === 'shop')
  return { context, page, errors }
}

async function assertCheckoutDock(page) {
  const checkout = page.locator('.generative-buy-button')
  await checkout.waitFor()
  assert.equal(await checkout.count(), 1)
  const isAnchored = await checkout.evaluate((button) => {
    const bounds = button.getBoundingClientRect()
    const dock = button.closest('.generative-buy-zone').getBoundingClientRect()
    return bounds.height >= 44 && bounds.top >= 0 && bounds.bottom <= innerHeight &&
      Math.abs(dock.bottom - innerHeight) <= 2 && button.contains(document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2))
  })
  assert.ok(isAnchored, 'the single checkout stays at the viewport bottom and is clickable')
}

async function checkReviewCloud(page) {
  const region = page.getByRole('region', { name: '买家怎么说' })
  await region.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
  assert.match(await region.textContent(), /游戏内模拟/)
  assert.ok(await region.locator('li').count() >= 5)
  const sizes = await region.locator('ul').first().locator('li').evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).fontSize))
  assert.ok(new Set(sizes).size > 1, 'review chips have multiple font sizes')
  await assertCheckoutDock(page)
  return region
}

async function takeShot(page, name) {
  if (shots) await page.screenshot({ path: join(shots, name) })
}

async function stageBackdrop(page) {
  return page.locator('.scene-pane').evaluate(async (pane) => {
    const background = getComputedStyle(pane).backgroundImage
    const imageUrl = background.match(/^url\("(.*)"\)$/)?.[1]
    if (imageUrl) {
      const image = new Image()
      image.src = imageUrl
      await image.decode()
    }
    return { imageUrl, neutral: pane.classList.contains('neutral-product-scene'), label: pane.getAttribute('aria-label') }
  })
}

async function waitForReviewPage(page, last) {
  await page.waitForFunction((lastPage) => {
    const slider = document.querySelector('.product-reviews-slider')
    const target = lastPage ? slider.scrollWidth - slider.clientWidth : 0
    return Math.abs(slider.scrollLeft - target) <= 1
  }, last)
}

try {
  const mobile = await visit({ width: 390, height: 844 }, { isMobile: true, hasTouch: true })
  await assertCheckoutDock(mobile.page)
  if (shots) await mobile.page.getByRole('button', { name: '关闭提示' }).waitFor({ state: 'hidden', timeout: 12_000 })
  await takeShot(mobile.page, 'mobile-hero-and-cta.png')
  const mobileCloud = await checkReviewCloud(mobile.page)
  await takeShot(mobile.page, 'mobile-review-cloud.png')
  const slider = mobileCloud.locator('.product-reviews-slider')
  const swipeBox = await slider.boundingBox()
  const touch = await mobile.context.newCDPSession(mobile.page)
  const x = swipeBox.x + swipeBox.width * .82
  const y = swipeBox.y + swipeBox.height / 2
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let step = 1; step <= 12; step++) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - swipeBox.width * .66 * step / 12, y }] })
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await waitForReviewPage(mobile.page, true)
  await mobileCloud.getByRole('button', { name: '上一组评价' }).click()
  await waitForReviewPage(mobile.page, false)
  const mobileProfile = mobile.page.locator('.generative-product-profile')
  await mobileProfile.locator('summary').click()
  const info = await mobile.page.evaluate(() => window.__fireRunDebug().state.currentScene.productProfile)
  assert.ok(info.included.length && info.specifications.length && info.afterSales)
  assert.ok((await mobileProfile.textContent()).includes(info.included[0]))
  await mobile.page.getByRole('textbox', { name: '和商家说话' }).fill('老丈人，这款商品的售后怎么处理？')
  await mobile.page.getByRole('button', { name: '发送文字' }).click()
  await mobile.page.getByRole('dialog').waitFor()
  await mobile.page.waitForFunction(() => Boolean(window.__fireRunDebug().state.conversation.at(-1)?.replies?.length))
  const chat = await mobile.page.evaluate(() => window.__fireRunDebug().state.conversation.at(-1))
  assert.equal(chat.replies.length, 2)
  assert.equal(chat.replies[0].roleId, 'father')
  assert.notEqual(chat.replies[0].roleId, chat.replies[1].roleId)
  assert.notEqual(chat.replies[0].text, chat.replies[1].text)
  if (chat.replies.every((reply) => reply.notice)) {
    assert.match(chat.replies[0].text, /先算最坏的一笔/)
    assert.match(chat.replies[1].text, /带着订单信息联系模拟店铺/)
  }
  if (shots) {
    await mobile.page.waitForFunction(() => {
      const bodies = [...document.querySelectorAll('.role-reply-content > p > span[aria-hidden="true"]')]
      const replies = window.__fireRunDebug().state.conversation.at(-1).replies
      return bodies.length === replies.length && bodies.every((body, index) => body.textContent === replies[index].text)
    })
    await takeShot(mobile.page, 'mobile-role-dialogue.png')
  }
  await mobile.page.getByRole('button', { name: '关闭角色对话' }).click()
  await assertCheckoutDock(mobile.page)
  const boughtScene = await mobile.page.evaluate(() => window.__fireRunDebug().state.currentScene.id)
  const boughtBackdrop = await stageBackdrop(mobile.page)
  assert.ok(boughtBackdrop.imageUrl || boughtBackdrop.neutral)
  await mobile.page.locator('.generative-buy-button').click()
  await mobile.page.waitForFunction(() => window.__fireRunDebug().screen === 'feedback')
  assert.deepEqual(await mobile.page.evaluate(() => window.__fireRunDebug().state.orders.map((order) => order.channel)), ['click'])
  assert.notEqual(await mobile.page.evaluate(() => window.__fireRunDebug().state.currentScene.id), boughtScene)
  assert.deepEqual(await stageBackdrop(mobile.page), boughtBackdrop)
  await mobile.page.waitForFunction(() => window.scrollY === 0)
  await takeShot(mobile.page, 'mobile-purchase-visual.png')
  await mobile.page.getByRole('button', { name: '暂停游戏' }).click()
  await mobile.page.getByRole('button', { name: '继续这一局' }).click()
  await mobile.page.waitForFunction(() => window.__fireRunDebug().screen === 'feedback')
  assert.deepEqual(await stageBackdrop(mobile.page), boughtBackdrop)
  await mobile.page.getByRole('button', { name: '继续买买买' }).click()
  await assertCheckoutDock(mobile.page)
  const nextBackdrop = await stageBackdrop(mobile.page)
  assert.ok(nextBackdrop.imageUrl || nextBackdrop.neutral)
  assert.deepEqual(mobile.errors, [])
  await mobile.context.close()

  const desktop = await visit({ width: 1440, height: 900 })
  await assertCheckoutDock(desktop.page)
  if (shots) await desktop.page.getByRole('button', { name: '关闭提示' }).waitFor({ state: 'hidden', timeout: 12_000 })
  const chick = desktop.page.getByRole('button', { name: /护钱袋小鸡/ })
  await chick.locator('.chick-body').evaluate((image) => image.decode())
  await chick.click()
  assert.equal(await chick.locator('.chick-coins i').count(), 5)
  const start = await chick.boundingBox()
  await desktop.page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await desktop.page.mouse.down()
  await desktop.page.mouse.move(start.x + start.width / 2 - 150, start.y + start.height / 2 - 100, { steps: 10 })
  await desktop.page.mouse.up()
  assert.ok((await chick.boundingBox()).x < start.x - 100, 'drag moves the original interactive sprite')
  await takeShot(desktop.page, 'desktop-chick-and-cta.png')
  const desktopCloud = await checkReviewCloud(desktop.page)
  await desktopCloud.getByRole('button', { name: '下一组评价' }).click()
  await waitForReviewPage(desktop.page, true)
  await takeShot(desktop.page, 'desktop-review-cloud.png')
  await desktop.page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await chick.locator('.chick-breath').evaluate((element) => getComputedStyle(element).animationName), 'none')
  assert.equal(await desktopCloud.locator('.product-reviews-slider').evaluate((element) => getComputedStyle(element).scrollBehavior), 'auto')
  assert.deepEqual(desktop.errors, [])
  await desktop.context.close()

  const compact = await visit({ width: 320, height: 660 }, { isMobile: true, hasTouch: true, reducedMotion: 'reduce' }, { disableWebGL: true })
  await compact.page.locator('.scene-fallback').waitFor()
  const compactChick = compact.page.getByRole('button', { name: /护钱袋小鸡/ })
  await compactChick.locator('.chick-body').evaluate((image) => image.decode())
  await compactChick.press('Enter')
  assert.equal(await compactChick.locator('.chick-coins').count(), 0)
  assert.ok(await compact.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await checkReviewCloud(compact.page)
  assert.deepEqual(compact.errors, [])
  await compact.context.close()
  console.log('STOREFRONT BROWSER OK: bottom checkout, responsive review cloud and swipe, product facts, named dual-role dialogue, purchase, chick tap/drag, reduced motion and no-WebGL fallback')
} finally {
  await browser.close()
}
