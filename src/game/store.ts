import { ENDINGS, EVENT_MAP, KEY_EVENTS, MONTH } from './content'
import {
  createBranch, createRewindBranch, getBalance, getCashCrash, getComparePair, getNextEvent,
  getOptionalRecords, getOption, getSummary, nowIso, resolveEnding, resolveEvent, resolveEventById,
} from './model'
import { storage } from './storage'
import type {
  Branch, CardStatus, DecisionCard, EventDef, FeedbackState, GameSnapshot, OptionDef, Screen,
} from './types'

const SAVE_KEY = 'chicken-month-v1'
const VALID_SCREENS: Screen[] = [
  'title', 'onboarding', 'map', 'event', 'feedback', 'settlement',
  'replay', 'rewind', 'compare', 'decision', 'product-detail', 'battle', 'paused',
]

function blankSnapshot(): GameSnapshot {
  return {
    version: 1, screen: 'title', resumeScreen: 'onboarding', decisionReturn: 'title',
    activeBranchId: null, branches: [], nextLibrarySeed: 1, cards: [], feedback: null,
    cardDraftEventId: null, detailEventId: null, battleReturn: 'event', notice: null,
  }
}

function isValidSnapshot(value: unknown): value is GameSnapshot {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<GameSnapshot>
  return candidate.version === 1
    && Array.isArray(candidate.branches)
    && Array.isArray(candidate.cards)
    && VALID_SCREENS.includes(candidate.screen as Screen)
    && VALID_SCREENS.includes(candidate.resumeScreen as Screen)
    && candidate.branches.every((branch) => branch && typeof branch.id === 'string'
      && Array.isArray(branch.records) && typeof branch.decisions === 'object')
}

export class GameStore {
  private state: GameSnapshot = blankSnapshot()
  private listeners = new Set<() => void>()

  constructor(private persist = true) {
    if (!persist) return
    const saved = storage.get<unknown>(SAVE_KEY, null)
    if (isValidSnapshot(saved)) {
      const resume = saved.screen === 'title' ? saved.resumeScreen : saved.screen
      this.state = { ...saved, screen: 'title', resumeScreen: resume, nextLibrarySeed: saved.nextLibrarySeed ?? 1, detailEventId: saved.detailEventId ?? null, battleReturn: saved.battleReturn ?? 'event', notice: null }
    }
  }

  getSnapshot = (): GameSnapshot => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private save(): void {
    if (this.persist) storage.set(SAVE_KEY, this.state)
  }

  private emit(): void {
    this.save()
    for (const listener of this.listeners) listener()
  }

  private patch(partial: Partial<GameSnapshot>): void {
    this.state = { ...this.state, ...partial }
    this.emit()
  }

  private active(): Branch | null {
    return this.state.branches.find((branch) => branch.id === this.state.activeBranchId) ?? null
  }

  private requireActive(): Branch {
    const branch = this.active()
    if (!branch) throw new Error('No active branch')
    return branch
  }

  private nextBranchId(number: number): string {
    return `branch-${Date.now()}-${number}`
  }

  private nextNumber(): number {
    return this.state.branches.reduce((max, branch) => Math.max(max, branch.number), 0) + 1
  }

  private touch(branch: Branch): void {
    branch.updatedAt = nowIso()
  }

  getActiveBranch(): Branch | null {
    return this.active()
  }

  getNextEvent(): EventDef | null {
    const branch = this.active()
    const next = branch ? getNextEvent(branch) : null
    return next && branch ? resolveEvent(next, branch) : null
  }

  getEventById(eventId: string): EventDef {
    const branch = this.requireActive()
    return resolveEventById(eventId, branch)
  }

  getSummary(branchId?: string) {
    const branch = branchId ? this.state.branches.find((item) => item.id === branchId) : this.active()
    return branch ? getSummary(branch) : null
  }

  openOnboarding(): void {
    this.patch({ screen: 'onboarding', resumeScreen: 'onboarding', notice: null })
  }

  confirmNewMonth(): void {
    const number = 1
    const seed = this.state.nextLibrarySeed
    const branch = createBranch(this.nextBranchId(number), number, null, seed)
    this.patch({
      branches: [branch], nextLibrarySeed: seed + 1, cards: [], activeBranchId: branch.id,
      screen: 'event', resumeScreen: 'event', feedback: null,
      cardDraftEventId: null, notice: '工资 6,000 元已到账。先过一遍，看看这个月会走到哪里。',
    })
  }

  rotateLibrarySeed(): void {
    const next = this.state.nextLibrarySeed + 1
    this.patch({ nextLibrarySeed: next, notice: `生活库已换成第 ${next} 批，金额和结局规则不变。` })
  }

  continueGame(): void {
    if (!this.state.branches.length) {
      this.openOnboarding()
      return
    }
    const destination = this.state.resumeScreen === 'title' || this.state.resumeScreen === 'paused' || this.state.resumeScreen === 'map'
      ? 'event' : this.state.resumeScreen
    this.patch({ screen: destination, notice: null })
  }

  pause(): void {
    if (['title', 'onboarding', 'paused'].includes(this.state.screen)) return
    this.patch({ resumeScreen: this.state.screen, screen: 'paused' })
  }

  resume(): void {
    if (this.state.screen !== 'paused') return
    this.patch({ screen: this.state.resumeScreen })
  }

  saveAndExit(): void {
    const resumeScreen = this.state.screen === 'paused' ? this.state.resumeScreen : this.state.screen
    this.patch({ screen: 'title', resumeScreen, notice: null })
  }

  resetAll(): void {
    if (this.persist) storage.remove(SAVE_KEY)
    this.state = blankSnapshot()
    this.emit()
  }

  openMap(): void {
    const branch = this.requireActive()
    if (branch.status === 'playing') this.patch({ screen: 'map', resumeScreen: 'map', notice: null })
  }

  goToNextEvent(): void {
    const branch = this.requireActive()
    const next = getNextEvent(branch)
    if (next) this.patch({ screen: 'event', resumeScreen: 'event', notice: null })
    else this.settleActive(branch)
  }

  private applyRecord(branch: Branch, event: EventDef, option: OptionDef): void {
    const before = getBalance(branch)
    const after = before + option.amount
    branch.decisions[event.id] = option.id
    delete branch.inherited[event.id]
    branch.records.push({
      eventId: event.id, optionId: option.id, day: event.day, time: event.time,
      title: event.title, optionLabel: option.label, kind: event.kind,
      amount: option.amount, before, after,
    })
    this.touch(branch)
  }

  private enterDeficit(branch: Branch, event: EventDef): void {
    const balance = getBalance(branch)
    const due = Math.abs(event.options[0]?.amount ?? 0)
    branch.status = 'settled'
    branch.ending = 'deficit'
    branch.settledDay = event.day
    branch.deficitAmount = due - balance
    branch.deficitEventTitle = event.title
    branch.inherited = {}
    this.touch(branch)
    this.state = {
      ...this.state, screen: 'settlement', resumeScreen: 'settlement', feedback: null,
      notice: `确定缺口：${event.title}还差 ${branch.deficitAmount} 元。`,
    }
    this.emit()
  }

  private enterCashCrash(branch: Branch, crash: NonNullable<FeedbackState['crash']>): void {
    branch.status = 'settled'
    branch.ending = 'crash'
    branch.settledDay = crash.day
    branch.crash = crash
    branch.inherited = {}
    this.touch(branch)
    this.state = {
      ...this.state, screen: 'settlement', resumeScreen: 'settlement', feedback: null,
      notice: `现金断崖：未来 14 天必要开支 ${crash.required} 元，缺口 ${crash.shortfall} 元。`,
    }
    this.emit()
  }

  choose(eventId: string, optionId: string, reason?: string): boolean {
    const branch = this.requireActive()
    if (branch.status !== 'playing') return false
    const baseNext = getNextEvent(branch)
    if (!baseNext || baseNext.id !== eventId) return false
    const next = resolveEvent(baseNext, branch)
    const option = getOption(next, optionId)
    if (!option) return false
    const before = getBalance(branch)
    if (next.kind === 'fixed' && before + option.amount < 0) {
      this.enterDeficit(branch, next)
      return true
    }
    if (next.kind === 'optional' && before + option.amount < 0) {
      this.patch({ notice: `当前余额 ${before} 元，不足以确认这笔 ${Math.abs(option.amount)} 元支出。` })
      return false
    }
    this.applyRecord(branch, next, option)
    const feedback: FeedbackState = {
      branchId: branch.id, eventId, optionId, before, after: getBalance(branch),
      amount: option.amount, role: option.role,
      text: reason ? `${option.feedback} 你亲口选的理由是：“${reason}”。` : option.feedback,
      voiceKey: next.kind === 'optional' && option.amount < 0 ? next.food?.voiceKey : option.voiceKey,
      crash: next.kind === 'optional' && option.amount < 0 ? getCashCrash(branch, next.day) : null,
    }
    this.state = {
      ...this.state, screen: 'feedback', resumeScreen: 'feedback', feedback, notice: null,
    }
    this.emit()
    return true
  }

  continueAfterFeedback(): void {
    const branch = this.requireActive()
    const crash = this.state.feedback?.crash
    if (crash && branch.status === 'playing') {
      this.enterCashCrash(branch, crash)
      return
    }
    if (branch.status === 'settled') {
      this.patch({ screen: 'settlement', resumeScreen: 'settlement' })
      return
    }
    const next = getNextEvent(branch)
    if (!next) {
      this.settleActive(branch)
      return
    }
    // 回溯后的“沿用并快进”入口直接放在下一事件页，不再插入中间日期账页。
    this.patch({ screen: 'event', resumeScreen: 'event', notice: null })
  }

  private settleActive(branch: Branch): void {
    branch.status = 'settled'
    branch.ending = resolveEnding(branch)
    branch.settledDay = MONTH.days
    branch.inherited = {}
    this.touch(branch)
    this.state = {
      ...this.state, screen: 'settlement', resumeScreen: 'settlement', feedback: null,
      notice: `本月结算：${ENDINGS[branch.ending].label}，余额 ${getBalance(branch)} 元。`,
    }
    this.emit()
  }

  fastForward(): void {
    const branch = this.requireActive()
    if (branch.status !== 'playing') return
    let applied = 0
    let guard = 0
    while (guard++ < 80) {
      const baseNext = getNextEvent(branch)
      if (!baseNext) {
        this.settleActive(branch)
        return
      }
      const next = resolveEvent(baseNext, branch)
      if (next.kind === 'fixed') {
        const option = next.options[0]
        if (getBalance(branch) + option.amount < 0) {
          this.enterDeficit(branch, next)
          return
        }
        this.applyRecord(branch, next, option)
        applied++
        continue
      }
      const inheritedOptionId = branch.inherited[next.id]
      if (!inheritedOptionId) {
        this.state = {
          ...this.state, screen: 'event', resumeScreen: 'event',
          notice: applied ? `已沿用 ${applied} 个选择。${next.title}需要重新决定。` : `${next.title}需要重新决定。`,
        }
        this.emit()
        return
      }
      const option = getOption(next, inheritedOptionId)
      if (!option || getBalance(branch) + option.amount < 0) {
        delete branch.inherited[next.id]
        this.state = {
          ...this.state, screen: 'event', resumeScreen: 'event',
          notice: `沿用到 ${next.title} 时余额不足，请重新选择；系统没有自动改成“不买”。`,
        }
        this.emit()
        return
      }
      const before = getBalance(branch)
      this.applyRecord(branch, next, option)
      applied++
      const crash = option.amount < 0 ? getCashCrash(branch, next.day) : null
      if (crash) {
        this.state = {
          ...this.state, screen: 'feedback', resumeScreen: 'feedback', notice: null,
          feedback: {
            branchId: branch.id, eventId: next.id, optionId: option.id,
            before, after: getBalance(branch), amount: option.amount,
            role: option.role, text: option.feedback,
            voiceKey: next.kind === 'optional' && option.amount < 0 ? next.food?.voiceKey : option.voiceKey,
            crash,
          },
        }
        this.emit()
        return
      }
    }
    this.patch({ notice: '快进已暂停，请从当前日期继续。' })
  }

  openReplay(): void {
    if (this.requireActive().status === 'settled') this.patch({ screen: 'replay', resumeScreen: 'replay', notice: null })
  }

  openRewind(): void {
    this.requireActive()
    this.patch({ screen: 'rewind', resumeScreen: 'rewind', notice: null })
  }

  backToSettlement(): void {
    if (this.requireActive().status === 'settled') this.patch({ screen: 'settlement', resumeScreen: 'settlement', notice: null })
  }

  rewindTo(eventId: string): void {
    const source = this.requireActive()
    const number = this.nextNumber()
    const branch = createRewindBranch(source, eventId, this.nextBranchId(number), number)
    if (!branch) {
      this.patch({ notice: '这个事件不是可回溯的可选消费。' })
      return
    }
    const event = EVENT_MAP.get(eventId)
    this.patch({
      branches: [...this.state.branches, branch], activeBranchId: branch.id,
      screen: 'event', resumeScreen: 'event', feedback: null, cardDraftEventId: null,
      notice: `已回到「${event?.title ?? '所选事件'}」选择前。旧分支保持不变。`,
    })
  }

  restartMonth(): void {
    const source = this.requireActive()
    const number = this.nextNumber()
    const seed = this.state.nextLibrarySeed
    const branch = createBranch(this.nextBranchId(number), number, source.id, seed)
    this.patch({
      branches: [...this.state.branches, branch], nextLibrarySeed: seed + 1, activeBranchId: branch.id,
      screen: 'event', resumeScreen: 'event', feedback: null, cardDraftEventId: null,
      notice: '新的 12 月已经开始，旧分支完整保留。',
    })
  }

  openCompare(): void {
    if (!getComparePair(this.state.branches, this.state.activeBranchId)) {
      this.patch({ notice: '再完成一条已结算分支，就能并排比较。' })
      return
    }
    this.patch({ screen: 'compare', resumeScreen: 'compare', notice: null })
  }

  getComparePair(): [Branch, Branch] | null {
    return getComparePair(this.state.branches, this.state.activeBranchId)
  }

  openProductDetail(eventId: string): void {
    const branch = this.requireActive()
    if (getNextEvent(branch)?.id !== eventId || EVENT_MAP.get(eventId)?.kind !== 'optional') return
    this.patch({ screen: 'product-detail', resumeScreen: 'product-detail', detailEventId: eventId, notice: null })
  }

  closeProductDetail(): void {
    this.patch({ screen: 'event', resumeScreen: 'event', notice: null })
  }

  openBattle(eventId: string): void {
    const branch = this.requireActive()
    if (getNextEvent(branch)?.id !== eventId || EVENT_MAP.get(eventId)?.kind !== 'optional') return
    const battleReturn = this.state.screen === 'product-detail' ? 'product-detail' : 'event'
    this.patch({ screen: 'battle', resumeScreen: 'battle', detailEventId: eventId, battleReturn, notice: null })
  }

  closeBattle(): void {
    const destination = this.state.battleReturn === 'product-detail' ? 'product-detail' : 'event'
    this.patch({ screen: destination, resumeScreen: destination, notice: null })
  }

  openDecision(): void {
    const branch = this.requireActive()
    if (branch.status !== 'settled' || branch.settledDay !== MONTH.days || branch.ending === 'deficit' || branch.ending === 'crash') return
    const records = getOptionalRecords(branch)
    const preferred = KEY_EVENTS.map((id) => records.find((record) => record.eventId === id)).find(Boolean)
    const draft = preferred ?? records[0]
    if (!draft) return
    this.patch({
      screen: 'decision', resumeScreen: 'decision', decisionReturn: 'settlement',
      cardDraftEventId: draft.eventId, notice: null,
    })
  }

  openCards(): void {
    this.patch({
      screen: 'decision', resumeScreen: 'decision', decisionReturn: 'title',
      cardDraftEventId: null, detailEventId: null, battleReturn: 'event', notice: null,
    })
  }

  closeDecision(): void {
    const destination = this.state.decisionReturn === 'title' ? 'title' : 'settlement'
    this.patch({ screen: destination, resumeScreen: destination, cardDraftEventId: null, notice: null })
  }

  setCardDraft(eventId: string): void {
    this.patch({ cardDraftEventId: eventId })
  }

  saveCard(reason: string): void {
    const branch = this.active()
    const eventId = this.state.cardDraftEventId
    if (!branch || !eventId) return
    const record = getOptionalRecords(branch).find((item) => item.eventId === eventId)
    if (!record) return
    if (this.state.cards.some((card) => card.branchId === branch.id && card.eventId === eventId)) {
      this.patch({ notice: '这条分支里的同一个决定已经保存过了。' })
      return
    }
    const timestamp = nowIso()
    const card: DecisionCard = {
      id: `card-${Date.now()}-${this.state.cards.length + 1}`,
      branchId: branch.id, eventId, title: `${record.title} · ${record.optionLabel}`,
      amount: Math.abs(record.amount), decisionDate: `2026-12-${String(record.day).padStart(2, '0')}T${record.time}:00+08:00`,
      reason: reason.trim(), reviewAt: MONTH.reviewAt, status: 'pending',
      createdAt: timestamp, updatedAt: timestamp,
    }
    this.state = {
      ...this.state, cards: [...this.state.cards, card],
      notice: '决定卡已保存在本机；它不会修改真实资金，也不代表系统已经核账。',
    }
    this.emit()
  }

  setCardStatus(cardId: string, status: CardStatus): void {
    this.state = {
      ...this.state,
      cards: this.state.cards.map((card) => card.id === cardId
        ? { ...card, status, updatedAt: nowIso() } : card),
      notice: '回填仅记录你的自述，不会改变模拟余额或结局。',
    }
    this.emit()
  }

  deleteCard(cardId: string): void {
    this.patch({ cards: this.state.cards.filter((card) => card.id !== cardId), notice: '决定卡已从本机删除。' })
  }

  dismissNotice(): void {
    if (this.state.notice) this.patch({ notice: null })
  }

  setNotice(notice: string): void {
    this.patch({ notice })
  }
}

export const gameStore = new GameStore()
