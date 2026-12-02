import { chromium } from 'playwright'
import { join, resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const ROOT = resolve(new URL('../', import.meta.url).pathname)
const SHOTS = join(ROOT, 'verification-shots')
mkdirSync(SHOTS, { recursive: true })
const origin = process.env.FIRE_BASE_URL || 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: !process.env.DISPLAY, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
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
async function assertSceneMedia() {
  const { background, neutral } = await page.locator('.scene-pane').evaluate(pane => ({
    background: getComputedStyle(pane).backgroundImage,
    neutral: pane.classList.contains('neutral-product-scene'),
  }))
  const cue = await page.evaluate(() => window.__fireCuePlayback())
  if (neutral) {
    assert.ok(!background.includes('/products/'))
    assert.equal(cue.cue, '')
  } else {
    assert.ok(background.includes('/products/'))
    if (cue.cue) await page.waitForFunction(() => window.__fireCuePlayback().currentTime > 0.04, null, { timeout: 30000 })
  }
  return cue.cue
}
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
async function buy(channel = 'click', verifySpeech = false) {
  await page.locator('.generative-buy-button').click()
  try {
    await page.waitForFunction(() => window.__fireRunDebug().screen === 'feedback', null, { timeout: 30000 })
  } catch (error) {
    console.error('BUY TIMEOUT DEBUG', JSON.stringify(await debug()), await page.locator('.generative-buy-button').evaluate((button) => ({ disabled: button.disabled, text: button.textContent })))
    throw error
  }
  if (verifySpeech) {
    const line = (await debug()).state.feedback.body
    await page.waitForFunction((text) => {
      const voice = window.__fireSpeechLifecycle?.()
      return voice?.mode === 'neural' && voice.text === text
    }, line, { timeout: 90000 })
    console.log('PURCHASE VOICE OK', await page.evaluate(() => window.__fireSpeechLifecycle?.()))
  }
  await continueFeedback()
}
async function waitForChatAnswer(question, previousId = '') {
  await page.waitForFunction(({ question: expected, previousId: previous }) => {
    const state = window.__fireRunDebug().state
    const latest = state.conversation.at(-1)
    return state.feedback?.kind === 'chat' && latest?.question === expected && latest.id !== previous && !latest.id.startsWith('pending-') && latest.answer !== '正在组织语言…'
  }, { question, previousId }, { timeout: 90000 })
  return (await debug()).state.conversation.at(-1)
}
async function expectAiAnswer(question) {
  let reply = await waitForChatAnswer(question)
  for (let attempt = 0; reply.notice && attempt < 3; attempt += 1) {
    console.log('AI RETRY', question, reply.notice)
    await page.getByRole('button', { name: '重试整组 AI 回复', exact: true }).click()
    reply = await waitForChatAnswer(question, reply.id)
  }
  assert.equal(reply.notice, undefined)
  assert.ok(reply.answer.trim().length > 0)
  return reply
}
async function expectRoleDialog(reply) {
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  await dialog.locator('.role-reply-card').first().waitFor()
  assert.equal(await dialog.locator('.role-reply-card').count(), 2)
  assert.equal(reply.replies.length, 2)
  assert.equal(new Set(reply.replies.map((item) => item.roleId)).size, 2)
  assert.ok(reply.replies.every((item) => item.text.trim().length > 0))
  assert.ok((await dialog.textContent()).includes('ORCA'))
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
  assert.ok(initialSuggestions.slice(1, -1).every((item) => item.includes(productPrefix)))
  assert.ok(initialSuggestions.every((item) => !item.includes('值得夸吗') && !item.includes('能让我怎么开心')))
  assert.ok((await page.locator('.fire-simulation-bar').textContent()).includes('不会真实扣款'))
  await page.waitForFunction(() => window.__fireAudioState?.().state === 'playing')
  const firstCue = await assertSceneMedia()
  await page.waitForFunction(() => window.__fireSpeechLifecycle?.().text.length > 0, null, { timeout: 8000 })
  console.log('VOICE STATE', await page.evaluate(() => ({ offline: window.__fireOfflineVoiceState?.(), lifecycle: window.__fireSpeechLifecycle?.() })))
  await page.waitForFunction(() => window.__fireOfflineVoiceState?.().played === true, null, { timeout: 45000 })
  await page.locator('.generative-director-panel summary').click()
  assert.ok((await page.locator('.generative-director-grid').textContent()).includes('openness'))
  await shot('generative-01-first-shop.png')

  await buy('click', true)
  assert.equal((await debug()).state.orders[0].channel, 'click')
  const secondCue = await assertSceneMedia()
  console.log('CUE TRANSITION', firstCue, '->', secondCue)
  await buy()
  await buy()
  assert.equal((await debug()).state.combo, 3)
  await shot('generative-02-combo.png')

  const beforeChatOrders = (await debug()).state.orders.length
  const productQuestion = (await debug()).state.suggestions[1]
  await page.locator('.generative-shop-screen > .generative-quick-replies').getByRole('button', { name: productQuestion, exact: true }).click()
  await page.getByRole('dialog').waitFor()
  const quickReply = await expectAiAnswer(productQuestion)
  await expectRoleDialog(quickReply)
  assert.equal((await debug()).state.feedback.kind, 'chat')
  assert.equal((await debug()).state.orders.length, beforeChatOrders)
  assert.ok((await debug()).state.suggestions.length >= 2)
  assert.ok((await page.locator('.generative-conversation-dock').count()) === 1)
  console.log('AI QUICK REPLY', JSON.stringify(quickReply))
  await shot('generative-03-chat.png')
  await page.getByRole('button', { name: '关闭角色对话' }).click()
  assert.equal(await page.getByRole('dialog').count(), 0)

  const customQuestion = '老丈人，你说它最打动人的地方是什么？'
  await page.getByRole('textbox', { name: '和商家说话' }).fill(customQuestion)
  await page.getByRole('button', { name: '发送文字' }).click()
  await page.getByRole('dialog').waitFor()
  assert.ok((await page.getByRole('dialog').textContent()).includes(customQuestion))
  const customReply = await expectAiAnswer(customQuestion)
  await expectRoleDialog(customReply)
  assert.equal(customReply.roleId, 'father')
  assert.equal(customReply.replies[0].roleId, 'father')
  assert.equal((await debug()).state.orders.length, beforeChatOrders)
  console.log('AI CUSTOM REPLY', JSON.stringify(customReply))

  await page.getByRole('textbox', { name: '继续和角色说话' }).fill('买')
  await page.getByRole('button', { name: '在角色对话中发送' }).click()
  const textCommandReply = await expectAiAnswer('买')
  await expectRoleDialog(textCommandReply)
  assert.equal((await debug()).screen, 'shop')
  assert.equal((await debug()).state.orders.length, beforeChatOrders)

  const followUpQuestion = (await debug()).state.suggestions[1]
  const modalReplies = page.locator('.role-conversation-modal .generative-quick-replies')
  await modalReplies.getByRole('button', { name: followUpQuestion, exact: true }).click()
  const followUpReply = await expectAiAnswer(followUpQuestion)
  await expectRoleDialog(followUpReply)
  assert.equal((await debug()).state.orders.length, beforeChatOrders)
  const replyButtons = await modalReplies.locator('button').allTextContents()
  const purchaseIndex = replyButtons.findIndex((text) => !/为什么|怎么|如何|吗$|？|\?/.test(text) && /买|拿下|留位|安排|喜欢|宠|拥有|快乐|试试|报名|体验|走一个|来一场|去一趟|带走|收下|冲|入手|想要|好呀|好嘛|支持|去/.test(text))
  if (purchaseIndex >= 0) await modalReplies.locator('button').nth(purchaseIndex).click()
  else {
    await page.getByRole('button', { name: '关闭角色对话' }).click()
    await page.locator('.generative-buy-button').click()
  }
  await page.waitForFunction(() => window.__fireRunDebug().screen === 'feedback')
  assert.equal((await debug()).state.orders.at(-1).channel, purchaseIndex >= 0 ? 'text' : 'click')
  await continueFeedback()

  await page.getByRole('button', { name: '语音输入' }).click()
  try {
    await page.waitForFunction(() => window.__fireRunDebug().screen === 'feedback', null, { timeout: 30000 })
  } catch (error) {
    console.error('VOICE TIMEOUT DEBUG', JSON.stringify(await debug()), await page.locator('.generative-mic').evaluate((button) => ({ label: button.getAttribute('aria-label'), className: button.className })))
    throw error
  }
  assert.equal((await debug()).state.orders.at(-1).channel, 'voice')
  await shot('generative-04-voice.png')
  await continueFeedback()

  while ((await debug()).state.orders.length < 8) await buy()
  assert.equal((await debug()).state.orders.length, 8)
  await page.waitForFunction(() => window.__fireRunDebug().state.generation.generatedCount > 0, null, { timeout: 90000 })
  assert.ok((await debug()).state.chapter >= 9)
  await shot('generative-05-late-shop.png')

  await page.locator('.generative-quick-replies').getByRole('button', { name: '今天先逛到这里', exact: true }).click()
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
} catch (error) {
  console.error('BROWSER CAPTURED ERRORS', JSON.stringify(errors))
  console.error('BROWSER MISSING ASSETS', JSON.stringify(missing))
  throw error
} finally {
  await browser.close()
}
