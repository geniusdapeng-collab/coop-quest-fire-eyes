import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const origin = process.env.FIRE_BASE_URL ?? 'http://127.0.0.1:4220'
const output = process.env.FIRE_BROWSER_OUTPUT
const requireModel = process.env.FIRE_REQUIRE_MODEL === '1'
const browser = await chromium.launch({
  channel: process.env.CHROMIUM_PATH ? undefined : 'chrome', executablePath: process.env.CHROMIUM_PATH,
})
const result = []
const models = []
if (output) await mkdir(output, { recursive: true })

const stage = page => page.locator('.rf-conversation')
const quick = (page, name) => page.locator('.rf-composer').getByRole('button', { name, exact: true })
const dialog = page => page.getByRole('dialog', { name: '对话与模拟账本' })
const currentReply = page => page.getByTestId('role-message').last()
const proposal = page => page.getByTestId('proposal')
const wallet = page => page.getByTestId('wallet-available')
const money = text => Number(text.replace(/[^0-9.]/g, ''))

async function at(page, node) {
  await stage(page).and(page.locator('[data-stage="' + node + '"]')).waitFor()
}

async function shot(page, name) {
  if (output) await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
}

async function openMenu(page, item) {
  await page.getByRole('button', { name: '菜单', exact: true }).click()
  await page.getByRole('dialog', { name: '菜单' }).getByRole('button', { name: item, exact: true }).click()
}

async function showInput(page) {
  const field = page.getByRole('textbox', { name: '说说你想要什么' })
  if (!await field.isVisible()) await page.getByRole('button', { name: '自己说', exact: true }).click()
  return field
}

async function send(page, text, node) {
  const response = page.waitForResponse(response => response.url().includes('/api/trpc/reflection.send') && response.request().method() === 'POST')
  await (await showInput(page)).fill(text)
  await page.getByRole('button', { name: '发送消息' }).click()
  assert.equal((await response).status(), 200)
  if (node) await at(page, node)
  if (!node) await page.waitForFunction(() => !document.querySelector('.rf-thread [role=status]'))
}

async function press(page, text, node) {
  const response = page.waitForResponse(response => response.url().includes('/api/trpc/reflection.send') && response.request().method() === 'POST')
  const button = quick(page, text)
  if (!await button.isVisible()) {
    const more = stage(page).locator('.rf-secondary summary')
    if (await more.count() && await more.locator('..').getAttribute('open') === null) await more.click()
  }
  await quick(page, text).click()
  assert.equal((await response).status(), 200)
  if (node) await at(page, node)
}

async function contextFor(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 800,
    hasTouch: width < 800, serviceWorkers: 'block', reducedMotion: 'reduce' })
  const page = await context.newPage()
  const failures = []
  page.on('pageerror', error => failures.push(error.message))
  page.on('response', async response => {
    if (!response.url().startsWith(origin)) return
    if (response.status() >= 400) failures.push(response.status() + ' ' + new URL(response.url()).pathname)
    if (response.url().includes('/api/trpc/reflection.send') && response.status() === 200) {
      try {
        const [body] = await response.json()
        const receipt = body.result?.data?.json?.reply?.model
        if (receipt) models.push({ ...receipt, node: body.result.data.json.reply.node })
      } catch { /* The assertions use the visible interaction and the collected receipts. */ }
    }
  })
  await page.goto(origin)
  await page.getByRole('button', { name: '翻开私宴价签' }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  const name = width === 320 ? 'compact' : width >= 1000 ? 'desktop' : 'mobile'
  await shot(page, 'play-first-' + name)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  assert.equal(await page.locator('main button').count(), 1)
  await openMenu(page, '和小鸡聊聊')
  await at(page, 'entry')
  return { page, context, failures }
}

async function skipOpening(page) {
  await press(page, '还没想清楚', 'entry-check')
  assert.equal(await wallet(page).count(), 0)
  await press(page, '留空继续', 'funding')
  assert.equal(await wallet(page).count(), 0)
  await press(page, '确认领取', 'budget')
  await press(page, '确认分法', 'surface')
}

async function skipReasons(page) {
  await press(page, '就想了解这件', 'depth')
  await press(page, '跳过这问', 'decision')
}

async function assertWallet(page, expected) {
  await page.waitForFunction(value => {
    const raw = document.querySelector('[data-testid="wallet-available"]')?.textContent ?? ''
    return Number(raw.replace(/[^0-9.]/g, '')) === value
  }, expected)
}

async function playFirst() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => { if (response.url().startsWith(origin) && response.status() >= 400) errors.push(String(response.status())) })
  const card = page.getByTestId('clue-card')
  const eggCount = page.getByTestId('egg-count')
  try {
    await page.goto(origin)
    await page.getByRole('button', { name: '翻开私宴价签' }).waitFor()
    assert.equal(await stage(page).count(), 0)
    assert.equal(await page.locator('main button').count(), 1)
    await shot(page, 'play-first-mobile')
    await page.getByRole('button', { name: '翻开私宴价签' }).click()
    await card.getByRole('button', { name: '看看在家 ¥0 的半小时' }).click()
    await page.getByTestId('clue-result').waitFor()
    assert.equal(await eggCount.textContent(), '1 枚观察蛋')
    assert.equal(await wallet(page).count(), 0)
    await shot(page, 'play-first-egg-mobile')
    await page.getByRole('button', { name: '再翻一张' }).click()
    await page.getByRole('button', { name: '拆开六周私教计划' }).click()
    await card.getByRole('button', { name: '先用现有条件走十分钟' }).click()
    await page.getByRole('button', { name: '戴上扣环' }).click()
    await page.getByText('小鸡戴上了蜜糖扣环', { exact: true }).waitFor()
    assert.equal(await eggCount.textContent(), '2 枚观察蛋')
    await page.reload()
    await page.getByText('小鸡戴上了蜜糖扣环', { exact: true }).waitFor()
    await openMenu(page, '图鉴')
    const collection = page.getByRole('dialog', { name: '小鸡图鉴' })
    await collection.getByLabel('留一张明天想看的价签').selectOption('supper')
    await collection.getByRole('button', { name: '夹进明天的信封' }).click()
    await collection.getByText(/明天打开，晚来仍在/).waitFor()
    await shot(page, 'play-collection-mobile')
    await collection.getByRole('button', { name: '关闭图鉴' }).click()
    await page.getByRole('button', { name: '和小鸡聊聊' }).click()
    await at(page, 'entry')
    assert.match(await currentReply(page).textContent(), /这一面已经收到图鉴/)
    await press(page, '还没想清楚', 'entry-check')
    await press(page, '留空继续', 'funding')
    assert.equal(await wallet(page).count(), 0)
    assert.deepEqual(errors, [])
    result.push({ route: 'play-first', visibleEggs: 2, accessoryRestored: true, bookmarkSaved: true, previewNoWallet: true, errors })
  } finally { await context.close() }
}

async function previewToWallet() {
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => { if (response.url().startsWith(origin) && response.status() >= 400) errors.push(String(response.status())) })
  try {
    await page.goto(origin)
    for (const [label, answer] of [
      ['翻开私宴价签', '看看在家 ¥0 的半小时'],
      ['拆开六周私教计划', '先用现有条件走十分钟'],
      ['猜猜订金之后', '还得留出一笔尾款'],
    ]) {
      await page.getByRole('button', { name: label, exact: true }).click()
      await page.getByRole('button', { name: answer, exact: true }).click()
      if (label !== '猜猜订金之后') await page.getByRole('button', { name: '再翻一张', exact: true }).click()
    }
    await page.getByRole('button', { name: '领 15 万模拟金，继续逛' }).waitFor()
    await shot(page, 'fast-end-of-preview')
    await page.getByRole('button', { name: '领 15 万模拟金，继续逛' }).click()
    await at(page, 'funding')
    assert.equal(await wallet(page).count(), 0)
    await press(page, '确认领取', 'budget')
    await press(page, '确认分法', 'surface')
    assert.equal(await page.getByTestId('scene').getAttribute('data-scene'), 'world')
    await press(page, '看购买方案', 'decision')
    await proposal(page).and(page.locator('[data-kind="transfer"]')).waitFor()
    assert.match(await proposal(page).innerText(), /长期意愿账户 → 节俭预算 ¥36,000/)
    await assertWallet(page, 150000)
    await shot(page, 'fast-transfer-proposal')
    await press(page, '确认转袋', 'decision')
    await proposal(page).and(page.locator('[data-kind="choice"]')).waitFor()
    await assertWallet(page, 150000)
    await press(page, '取消提案', 'decision')
    await press(page, '换个办法', 'decision')
    await page.getByRole('button', { name: '¥2,400 · 周边双人一晚' }).waitFor()
    await shot(page, 'fast-alternatives-priced')
    await press(page, '¥0 · 先和家人约一个周末', 'decision')
    await proposal(page).and(page.locator('[data-kind="choice"]')).waitFor()
    await press(page, '确认这次决定', 'review')
    await assertWallet(page, 150000)
    const bookmark = page.locator('.rf-quick').getByRole('button', { name: '明天再看一面' })
    await bookmark.waitFor()
    await shot(page, 'fast-bookmark-visible')
    await bookmark.click()
    await page.getByRole('button', { name: '已夹好信封' }).waitFor()
    await press(page, '下一张价签', 'surface')
    assert.equal(await page.getByTestId('scene').getAttribute('data-scene'), 'supper')
    assert.deepEqual(errors, [])
    result.push({ route: 'preview-to-wallet', transitions: 3, resumedScene: 'world', transferPreservedBalance: true, pricedAlternatives: true, bookmarkVisible: true, errors })
  } finally { await context.close() }
}

async function travelAndVision() {
  const { page, context, failures } = await contextFor(390, 844)
  try {
    assert.equal(await wallet(page).count(), 0)
    await shot(page, 'mobile-entry')
    await send(page, '我想把事情都放一放，让别人认真安排一晚，不用我再做很多决定。', 'entry-check')
    const initialSource = await currentReply(page).getAttribute('data-source')
    await send(page, '对，我想给自己留一晚被照顾的时间。', 'funding')
    assert.equal(await wallet(page).count(), 0)
    assert.match(await proposal(page).textContent(), /150,000/)
    await send(page, '确认领取', 'budget')
    await assertWallet(page, 150000)
    assert.match(await page.getByText(/15 万模拟金已到账/).textContent(), /节俭地花/)
    await shot(page, 'mobile-wallet')
    await press(page, '确认分法', 'surface')
    assert.equal(await page.getByTestId('scene').getAttribute('data-scene'), 'supper')
    await shot(page, 'mobile-shop')
    await send(page, '我想要晚餐和专属服务，今晚就想有人替我安排。', 'depth')
    await send(page, '今天只想犒劳自己，想在晚餐里放松一下。', 'depth-check')
    await press(page, '对，照这句记', 'decision')
    await send(page, '从即时快乐袋买下')
    assert.match(await proposal(page).textContent(), /6,800/)
    await press(page, '确认这次决定', 'review')
    await assertWallet(page, 143200)
    assert.equal(money(await page.getByTestId('pocket-joy').textContent()), 23200)
    await send(page, '这一晚的确让我觉得被照顾了。', 'review')
    await press(page, '下一张价签', 'surface')

    assert.equal(await page.getByTestId('scene').getAttribute('data-scene'), 'energy')
    await send(page, '想知道付费训练可以提供什么专业反馈。', 'depth')
    await send(page, '我想以后每天下班后都有余力活动，长期保持这个习惯。', 'depth-check')
    await press(page, '对，照这句记', 'vision-invite')
    await press(page, '去生活预演所', 'vision-name')
    await send(page, '我想叫它下班还有一点余力。', 'vision-routine')
    await send(page, '晚饭后到楼下散步，回家再休息。', 'vision-resources')
    const visionSource = await currentReply(page).getAttribute('data-source')
    await send(page, '暂停', 'vision-resources')
    await page.reload()
    await at(page, 'vision-resources')
    await press(page, '继续上次对话', 'vision-resources')
    await send(page, '我已经有一双舒服的鞋，先试试楼下的路。', 'vision-plan')
    await send(page, '从周四晚饭后开始试。', 'vision-preview')
    assert.equal(await page.locator('.rf-vision ol li').count(), 7)
    assert.equal(await page.locator('.rf-acts article').count(), 3)
    await shot(page, 'mobile-vision')
    await send(page, '夜晚下雨就改成在家轻轻走一走。', 'vision-budget')
    assert.match(await page.locator('.rf-acts').textContent(), /下雨/)
    await press(page, '先用零元方案', 'vision-memory')
    await press(page, '只在本局记住', 'decision')
    await send(page, '选零元先试七天')
    await press(page, '确认这次决定', 'review')
    await assertWallet(page, 143200)
    await press(page, '下一张价签', 'surface')

    assert.equal(await page.getByTestId('scene').getAttribute('data-scene'), 'world')
    await skipReasons(page)
    await send(page, '用长期意愿账户买下')
    await proposal(page).and(page.locator('[data-kind="transfer"]')).waitFor()
    assert.match(await proposal(page).textContent(), /节俭预算 → 长期意愿账户 ¥36,000/)
    await press(page, '确认转袋', 'decision')
    await assertWallet(page, 143200)
    await proposal(page).and(page.locator('[data-kind="choice"]')).waitFor()
    assert.match(await proposal(page).textContent(), /24,000.*72,000.*96,000/s)
    await press(page, '确认这次决定', 'review')
    await assertWallet(page, 47200)
    assert.equal(money(await page.getByTestId('wallet-locked').textContent()), 72000)
    await shot(page, 'mobile-travel-locked')
    await press(page, '下一张价签', 'surface')
    await skipReasons(page)
    await send(page, '先放回')
    await press(page, '确认这次决定', 'review')
    await press(page, '下一张价签', 'surface')
    assert.equal(await page.getByTestId('wallet-locked').count(), 0)
    await assertWallet(page, 47200)
    await openMenu(page, '记录')
    await dialog(page).waitFor()
    assert.match(await dialog(page).textContent(), /环球旅行尾款/)
    assert.equal(await dialog(page).getByText('开局模拟资金', { exact: true }).count(), 1)
    await shot(page, 'mobile-ledger')
    assert.deepEqual(failures, [])
    result.push({ route: 'mobile-main', initialSource, visionSource, spend: 102800, available: 47200, stages: ['opening','purchase','vision','travel','settled-tail'], errors: failures })
  } finally { await context.close() }
}

async function desktopAndCompact() {
  for (const [width, height, name] of [[1440, 900, 'desktop'], [320, 640, 'compact']]) {
    const { context, page, failures } = await contextFor(width, height)
    try {
      await page.evaluate(() => document.fonts.ready)
      assert.equal(await page.getByRole('textbox', { name: '说说你想要什么' }).count(), 0)
      await showInput(page)
      await page.waitForFunction(() => {
        const composer = document.querySelector('#reflection-input')
        if (!composer) return false
        const rect = composer.getBoundingClientRect()
        const top = visualViewport?.offsetTop ?? 0
        const bottom = top + (visualViewport?.height ?? innerHeight)
        return rect.height >= 40 && rect.top >= top && rect.bottom <= bottom
      }, undefined, { timeout: 5_000 })
      await shot(page, name + '-entry')
      await skipOpening(page)
      assert.equal(await page.locator('.rf-quick button').count(), 3)
      await shot(page, name + '-choices')
      await press(page, '看购买方案', 'decision')
      assert.equal(await proposal(page).getAttribute('data-kind'), 'choice')
      await assertWallet(page, 150000)
      await press(page, '取消提案', 'decision')
      await press(page, '明天再看', 'decision')
      await press(page, '确认这次决定', 'review')
      await page.reload()
      await at(page, 'review')
      await assertWallet(page, 150000)
      await openMenu(page, '记录')
      await dialog(page).getByText('完整对话', { exact: true }).waitFor()
      await shot(page, name + '-records')
      await dialog(page).getByRole('button', { name: '关闭记录' }).click()
      await send(page, '今日一案', 'surface')
      assert.match(await stage(page).locator('header').first().textContent(), /今日一案/)
      await assertWallet(page, 150000)
      assert.deepEqual(failures, [])
      result.push({ route: name, viewport: [width, height], openingSkippedButConfirmed: true, quoteInOneTap: true, composerOnDemand: true, deferredNoCharge: true, restored: true, dailyWalletUnchanged: true, errors: failures })
    } finally { await context.close() }
  }
}

try {
  await travelAndVision()
  await desktopAndCompact()
  await playFirst()
  await previewToWallet()
  const livePassed = models.length >= 3 && models.every(item => /deepseek/i.test(item.model))
    && result[0]?.initialSource === 'model' && result[0]?.visionSource === 'model'
  const receipt = { requiredLiveModel: requireModel, livePassed, at: new Date().toISOString(), origin, results: result, modelResponses: [...new Map(models.map(model => [model.responseId, model])).values()] }
  if (output) await writeFile(join(output, 'browser-receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
  console.log(JSON.stringify(receipt))
  if (requireModel) assert.ok(livePassed, 'DeepSeek generation receipts missing on the opening and vision routes')
} finally { await browser.close() }
