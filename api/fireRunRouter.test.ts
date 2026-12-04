import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { quoteScene } from '../contracts/pricing'
import { buildFireRunRouter, fireRunRouter } from './fireRunRouter'
import { generateNextScenes } from './generative/director'
import { makeOfflineScene } from './generative/offline'

vi.mock('./lib/env', () => ({ env: { databaseUrl: '' } }))
vi.mock('./generative/director', () => ({ generateNextScenes: vi.fn(), generateRoleReplies: vi.fn() }))
vi.mock('./generative/voice', () => ({ warmSpeech: vi.fn() }))

let directory: string

function caller(router = buildFireRunRouter(true)) {
  return router.createCaller({ req: new Request('http://localhost'), resHeaders: new Headers() })
}

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'fire-eyes-run-test-'))
  vi.stubEnv('FIRE_LOCAL_RUN_DIR', directory)
  vi.mocked(generateNextScenes).mockReset()
  vi.mocked(generateNextScenes).mockImplementation(async (seed, chapter, count) => ({
    scenes: Array.from({ length: count }, (_, index) => ({
      ...makeOfflineScene(seed, chapter + index), generationMode: 'ai',
    })),
    notice: null,
  }))
})

afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(directory, { recursive: true, force: true })
})

describe('开局、订单和续玩', () => {
  it('线上旧入口不能绕过新版领款对话创建钱包', async () => {
    await expect(caller(fireRunRouter).create({})).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('先提供三件定稿案例，完成后才后台准备下两章', async () => {
    const api = caller()
    const initial = await api.create({ playMode: 'casebook' })
    const runId = initial.state.id
    expect(initial.persistence).toBe('local')
    expect(initial.state.casebook).toMatchObject({ id: 'starter', totalCases: 3, completedCases: 0 })
    expect([initial.state.currentScene, ...initial.state.queue].map((scene) => scene.caseInfo?.topic)).toEqual(['total', 'upsell', 'renewal'])
    expect(initial.state.currentScene.cast[0].line).toContain('窗口自提')
    expect(quoteScene(initial.state.currentScene).totalCommitment).toBe(19)
    expect((await api.prefetch({ runId })).state.revision).toBe(initial.state.revision)
    expect(generateNextScenes).not.toHaveBeenCalled()

    let state = initial.state
    for (const index of [1, 2, 3]) {
      state = (await api.act({ runId, type: 'skip', channel: 'click', sceneId: state.currentScene.id, actionId: `first-${index}` })).state
      expect(state.casebook?.completedCases).toBe(index)
      expect(state.feedback?.decision).toMatchObject({ type: 'skip', amount: 0 })
    }
    expect(state.chapter).toBe(4)
    expect(state.combo).toBe(0)
    const next = await api.prefetch({ runId })
    expect(generateNextScenes).toHaveBeenCalledWith(state.seed, 5, 2, expect.any(Array))
    expect(next.state.queue.map((scene) => scene.chapter)).toEqual([5, 6])
    const end = await api.act({ runId, type: 'end', channel: 'click', actionId: 'view-ledger' })
    expect(end.summary).toMatchObject({ paid: 0, outstanding: 0, grossYears: 0, disposableYears: 0 })
  })

  it('模型回包挂起时仍可完成入门案，并发预热只调用模型一次', async () => {
    const api = caller()
    const initial = await api.create({ playMode: 'casebook' })
    const runId = initial.state.id
    const first = await api.act({ runId, type: 'skip', channel: 'click', sceneId: initial.state.currentScene.id })
    const second = await api.act({ runId, type: 'skip', channel: 'click', sceneId: first.state.currentScene.id })

    let complete!: () => void
    vi.mocked(generateNextScenes).mockImplementationOnce((seed, chapter, count) => new Promise(resolve => {
      complete = () => resolve({
        scenes: Array.from({ length: count }, (_, index) => ({
          ...makeOfflineScene(seed, chapter + index), generationMode: 'ai',
        })),
        notice: null,
      })
    }))
    const firstPrefetch = api.prefetch({ runId })
    const secondPrefetch = api.prefetch({ runId })
    await vi.waitFor(() => expect(generateNextScenes).toHaveBeenCalledTimes(1))

    const third = await api.act({ runId, type: 'skip', channel: 'click', sceneId: second.state.currentScene.id })
    expect(third.state.casebook?.completedCases).toBe(3)
    expect(third.state.currentScene).toMatchObject({ chapter: 4, generationMode: 'offline' })
    complete()
    const [prepared, shared] = await Promise.all([firstPrefetch, secondPrefetch])
    expect(generateNextScenes).toHaveBeenCalledTimes(1)
    expect(prepared.state.queue.map(scene => scene.chapter)).toEqual([5])
    expect(shared.state).toEqual(prepared.state)
  })

  it('同一动作并发、重试与重载只入账一次，拒绝旧商品的不同动作', async () => {
    const api = caller()
    const initial = await api.create({ mode: 'offline', playMode: 'casebook' })
    const runId = initial.state.id
    const sceneId = initial.state.currentScene.id
    const purchase = { runId, sceneId, actionId: 'first-buy', channel: 'click', type: 'buy', upsellIds: [] as string[] } as const
    const results = await Promise.all([api.act({ ...purchase, upsellIds: [] }), api.act({ ...purchase, upsellIds: [] })])
    expect(results.map((result) => result.state.orders.length)).toEqual([1, 1])
    expect(results[0].state.orders[0].amount).toBe(19)
    expect(results[1].state.chapter).toBe(2)
    expect(results[1].state.feedback?.purchasedScene?.id).toBe(sceneId)
    await expect(api.act({ ...purchase, actionId: 'different' })).rejects.toMatchObject({ code: 'CONFLICT' })
    await expect(api.act({ ...purchase, type: 'skip' })).rejects.toMatchObject({ code: 'CONFLICT' })

    const file = JSON.parse(await readFile(join(directory, `${runId}.json`), 'utf8'))
    expect(file.feedback.purchasedScene.id).toBe(sceneId)
    vi.resetModules()
    const { fireRunRouter: restartedRouter } = await import('./fireRunRouter')
    const restoredApi = caller(restartedRouter)
    const restored = await restoredApi.get({ runId })
    expect(restored.persistence).toBe('local')
    expect(restored.state.orders).toEqual(results[0].state.orders)
    await expect(restoredApi.act({ ...purchase })).resolves.toMatchObject({ state: { chapter: 2 } })
  })

  it('后续扣费随章节入账，并可由反馈追到原订单', async () => {
    const api = caller()
    const first = await api.create({ mode: 'offline', playMode: 'casebook', replayCaseId: 'cinema-renewal-v1' })
    const runId = first.state.id
    expect(first.state.casebook?.totalCases).toBe(1)
    expect(quoteScene(first.state.currentScene).totalCommitment).toBe(97)
    const buy = await api.act({ runId, sceneId: first.state.currentScene.id, actionId: 'open', channel: 'click', type: 'buy' })
    const order = buy.state.orders[0]
    expect(buy.state.futureCharges.map(({ orderId, dueChapter }) => [orderId, dueChapter])).toEqual([[order.id, 3], [order.id, 5]])
    const skip = await api.act({ runId, sceneId: buy.state.currentScene.id, actionId: 'next', channel: 'click', type: 'skip' })
    const due = skip.state.feedback?.decision?.dueCharges[0]
    expect(due).toMatchObject({ orderId: order.id, sceneId: order.sceneId, chapter: 3, amount: -39 })
    expect(skip.state.history.at(-1)).toEqual(due)
    expect((await api.get({ runId })).state.paid).toBe(58)
  })

  it('每日固定日期可重放相同条款，无限模式仍可独立进入', async () => {
    const api = caller()
    const options = { playMode: 'casebook', casebookId: 'daily', casebookDate: '2026-12-04' } as const
    const first = await api.create(options)
    const replay = await api.create(options)
    expect(first.state.id).not.toBe(replay.state.id)
    expect(first.state.currentScene).toEqual(replay.state.currentScene)
    expect(replay.state.casebook).toMatchObject({ date: '2026-12-04', totalCases: 1 })
    const infinite = await api.create({ playMode: 'infinite' })
    expect(infinite.state.playMode).toBe('infinite')
    expect(infinite.state.casebook).toBeUndefined()
    expect(infinite.state.currentScene.caseInfo).toBeUndefined()
    await expect(api.create({ casebookId: 'daily', casebookDate: '2026-02-30' })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    await expect(api.create({ playMode: 'casebook', replayCaseId: 'missing-case' })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    expect(generateNextScenes).not.toHaveBeenCalled()
  })

  it('存储不可写时返回内存状态，存储恢复后同一局可正常写盘', async () => {
    const blocker = join(directory, 'blocked')
    await writeFile(blocker, 'file instead of directory')
    vi.stubEnv('FIRE_LOCAL_RUN_DIR', blocker)
    const api = caller()
    const first = await api.create({ mode: 'offline', playMode: 'casebook' })
    expect(first.persistence).toBe('memory')
    expect((await api.get({ runId: first.state.id })).persistence).toBe('memory')
    const recovered = join(directory, 'recovered')
    await mkdir(recovered)
    vi.stubEnv('FIRE_LOCAL_RUN_DIR', recovered)
    expect((await api.act({
      runId: first.state.id, sceneId: first.state.currentScene.id, actionId: 'save-after-recovery', type: 'skip', channel: 'click',
    })).persistence).toBe('local')
    await expect(readFile(join(recovered, `${first.state.id}.json`), 'utf8')).resolves.toContain('"chapter":2')
  })
})
