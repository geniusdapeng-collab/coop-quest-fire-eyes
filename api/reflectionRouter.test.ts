import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REFLECTION_CASES, offerQuote } from '../contracts/reflection-catalog'
import { albumThemes, discoveredCases, returnCard, type PlayAction } from '../contracts/reflection-play'
import { DEFAULT_POCKETS, OPENING_BALANCE, type ReflectionView } from '../contracts/reflection'
import { reflectionRouter } from './reflectionRouter'
import { insertRun } from './queries/runs'
import { createInitialRun } from './generative/order-engine'

vi.mock('./lib/env', () => ({ env: { databaseUrl: '' } }))

const caller = reflectionRouter.createCaller({ req: new Request('http://localhost'), resHeaders: new Headers() })
let directory: string
let auth: { sessionId: string; browserKey: string }
const key = () => crypto.randomUUID().replaceAll('-', '') + '.' + crypto.randomUUID().replaceAll('-', '')
const messageId = () => crypto.randomUUID()

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'fire-reflect-test-'))
  vi.stubEnv('FIRE_LOCAL_RUN_DIR', directory)
  vi.stubEnv('OPENAI_COMPATIBLE_API_KEY', '')
  auth = { sessionId: crypto.randomUUID(), browserKey: key() }
})

afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  await rm(directory, { recursive: true, force: true })
})

function input(state: ReflectionView, text?: string, optionId?: string) {
  return { ...auth, expectedRevision: state.revision, messageId: messageId(), text, optionId, proposalId: state.proposal?.id }
}

const say = (state: ReflectionView, text: string) => caller.send(input(state, text))
const click = (state: ReflectionView, optionId: string) => caller.send(input(state, undefined, optionId))
const play = (state: ReflectionView, action: PlayAction) => caller.play({ ...auth, expectedRevision: state.revision, action })

async function enroll() {
  let state = await caller.open(auth)
  state = await click(state, 'skip')
  state = await click(state, 'open-blank')
  state = await click(state, 'confirm')
  return click(state, 'confirm')
}

async function skipDepth(state: ReflectionView) {
  state = await click(state, 'product')
  return click(state, 'skip')
}

async function nextFromSkip(state: ReflectionView) {
  state = await skipDepth(state)
  state = await say(state, '放回')
  state = await click(state, 'confirm')
  return click(state, 'skip')
}

describe('平行世界对话与模拟钱袋', () => {
  it('两轮之后才可确认领用，跳过不发钱，重复及并发只写一笔', async () => {
    let state = await caller.open(auth)
    expect(state.stage).toBe('entry')
    expect(state.scene).toBeUndefined()
    expect(state.wallet).toBeUndefined()
    expect(state).not.toHaveProperty('ownerHash')
    await expect(caller.send(input(state, undefined, 'confirm'))).rejects.toMatchObject({ code: 'CONFLICT' })
    const duplicate = await caller.open(auth)
    expect(duplicate.revision).toBe(state.revision)
    state = await say(state, '下班后想被照顾，也想吃点好的')
    expect(state.stage).toBe('entry-check')
    expect(state.reply.source).toBe('fallback')
    expect(state.wallet).toBeUndefined()
    state = await say(state, '对，我是想被照顾')
    expect(state.stage).toBe('funding')
    expect(state.wallet).toBeUndefined()
    state = await say(state, '跳过')
    expect(state.paused).toBe(true)
    expect(state.wallet).toBeUndefined()
    state = await click(state, 'resume')
    const request = input(state, undefined, 'confirm')
    const outcomes = await Promise.all([caller.send(request), caller.send(request)])
    expect(outcomes[0].wallet?.unassigned).toBe(OPENING_BALANCE)
    expect(outcomes[1].receipts.filter(item => item.kind === 'grant')).toHaveLength(1)
    expect(outcomes[1].reply.text).toContain('节俭地花')
    const disk = JSON.parse(await readFile(join(directory, auth.sessionId + '.json'), 'utf8'))
    expect(disk.wallet.grantReceipt).toBe(request.messageId)
    expect(disk.ownerHash).not.toBe(auth.browserKey)
    await expect(caller.send({ ...request, optionId: undefined, text: '确认' })).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('开局与对话只有原浏览器能读，临时持久化失效不能冒充发钱', async () => {
    let state = await caller.open(auth)
    const other = { ...auth, browserKey: key() }
    await expect(caller.get(other)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(caller.history(other)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(caller.open(other)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    state = await click(state, 'skip')
    state = await click(state, 'open-blank')
    const req = input(state, undefined, 'confirm')
    const blocker = join(directory, 'not-a-directory')
    await writeFile(blocker, 'file')
    vi.stubEnv('FIRE_LOCAL_RUN_DIR', blocker)
    await expect(caller.send(req)).rejects.toBeDefined()
    vi.stubEnv('FIRE_LOCAL_RUN_DIR', directory)
    expect((await caller.get(auth)).wallet).toBeUndefined()
    await expect(caller.send(req)).resolves.toMatchObject({ wallet: { credited: OPENING_BALANCE } })
  })

  it('改分、购买和放回先复述准确卡片，旧确认、负数和不确定决定不能生效', async () => {
    let state = await caller.open(auth)
    state = await click(state, 'skip')
    state = await click(state, 'open-blank')
    state = await click(state, 'confirm')
    state = await say(state, '节俭五万，长期七万，即时三万')
    expect(state.proposal).toMatchObject({ kind: 'budget', distribution: { care: 5_000_000, future: 7_000_000, joy: 3_000_000 } })
    state = await click(state, 'confirm')
    state = await say(state, '今晚想吃好点，有人帮我安排就好')
    expect(state.stage).toBe('depth')
    state = await say(state, '今天想犒劳一下')
    expect(state.motive?.status).toBe('proposed')
    state = await click(state, 'accept')
    state = await say(state, '从即时快乐袋买下')
    expect(state.proposal).toMatchObject({ kind: 'choice', quote: { now: 680_000 } })
    const oldProposal = state.proposal!.id
    state = await say(state, '对，我先不要买')
    expect(state.wallet?.paid).toBe(0)
    if (state.proposal) state = await click(state, 'cancel')
    state = await say(state, '从即时快乐袋买下')
    state = await caller.send({ ...input(state, '确认'), proposalId: oldProposal })
    expect(state.wallet?.paid).toBe(0)
    state = await say(state, '从即时快乐袋买下')
    state = await click(state, 'confirm')
    expect(state.wallet?.available.joy).toBe(2_320_000)
    expect(state.stage).toBe('review')
    expect(state.visited).toEqual(['supper'])
    expect(state.receipts.filter(item => item.kind === 'purchase')).toHaveLength(1)
  })

  it('旅行要足额转袋，先付订金、锁定尾款，原订单到期只入账一次', async () => {
    let state = await enroll()
    expect(state.wallet?.available).toEqual(DEFAULT_POCKETS)
    state = await nextFromSkip(state)
    state = await nextFromSkip(state)
    expect(state.scene?.id).toBe('world')
    state = await skipDepth(state)
    state = await say(state, '用长期意愿账户买下')
    expect(state.proposal).toMatchObject({ kind: 'transfer', from: 'care', to: 'future', amount: 3_600_000 })
    expect(state.wallet?.available).toEqual(DEFAULT_POCKETS)
    state = await click(state, 'confirm')
    expect(state.wallet?.available).toEqual({ care: 2_400_000, future: 9_600_000, joy: 3_000_000 })
    expect(state.wallet?.paid).toBe(0)
    expect(state.proposal).toMatchObject({ kind: 'choice', pocket: 'future', quote: { total: 9_600_000 } })
    state = await click(state, 'confirm')
    expect(state.wallet?.paid).toBe(2_400_000)
    expect(state.obligations).toEqual([expect.objectContaining({ amount: 7_200_000, locked: 7_200_000, dueChapter: 5 })])
    state = await click(state, 'skip')
    expect(state.chapter).toBe(4)
    expect(state.obligations).toHaveLength(1)
    state = await nextFromSkip(state)
    expect(state.chapter).toBe(5)
    expect(state.wallet?.paid).toBe(9_600_000)
    expect(state.obligations).toEqual([])
    expect(state.receipts.filter(item => item.kind === 'due')).toHaveLength(1)
    expect(Object.values(state.wallet!.available).reduce((a, b) => a + b, 0)).toBe(5_400_000)
  })

  it('默认袋不足时按差额从两个正确来源划转，余额不足时不提转袋', async () => {
    let state = await caller.open(auth)
    state = await click(state, 'skip')
    state = await click(state, 'open-blank')
    state = await click(state, 'confirm')
    state = await say(state, '节俭二万，长期六万五千，即时六万五千')
    state = await click(state, 'confirm')
    state = await nextFromSkip(state)
    state = await nextFromSkip(state)
    state = await click(state, 'buy')
    expect(state.proposal).toMatchObject({ kind: 'transfer', from: 'future', to: 'care', amount: 6_500_000,
      additional: { from: 'joy', amount: 1_100_000 } })
    expect(state.wallet?.available).toEqual({ care: 2_000_000, future: 6_500_000, joy: 6_500_000 })
    const acknowledgement = input(state, undefined, 'confirm')
    const [first, duplicate] = await Promise.all([caller.send(acknowledgement), caller.send(acknowledgement)])
    expect(first.wallet?.available).toEqual({ care: 9_600_000, future: 0, joy: 5_400_000 })
    expect(duplicate.receipts.filter(row => row.kind === 'transfer')).toHaveLength(1)
    expect(first.wallet?.paid).toBe(0)
    expect(first.proposal).toMatchObject({ kind: 'choice', pocket: 'care', quote: { total: 9_600_000 } })
    state = await click(first, 'confirm')
    state = await say(state, '查看回访')
    const replay = state.reply.options.find(item => item.id.startsWith('replay:'))!
    state = await click(state, replay.id)
    state = await click(state, 'buy')
    expect(state.proposal).toBeUndefined()
    expect(state.reply.text).toContain('所有钱袋合计还差 ¥42,000')
    expect(state.reply.options.map(item => item.id)).toEqual(['alternatives', 'pass', 'delay'])
  })

  it('长期意愿请求进预演，暂停后恢复、改七天三幕、选择零元并忘记', async () => {
    let state = await enroll()
    state = await nextFromSkip(state)
    state = await say(state, '我想看看有没有专业指导')
    state = await say(state, '我希望以后每天下班都还能自在活动，慢慢变成习惯')
    state = await click(state, 'accept')
    expect(state.stage).toBe('vision-invite')
    state = await click(state, 'vision')
    expect(state.reply.role).toBe('生活预演师')
    state = await say(state, '下班还有一点余力')
    state = await say(state, '晚饭后到楼下散步')
    state = await say(state, '暂停')
    expect(state.vision?.phase).toBe('paused')
    state = await caller.get(auth)
    state = await click(state, 'resume')
    expect(state.stage).toBe('vision-resources')
    state = await say(state, '已有舒服的鞋')
    state = await say(state, '从周四晚饭后开始')
    expect(state.vision?.steps).toHaveLength(7)
    expect(Object.keys(state.vision!.acts!)).toHaveLength(3)
    state = await say(state, '夜晚下雨就在家走走')
    expect(state.vision?.acts?.evening).toContain('下雨')
    state = await click(state, 'vision-zero')
    state = await click(state, 'memory-profile')
    expect(state.memory?.scope).toBe('profile')
    state = await say(state, '忘记愿景')
    expect(state.memory).toBeUndefined()
    expect(state.recent.every(turn => !turn.text.includes('下雨'))).toBe(true)
    state = await say(state, '回价签')
    state = await say(state, '选择零元先试七天')
    expect(state.proposal).toMatchObject({ kind: 'choice', choice: 'alternative', quote: { total: 0 } })
    state = await click(state, 'confirm')
    expect(state.wallet?.paid).toBe(0)
  })

  it('延迟不开订单，明天可复查两次决定且回到原场景', async () => {
    const at = Date.parse('2026-12-04T10:00:00+08:00')
    const clock = vi.spyOn(Date, 'now').mockReturnValue(at)
    let state = await enroll()
    state = await skipDepth(state)
    state = await click(state, 'delay')
    state = await click(state, 'confirm')
    expect(state.decisions[0]).toMatchObject({ choice: 'delay', amount: 0, revisitAt: Date.parse('2026-12-05T00:00:00+08:00') })
    state = await click(state, 'skip')
    state = await say(state, '查看回访')
    expect(state.reply.options.some(option => option.id.startsWith('replay:'))).toBe(false)
    clock.mockReturnValue(at + 86_400_000)
    state = await say(state, '查看回访')
    const replay = state.reply.options.find(option => option.id.startsWith('replay:'))!
    state = await click(state, replay.id)
    expect(state.scene?.id).toBe('supper')
    state = await nextFromSkip(state)
    expect(state.scene?.id).toBe('energy')
    expect(state.decisions.filter(item => item.sceneId === 'supper')).toHaveLength(2)
  })

  it('今日一案沿用钱包并回原进度，四种发现才解锁周组合案', async () => {
    let state = await enroll()
    state = await say(state, '本周组合案')
    expect(state.challenge).toBeUndefined()
    state = await say(state, '今日一案')
    expect(state.challenge?.kind).toBe('daily')
    expect(state.wallet?.available).toEqual(DEFAULT_POCKETS)
    state = await nextFromSkip(state)
    expect(state.challenge).toBeUndefined()
    expect(state.scene?.id).toBe('supper')
    for (const _ of [1, 2, 3, 4]) state = await nextFromSkip(state)
    expect(state.visited.length).toBeGreaterThanOrEqual(4)
    state = await say(state, '本周组合案')
    expect(state.challenge).toMatchObject({ kind: 'weekly', queue: expect.any(Array) })
    expect(state.challenge?.queue.length).toBe(2)
    for (const _ of [1, 2, 3]) state = await nextFromSkip(state)
    expect(state.challenge).toBeUndefined()
    expect(state.wallet?.available).toEqual(DEFAULT_POCKETS)
  })

  it('先试玩再开钱包，并发比较只收一枚，重复与跨局沿用发现', async () => {
    let state = await caller.open(auth)
    const tea = { type: 'compare', sceneId: 'supper', answer: 'tea', source: 'preview' } as const
    await expect(play(state, { ...tea, sceneId: 'world' })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    await expect(play(state, { ...tea, answer: 'forged-answer' })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    await expect(play(state, { type: 'equip' })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    await expect(caller.play({ ...auth, browserKey: key(), expectedRevision: state.revision, action: tea })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    const race = await Promise.allSettled([play(state, tea), play(state, tea)])
    expect(race.filter(row => row.status === 'fulfilled')).toHaveLength(1)
    state = await caller.get(auth)
    expect(discoveredCases(state)).toEqual(['supper'])
    expect(state.wallet).toBeUndefined()
    expect(state.receipts).toEqual([])
    state = await play(state, { ...tea, answer: 'doughnut' })
    expect(state.play?.findings.supper).toBe('tea')
    state = await play(state, { type: 'next-preview' })
    state = await play(state, { type: 'compare', sceneId: 'energy', answer: 'seven-days', source: 'preview' })
    state = await play(state, { type: 'equip' })
    expect(discoveredCases(state)).toEqual(['supper', 'energy'])
    expect(state.wallet).toBeUndefined()
    state = await click(state, 'skip')
    state = await click(state, 'open-blank')
    expect(state.stage).toBe('funding')
    await expect(play(state, tea)).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    const clean = await caller.open({ ...auth, sessionId: crypto.randomUUID(), previousSessionId: state.id })
    expect(clean.play?.equipped).toBe(true)
    expect(clean.wallet).toBeUndefined()
    expect(discoveredCases(clean)).toEqual(['supper', 'energy'])
  })

  it('免费三案结束可直达领款，明确确认后接同一张价签，剩下案件不重不漏', async () => {
    let state = await caller.open(auth)
    await expect(play(state, { type: 'start-wallet' })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    for (const [sceneId, answer] of [['supper', 'tea'], ['energy', 'seven-days'], ['world', 'with-tail']]) {
      state = await play(state, { type: 'compare', sceneId, answer, source: 'preview' })
      if (sceneId !== 'world') state = await play(state, { type: 'next-preview' })
    }
    state = await play(state, { type: 'start-wallet' })
    expect(state.stage).toBe('funding')
    expect(state.wallet).toBeUndefined()
    expect(state.receipts).toEqual([])
    expect((await caller.get(auth)).stage).toBe('funding')
    await expect(play(state, { type: 'start-wallet' })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    state = await click(state, 'confirm')
    expect(state.stage).toBe('budget')
    state = await click(state, 'confirm')
    expect(state.scene?.id).toBe('world')
    expect(discoveredCases(state)).toEqual(['supper', 'energy', 'world'])
    const order = []
    while (state.stage !== 'complete') {
      order.push(state.scene?.id)
      state = await click(state, 'pass')
      state = await click(state, 'confirm')
      state = await click(state, 'skip')
    }
    expect(order).toEqual(['world', ...REFLECTION_CASES.map(item => item.id).filter(id => id !== 'world')])
  })

  it('过上海午夜才开放信封，四类主题能补齐并查看首周相册，始终不动余额', async () => {
    const day = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-06T15:59:59Z'))
    let state = await enroll()
    const wallet = structuredClone(state.wallet)
    const tea = { type: 'compare', sceneId: 'supper', answer: 'tea', source: 'case' } as const
    state = await play(state, tea)
    state = await play(state, { type: 'bookmark', sceneId: 'supper' })
    expect(returnCard(state, state.playDay).kind).toBe('daily')
    await expect(play(state, { type: 'finish-album' })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    day.mockReturnValue(Date.parse('2026-12-07T16:01:00Z'))
    state = await caller.get(auth)
    expect(returnCard(state, state.playDay)).toMatchObject({ kind: 'letter', sceneId: 'supper', complete: false })
    state = await play(state, { ...tea, source: 'daily' })
    expect(state.play?.bookmark).toBeUndefined()
    expect(returnCard(state, state.playDay)).toMatchObject({ kind: 'daily', sceneId: 'supper', complete: true })
    await expect(play(state, { ...tea, source: 'daily' })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    for (const [sceneId, answer] of [['energy', 'seven-days'], ['world', 'with-tail'], ['family-photo', 'daily-film']]) {
      state = await play(state, { type: 'compare', sceneId, answer, source: 'album' })
    }
    state = await play(state, { type: 'finish-album' })
    expect(albumThemes(state).every(theme => theme.found)).toBe(true)
    expect(state.play?.albumComplete).toBe(true)
    expect(state.stage).toBe('surface')
    expect(state.wallet).toEqual(wallet)
    expect(state.receipts.map(item => item.kind)).toEqual(['grant', 'budget'])
  })

  it('愿景可以先试一幕并修改，再回原价签，跳过时没有新账目', async () => {
    let state = await enroll()
    state = await click(state, 'direct')
    expect(state.stage).toBe('decision')
    state = await say(state, '放回')
    state = await click(state, 'confirm')
    state = await click(state, 'skip')
    state = await click(state, 'product')
    state = await click(state, 'feel-long')
    state = await click(state, 'accept')
    expect(state.stage).toBe('vision-invite')
    state = await click(state, 'vision-quick')
    expect(state.stage).toBe('vision-preview')
    expect(state.vision?.acts?.evening).toContain('走十分钟')
    expect(state.vision?.steps).toHaveLength(7)
    state = await say(state, '夜晚下雨就在屋里走十分钟')
    expect(state.vision?.acts?.evening).toContain('屋里')
    state = await click(state, 'back')
    expect(state.scene?.id).toBe('energy')
    expect(state.receipts.map(item => item.kind)).toEqual(['grant', 'budget', 'decision'])
    expect(state.wallet?.paid).toBe(0)
  })

  it('旧档一次接管，继续使用旧余款，与新档和他人分开', async () => {
    const legacyId = crypto.randomUUID()
    const legacy = createInitialRun(legacyId, 'import-test', 1234)
    legacy.futureCharges = [{ id: 'existing', label: '原会员续费', amount: 30, dueChapter: 2, kind: 'subscription' }]
    await insertRun(legacy)
    const adopted = await caller.open({ ...auth, legacyRunId: legacyId })
    expect(adopted.id).toBe(legacyId)
    expect(adopted.wallet?.unassigned).toBe(120_400)
    expect(adopted.obligations).toHaveLength(1)
    expect(adopted.receipts.some(item => item.kind === 'grant')).toBe(false)
    auth.sessionId = adopted.id
    await expect(caller.get({ ...auth, browserKey: key() })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect((await click(adopted, 'confirm')).wallet?.credited).toBe(123_400)
  })

  it('十一类虚构场景价格使用整数分，图片和明确的对照方案可用', async () => {
    expect(REFLECTION_CASES).toHaveLength(11)
    expect(new Set(REFLECTION_CASES.map(item => item.id)).size).toBe(11)
    for (const item of REFLECTION_CASES) {
      const offers = [item.product, ...item.alternatives]
      expect(item.alternatives.length).toBeGreaterThan(0)
      for (const offer of offers) expect(Number.isSafeInteger(offerQuote(offer).total)).toBe(true)
      if (item.image) await expect(readFile(join(process.cwd(), 'public', item.image))).resolves.toBeDefined()
    }
    expect(offerQuote(REFLECTION_CASES[2].product)).toMatchObject({ now: 2_400_000, total: 9_600_000 })
  })
})
