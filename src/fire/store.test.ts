import { describe, expect, it } from 'vitest'
import { defaultShopSession, FIRE_EVENTS, getFireSummary } from './content'
import { FireStore } from './store'
import type { FireEvent } from './types'

function newGame(): FireStore {
  const store = new FireStore(false)
  store.startNew()
  return store
}

function continueFeedback(store: FireStore): void { store.continueAfterFeedback() }

function chooseSafe(store: FireStore, event: FireEvent): void {
  if (event.kind !== 'trap') { store.completeNonTrap(); return }
  switch (event.trap) {
    case 'membership': store.updateShop({ club: false }); store.completeTrap('buy'); break
    case 'thermos': store.updateShop({ selectedPlan: 'single', club: false }); store.completeTrap('buy'); break
    case 'installment': store.completeTrap('full'); break
    case 'coat': store.completeTrap('skip'); break
    case 'course': store.completeTrap('trial-course'); break
    case 'quiz': store.completeTrap('skip'); break
    case 'honest': store.completeTrap('skip'); break
  }
}

function advanceTo(store: FireStore, eventId: string): FireEvent {
  for (let guard = 0; guard < 60; guard++) {
    const event = store.getNextEvent()!
    if (!event) throw new Error(`No event before ${eventId}`)
    if (event.id === eventId) return event
    chooseSafe(store, event)
    continueFeedback(store)
  }
  throw new Error(`Could not reach ${eventId}`)
}

describe('火眼金睛订单规则', () => {
  it('默认会员试用会踩坑并在后面续费，取消默认勾选则不会', () => {
    const falling = newGame()
    falling.completeTrap('buy')
    expect(falling.getActiveBranch()!.outcomes['trial-02'].fell).toBe(true)
    expect(falling.getActiveBranch()!.records.at(-1)?.after).toBeCloseTo(5999.99)
    continueFeedback(falling)
    falling.completeNonTrap(); continueFeedback(falling)
    expect(falling.getNextEvent()?.id).toBe('renewal-04')
    falling.completeNonTrap()
    expect(falling.getActiveBranch()!.records.at(-1)?.after).toBeCloseTo(5624.99)

    const clean = newGame()
    clean.updateShop({ club: false })
    clean.completeTrap('buy')
    expect(clean.getActiveBranch()!.outcomes['trial-02'].fell).toBe(false)
    continueFeedback(clean)
    clean.completeNonTrap(); continueFeedback(clean)
    expect(clean.getNextEvent()?.id).toBe('trial-clean-04')
  })

  it('看过续费条款仍订阅是知情选择，不记为踩坑', () => {
    const store = newGame()
    store.updateShop({ openedTerms: true })
    store.completeTrap('buy')
    expect(store.getActiveBranch()!.outcomes['trial-02'].spotted).toBe(true)
    expect(store.getSnapshot().feedback?.voiceKey).toBe('fire-trial-aware')
  })

  it('保温杯单买 35 元，未看省卡会踩坑，取消后安全', () => {
    const falling = newGame()
    advanceTo(falling, 'thermos-06')
    falling.updateShop({ selectedPlan: 'single', club: true, openedTerms: false })
    falling.completeTrap('buy')
    expect(falling.getActiveBranch()!.outcomes['thermos-06'].amount).toBe(-35)
    expect(falling.getActiveBranch()!.outcomes['thermos-06'].fell).toBe(true)

    const safe = newGame()
    advanceTo(safe, 'thermos-06')
    safe.updateShop({ selectedPlan: 'single', club: false })
    safe.completeTrap('buy')
    expect(safe.getActiveBranch()!.outcomes['thermos-06'].spotted).toBe(true)
    expect(safe.getActiveBranch()!.outcomes['thermos-06'].voiceKey).toBe('fire-thermos-single-aware')
  })

  it('保温杯凑单实付 39.10 元，比较总账后按需要购买不算踩坑', () => {
    const store = newGame()
    advanceTo(store, 'thermos-06')
    store.updateShop({ selectedPlan: 'bundle', donation: true, compared: true, openedTerms: true, needsExtras: true, club: true })
    store.completeTrap('buy')
    const outcome = store.getActiveBranch()!.outcomes['thermos-06']
    expect(outcome.amount).toBeCloseTo(-39.1)
    expect(outcome.choice).toBe('bundle-club')
    expect(outcome.spotted).toBe(true)
    expect(outcome.summary).toContain('39.10')
  })

  it('分期总价 708 元，后续出现第二期；一次性购买为 299 元', () => {
    const installments = newGame()
    advanceTo(installments, 'installment-09')
    installments.completeTrap('buy')
    expect(installments.getActiveBranch()!.outcomes['installment-09'].fell).toBe(true)
    continueFeedback(installments)
    advanceTo(installments, 'installment-second-16')
    installments.completeNonTrap()
    expect(installments.getActiveBranch()!.records.at(-1)?.amount).toBe(-59)

    const full = newGame()
    advanceTo(full, 'installment-09')
    full.completeTrap('full')
    expect(full.getActiveBranch()!.outcomes['installment-09'].amount).toBe(-299)
    expect(full.getActiveBranch()!.outcomes['installment-09'].spotted).toBe(true)
  })

  it('外套倒计时可查证，知情购买与盲买有不同结果', () => {
    const store = newGame()
    advanceTo(store, 'coat-12')
    store.updateShop({ checkedHistory: true })
    store.completeTrap('buy')
    expect(store.getActiveBranch()!.outcomes['coat-12'].spotted).toBe(true)
    continueFeedback(store)
    advanceTo(store, 'coat-reset-15')
    store.completeNonTrap()
    expect(store.getSnapshot().feedback?.body).toContain('这两件会自己下蛋')
  })

  it('课程包按实际八次计算，单次与整包各有合理路线', () => {
    const packageStore = newGame()
    advanceTo(packageStore, 'course-18')
    packageStore.completeTrap('buy')
    expect(packageStore.getActiveBranch()!.outcomes['course-18'].fell).toBe(true)
    continueFeedback(packageStore)
    advanceTo(packageStore, 'course-review-22')
    packageStore.completeNonTrap()
    expect(packageStore.getSnapshot().feedback?.body).toContain('每次 120 元')

    const single = newGame()
    advanceTo(single, 'course-18')
    single.completeTrap('single-course')
    expect(single.getActiveBranch()!.outcomes['course-18'].amount).toBe(-800)
    expect(single.getActiveBranch()!.outcomes['course-18'].spotted).toBe(true)
  })

  it('换答案重测后仍买礼盒算知情选择', () => {
    const store = newGame()
    advanceTo(store, 'quiz-21')
    store.updateShop({ answerSet: 1, quizReplays: 0 })
    store.completeTrap('buy')
    expect(store.getActiveBranch()!.outcomes['quiz-21'].fell).toBe(true)

    const aware = newGame()
    advanceTo(aware, 'quiz-21')
    aware.updateShop({ answerSet: 2, quizReplays: 1 })
    aware.completeTrap('buy')
    expect(aware.getActiveBranch()!.outcomes['quiz-21'].spotted).toBe(true)
  })

  it('透明好价可以直接买，不会把消费本身判成陷阱', () => {
    const store = newGame()
    advanceTo(store, 'honest-28')
    store.completeTrap('buy')
    expect(store.getActiveBranch()!.outcomes['honest-28'].spotted).toBe(true)
    continueFeedback(store)
    expect(store.getSnapshot().screen).toBe('settlement')
    const summary = getFireSummary(store.getActiveBranch()!)
    expect(summary.trapCount).toBe(7)
    expect(summary.spottedCount).toBe(7)
    expect(summary.title).toBe('火眼金睛')
  })

  it('回溯保留旧分支，并从目标事件重排后续', () => {
    const store = newGame()
    store.completeTrap('buy')
    continueFeedback(store)
    const oldBranch = store.getActiveBranch()!
    const oldId = oldBranch.id
    store.openRewind()
    store.rewindTo('trial-02')
    const next = store.getActiveBranch()!
    expect(next.id).not.toBe(oldId)
    expect(next.parentId).toBe(oldId)
    expect(next.outcomes['trial-02']).toBeUndefined()
    expect(next.records.at(-1)?.after).toBe(6000)
    expect(store.getSnapshot().branches.find((branch) => branch.id === oldId)?.outcomes['trial-02'].fell).toBe(true)
  })

  it('全部安全路线可完成，固定支出与可选消费分开统计', () => {
    const store = newGame()
    advanceTo(store, 'honest-28')
    store.completeTrap('buy')
    continueFeedback(store)
    const branch = store.getActiveBranch()!
    const summary = getFireSummary(branch)
    expect(branch.status).toBe('settled')
    expect(summary.fallCount).toBe(0)
    expect(summary.spottedCount).toBe(7)
    expect(summary.balance).toBeCloseTo(1576.99)
    expect(summary.optionalSpend).toBeCloseTo(523.01)
  })

  it('事件、图片和音效路径完整', () => {
    expect(FIRE_EVENTS.filter((event) => event.kind === 'trap')).toHaveLength(7)
    for (const event of FIRE_EVENTS) {
      expect(event.image.startsWith('/products/')).toBe(true)
      expect(event.cue.length).toBeGreaterThan(0)
      expect(defaultShopSession(event.id).eventId).toBe(event.id)
    }
  })
})
