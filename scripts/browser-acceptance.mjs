import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, mkdirSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import assert from 'node:assert/strict'

const ROOT = resolve(new URL('../', import.meta.url).pathname)
const DIST = join(ROOT, 'dist')
const SHOTS = join(ROOT, 'verification-shots')
mkdirSync(SHOTS, { recursive: true })
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm',
}
const server = createServer(async (req, res) => {
  try {
    const raw = req.url === '/' ? '/index.html' : decodeURIComponent(req.url.split('?')[0])
    const file = resolve(DIST, '.' + raw)
    if (file !== DIST && !file.startsWith(DIST + sep)) throw new Error('forbidden')
    const data = await readFile(file)
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((resolveListen) => server.listen(0, resolveListen))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const errors = []
const missing = []
const upgradeA = new Set([2, 7, 14, 18, 25, 29])

function optionIndex(route, eventId) {
  if (eventId.startsWith('upgrade-')) {
    const day = Number(eventId.slice(-2))
    if (route === 'C') return 1
    if (route === 'H') return 0
    return upgradeA.has(day) ? 0 : 1
  }
  if (eventId.startsWith('life-') || eventId === 'rent-05') return 0
  if (route === 'C') return eventId === 'coat-20' ? 2 : 1
  if (route === 'H') return 0
  if (eventId === 'coat-20') return 1
  if (eventId === 'coat-follow-21') return route === 'B' ? 0 : 1
  if (eventId === 'storage-16' || eventId === 'cup-26') return 1
  return 0
}

async function state(page) {
  return page.evaluate(() => window.__coopDebug())
}

async function holdConfirm(page, selector, duration = 1300) {
  const button = page.locator(selector).first()
  const box = await button.boundingBox()
  assert.ok(box)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(duration)
  await page.mouse.up()
}

async function chooseOption(page, index) {
  const option = page.locator('.option-card').nth(index)
  await option.click()
  assert.equal(await option.getAttribute('aria-checked'), 'true')
  if (await page.locator('.event-screen > .hold-confirm').count()) await holdConfirm(page, '.event-screen > .hold-confirm', 1200)
  else await page.locator('.event-confirm').click()
  await page.waitForFunction(() => window.__coopDebug().screen !== 'event')
  if ((await state(page)).screen === 'battle') {
    await page.locator('[data-reason="确实有用"]').click()
    await page.waitForFunction(() => !document.querySelector('.battle-confirm')?.disabled)
    await holdConfirm(page, '.battle-confirm', 1300)
    await page.waitForFunction(() => window.__coopDebug().screen === 'feedback')
  }
}

async function shot(page, name, fullPage = false) {
  if (process.env.FAST === '1' && name !== 'accept-06-double.png') return
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700)
  await page.screenshot({ path: join(SHOTS, name), fullPage })
}

async function play(page, route, captures = false) {
  for (let guard = 0; guard < 90; guard++) {
    const current = await state(page)
    if (current.screen === 'settlement') return
    if (current.screen === 'map') {
      if (captures && current.branches[0].records.length === 1) await shot(page, 'accept-02-map.png')
      await page.locator('.map-screen .button.primary').first().click()
      continue
    }
    if (current.screen === 'event') {
      const resolvedId = await page.evaluate(() => window.__coopEvent())
      if (!resolvedId) throw new Error('Event screen without current event')
      if (captures && resolvedId === 'upgrade-02') {
        await page.locator('.event-details summary').click()
        assert.equal(await page.locator('.event-details').getAttribute('open'), '')
        await page.locator('.event-details summary').click()
        await shot(page, 'accept-03-event.png')
        await page.locator('.option-card').nth(1).click()
        const selectedState = await state(page)
        assert.equal(selectedState.branches.find((branch) => branch.id === selectedState.activeBranchId).decisions[resolvedId], undefined)
        await chooseOption(page, optionIndex(route, resolvedId))
        continue
      }
      if (resolvedId === 'coat-20' && captures) await shot(page, 'accept-05-coat.png')
      await chooseOption(page, optionIndex(route, resolvedId))
      continue
    }
    if (current.screen === 'feedback') {
      if (captures && current.feedback.eventId === 'upgrade-02') await shot(page, 'accept-04-feedback.png')
      await page.locator('.feedback-screen .button.primary').click()
      continue
    }
    throw new Error(`Unexpected screen ${current.screen}`)
  }
  throw new Error('Route did not settle within guard')
}

async function newPage(viewport) {
  const context = await browser.newContext({ viewport, ...(viewport.width === 375 ? { hasTouch: true, isMobile: true } : {}) })
  const page = await context.newPage()
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('response', (response) => { if (response.status() === 404) missing.push(response.url()) })
  await page.goto(origin, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__GAME_READY__ === true)
  await page.getByRole('button', { name: '开始守护钱袋' }).click()
  return { context, page }
}

try {
  const { context, page } = await newPage({ width: 1440, height: 900 })
  await shot(page, 'accept-01-title.png')
  await page.getByRole('button', { name: '静音' }).click()
  await page.getByRole('button', { name: '开启声音' }).click()
  await page.getByRole('button', { name: '开始试玩' }).click()
  await shot(page, 'accept-01b-onboarding.png')
  await page.getByRole('button', { name: /收下 6,000 元/ }).click()
  await play(page, 'A', true)
  let current = await state(page)
  let active = current.branches.find((branch) => branch.id === current.activeBranchId)
  assert.equal(active.records.at(-1).after, 1360)
  assert.equal(active.ending, 'double')
  assert.equal(await page.evaluate(() => window.__coopMusicMood), 'celebrate')
  assert.ok((await page.evaluate(() => window.__coopAudioState())).src.includes('bgm-victory.mp3'))
  assert.equal(await page.locator('.victory-medal').count(), 1)
  const shoppingText = await page.locator('.shopping-list').textContent()
  assert.ok(shoppingText.includes('740 元'))
  assert.ok(shoppingText.includes('最大一刀'))
  await shot(page, 'accept-06-double.png')
  console.log('ROUTE A OK', active.records.at(-1).after, active.ending)

  await page.getByRole('button', { name: '回到一个决定前' }).click()
  await shot(page, 'accept-07-rewind.png')
  await page.locator('.rewind-card').filter({ hasText: '最后 2 小时' }).click()
  await chooseOption(page, 0)
  await page.locator('.feedback-screen .button.primary').click()
  await page.getByRole('button', { name: /沿用后续选择并快进/ }).click()
  current = await state(page)
  const branchB = current.branches.find((branch) => branch.id === current.activeBranchId)
  assert.equal(branchB.records.at(-1).after, 460)
  assert.equal(branchB.ending, 'grounded')
  assert.equal(current.branches.find((branch) => branch.id === branchB.parentId).records.at(-1).after, 1360)
  await shot(page, 'accept-08-grounded.png')
  console.log('ROUTE B + REWIND OK', branchB.records.at(-1).after, branchB.ending)

  await page.getByRole('button', { name: '与上一条路线对比' }).click()
  await shot(page, 'accept-09-compare.png')
  assert.equal((await state(page)).screen, 'compare')
  await page.getByRole('button', { name: '返回当前结局' }).click()
  await page.getByRole('button', { name: '保存一张本地决定卡' }).click()
  await page.locator('#decision-reason').fill('演出继续保留，外套和看海要按当月优先级选择。')
  await page.getByRole('button', { name: '保存到本机' }).click()
  assert.equal((await state(page)).cards.length, 1)
  await shot(page, 'accept-10-decision.png')
  await page.getByRole('button', { name: '保存到本机' }).click()
  assert.equal((await state(page)).cards.length, 1)

  await page.getByRole('button', { name: '暂停游戏' }).click()
  assert.equal((await state(page)).screen, 'paused')
  await page.getByRole('button', { name: '继续这一局' }).click()
  assert.equal((await state(page)).screen, 'decision')
  await page.getByRole('button', { name: '暂停游戏' }).click()
  await page.getByRole('button', { name: '保存并回到首页' }).click()
  assert.equal((await state(page)).screen, 'title')
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__GAME_READY__ === true)
  await page.getByRole('button', { name: '开始守护钱袋' }).click()
  await page.getByRole('button', { name: /继续第/ }).click()
  assert.equal((await state(page)).screen, 'decision')
  console.log('SAVE / RESUME / PAUSE OK')

  await page.getByRole('button', { name: '删除这张卡' }).click()
  await page.getByRole('button', { name: '取消' }).click()
  assert.equal((await state(page)).cards.length, 1)
  await page.getByRole('button', { name: '删除这张卡' }).click()
  await page.getByRole('button', { name: '确认删除' }).click()
  assert.equal((await state(page)).cards.length, 0)
  assert.equal((await state(page)).branches.find((branch) => branch.id === branchB.id).records.at(-1).after, 460)
  console.log('CARD DELETE + LEDGER ISOLATION OK')

  await page.getByRole('button', { name: '暂停游戏' }).click()
  await page.getByRole('button', { name: '保存并回到首页' }).click()
  await page.getByRole('button', { name: '清空并新开' }).click()
  await page.getByRole('button', { name: '取消，保留本机进度' }).click()
  assert.equal((await state(page)).branches.length, 2)
  await page.getByRole('button', { name: '清空并新开' }).click()
  await page.getByRole('button', { name: '确认清空并新开' }).click()
  assert.equal((await state(page)).screen, 'onboarding')
  assert.equal((await state(page)).branches.length, 0)
  console.log('NEW GAME CONFIRM + RESET OK')

  const stats = await page.evaluate(() => window.__coopStats?.())
  console.log('SCENE STATS', stats)
  await context.close()

  const mobile = await newPage({ width: 375, height: 812 })
  await shot(mobile.page, 'mobile-01-title.png', true)
  await mobile.page.getByRole('button', { name: '开始试玩' }).click()
  await mobile.page.getByRole('button', { name: /收下 6,000 元/ }).click()
  await shot(mobile.page, 'mobile-02-event.png', true)
  await shot(mobile.page, 'mobile-03-event.png', true)
  await play(mobile.page, 'A')
  const mobileState = await state(mobile.page)
  assert.equal(mobileState.branches[0].records.at(-1).after, 1360)
  await shot(mobile.page, 'mobile-04-settlement.png', true)
  const overflow = await mobile.page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  assert.equal(overflow, false)
  console.log('MOBILE ROUTE + OVERFLOW OK')
  await mobile.context.close()

  const pseudo = await newPage({ width: 1280, height: 800 })
  await pseudo.page.getByRole('button', { name: '开始试玩' }).click()
  await pseudo.page.getByRole('button', { name: /收下 6,000 元/ }).click()
  await play(pseudo.page, 'C')
  const pseudoState = await state(pseudo.page)
  assert.equal(pseudoState.branches[0].records.at(-1).after, 2100)
  assert.equal(pseudoState.branches[0].ending, 'missed')
  const missedShopping = await pseudo.page.locator('.shopping-list').textContent()
  assert.ok(missedShopping.includes('0 次心动'))
  assert.ok(missedShopping.includes('心愿活活放空'))
  await shot(pseudo.page, 'accept-11-missed.png')
  console.log('ROUTE C OK', 2100, 'missed')
  await pseudo.context.close()

  const deficit = await newPage({ width: 1280, height: 800 })
  await deficit.page.getByRole('button', { name: '开始试玩' }).click()
  await deficit.page.getByRole('button', { name: /收下 6,000 元/ }).click()
  await chooseOption(deficit.page, 1)
  await deficit.page.locator('.feedback-screen .button.primary').click()
  await deficit.page.evaluate(() => {
    const snapshot = window.__coopDebug()
    const branch = snapshot.branches.find((item) => item.id === snapshot.activeBranchId)
    branch.records[branch.records.length - 1].after = 100
  })
  await chooseOption(deficit.page, 0)
  const deficitState = await state(deficit.page)
  assert.equal(deficitState.branches[0].ending, 'deficit')
  assert.equal(deficitState.branches[0].deficitAmount, 250)
  assert.equal(deficitState.branches[0].records.at(-1).after, 100)
  await shot(deficit.page, 'accept-12-deficit.png')
  await deficit.context.close()
  console.log('DEFICIT FIXTURE OK', 250, 'balance remains', 100)

  const corrupt = await newPage({ width: 1024, height: 768 })
  await corrupt.page.evaluate(() => localStorage.setItem('game.chicken-month-v1', '{broken'))
  await corrupt.page.reload({ waitUntil: 'networkidle' })
  await corrupt.page.waitForFunction(() => window.__GAME_READY__ === true)
  await corrupt.page.getByRole('button', { name: '开始守护钱袋' }).click()
  assert.equal((await state(corrupt.page)).branches.length, 0)
  assert.equal((await state(corrupt.page)).screen, 'title')
  await corrupt.context.close()
  console.log('CORRUPT SAVE RECOVERY OK')

  assert.deepEqual(errors, [])
  assert.deepEqual(missing, [])
  console.log('BROWSER ACCEPTANCE OK: zero console errors, zero 404s')
} finally {
  await browser.close()
  server.close()
}
