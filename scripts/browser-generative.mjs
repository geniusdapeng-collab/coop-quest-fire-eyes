import { chromium } from 'playwright'
import { join, resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const ROOT = resolve(new URL('../', import.meta.url).pathname)
const SHOTS = join(ROOT, 'verification-shots')
mkdirSync(SHOTS, { recursive: true })
const origin = process.env.FIRE_BASE_URL || 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const page = await context.newPage()
const errors = []
const missing = []
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', (error) => errors.push(String(error)))
page.on('requestfailed', (request) => errors.push(`${request.url()} :: ${request.failure()?.errorText}`))
page.on('response', (response) => { if (response.status() === 404) missing.push(response.url()) })
await page.addInitScript(() => {
  class FakeRecognition {
    constructor() { this.lang = ''; this.interimResults = false; this.continuous = false; this.onresult = null; this.onerror = null; this.onend = null }
    start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: '买' }]] }); this.onend?.() }, 350) }
    stop() { this.onend?.() }
  }
  window.SpeechRecognition = FakeRecognition
  window.webkitSpeechRecognition = FakeRecognition
})
const debug = () => page.evaluate(() => window.__fireRunDebug())
const shot = async (name) => {
  await page.waitForFunction(() => {
    const screen = document.querySelector('.screen')
    return !screen || getComputedStyle(screen).opacity === '1'
  }, null, { timeout: 5000 }).catch(() => undefined)
  await page.evaluate(() => {
    const value = getComputedStyle(document.querySelector('.generative-app'), '::before').backgroundImage
    const url = value.match(/url\(["']?(.+?)["']?\)/)?.[1]
    if (!url) return
    return new Promise((resolve) => {
      const image = new Image()
      image.onload = resolve
      image.onerror = resolve
      image.src = url
    })
  }).catch(() => undefined)
  await page.waitForTimeout(350)
  await page.screenshot({ path: join(SHOTS, name), fullPage: true })
}
async function continueFeedback() {
  await page.getByRole('button', { name: '继续买买买' }).click()
  await page.waitForFunction(() => window.__fireRunDebug().screen === 'shop')
}
async function buy(channel = 'click') {
  await page.locator('.generative-buy-button').click()
  await page.waitForFunction(() => window.__fireRunDebug().screen === 'feedback', null, { timeout: 30000 })
  await continueFeedback()
}

try {
  await page.goto(origin, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__GAME_READY__ === true && typeof window.__fireRunDebug === 'function')
  await shot('generative-00-splash.png')
  await page.locator('.splash-cta').click()
  await page.getByRole('button', { name: '开始无限买买买' }).click()
  await page.waitForFunction(() => window.__fireRunDebug().screen === 'shop', null, { timeout: 120000 })
  assert.equal((await debug()).state.chapter, 1)
  assert.ok(['ai', 'offline'].includes((await debug()).state.currentScene.generationMode))
  const initialSuggestions = (await debug()).state.suggestions
  const productPrefix = (await debug()).state.currentScene.productName.slice(0, 12)
  assert.ok(initialSuggestions.some((item) => item.includes(productPrefix)))
  const fullBackground = await page.locator('.generative-app').evaluate((node) => getComputedStyle(node, '::before').backgroundImage)
  assert.ok(fullBackground.includes('/products/'))
  assert.ok((await page.locator('.fire-simulation-bar').textContent()).includes('不会真实扣款'))
  await page.waitForFunction(() => window.__fireAudioState?.().state === 'playing')
  await page.waitForFunction(() => window.__fireCuePlayback?.().currentTime > 0.04, null, { timeout: 30000 })
  await page.waitForFunction(() => window.__fireSpeechLifecycle?.().text.length > 0, null, { timeout: 8000 })
  console.log('VOICE STATE', await page.evaluate(() => ({ offline: window.__fireOfflineVoiceState?.(), lifecycle: window.__fireSpeechLifecycle?.() })))
  await page.waitForFunction(() => window.__fireOfflineVoiceState?.().played === true, null, { timeout: 45000 })
  await page.locator('.generative-director-panel summary').click()
  assert.ok((await page.locator('.generative-director-grid').textContent()).includes('openness'))
  await shot('generative-01-first-shop.png')

  const firstCue = await page.evaluate(() => window.__fireCuePlayback().cue)
  await buy()
  assert.equal((await debug()).state.orders[0].channel, 'click')
  const secondCue = await page.evaluate(() => window.__fireCuePlayback().cue)
  assert.notEqual(secondCue, firstCue)
  await buy()
  await buy()
  assert.equal((await debug()).state.combo, 3)
  await shot('generative-02-combo.png')

  const productQuestion = (await debug()).state.suggestions[1]
  await page.getByRole('button', { name: productQuestion, exact: true }).click()
  await page.waitForFunction(() => window.__fireRunDebug().state.conversation.length > 0, null, { timeout: 90000 })
  const chatFeedback = (await debug()).state.feedback
  assert.equal(chatFeedback.kind, 'chat')
  assert.ok(chatFeedback.body.length > 10)
  assert.ok((await debug()).state.suggestions.length >= 2)
  assert.ok((await page.locator('.generative-conversation-dock').count()) === 1)
  await shot('generative-03-chat.png')
  const replyButtons = await page.locator('.generative-quick-replies button').allTextContents()
  const purchaseIndex = replyButtons.findIndex((text) => !/为什么|怎么|如何|吗$|？|\?/.test(text) && /买|拿下|留位|安排|喜欢|宠|拥有|快乐|试试|报名|体验|走一个|来一场|去一趟|带走|收下|冲|入手|想要|好呀|好嘛|支持|去/.test(text))
  if (purchaseIndex >= 0) await page.locator('.generative-quick-replies button').nth(purchaseIndex).click()
  else await page.locator('.generative-buy-button').click()
  await page.waitForFunction(() => window.__fireRunDebug().screen === 'feedback')
  assert.equal((await debug()).state.orders.at(-1).channel, purchaseIndex >= 0 ? 'text' : 'click')
  await continueFeedback()

  await page.getByRole('button', { name: '语音输入' }).click()
  await page.waitForFunction(() => window.__fireRunDebug().screen === 'feedback', null, { timeout: 30000 })
  assert.equal((await debug()).state.orders.at(-1).channel, 'voice')
  await shot('generative-04-voice.png')
  await continueFeedback()

  while ((await debug()).state.orders.length < 8) await buy()
  assert.equal((await debug()).state.orders.length, 8)
  await page.waitForFunction(() => window.__fireRunDebug().state.generation.generatedCount > 0, null, { timeout: 90000 })
  assert.ok((await debug()).state.chapter >= 9)
  await shot('generative-05-late-shop.png')

  await page.locator('.generative-secondary-actions .button.ghost').last().click()
  await page.waitForFunction(() => window.__fireRunDebug().screen === 'settlement')
  const summary = (await debug()).summary
  assert.ok(summary.totalCommitment > 0)
  assert.ok(summary.totalCommitment >= summary.paid)
  assert.equal(summary.orderCount, 8)
  assert.ok(summary.grossYears > 0)
  assert.ok(summary.disposableYears > summary.grossYears)
  assert.ok((await page.locator('.generative-surprise').textContent()).includes('全部工资'))
  await shot('generative-06-surprise.png')
  console.log('SURPRISE OK', JSON.stringify(summary))

  await page.getByRole('button', { name: '继续逛，账单继续累积' }).click()
  await page.waitForFunction(() => window.__fireRunDebug().screen === 'shop')
  assert.equal((await debug()).state.status, 'shopping')
  await buy()
  assert.equal((await debug()).state.orders.length, 9)

  await page.locator('.generative-secondary-actions .button.ghost').last().click()
  await page.getByRole('button', { name: '重新开一个副本' }).click()
  await page.waitForFunction(() => window.__fireRunDebug().screen === 'intro')
  assert.equal((await debug()).state, null)

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: '开始无限买买买' }).click()
  await page.waitForFunction(() => window.__fireRunDebug().screen === 'shop', null, { timeout: 120000 })
  await shot('generative-07-desktop.png')
  assert.deepEqual(errors, [])
  assert.deepEqual(missing, [])
  console.log('GENERATIVE BROWSER OK: click, text, voice, AI prefetch, charges, surprise, resume, zero errors/404s')
} finally {
  await browser.close()
}
