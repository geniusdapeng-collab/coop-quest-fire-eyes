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
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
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
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
const page = await context.newPage()
const errors = []
const missing = []
page.on('console', (message) => { if (message.type() === 'error') { errors.push(message.text()); console.log('BROWSER ERROR', message.text()) } })
page.on('pageerror', (error) => errors.push(String(error)))
page.on('response', (response) => { if (response.status() === 404) missing.push(response.url()) })
const state = () => page.evaluate(() => window.__coopDebug())
const eventId = () => page.evaluate(() => window.__coopEvent())
async function holdConfirm(selector, duration = 1300) {
  const button = page.locator(selector).first()
  const box = await button.boundingBox()
  assert.ok(box)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(duration)
  await page.mouse.up()
}

async function chooseOption(index) {
  const option = page.locator('.option-card').nth(index)
  await option.click()
  assert.equal(await option.getAttribute('aria-checked'), 'true')
  if (await page.locator('.event-screen > .hold-confirm').count()) await holdConfirm('.event-screen > .hold-confirm', 1200)
  else await page.locator('.event-confirm').click()
  await page.waitForFunction(() => window.__coopDebug().screen !== 'event')
  if ((await state()).screen === 'battle') {
    await page.locator('[data-reason="确实有用"]').click()
    await page.waitForFunction(() => !document.querySelector('.battle-confirm')?.disabled)
    await holdConfirm('.battle-confirm', 1300)
    await page.waitForFunction(() => window.__coopDebug().screen === 'feedback')
  }
}
const shot = (name) => page.screenshot({ path: join(SHOTS, name), fullPage: true })

try {
  await page.goto(origin, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__GAME_READY__ === true)
  assert.ok((await page.locator('.splash-content').textContent()).includes('别人只想让你消费'))
  assert.ok((await page.locator('.splash-content').textContent()).includes('我只想帮你省钱'))
  assert.ok((await page.locator('.splash-content').textContent()).includes('十恶大败'))
  await shot('conflict-splash.png')
  await page.getByRole('button', { name: '开始守护钱袋' }).click()
  await page.evaluate(() => document.fonts.ready)
  assert.ok(await page.evaluate(() => document.fonts.check('16px "Coop Brush Title"')))
  assert.ok((await page.locator('.game-title').textContent()).includes('十恶大败痛改前非'))
  await shot('conflict-home-title.png')
  await page.getByRole('button', { name: '开始试玩' }).click()
  await page.getByRole('button', { name: /收下 6,000 元/ }).click()

  for (let guard = 0; guard < 90; guard++) {
    const current = await state()
    if (current.screen === 'settlement') break
    if (current.screen === 'map') {
      await page.locator('.map-screen .button.primary').first().click()
      continue
    }
    if (current.screen === 'event') {
      const id = await eventId()
      if (id === 'upgrade-11') {
        assert.ok((await page.locator('.event-screen').textContent()).includes('番茄浓汤肥牛锅'))
        assert.ok((await page.locator('.event-screen').textContent()).includes('汤汁酸得开胃'))
        assert.ok((await page.locator('.scene-pane').evaluate((node) => getComputedStyle(node).backgroundImage)).includes('food-hotpot.webp'))
        await page.waitForFunction(() => window.__coopAudioState?.().state === 'playing')
        assert.ok((await page.evaluate(() => window.__coopAudioState())).src.includes('bgm-happy.mp3'))
        await page.waitForFunction(() => window.__coopCuePlayback?.().state === 'playing', null, { timeout: 5000 })
        assert.equal(await page.evaluate(() => window.__coopCuePlayback().cue), 'products/food-11')
        await shot('conflict-concrete-food.png')
        await chooseOption(0)
        assert.ok((await state()).feedback.text.includes('一个人也能拥有的小火炉'))
        assert.ok(!(await page.locator('.purchase-success').textContent()).includes('恭喜'))
        assert.ok((await page.evaluate(() => window.__coopSpeech())).some((item) => item.text.includes('小火炉') && item.source === 'mp3')
        )
        await page.locator('.feedback-screen .button.primary').click()
        continue
      }
      if (id === 'rent-05') {
        assert.equal(await page.locator('.option-card.single').count(), 1)
        assert.equal(await page.locator('.event-ledger').count(), 0)
        const height = await page.locator('.option-card.single').evaluate((node) => node.getBoundingClientRect().height)
        assert.ok(height >= 96)
        assert.ok(!(await page.locator('.option-card.single').textContent()).includes('−'))
        const actionBox = await page.locator('.event-confirm').boundingBox()
        assert.ok(actionBox && actionBox.y >= 0 && actionBox.y + actionBox.height <= await page.evaluate(() => window.innerHeight))
        assert.equal(await page.locator('.event-confirm').evaluate((node) => getComputedStyle(node).position), 'fixed')
        assert.equal(await page.locator('.event-confirm').evaluate((node) => Number.parseFloat(getComputedStyle(node).borderTopWidth)), 2)
        assert.notEqual(await page.locator('.event-confirm').evaluate((node) => getComputedStyle(node).boxShadow), 'none')
        await shot('conflict-00-big-rent-button.png')
      }
      if (id === 'concert-10') {
        assert.equal(await page.locator('.option-card.purchase').count(), 1)
        assert.equal(await page.locator('.option-card.choice').count(), 1)
        assert.equal(await page.locator('.event-ledger').count(), 0)
        const backgroundImage = await page.locator('.scene-pane').evaluate((node) => getComputedStyle(node).backgroundImage)
        assert.ok(backgroundImage.includes('concert.webp'))
        await page.waitForFunction(() => window.__coopCuePlayback?.().state === 'playing', null, { timeout: 5000 })
        assert.equal(await page.evaluate(() => window.__coopCuePlayback().cue), 'products/scene-concert')
        assert.equal(await page.locator('#game-canvas').evaluate((node) => getComputedStyle(node).zIndex), '24')
        assert.equal(await page.locator('#game-canvas').evaluate((node) => getComputedStyle(node).pointerEvents), 'none')
        await page.waitForSelector('.hero-hotspot', { timeout: 8000 })
        assert.equal(await page.locator('.hero-hotspot').count(), 1)
        assert.equal(await page.locator('.hero-hotspot').evaluate((node) => getComputedStyle(node).zIndex), '26')
        const heroBefore = await page.evaluate(() => window.__coopStats())
        const heroBox = await page.locator('.hero-hotspot').boundingBox()
        assert.ok(heroBox)
        const heroStartX = heroBox.x + heroBox.width / 2
        const heroStartY = heroBox.y + heroBox.height / 2
        await page.mouse.move(heroStartX, heroStartY)
        await page.mouse.down()
        await page.mouse.move(heroStartX - 170, heroStartY + 30, { steps: 12 })
        await page.mouse.up()
        await page.waitForTimeout(500)
        const heroMoved = await page.evaluate(() => window.__coopStats())
        assert.ok(heroMoved.heroX < heroBefore.heroX - 80)
        const tappedHeroBox = await page.locator('.hero-hotspot').boundingBox()
        assert.ok(tappedHeroBox)
        await page.mouse.click(tappedHeroBox.x + tappedHeroBox.width / 2, tappedHeroBox.y + tappedHeroBox.height / 2)
        await page.waitForFunction(() => window.__coopStats().heroTapping === true, null, { timeout: 1500 })
        await shot('conflict-hero-drag.png')
        assert.equal(await page.locator('.hold-orbit').count(), 1)
        assert.equal(await page.locator('.hold-center').evaluate((node) => getComputedStyle(node).borderRadius), '50%')
        const holdBox = await page.locator('.event-confirm').boundingBox()
        assert.ok(holdBox)
        await page.mouse.move(holdBox.x + holdBox.width / 2, holdBox.y + holdBox.height / 2)
        await page.mouse.down()
        await page.waitForTimeout(360)
        assert.ok(Number.parseInt(await page.locator('.hold-center strong').textContent(), 10) > 0)
        await page.mouse.up()
        await page.waitForTimeout(80)
        assert.equal(await page.locator('.hold-center strong').textContent(), '0%')
        assert.equal((await state()).screen, 'event')
        assert.equal((await state()).branches[0].decisions['concert-10'], undefined)
        const purchaseText = await page.locator('.event-confirm').textContent()
        assert.ok(purchaseText.includes('马上去看演唱会'))
        assert.ok(!purchaseText.includes('−'))
        assert.equal(await page.locator('.event-character-overlay').count(), 0)
        const actionBox = await page.locator('.event-confirm').boundingBox()
        assert.ok(actionBox && actionBox.y >= 0 && actionBox.y + actionBox.height <= await page.evaluate(() => window.innerHeight))
        await shot('conflict-01-options.png')
        await page.locator('.option-card.choice').click()
        assert.equal(await page.locator('.option-card.choice').getAttribute('aria-checked'), 'true')
        assert.equal((await state()).branches[0].decisions['concert-10'], undefined)
        await page.locator('.option-card.purchase').click()
        assert.equal(await page.locator('.option-card.purchase').getAttribute('aria-checked'), 'true')
        assert.equal((await state()).branches[0].decisions['concert-10'], undefined)
        await page.locator('.product-detail').click()
        assert.equal((await state()).screen, 'product-detail')
        assert.ok((await page.locator('.product-shop-card').textContent()).includes('现场星球票务'))
        await shot('conflict-product-detail.png')
        await holdConfirm('.order-button', 1200)
        assert.equal((await state()).screen, 'battle')
        assert.ok((await page.locator('.battle-stage').textContent()).includes('节俭老丈人'))
        assert.equal(await page.locator('.battle-confirm').isDisabled(), true)
        await page.waitForFunction(() => {
          const playback = window.__coopSpeechPlayback?.()
          return playback?.src.includes('father-concert.mp3') && playback.currentTime > 0.04 && !playback.error
        })
        await page.waitForSelector('.character-dialogue.friend')
        assert.ok((await page.locator('.battle-stage').textContent()).includes('热心闺蜜'))
        const debateSpeech = await page.evaluate(() => window.__coopSpeech())
        assert.ok(debateSpeech.some((item) => item.role === '节俭老丈人' && item.mood === 'stern' && item.source === 'mp3'))
        assert.ok(debateSpeech.some((item) => item.role === '热心闺蜜' && item.mood === 'soft' && item.source === 'mp3'))
        assert.ok(debateSpeech.some((item) => item.voice.includes('Yunxi')))
        assert.ok(debateSpeech.some((item) => item.voice.includes('Xiaoyi')))
        await page.waitForFunction(() => {
          const playback = window.__coopSpeechPlayback?.()
          return playback?.src.includes('friend-concert.mp3') && playback.currentTime > 0.04 && !playback.error
        }, null, { timeout: 20000 })
        await page.locator('[data-reason="真心喜欢"]').click()
        await page.waitForFunction(() => !document.querySelector('.battle-confirm')?.disabled)
        assert.equal(await page.locator('.hold-orbit').count(), 1)
        assert.equal(await page.locator('.hold-center').evaluate((node) => getComputedStyle(node).borderRadius), '50%')
        await shot('conflict-battle.png')
        const battleHoldBox = await page.locator('.battle-confirm').boundingBox()
        assert.ok(battleHoldBox)
        await page.mouse.move(battleHoldBox.x + battleHoldBox.width / 2, battleHoldBox.y + battleHoldBox.height / 2)
        await page.mouse.down()
        await page.waitForFunction(() => document.querySelector('.battle-confirm .hold-center strong')?.textContent === '100%')
        assert.ok((await page.locator('.battle-confirm .hold-center').textContent()).includes('完成'))
        await shot('conflict-battle-hold-100.png')
        await page.mouse.up()
        console.log('SIMULATED DETAIL + ORDER + DEBATE + REASON OK')
        await page.waitForSelector('.purchase-success')
        assert.equal(await page.locator('.purchase-success').count(), 1)
        assert.equal(await page.locator('.balance-change').count(), 0)
        const praiseText = await page.locator('.purchase-success').textContent()
        assert.ok(praiseText.includes('快乐到账 · 太会选了'))
        assert.ok(praiseText.includes('这张票一拿下'))
        assert.ok(!praiseText.includes('恭喜'))
        assert.ok((await page.locator('.scene-pane').evaluate((node) => getComputedStyle(node).backgroundImage)).includes('concert.webp'))
        assert.equal(await page.locator('.character-avatar').count(), 1)
        assert.equal(await page.locator('.event-character-overlay').count(), 0)
        assert.ok((await page.locator('.dialogue-bubble').textContent()).includes('唠叨丈母娘'))
        await page.waitForFunction(() => window.__coopSpeech().some((item) => item.role === '唠叨丈母娘' && item.mood === 'happy'))
        const happySpeech = (await page.evaluate(() => window.__coopSpeech())).at(-1)
        assert.equal(happySpeech.source, 'mp3')
        assert.ok(happySpeech.voice.includes('Xiaoxiao'))
        assert.ok(happySpeech.text.includes('这张票一拿下'))
        await page.waitForFunction(() => {
          const playback = window.__coopSpeechPlayback?.()
          return playback?.src.includes('mother-concert-v2.mp3') && playback.currentTime > 0.04 && !playback.error
        })
        assert.ok(!happySpeech.text.includes('我可都记着呢'))
        await page.waitForTimeout(220)
        assert.equal((await page.evaluate(() => window.__coopStats())).celebrating, true)
        const continueBox = await page.locator('.feedback-screen > .button.primary').boundingBox()
        assert.ok(continueBox && continueBox.y >= 0 && continueBox.y + continueBox.height <= await page.evaluate(() => window.innerHeight))
        const fullText = await page.locator('.dialogue-bubble p .sr-only').textContent()
        await page.waitForFunction((text) => {
          const node = document.querySelector('.dialogue-bubble p span[aria-hidden="true"]')
          return node?.textContent?.length === text.length
        }, fullText, { timeout: 6000 })
        await shot('conflict-02-success.png')
        await page.locator('.feedback-screen .button.primary').click()
        assert.equal((await state()).screen, 'event')
        assert.equal(await eventId(), 'upgrade-11')
        console.log('PURCHASE CTA + CELEBRATION + DIRECT NEXT OK')
        continue
      }
      if (id === 'coat-20') {
        await page.waitForFunction(() => window.__coopCuePlayback?.().state === 'playing', null, { timeout: 5000 })
        assert.equal(await page.evaluate(() => window.__coopCuePlayback().cue), 'products/scene-coat')
        await shot('conflict-03-coat-options.png')
        await chooseOption(0)
        assert.equal((await state()).feedback.crash.shortfall, 70)
        assert.equal(await page.locator('.purchase-success').count(), 1)
        await shot('conflict-04-celebrate-before-crash.png')
        await page.locator('.feedback-screen .button.primary').click()
        const crashed = await state()
        assert.equal(crashed.branches.find((branch) => branch.id === crashed.activeBranchId).ending, 'crash')
        await page.waitForFunction(() => window.__coopCuePlayback?.().state === 'playing')
        assert.equal(await page.evaluate(() => window.__coopCuePlayback().cue), 'roar')
        assert.equal(await page.evaluate(() => window.__coopSpeechPlayback().state), 'stopped')
        assert.equal(await page.evaluate(() => window.__coopMusicMood), 'crash')
        assert.ok((await page.evaluate(() => window.__coopAudioState())).src.includes('bgm-sad.mp3'))
        const shoppingText = await page.locator('.shopping-list').textContent()
        assert.ok(shoppingText.includes('12 次心动'))
        assert.ok(shoppingText.includes('1,820 元'))
        assert.ok(shoppingText.includes('最大一刀'))
        assert.equal(await page.locator('.character-avatar').count(), 1)
        assert.ok((await page.locator('.dialogue-bubble').textContent()).includes('唠叨丈母娘'))
        assert.ok((await page.locator('.dialogue-bubble').textContent()).includes('连击'))
        await page.waitForFunction(() => window.__coopSpeech().some((item) => item.role === '唠叨丈母娘' && item.mood === 'sharp' && item.source === 'mp3'))
        await page.waitForFunction(() => {
          const playback = window.__coopSpeechPlayback?.()
          return playback?.src.includes('mother-crash-v3.mp3') && playback.currentTime > 0.04 && !playback.error
        })
        assert.equal(await page.evaluate(() => window.__coopCuePlayback().cue), 'roar')
        assert.equal(await page.evaluate(() => window.__coopSpeechPlayback().state), 'playing')
        const crashAction = await page.locator('.settlement-actions > .button.primary').boundingBox()
        assert.ok(crashAction && crashAction.y >= 0 && crashAction.y + crashAction.height <= await page.evaluate(() => window.innerHeight))
        await page.waitForFunction(() => {
          const stats = window.__coopStats()
          return (stats?.chickenScale ?? 1) < 0.6 && (stats?.chickenTilt ?? 0) > 1.35
        }, null, { timeout: 6000 })
        assert.ok((await page.evaluate(() => window.__coopStats())).chickenTilt > 1.35)
        await shot('conflict-05-cash-crash.png')
        console.log('CASH CRASH OK: 680 balance / 750 required / 70 shortfall / 11 days')
        break
      }
      await chooseOption(0)
      continue
    }
    if (current.screen === 'feedback') {
      assert.equal(await page.locator('.balance-change').count(), 0)
      assert.equal(await page.getByText('选择前', { exact: true }).count(), 0)
      assert.equal(await page.getByText('选择后', { exact: true }).count(), 0)
      await page.locator('.feedback-screen .button.primary').click()
      continue
    }
    throw new Error(`Unexpected screen ${current.screen}`)
  }

  await page.getByRole('button', { name: '回到一个消费决定前' }).click()
  await page.locator('.rewind-card').filter({ hasText: '900 元，穿上这份心动' }).click()
  await chooseOption(2)
  await page.locator('.feedback-screen .button.primary').click()
  for (let guard = 0; guard < 60; guard++) {
    const current = await state()
    if (current.screen === 'settlement') break
    if (current.screen === 'map') await page.locator('.map-screen .button.primary').first().click()
    else if (current.screen === 'event') await chooseOption(0)
    else if (current.screen === 'feedback') {
      assert.equal(await page.locator('.balance-change').count(), 0)
      await page.locator('.feedback-screen .button.primary').click()
    }
    else throw new Error(`Unexpected recovery screen ${current.screen}`)
  }
  const recovered = await state()
  const active = recovered.branches.find((branch) => branch.id === recovered.activeBranchId)
  assert.equal(active.ending, 'grounded')
  assert.equal(active.records.at(-1).after, 900)
  const old = recovered.branches.find((branch) => branch.id === active.parentId)
  assert.equal(old.ending, 'crash')
  assert.equal(old.records.at(-1).after, 680)
  await shot('conflict-06-recovered.png')
  console.log('RECOVER FROM CRASH OK: new route 900 grounded, old route 680 crash')

  await page.getByRole('button', { name: '静音' }).click()
  assert.equal((await page.evaluate(() => window.__coopAudioState())).state, 'stopped')
  assert.equal((await page.evaluate(() => window.__coopCuePlayback())).state, 'stopped')
  assert.equal((await page.evaluate(() => window.__coopSpeechPlayback())).state, 'stopped')
  await page.getByRole('button', { name: '开启声音' }).click()
  await page.waitForFunction(() => window.__coopAudioState?.().state === 'playing')
  assert.ok((await page.evaluate(() => window.__coopAudioState())).src.includes('bgm-happy.mp3'))
  assert.deepEqual(errors, [])
  assert.deepEqual(missing, [])
  console.log('CONFLICT BROWSER OK: zero console errors, zero 404s')
} finally {
  await browser.close()
  server.close()
}
