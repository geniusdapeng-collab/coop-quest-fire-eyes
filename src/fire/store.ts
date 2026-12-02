import { storage } from '@/game/storage'
import { alternativeOutcome, defaultShopSession, FIRE_EVENTS, FIRE_EVENT_MAP, FIRE_OPENING_BALANCE, resolveNonTrap, resolveTrap, skipOutcome } from './content'
import type { FireBranch, FireEvent, FireFeedback, FireRecord, FireSnapshot, ShopSession, TrapOutcome } from './types'

const SAVE_KEY = 'fire-eyes-v1'

function blankSnapshot(): FireSnapshot {
  return { version: 1, screen: 'title', resumeScreen: 'intro', branches: [], activeBranchId: null, shop: null, feedback: null, notice: null }
}

function isValidSnapshot(value: unknown): value is FireSnapshot {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<FireSnapshot>
  return candidate.version === 1 && Array.isArray(candidate.branches) && typeof candidate.screen === 'string'
}

export class FireStore {
  private state: FireSnapshot = blankSnapshot()
  private listeners = new Set<() => void>()

  constructor(private persist = true) {
    if (!persist) return
    const saved = storage.get<unknown>(SAVE_KEY, null)
    if (isValidSnapshot(saved)) {
      const resumeScreen = saved.screen === 'title' ? saved.resumeScreen : saved.screen
      this.state = { ...saved, screen: 'title', resumeScreen, shop: null, notice: null }
    }
  }

  getSnapshot = (): FireSnapshot => this.state
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private save(): void { if (this.persist) storage.set(SAVE_KEY, this.state) }
  private emit(): void { this.save(); for (const listener of this.listeners) listener() }
  private patch(partial: Partial<FireSnapshot>): void { this.state = { ...this.state, ...partial }; this.emit() }

  getActiveBranch(): FireBranch | null {
    return this.state.branches.find((branch) => branch.id === this.state.activeBranchId) ?? null
  }

  private requireBranch(): FireBranch {
    const branch = this.getActiveBranch()
    if (!branch) throw new Error('No active Fire Eyes branch')
    return branch
  }

  getNextEvent(branch = this.requireBranch()): FireEvent | null {
    for (const event of FIRE_EVENTS) {
      if (branch.outcomes[event.id]) continue
      if (event.condition) {
        const previous = branch.outcomes[event.condition.eventId]
        if (!previous || !event.condition.choices.includes(previous.choice)) continue
      }
      return event
    }
    return null
  }

  getEventById(eventId: string): FireEvent {
    const event = FIRE_EVENT_MAP.get(eventId)
    if (!event) throw new Error(`Unknown Fire Eyes event ${eventId}`)
    return event
  }

  private createBranch(number: number, parentId: string | null = null): FireBranch {
    const now = new Date().toISOString()
    return {
      id: `fire-${Date.now()}-${number}`,
      number,
      parentId,
      rewindEventId: null,
      outcomes: {},
      records: [{ eventId: 'salary-01', day: 1, title: '模拟工资到账', detail: '火眼金睛演练起始资金', amount: FIRE_OPENING_BALANCE, before: 0, after: FIRE_OPENING_BALANCE, kind: 'income' }],
      status: 'playing', createdAt: now, updatedAt: now,
    }
  }

  startNew(): void {
    if (this.persist) storage.remove(SAVE_KEY)
    const branch = this.createBranch(1)
    this.state = { ...blankSnapshot(), branches: [branch], activeBranchId: branch.id }
    this.openNextEvent()
  }

  continueGame(): void {
    if (!this.state.branches.length) {
      this.patch({ screen: 'intro', resumeScreen: 'intro' })
      return
    }
    if (this.getActiveBranch()?.status === 'settled') {
      this.patch({ screen: 'settlement', resumeScreen: 'settlement', shop: null })
      return
    }
    const destination = this.state.resumeScreen === 'title' || this.state.resumeScreen === 'paused' ? 'shop' : this.state.resumeScreen
    if (destination === 'shop') this.openNextEvent()
    else this.patch({ screen: destination, shop: null })
  }

  openIntro(): void { this.patch({ screen: 'intro', resumeScreen: 'intro', notice: null }) }

  private openNextEvent(): void {
    const branch = this.requireBranch()
    const event = this.getNextEvent(branch)
    if (!event) {
      branch.status = 'settled'
      branch.updatedAt = new Date().toISOString()
      this.patch({ screen: 'settlement', resumeScreen: 'settlement', shop: null, feedback: null })
      return
    }
    this.patch({ screen: 'shop', resumeScreen: 'shop', shop: defaultShopSession(event.id), feedback: null, notice: null })
  }

  continueAfterFeedback(): void {
    const branch = this.requireBranch()
    if (branch.status === 'settled') {
      this.patch({ screen: 'settlement', resumeScreen: 'settlement', feedback: null })
      return
    }
    this.openNextEvent()
  }

  updateShop(patch: Partial<ShopSession>): void {
    if (!this.state.shop) return
    this.patch({ shop: { ...this.state.shop, ...patch } })
  }

  completeTrap(action: 'buy' | 'skip' | 'full' | 'single-course' | 'trial-course'): boolean {
    const branch = this.requireBranch()
    const session = this.state.shop
    if (!session) return false
    const event = this.getEventById(session.eventId)
    if (event.kind !== 'trap') return false
    const outcome = action === 'buy' ? resolveTrap(event, session) : action === 'skip' ? skipOutcome(event) : alternativeOutcome(event, action)
    return this.applyTrapOutcome(event, outcome)
  }

  private applyTrapOutcome(event: FireEvent, outcome: TrapOutcome): boolean {
    const branch = this.requireBranch()
    const balance = branch.records.at(-1)?.after ?? 0
    if (balance + outcome.amount < 0) {
      this.patch({ notice: `当前模拟余额不足，不能确认这笔 ${Math.abs(outcome.amount).toFixed(2)} 元支出。可以先放弃，或回溯调整前面的选择。` })
      return false
    }
    branch.outcomes[event.id] = outcome
    this.pushRecord(branch, event, outcome.summary, outcome.amount, 'optional')
    const feedback: FireFeedback = {
      eventId: event.id,
      kind: 'purchase',
      title: outcome.amount < 0 ? '快乐先收下，订单已生成' : '这次先放下，也算一种选择',
      body: outcome.detail,
      role: outcome.fell ? '唠叨丈母娘' : '热心闺蜜',
      voiceKey: outcome.voiceKey,
      amount: outcome.amount,
      badge: outcome.fell ? undefined : outcome.badge,
    }
    this.patch({ screen: 'feedback', resumeScreen: 'feedback', feedback, shop: null, notice: null })
    return true
  }

  completeNonTrap(): void {
    const branch = this.requireBranch()
    const session = this.state.shop
    if (!session) return
    const event = this.getEventById(session.eventId)
    if (event.kind === 'trap') return
    const feedback = resolveNonTrap(event, branch)
    const balance = branch.records.at(-1)?.after ?? 0
    if (balance + feedback.amount < 0) {
      branch.outcomes[event.id] = { eventId: event.id, choice: 'deficit', amount: 0, fell: false, spotted: true, summary: '必要账单出现确定缺口', detail: '', badge: '', voiceKey: 'fire-deficit' }
      branch.status = 'settled'
      branch.updatedAt = new Date().toISOString()
      this.patch({
        screen: 'feedback', resumeScreen: 'feedback', shop: null,
        feedback: { eventId: event.id, kind: 'reveal', title: '这条时间线出现了确定缺口', body: `这条时间线在这里停住了。不是人生失败，是这张账单确实排不过去。当前模拟余额 ${balance.toFixed(2)} 元，无法覆盖这笔 ${Math.abs(feedback.amount).toFixed(2)} 元账单；没有把余额扣成负数，可以回溯再试。`, role: '唠叨丈母娘', voiceKey: 'fire-deficit', amount: 0 },
      })
      return
    }
    branch.outcomes[event.id] = { eventId: event.id, choice: 'done', amount: feedback.amount, fell: false, spotted: true, summary: feedback.title, detail: feedback.body, badge: feedback.badge ?? '', voiceKey: feedback.voiceKey }
    this.pushRecord(branch, event, feedback.title, feedback.amount, event.kind === 'fixed' ? 'fixed' : 'renewal')
    this.patch({ screen: 'feedback', resumeScreen: 'feedback', feedback, shop: null, notice: feedback.badge ? `获得免疫卡：${feedback.badge}` : null })
  }

  private pushRecord(branch: FireBranch, event: FireEvent, detail: string, amount: number, kind: FireRecord['kind']): void {
    const before = branch.records.at(-1)?.after ?? 0
    branch.records.push({ eventId: event.id, day: event.day, title: event.title, detail, amount, before, after: before + amount, kind })
    branch.updatedAt = new Date().toISOString()
  }

  openRewind(): void { this.patch({ screen: 'rewind', resumeScreen: 'rewind', shop: null, feedback: null }) }
  backToSettlement(): void { this.patch({ screen: 'settlement', resumeScreen: 'settlement' }) }

  rewindTo(eventId: string): void {
    const source = this.requireBranch()
    const targetIndex = FIRE_EVENTS.findIndex((event) => event.id === eventId)
    const recordIndex = source.records.findIndex((record) => record.eventId === eventId)
    if (targetIndex < 0 || recordIndex < 0) return
    const number = this.state.branches.reduce((max, branch) => Math.max(max, branch.number), 0) + 1
    const branch = this.createBranch(number, source.id)
    branch.rewindEventId = eventId
    branch.records = source.records.slice(0, recordIndex)
    branch.outcomes = Object.fromEntries(Object.entries(source.outcomes).filter(([id]) => FIRE_EVENTS.findIndex((event) => event.id === id) < targetIndex))
    this.state = { ...this.state, branches: [...this.state.branches, branch], activeBranchId: branch.id, shop: null, feedback: null }
    this.openNextEvent()
  }

  pause(): void {
    if (['title', 'intro', 'paused'].includes(this.state.screen)) return
    this.patch({ resumeScreen: this.state.screen, screen: 'paused' })
  }
  resume(): void { if (this.state.screen === 'paused') this.patch({ screen: this.state.resumeScreen }) }
  saveAndExit(): void {
    const resumeScreen = this.state.screen === 'paused' ? this.state.resumeScreen : this.state.screen
    this.patch({ screen: 'title', resumeScreen, shop: null })
  }
  dismissNotice(): void { if (this.state.notice) this.patch({ notice: null }) }
}

export const fireStore = new FireStore()
