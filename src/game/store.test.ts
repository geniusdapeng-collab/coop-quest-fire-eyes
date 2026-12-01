import { describe, expect, it } from 'vitest'
import { getBalance, routeOption } from './model'
import { GameStore } from './store'

function playRoute(route: 'A' | 'B' | 'C' | 'H'): GameStore {
  const store = new GameStore(false)
  store.confirmNewMonth()
  let guard = 0
  while (guard++ < 80) {
    const branch = store.getActiveBranch()!
    if (branch.status === 'settled') break
    const event = store.getNextEvent()
    if (!event) break
    store.choose(event.id, routeOption(route, event))
    if (store.getSnapshot().screen === 'feedback') store.continueAfterFeedback()
  }
  return store
}

function dailyBalances(store: GameStore): number[] {
  const branch = store.getActiveBranch()!
  const result: number[] = []
  let balance = 0
  for (let day = 1; day <= 31; day++) {
    const last = branch.records.filter((record) => record.day === day).at(-1)
    if (last) balance = last.after
    result.push(balance)
  }
  return result
}

describe('6,000 元发薪月固定路线', () => {
  it('A：看海优先，月底 1,360 元并达成双心愿', () => {
    const store = playRoute('A')
    const summary = store.getSummary()!
    expect(summary.balance).toBe(1360)
    expect(summary.ending).toBe('double')
    expect(summary.upgrades).toBe(6)
    expect(summary.attended).toBe(true)
    expect(summary.coat).toBe(false)
  })

  it('B：外套优先，月底 460 元并守住热爱', () => {
    const store = playRoute('B')
    const summary = store.getSummary()!
    expect(summary.balance).toBe(460)
    expect(summary.ending).toBe('grounded')
    expect(summary.coat).toBe(true)
    expect(summary.floorReady).toBe(true)
    expect(summary.seaReady).toBe(false)
  })

  it('C：什么都不买，月底 2,100 元但心愿缺席', () => {
    const store = playRoute('C')
    const summary = store.getSummary()!
    expect(summary.balance).toBe(2100)
    expect(summary.ending).toBe('missed')
    expect(summary.attended).toBe(false)
    expect(summary.upgrades).toBe(0)
  })

  it('H：连续消费在 12 月 20 日触发 70 元现金缺口', () => {
    const store = playRoute('H')
    const branch = store.getActiveBranch()!
    expect(getBalance(branch)).toBe(680)
    expect(branch.ending).toBe('crash')
    expect(branch.settledDay).toBe(20)
    expect(branch.crash?.required).toBe(750)
    expect(branch.crash?.shortfall).toBe(70)
    expect(branch.crash?.remainingMonthDays).toBe(11)
    expect(branch.crash?.items.map((item) => item.amount)).toEqual([400, 350])
  })

  it('A／B／C 的 31 天逐日余额全部符合执行包', () => {
    const expected = {
      A: [6000, 5980, 5630, 5630, 3230, 3090, 3070, 3070, 3070, 2190, 2190, 2190, 2190, 2170, 2170, 2170, 1820, 1800, 1800, 1800, 1800, 1800, 1800, 1400, 1380, 1380, 1380, 1380, 1360, 1360, 1360],
      B: [6000, 5980, 5630, 5630, 3230, 3090, 3070, 3070, 3070, 2190, 2190, 2190, 2190, 2170, 2170, 2170, 1820, 1800, 1800, 1800, 900, 900, 900, 500, 480, 480, 480, 480, 460, 460, 460],
      C: [6000, 6000, 5650, 5650, 3250, 3250, 3250, 3250, 3250, 2850, 2850, 2850, 2850, 2850, 2850, 2850, 2500, 2500, 2500, 2500, 2500, 2500, 2500, 2100, 2100, 2100, 2100, 2100, 2100, 2100, 2100],
    } as const
    for (const route of ['A', 'B', 'C'] as const) expect(dailyBalances(playRoute(route))).toEqual(expected[route])
  })
})

describe('分支回溯与隔离', () => {
  it('B 回到外套回访改不买：新分支 1,360 元，旧分支仍 460 元', () => {
    const store = playRoute('B')
    const oldId = store.getActiveBranch()!.id
    store.openRewind()
    store.rewindTo('coat-follow-21')
    store.choose('coat-follow-21', 'skip')
    store.continueAfterFeedback()
    store.fastForward()
    expect(store.getSummary()!.balance).toBe(1360)
    expect(store.getSummary()!.ending).toBe('double')
    expect(store.getSummary(oldId)!.balance).toBe(460)
    expect(store.getSummary(oldId)!.ending).toBe('grounded')
  })

  it('C 回到演出购票：新分支 1,620 元并改为双心愿', () => {
    const store = playRoute('C')
    store.openRewind()
    store.rewindTo('concert-10')
    store.choose('concert-10', 'buy')
    store.continueAfterFeedback()
    store.fastForward()
    expect(store.getSummary()!.balance).toBe(1620)
    expect(store.getSummary()!.ending).toBe('double')
  })

  it('断崖前必须先停留购买成功反馈，继续后才结算冲突', () => {
    const store = new GameStore(false)
    store.confirmNewMonth()
    let guard = 0
    while (guard++ < 50 && store.getNextEvent()?.id !== 'coat-20') {
      const event = store.getNextEvent()!
      store.choose(event.id, routeOption('H', event))
      store.continueAfterFeedback()
    }
    store.choose('coat-20', 'buy')
    expect(store.getSnapshot().screen).toBe('feedback')
    expect(store.getActiveBranch()!.status).toBe('playing')
    expect(store.getSnapshot().feedback?.crash?.shortfall).toBe(70)
    store.continueAfterFeedback()
    expect(store.getSnapshot().screen).toBe('settlement')
    expect(store.getActiveBranch()!.ending).toBe('crash')
  })

  it('重复选择同一事件不会重复扣款', () => {
    const store = new GameStore(false)
    store.confirmNewMonth()
    expect(store.choose('upgrade-02', 'buy')).toBe(true)
    const balance = getBalance(store.getActiveBranch()!)
    const count = store.getActiveBranch()!.records.length
    expect(store.choose('upgrade-02', 'buy')).toBe(false)
    expect(getBalance(store.getActiveBranch()!)).toBe(balance)
    expect(store.getActiveBranch()!.records).toHaveLength(count)
  })

  it('固定支出不足时进入确定缺口，不把余额扣成负数', () => {
    const store = new GameStore(false)
    store.confirmNewMonth()
    store.choose('upgrade-02', 'skip')
    store.continueAfterFeedback()
    const branch = store.getActiveBranch()!
    branch.records[branch.records.length - 1].after = 100
    store.choose('life-03', 'pay')
    expect(getBalance(branch)).toBe(100)
    expect(branch.ending).toBe('deficit')
    expect(branch.deficitAmount).toBe(250)
    expect(branch.settledDay).toBe(3)
  })
})

describe('本地决定卡', () => {
  it('保存和人工回填均不改变来源分支余额或结局', () => {
    const store = playRoute('A')
    const branch = store.getActiveBranch()!
    const before = { balance: getBalance(branch), ending: branch.ending }
    store.openDecision()
    store.setCardDraft('coat-20')
    store.saveCard('下个月仍喜欢，再把这笔列入预算')
    const card = store.getSnapshot().cards[0]
    expect(card.amount).toBe(0)
    store.setCardStatus(card.id, 'done')
    expect(getBalance(branch)).toBe(before.balance)
    expect(branch.ending).toBe(before.ending)
    expect(store.getSnapshot().cards[0].status).toBe('done')
  })
})
