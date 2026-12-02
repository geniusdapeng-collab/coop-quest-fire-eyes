import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const ROOT = resolve(new URL('../', import.meta.url).pathname)
const DIST = join(ROOT, 'dist')
const SHOTS = join(ROOT, 'verification-shots')
mkdirSync(SHOTS, { recursive: true })
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' }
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
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
let page = await context.newPage()
const errors = []
const missing = []
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', (error) => errors.push(String(error)))
page.on('response', (response) => { if (response.status() === 404) missing.push(response.url()) })
const state = () => page.evaluate(() => window.__fireDebug())
const active = async () => { const snapshot = await state(); return snapshot.branches.find((branch) => branch.id === snapshot.activeBranchId) }
const shot = async (name) => {
  if (await page.locator('.fire-dialogue .sr-only').count()) {
    await page.waitForFunction(() => {
      const full = document.querySelector('.fire-dialogue .sr-only')?.textContent ?? ''
      const visible = document.querySelector('.fire-dialogue span[aria-hidden="true"]')?.textContent ?? ''
      return full.length > 0 && visible.length >= full.length
    }, null, { timeout: 8000 }).catch(() => undefined)
  }
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(SHOTS, name), fullPage: true })
}
async function waitSpeech(key) {
  await page.waitForFunction((assetId) => {
    const playback = window.__fireSpeechPlayback?.()
    return playback?.src.includes(`/${assetId}.mp3`) && playback.currentTime > 0.04 && !playback.error
  }, key, { timeout: 15000 })
}

try {
  await page.goto(origin, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__GAME_READY__ === true && typeof window.__fireDebug === 'function')
  assert.ok((await page.locator('.splash-content').textContent()).includes('火眼金睛'))
  await shot('fire-00-splash.png')
  await page.locator('.splash-cta').click()
  await shot('fire-01-title.png')
  await page.getByRole('button', { name: '开始练火眼金睛' }).click()
  await page.getByRole('button', { name: /拿下 6,000 元/ }).click()
  assert.equal((await state()).screen, 'shop')
  assert.ok(await page.locator('.fire-simulation-bar').textContent().then((text) => text.includes('不会真实扣款')))
  await page.waitForFunction(() => window.__fireCuePlayback?.().currentTime > 0.04)
  await shot('fire-02-membership.png')

  const captures = new Set()
  for (let guard = 0; guard < 70; guard++) {
    const current = await state()
    if (current.screen === 'settlement') break
    if (current.screen === 'feedback') {
      await page.locator('.fire-feedback-screen > .button.primary').click()
      continue
    }
    assert.equal(current.screen, 'shop')
    const id = await page.evaluate(() => window.__fireEvent())
    if (!captures.has(id) && ['thermos-06', 'coat-reset-15', 'course-18', 'quiz-21'].includes(id)) {
      captures.add(id)
      await shot(`fire-${id}.png`)
    }
    if (id === 'trial-02') {
      await page.locator('.fire-shop-actions .button.primary').click()
      await waitSpeech('fire-trial-fall')
      assert.equal((await active()).outcomes['trial-02'].fell, true)
    } else if (id === 'renewal-04') {
      await page.getByRole('button', { name: '查看这次结果' }).click()
      await waitSpeech('fire-renewal-fall')
      await shot('fire-03-renewal.png')
    } else if (id === 'thermos-06') {
      await page.locator('.fire-shop-actions .button.primary').click()
      assert.equal((await active()).outcomes['thermos-06'].amount, -35)
      assert.equal((await active()).outcomes['thermos-06'].fell, true)
    } else if (id === 'installment-09') {
      await page.getByRole('button', { name: '一次性付 299 元' }).click()
      assert.equal((await active()).outcomes['installment-09'].spotted, true)
    } else if (id === 'coat-12') {
      await page.locator('.fire-shop-actions .button.ghost').click()
    } else if (id === 'course-18') {
      await page.locator('.fire-shop-actions .button.primary').click()
      assert.equal((await active()).outcomes['course-18'].fell, true)
    } else if (id === 'quiz-21') {
      await page.getByRole('button', { name: '提交并查看推荐' }).click()
      await shot('fire-04-quiz-recommendation.png')
      await page.locator('.fire-shop-actions .button.primary').click()
      assert.equal((await active()).outcomes['quiz-21'].fell, true)
    } else if (id === 'honest-28') {
      await page.locator('.fire-shop-actions .button.primary').click()
      assert.equal((await active()).outcomes['honest-28'].spotted, true)
    } else {
      await page.locator('.fire-gate-screen > .button.primary').click()
    }
  }
  assert.equal((await state()).screen, 'settlement')
  const branch = await active()
  const outcomes = Object.values(branch.outcomes).filter((outcome) => ['trial-02', 'thermos-06', 'installment-09', 'coat-12', 'course-18', 'quiz-21', 'honest-28'].includes(outcome.eventId))
  assert.equal(outcomes.length, 7)
  assert.equal(outcomes.filter((outcome) => outcome.fell).length, 4)
  assert.equal(outcomes.filter((outcome) => outcome.spotted).length, 3)
  assert.ok(Math.abs(branch.records.at(-1).after - 474.99) < 0.01)
  await shot('fire-05-settlement.png')
  console.log('FALL ROUTE OK: seven scenes, four falls, three informed choices, balance 474.99')

  await page.getByRole('button', { name: '回到一个踩坑现场' }).click()
  await page.locator('.fire-rewind-card').first().click()
  const rewound = await active()
  assert.equal(rewound.number, 2)
  assert.equal(rewound.records.at(-1).after, 6000)
  await page.locator('.fire-check-line input').first().uncheck()
  await page.locator('.fire-shop-actions .button.primary').click()
  assert.equal((await active()).outcomes['trial-02'].spotted, true)
  await waitSpeech('fire-trial-clean')
  await shot('fire-06-rewind-clean.png')
  console.log('REWIND OK: old fall route retained; clean trial uses exact MP3')

  await context.close()
  const safeContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  page = await safeContext.newPage()
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('response', (response) => { if (response.status() === 404) missing.push(response.url()) })
  await page.goto(origin, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__GAME_READY__ === true && typeof window.__fireDebug === 'function')
  await page.locator('.splash-cta').click()
  await page.getByRole('button', { name: '开始练火眼金睛' }).click()
  await page.getByRole('button', { name: /拿下 6,000 元/ }).click()
  for (let guard = 0; guard < 70; guard++) {
    const current = await state()
    if (current.screen === 'settlement') break
    if (current.screen === 'feedback') {
      await page.locator('.fire-feedback-screen > .button.primary').click()
      continue
    }
    const id = await page.evaluate(() => window.__fireEvent())
    if (id === 'trial-02') {
      await page.locator('.fire-check-line input').first().uncheck()
      await page.locator('.fire-shop-actions .button.primary').click()
    } else if (id === 'thermos-06') {
      await page.getByRole('radio', { name: /杯刷＋杯垫凑单/ }).click()
      await page.locator('.fire-bundle-panel input').nth(0).check()
      await page.locator('.fire-bundle-panel input').nth(1).check()
      await page.getByRole('button', { name: /对比单买和凑单总账/ }).click()
      await page.locator('.fire-club-box summary').click()
      await shot('fire-safe-thermos.png')
      await page.locator('.fire-shop-actions .button.primary').click()
      assert.equal((await active()).outcomes['thermos-06'].spotted, true)
      await waitSpeech('fire-thermos-bundle-aware')
    } else if (id === 'installment-09') {
      await page.getByRole('button', { name: '看看 12 期总账' }).click()
      await shot('fire-safe-installment.png')
      await page.getByRole('button', { name: '先付 59 元，分 12 期' }).click()
      assert.equal((await active()).outcomes['installment-09'].spotted, true)
    } else if (id === 'coat-12') {
      await page.locator('.fire-shop-actions .button.ghost').click()
    } else if (id === 'course-18') {
      await page.getByRole('button', { name: '把 12 次课拖进自家日历' }).click()
      await shot('fire-safe-course.png')
      await page.getByRole('button', { name: '按 8 次单买，共 800 元' }).click()
    } else if (id === 'quiz-21') {
      await page.getByRole('button', { name: '提交并查看推荐' }).click()
      await page.getByRole('button', { name: '换一组答案再测' }).click()
      await shot('fire-safe-quiz.png')
      await page.locator('.fire-shop-actions .button.primary').click()
      assert.equal((await active()).outcomes['quiz-21'].spotted, true)
      await waitSpeech('fire-quiz-aware')
    } else if (id === 'honest-28') {
      await page.locator('.fire-shop-actions .button.primary').click()
    } else {
      await page.locator('.fire-gate-screen > .button.primary').click()
    }
  }
  assert.equal((await state()).screen, 'settlement')
  const safeBranch = await active()
  const safeOutcomes = Object.values(safeBranch.outcomes).filter((outcome) => ['trial-02', 'thermos-06', 'installment-09', 'coat-12', 'course-18', 'quiz-21', 'honest-28'].includes(outcome.eventId))
  assert.equal(safeOutcomes.length, 7)
  assert.equal(safeOutcomes.filter((outcome) => outcome.fell).length, 0)
  assert.equal(safeOutcomes.filter((outcome) => outcome.spotted).length, 7)
  assert.ok(Math.abs(safeBranch.records.at(-1).after - 836.89) < 0.01)
  await shot('fire-safe-settlement.png')
  console.log('SAFE ROUTE OK: all seven informed choices, all custom shop controls, balance 836.89')
  await page.getByRole('button', { name: '从月初再练一局' }).click()
  await page.setViewportSize({ width: 1440, height: 900 })
  await shot('fire-desktop-membership.png')
  await page.setViewportSize({ width: 390, height: 844 })

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  assert.equal(overflow, false)
  await safeContext.close()
  assert.deepEqual(errors, [])
  assert.deepEqual(missing, [])
  console.log('FIRE EYES BROWSER OK: zero console errors, zero 404s, no horizontal overflow')
} finally {
  await browser.close()
  server.close()
}
