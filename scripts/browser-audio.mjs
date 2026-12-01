import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import assert from 'node:assert/strict'
import { createServer as createViteServer } from 'vite'

const ROOT = resolve(new URL('../', import.meta.url).pathname)
const DIST = join(ROOT, 'dist')
const vite = await createViteServer({ root: ROOT, configFile: false, logLevel: 'silent', appType: 'custom', server: { middlewareMode: true } })
const library = await vite.ssrLoadModule('/src/game/product-library.ts')
await vite.close()
const microBatch = library.getMicroBatch(2)
const highVariant = library.getHighTierVariant(2, 'daily')

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json',
}
const server = createServer(async (req, res) => {
  try {
    const raw = req.url === '/' ? '/index.html' : decodeURIComponent(req.url.split('?')[0])
    const file = resolve(DIST, '.' + raw)
    if (file !== DIST && !file.startsWith(DIST + sep)) throw new Error('forbidden')
    const data = await readFile(file)
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' })
    res.end(data)
  } catch { res.writeHead(404).end() }
})
await new Promise((resolveListen) => server.listen(0, resolveListen))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const page = await context.newPage()
const errors = []
const missing = []
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', (error) => errors.push(String(error)))
page.on('response', (response) => { if (response.status() === 404) missing.push(response.url()) })
const state = () => page.evaluate(() => window.__coopDebug())

async function hold(selector, duration = 1450) {
  const button = page.locator(selector).first()
  const box = await button.boundingBox()
  assert.ok(box)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(duration)
  await page.mouse.up()
}

async function waitCue(sound) {
  await page.waitForFunction((expected) => {
    const playback = window.__coopCuePlayback?.()
    return playback?.cue === expected && playback.currentTime > 0.04 && !playback.error
  }, sound, { timeout: 8000 })
  const playback = await page.evaluate(() => window.__coopCuePlayback())
  assert.ok(playback.src.includes(`${sound}.mp3`))
}

async function waitSpeech(key) {
  await page.waitForFunction((assetId) => window.__coopSpeech?.().some((item) => item.assetId === assetId), key, { timeout: 20000 })
  await page.waitForFunction((assetId) => {
    const playback = window.__coopSpeechPlayback?.()
    return playback?.src.includes(`/${assetId}.mp3`) && playback.currentTime > 0.04 && !playback.error
  }, key, { timeout: 20000 })
}

async function continueFeedback() {
  await page.locator('.feedback-screen .button.primary').click()
  await page.waitForFunction(() => window.__coopDebug().screen === 'event')
}

async function confirmFixed(voiceKey = 'mother-fixed-pay') {
  await page.locator('.event-confirm').click()
  await page.waitForFunction(() => window.__coopDebug().screen === 'feedback')
  assert.equal((await state()).feedback.voiceKey, voiceKey)
  await waitSpeech(voiceKey)
}

try {
  await page.goto(origin, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__GAME_READY__ === true)
  await page.getByRole('button', { name: '开始守护钱袋' }).click()
  await page.getByRole('button', { name: '开始试玩' }).click()
  await page.getByRole('button', { name: /生活游戏库/ }).click()
  await page.getByRole('button', { name: '换一批心动商品', exact: true }).click()
  await page.getByRole('button', { name: '先回到开局' }).click()
  await page.getByRole('button', { name: /收下 6,000 元/ }).click()
  assert.equal((await state()).branches[0].librarySeed, 2)

  const first = microBatch[0]
  assert.equal(await page.locator('.page-heading h1').textContent(), first.name)
  await waitCue(first.sound)
  await hold('.event-confirm')
  await page.waitForFunction(() => window.__coopDebug().screen === 'battle')
  assert.ok((await page.locator('.battle-stage').textContent()).includes('20 元'))
  await waitSpeech('father-tier-micro')
  await waitSpeech('friend-tier-micro')
  await page.locator('[data-reason="真心喜欢"]').click()
  await hold('.battle-confirm', 1600)
  await page.waitForFunction(() => window.__coopDebug().screen === 'feedback')
  let feedback = (await state()).feedback
  assert.ok(feedback.text.startsWith(first.successText))
  assert.equal(feedback.voiceKey, first.voiceKey)
  assert.ok((await page.locator('.dialogue-bubble').textContent()).includes(first.successText))
  await waitSpeech(first.voiceKey)
  console.log('RANDOM MICRO: event, both battle voices, success text and MP3 match', first.name)

  await continueFeedback()
  await confirmFixed()
  assert.ok(!(await page.locator('.dialogue-bubble').textContent()).includes('太会选了'))
  console.log('FIXED PAY: necessary spending uses its own calm MP3')

  await continueFeedback()
  const second = microBatch[1]
  assert.equal(await page.locator('.page-heading h1').textContent(), second.name)
  await waitCue(second.sound)
  assert.notEqual(second.sound, first.sound)
  await page.locator('.option-card').nth(1).click()
  await page.locator('.event-confirm').click()
  await page.waitForFunction(() => window.__coopDebug().screen === 'feedback')
  assert.equal((await state()).feedback.voiceKey, 'father-upgrade-skip')
  assert.equal((await state()).feedback.role, '节俭老丈人')
  await waitSpeech('father-upgrade-skip')
  console.log('SKIP: distinct next-product cue and exact skip MP3 OK')

  await continueFeedback()
  await confirmFixed()
  await continueFeedback()
  assert.equal(await page.locator('.page-heading h1').textContent(), highVariant.name)
  await waitCue(highVariant.sound)
  await hold('.event-confirm')
  await page.waitForFunction(() => window.__coopDebug().screen === 'battle')
  const battleText = await page.locator('.battle-stage').textContent()
  assert.ok(battleText.includes('140 元'))
  assert.ok(battleText.includes('商品或服务'))
  assert.ok(!battleText.includes('旧支架'))
  await waitSpeech('father-tier-daily')
  await waitSpeech('friend-tier-daily')
  await page.locator('[data-reason="确实有用"]').click()
  await hold('.battle-confirm', 1600)
  await page.waitForFunction(() => window.__coopDebug().screen === 'feedback')
  feedback = (await state()).feedback
  assert.ok(feedback.text.startsWith(highVariant.successText))
  assert.equal(feedback.voiceKey, highVariant.voiceKey)
  await waitSpeech(highVariant.voiceKey)
  console.log('RANDOM DAILY: no stale stand copy; product cue, debate and success MP3 match', highVariant.name)

  assert.deepEqual(errors, [])
  assert.deepEqual(missing, [])
  console.log('AUDIO BROWSER OK: actual playback time advanced; zero console errors, zero 404s')
} finally {
  await browser.close()
  server.close()
}
