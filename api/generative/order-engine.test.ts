import { describe, expect, it } from 'vitest'
import { applyIntent, createInitialRun, getFinalSummary, sceneTotal, suggestionsForScene } from './order-engine'
import { makeOfflineScene } from './offline'
import { OFFLINE_PRODUCT_PROFILES } from './offline-products'
import { AiSceneBatchSchema, toSceneSpec, validateBusinessRules } from './schema'

describe('无限生成订单引擎', () => {
  it('同 seed 可复现，不同 seed 的场景与价格不同', () => {
    expect(makeOfflineScene('alpha', 4)).toEqual(makeOfflineScene('alpha', 4))
    expect(makeOfflineScene('alpha', 4).id).not.toBe(makeOfflineScene('beta', 4).id)
    expect(JSON.stringify(makeOfflineScene('alpha', 4))).not.toBe(JSON.stringify(makeOfflineScene('beta', 4)))
  })

  it('快捷回复绑定当前商品而不是通用模板', () => {
    const scene = makeOfflineScene('quick-reply', 2)
    const suggestions = suggestionsForScene(scene)
    const short = scene.productName.slice(0, 12)
    expect(suggestions).toHaveLength(5)
    expect(suggestions.slice(1, -1).every((item) => item.includes(short))).toBe(true)
    expect(suggestions.some((item) => item === `${short}值得夸吗？`)).toBe(false)
  })

  it('点击、文字和语音使用同一个订单规则', () => {
    const results = ['click', 'text', 'voice'] as const
    for (const channel of results) {
      const state = createInitialRun('run', 'same-seed', 6000)
      const expected = sceneTotal(state.currentScene)
      applyIntent(state, { runId: state.id, type: 'buy', channel })
      expect(state.orders[0].amount).toBe(expected)
      expect(state.orders[0].channel).toBe(channel)
      expect(state.paid).toBe(expected)
      expect(state.combo).toBe(1)
      expect(state.chapter).toBe(2)
    }
  })

  it('现金不足时继续使用信用，不中断消费流程', () => {
    const state = createInitialRun('run', 'credit', 10)
    applyIntent(state, { runId: state.id, type: 'buy', channel: 'click' })
    expect(state.cash).toBe(0)
    expect(state.creditUsed).toBeGreaterThan(0)
    expect(state.status).toBe('shopping')
  })

  it('订阅与分期在到期章节入账，终局保留未到期承诺', () => {
    const state = createInitialRun('run', 'charges', 6000)
    state.currentScene = makeOfflineScene('charges', 3)
    state.chapter = 3
    const installmentScene = makeOfflineScene('charges', 4)
    state.queue = [installmentScene, makeOfflineScene('charges', 5)]
    const upcoming = state.currentScene.futureCharges.length
    expect(upcoming).toBeGreaterThan(0)
    applyIntent(state, { runId: state.id, type: 'buy', channel: 'click' })
    const beforeDue = state.futureCharges.length
    applyIntent(state, { runId: state.id, type: 'buy', channel: 'click' })
    expect(state.futureCharges.length).toBe(beforeDue + installmentScene.futureCharges.length - 1)
    expect(state.history.some((item) => item.action === '订阅续费' || item.action === '分期扣款')).toBe(true)
    const summary = getFinalSummary(state)
    expect(summary.totalCommitment).toBeCloseTo(summary.paid + summary.outstanding)
  })

  it('终局按名义工资和可支配收入分别换算', () => {
    const state = createInitialRun('run', 'ending', 6000)
    state.paid = 72000
    state.creditUsed = 30000
    state.futureCharges = [{ id: 'left', label: '剩余款', amount: 36000, dueChapter: 99, kind: 'installment' }]
    applyIntent(state, { runId: state.id, type: 'end', channel: 'click' })
    const summary = getFinalSummary(state)
    expect(summary.totalCommitment).toBe(108000)
    expect(summary.grossYears).toBe(1.5)
    expect(summary.disposableYears).toBeCloseTo(108000 / (6000 * 0.35 * 12))
    expect(state.status).toBe('settled')
  })

  it('读到旧队列里的重复章节时继续下一章，不让相同商品档案和角色重播', () => {
    const state = createInitialRun('run-stale-queue', 'stale-queue', 6000)
    const [second, third] = state.queue
    state.queue = [state.currentScene, second, second, third]
    applyIntent(state, { runId: state.id, type: 'skip', channel: 'click' })
    expect(state.currentScene.id).toBe(second.id)
    expect(state.currentScene.chapter).toBe(2)
    expect(state.queue.map((scene) => scene.id)).toEqual([third.id])
    applyIntent(state, { runId: state.id, type: 'skip', channel: 'click' })
    expect(state.currentScene.id).toBe(third.id)
    expect(state.currentScene.chapter).toBe(3)
  })

  it('连续 100 章仍能生成、下单并保持金额一致', () => {
    const state = createInitialRun('run-100', 'long-run', 6000)
    const ids = new Set<string>()
    for (let index = 0; index < 100; index++) {
      const amount = sceneTotal(state.currentScene)
      applyIntent(state, { runId: state.id, type: 'buy', channel: index % 3 === 0 ? 'voice' : index % 2 ? 'text' : 'click' })
      ids.add(state.orders.at(-1)!.sceneId)
      expect(state.paid).toBeGreaterThanOrEqual(amount)
      expect(Number.isFinite(state.cash)).toBe(true)
      expect(Number.isFinite(state.creditUsed)).toBe(true)
    }
    expect(ids.size).toBe(100)
    expect(state.orders).toHaveLength(100)
    expect(state.chapter).toBe(101)
    expect(getFinalSummary(state).totalCommitment).toBeGreaterThan(0)
  })
})

describe('AI 场景业务校验', () => {
  it('批量场景允许不同人格与情绪角色', () => {
    const parsed = AiSceneBatchSchema.parse({ scenes: [{
      title: '温暖保温杯', salesPitch: '冬天刚刚好', productName: '森林绿保温杯', category: 'live',
      visualKey: 'cup', basePrice: 29, shipping: 6, discount: 0, upsells: [], futureCharges: [],
      productProfile: OFFLINE_PRODUCT_PROFILES.居家咖啡角,
      cast: [{ roleId: 'father', line: '先想清楚再买', emotion: 'stern' }, { roleId: 'friend', line: '喜欢也别忘了照顾自己', emotion: 'soft' }],
      emotionalReward: '随时有口热水', ctaLabel: '就它了',
    }] })
    expect(parsed.scenes[0].cast[0].emotion).toBe('stern')
    expect(parsed.scenes[0].cast[1].emotion).toBe('soft')
  })

  it('拒绝真实品牌和过去到期的费用', () => {
    const valid = {
      title: '温暖保温杯', salesPitch: '冬天刚刚好', productName: '森林绿保温杯', category: 'live' as const,
      visualKey: 'cup' as const, basePrice: 29, shipping: 6, discount: 0, upsells: [],
      productProfile: OFFLINE_PRODUCT_PROFILES.居家咖啡角,
      futureCharges: [{ id: 'club', label: '会员费', amount: 18, dueChapter: 3, kind: 'subscription' as const }],
      cast: [{ roleId: 'merchant', line: '喜欢可以看看' }], emotionalReward: '随时有口热水', ctaLabel: '就它了',
    }
    expect(() => validateBusinessRules(toSceneSpec(valid, 'valid', 1))).not.toThrow()
    expect(() => validateBusinessRules(toSceneSpec({ ...valid, productName: '星巴克杯子' }, 'invalid', 1))).toThrow()
    expect(() => validateBusinessRules(toSceneSpec({ ...valid, futureCharges: [{ ...valid.futureCharges[0], dueChapter: 1 }] }, 'invalid', 1))).toThrow()
  })

  it('程序拒绝模型给出不符合当前章节的标价', () => {
    const first = makeOfflineScene('price-bounds', 1)
    expect(() => validateBusinessRules({ ...first, basePrice: 500 })).not.toThrow()
    expect(() => validateBusinessRules({ ...first, basePrice: 501 })).toThrow('chapter budget')
    expect(() => validateBusinessRules({
      ...first, basePrice: 29, futureCharges: [{ id: 'expensive', label: '虚构续费', amount: 1500, dueChapter: 2, kind: 'subscription' }],
    })).toThrow('Order commitment is outside the chapter budget')
    expect(makeOfflineScene('price-bounds', 1, 'learn')).toMatchObject({ category: 'learn', chapter: 1, generationMode: 'offline' })
    expect(() => validateBusinessRules({ ...first, chapter: 7, basePrice: 2_999 })).toThrow('chapter budget')
    expect(() => validateBusinessRules({ ...first, chapter: 16, basePrice: 1_000_001 })).toThrow('chapter budget')
  })
})
