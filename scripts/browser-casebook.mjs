import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const base = process.env.FIRE_BASE_URL ?? 'http://127.0.0.1:4208'
const output = process.env.FIRE_BROWSER_OUTPUT
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader'] })
const results = []
if (output) await mkdir(output, { recursive: true })

function watch(page, errors) {
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' && message.text().includes('Encountered two children with the same key')) errors.push(message.text())
  })
  page.on('response', response => {
    const url = new URL(response.url())
    if (url.origin === new URL(base).origin && response.status() >= 400) errors.push(`${response.status()} ${url.pathname}`)
  })
}

async function shot(page, file) {
  if (output) await page.screenshot({ path: join(output, `${file}.png`), animations: 'disabled' })
}

async function goto(page) {
  await page.goto(base)
  await page.getByRole('heading', { name: '火眼金睛', exact: true }).waitFor()
}

function decision(page, label) {
  return page.locator('.case-decision-dock').getByRole('button', { name: label })
}

async function loadShop(page) {
  await page.locator('.case-price-card h1').waitFor()
  const stage = page.locator('.scene-pane')
  assert.equal(await stage.locator('img,canvas,.chick-companion').count(), 0)
  assert.match(await stage.evaluate(el => getComputedStyle(el).backgroundImage), /\/products\//)
  assert.equal(await page.getByRole('region', { name: '买家怎么说' }).count(), 1)
}

async function openEvidence(page) {
  await decision(page, /翻价签/).click()
  await page.getByRole('heading', { name: '价签明细' }).waitFor()
}

async function next(page, button = /下一张价签/) {
  await page.getByRole('button', { name: button }).click()
  await loadShop(page)
}

async function profile(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('fire-eyes.casebook.v1')))
}

async function runStarter(mobile) {
  const name = mobile ? 'mobile' : 'desktop'
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce', serviceWorkers: 'block',
  })
  await context.addInitScript(() => {
    localStorage.setItem('game.muted', '1')
    Object.defineProperty(navigator, 'share', { value: undefined })
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(text) { window.__copiedCaseCard = text },
    } })
  })
  const page = await context.newPage()
  const errors = []
  watch(page, errors)
  try {
    await goto(page)
    const rootTitle = page.getByRole('heading', { name: '火眼金睛', exact: true })
    assert.match(await rootTitle.evaluate(el => getComputedStyle(el).fontFamily), /ZCOOL KuaiLe/)
    assert.ok(await page.evaluate(async () => (await document.fonts.load('32px "ZCOOL KuaiLe"', '火眼金睛')).some(font => font.status === 'loaded')))
    await shot(page, `${name}-lobby`)
    const started = Date.now()
    await page.getByRole('button', { name: '翻开第一张价签' }).click()
    await loadShop(page)
    const timeToShopMs = Date.now() - started
    const firstProduct = await page.locator('.case-price-card h1').textContent()
    assert.ok(firstProduct?.includes('热可可'))
    await shot(page, `${name}-shop`)
    const originalBackdrop = await page.locator('.scene-pane').evaluate(el => getComputedStyle(el).backgroundImage)
    const reviews = page.getByRole('region', { name: '买家怎么说' })
    await reviews.getByRole('button', { name: '下一组评价' }).click()
    await page.waitForFunction(() => document.querySelector('.product-reviews-slider').scrollLeft > 0)
    await openEvidence(page)
    assert.equal(await reviews.count(), 1)
    assert.match(await page.locator('.generative-product-profile').textContent(), /雪顶热可可一杯/)
    await decision(page, /确认下单.*19/).click()
    await page.locator('.case-feedback-screen').waitFor()
    assert.equal(Object.keys((await profile(page)).discoveries).length, 1)
    assert.equal(await page.locator('.scene-pane').locator('img,canvas,.chick-companion').count(), 0)
    assert.equal(await page.locator('.scene-pane').evaluate(el => getComputedStyle(el).backgroundImage), originalBackdrop)
    assert.match(await page.locator('.case-feedback-screen h1').evaluate(el => getComputedStyle(el).fontFamily), /ZCOOL KuaiLe/)
    await shot(page, `${name}-feedback`)

    await page.reload()
    await page.getByRole('button', { name: '继续第 1 案' }).click()
    await page.locator('.case-feedback-screen').waitFor()
    assert.equal(Object.keys((await profile(page)).discoveries).length, 1)
    await next(page)
    await openEvidence(page)
    const addon = page.getByRole('checkbox')
    await addon.check()
    assert.equal(await reviews.count(), 1)
    assert.match(await decision(page, /确认下单/).textContent(), /含 一对一语音点评.*58/)
    assert.match(await page.locator('.case-add-on-options').textContent(), /19.*58/)
    await decision(page, /放回/).click()
    await page.locator('.case-feedback-screen.put-back').waitFor()
    assert.equal((await profile(page)).equipped, 'amber')
    await page.getByRole('button', { name: /2\/3 次核对/ }).click()
    await page.getByRole('dialog', { name: '小鸡的图鉴' }).waitFor()
    assert.equal(await page.locator('dialog .casebook-chick-token[data-accessory=amber]').count(), 1)
    await shot(page, `${name}-journal`)
    await page.getByRole('dialog').getByRole('button', { name: '关闭', exact: true }).click()
    await next(page)
    assert.match(await page.locator('.case-price-figures').textContent(), /97/)
    await openEvidence(page)
    await decision(page, /确认下单.*19/).click()
    await page.getByRole('button', { name: '查看小结' }).click()
    await page.locator('.case-settlement-screen').waitFor()
    assert.match(await page.locator('.case-settlement-screen').textContent(), /78/)
    await shot(page, `${name}-settlement`)
    assert.equal(await page.getByRole('button', { name: '预览小鸡装扮' }).count(), 0)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.deepEqual(errors, [])
    results.push({ name, firstProduct, timeToShopMs, discoveries: Object.keys((await profile(page)).discoveries).length })
    if (!mobile) await runReturnVisit(page, context, errors)
  } finally { await context.close() }
}

async function runReturnVisit(page, context, errors) {
  await page.getByRole('button', { name: /留到明天再看.*纸窗电影会员/ }).click()
  assert.equal((await profile(page)).pinnedCase.caseId, 'cinema-renewal-v1')

  const later = await context.newPage()
  watch(later, errors)
  await later.clock.setFixedTime(Date.now() + 86_400_000)
  await goto(later)
  await later.getByRole('button', { name: /继续上次留的那笔.*纸窗电影会员/ }).click()
  await loadShop(later)
  assert.match(await later.locator('.case-price-figures').textContent(), /97/)
  await openEvidence(later)
  await decision(later, /放回/).click()
  await later.locator('.case-feedback-screen.put-back').waitFor()
  await later.getByRole('button', { name: '查看小结' }).click()
  await later.getByText(/本局无支出/).waitFor()
  assert.equal(await later.getByText(/换算成模拟工资/).count(), 0)
  const saved = await profile(later)
  assert.equal(Object.keys(saved.discoveries).length, 3)
  const cases = saved.discoveries['cinema-renewal-v1']
  assert.deepEqual([cases.first.total, cases.latest.total], [97, 0])
  assert.equal(cases.snapshot.productName, '纸窗电影会员')
  await later.getByRole('button', { name: '对照两次决定' }).click()
  const comparison = later.getByRole('dialog', { name: '这一笔的两种选法' })
  await comparison.getByText('两次合计差额 ¥97').waitFor()
  await comparison.getByRole('button', { name: '分享条款卡' }).click()
  await comparison.getByText('调查卡已准备好。').waitFor()
  const shared = await later.evaluate(() => window.__copiedCaseCard)
  assert.match(shared, /纸窗电影会员.*我查到了：/s)
  assert.doesNotMatch(shared, /模拟月薪|runId|http/iu)
  await shot(later, 'desktop-replay-comparison')
  await comparison.getByRole('button', { name: '关闭', exact: true }).click()

  await later.getByRole('button', { name: '预览小鸡装扮' }).click()
  await later.getByRole('dialog', { name: /模拟短片/ }).getByRole('button', { name: '关闭预览' }).click()
  assert.equal(await later.getByRole('button', { name: '预览小鸡装扮' }).count(), 0)
  await later.reload()
  await later.getByRole('button', { name: '继续上次的结算' }).click()
  await later.getByText(/本局无支出/).waitFor()
  assert.equal(await later.getByRole('button', { name: '预览小鸡装扮' }).count(), 0)

  await later.clock.setFixedTime(Date.now() + 2 * 86_400_000)
  await later.getByRole('button', { name: '回到首页' }).click()
  await later.getByRole('button', { name: '查一个新条款' }).click()
  await loadShop(later)
  await openEvidence(later)
  await decision(later, /放回/).click()
  await later.getByRole('button', { name: '查看小结' }).click()
  await later.getByRole('button', { name: '回到首页' }).click()
  const newTopics = new Set(Object.values((await profile(later)).discoveries).map(item => item.topic))
  assert.equal(newTopics.size, 4)
  const events = await later.evaluate(() => JSON.parse(localStorage.getItem('fire-eyes.events.v1')))
  assert.equal(events.filter(item => item.name === 'ad_opt_in').length, 1)
  assert.equal(events.filter(item => item.name === 'ad_cancelled').length, 1)

  await later.clock.setFixedTime(Date.now() + 6 * 86_400_000)
  await later.reload()
  await later.getByText(/近 7 天核对了/).waitFor()
  await later.getByRole('button', { name: '打开本周组合案' }).click()
  await loadShop(later)
  await later.getByText('第 1 / 3 关').waitFor()
  assert.deepEqual(errors, [])
  results.push({ name: 'return-visit', firstAndLatest: [97, 0], share: 'local-only', previewDailyCap: true, uniqueTopics: 4, weekly: true })
  await later.close()
}

async function runCompactAndExpired() {
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, serviceWorkers: 'block' })
  await context.addInitScript(() => {
    localStorage.setItem('game.muted', '1')
    if (!localStorage.getItem('fire-eyes.casebook.v1')) {
      localStorage.setItem('fire-eyes.casebook.v1', JSON.stringify({
        version: 1, openedAt: Date.now(), discoveries: {}, accessories: [],
        checkpoint: { runId: '00000000-0000-4000-a000-000000000000', screen: 'shop', chapter: 9 },
      }))
    }
  })
  const page = await context.newPage()
  try {
    await goto(page)
    await page.getByRole('button', { name: '继续第 9 案' }).click()
    await page.getByText(/暂时找不到这局/).waitFor()
    await page.getByRole('button', { name: '翻开第一张价签' }).click()
    await loadShop(page)
    const boxes = await Promise.all([
      decision(page, /翻价签/).boundingBox(),
      decision(page, /放回/).boundingBox(),
      decision(page, /确认下单/).boundingBox(),
    ])
    assert.ok(boxes.every(box => box && box.width >= 38 && box.height >= 44 && box.x + box.width <= 320 && box.y + box.height <= 640))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await shot(page, 'compact-shop')
    results.push({ name: 'compact-expired', viewport: '320×640', replaceExpiredRun: true, visibleDecisions: 3 })
  } finally { await context.close() }
}

try {
  await runStarter(true)
  await runStarter(false)
  await runCompactAndExpired()
  if (output) await writeFile(join(output, 'browser-receipt.json'), JSON.stringify(results, null, 2) + '\n')
  console.log(JSON.stringify(results))
} finally { await browser.close() }
