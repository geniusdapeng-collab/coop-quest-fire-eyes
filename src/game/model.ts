import { A_UPGRADE_DAYS, ENDINGS, EVENTS, EVENT_MAP, FUTURE_BASIC_LIFE, MONTH } from './content'
import { getHighTierVariant, getMicroBatch, THEME_CUES } from './product-library'
import type { Branch, BranchSummary, CashCrash, DecisionRecord, EndingCode, EventDef, OptionDef, ShoppingBreakdown, ShoppingBreakdownItem } from './types'

export function nowIso(): string {
  return new Date().toISOString()
}

export function initialRecord(): DecisionRecord {
  return {
    eventId: 'salary-01', optionId: 'receive', day: 1, time: '09:00',
    title: '工资到账', optionLabel: '收下本月工资', kind: 'income',
    amount: MONTH.openingBalance, before: 0, after: MONTH.openingBalance,
  }
}

export function createBranch(id: string, number: number, parentId: string | null = null, librarySeed = 1): Branch {
  const timestamp = nowIso()
  return {
    id, number, parentId, librarySeed, rewindEventId: null,
    decisions: { 'salary-01': 'receive' }, inherited: {}, records: [initialRecord()],
    status: 'playing', ending: null, settledDay: null, deficitAmount: 0,
    deficitEventTitle: null, crash: null, createdAt: timestamp, updatedAt: timestamp,
  }
}

export function getBalance(branch: Branch): number {
  return branch.records[branch.records.length - 1]?.after ?? 0
}

export function resolveEvent(event: EventDef, branch: Branch): EventDef {
  const seed = branch.librarySeed ?? 1
  if (seed === 1) return event
  const variant = event.scene === 'upgrade'
    ? getMicroBatch(seed).find((item) => item.day === event.day)
    : event.scene === 'stand'
      ? getHighTierVariant(seed, 'daily')
      : event.scene === 'concert'
        ? getHighTierVariant(seed, 'wish')
        : event.scene === 'coat'
          ? getHighTierVariant(seed, 'premium')
          : null
  if (!variant) return event
  return {
    ...event,
    title: variant.name,
    trigger: variant.scenario,
    food: { ...variant, sound: variant.sound ?? THEME_CUES[variant.theme] },
    options: event.options.map((option) => option.id === 'buy'
      ? {
        ...option,
        label: variant.orderLabel,
        description: variant.tags.join('，'),
        actionLabel: variant.orderAction,
        reward: variant.name,
        feedback: variant.successText,
      }
      : option),
  }
}

export function resolveEventById(eventId: string, branch: Branch): EventDef {
  return resolveEvent(getEventOrThrow(eventId), branch)
}

export function isEventAvailable(branch: Branch, event: EventDef): boolean {
  if (!event.conditionalOn) return true
  return branch.decisions[event.conditionalOn.eventId] === event.conditionalOn.optionId
}

export function getNextEvent(branch: Branch): EventDef | null {
  if (branch.status === 'settled') return null
  for (const event of EVENTS) {
    if (branch.decisions[event.id] === undefined && isEventAvailable(branch, event)) return event
  }
  return null
}

export function getCurrentDay(branch: Branch): number {
  return getNextEvent(branch)?.day ?? branch.settledDay ?? MONTH.days
}

export function getRemainingFixed(branch: Branch): number {
  let total = 0
  for (const event of EVENTS) {
    if (event.kind === 'fixed' && branch.decisions[event.id] === undefined) {
      total += Math.abs(event.options[0]?.amount ?? 0)
    }
  }
  return total
}

export function getCashCrash(branch: Branch, day: number): CashCrash | null {
  // 在仍留有至少一周调整空间时揭示；12 月 24 日后进入既有月末结局。
  if (day > 24) return null
  const now = Date.UTC(MONTH.year, MONTH.month - 1, day)
  const horizon = now + 14 * 24 * 60 * 60 * 1000
  const items: CashCrash['items'] = []
  for (const event of EVENTS) {
    if (event.kind !== 'fixed' || branch.decisions[event.id] !== undefined) continue
    const timestamp = Date.UTC(MONTH.year, MONTH.month - 1, event.day)
    if (timestamp > now && timestamp <= horizon) {
      items.push({ date: `12 月 ${event.day} 日`, label: event.title, amount: Math.abs(event.options[0].amount) })
    }
  }
  for (const future of FUTURE_BASIC_LIFE) {
    const [year, month, futureDay] = future.date.split('-').map(Number)
    const timestamp = Date.UTC(year, month - 1, futureDay)
    if (timestamp > now && timestamp <= horizon) items.push({ date: `1 月 ${futureDay} 日`, label: future.label, amount: future.amount })
  }
  const required = items.reduce((sum, item) => sum + item.amount, 0)
  const balance = getBalance(branch)
  if (!required || balance >= required) return null
  return {
    day, balance, required, shortfall: required - balance,
    remainingMonthDays: MONTH.days - day,
    items,
  }
}

export function getNextFixed(branch: Branch): EventDef | null {
  for (const event of EVENTS) {
    if (event.kind === 'fixed' && branch.decisions[event.id] === undefined) return event
  }
  return null
}

export function getOption(event: EventDef, optionId: string): OptionDef | null {
  return event.options.find((option) => option.id === optionId) ?? null
}

export function resolveEnding(branch: Branch): EndingCode {
  const attended = branch.decisions['concert-10'] === 'buy'
  const balance = getBalance(branch)
  if (!attended) return 'missed'
  if (balance >= MONTH.seaGoal) return 'double'
  if (balance >= MONTH.floor) return 'grounded'
  return 'moonlight'
}

export function getPurchaseStreak(branch: Branch): number {
  let streak = 0
  for (const record of branch.records) {
    if (record.kind === 'optional') streak = record.amount < 0 ? streak + 1 : 0
  }
  return streak
}

export function getCompletedUpgrades(branch: Branch): number {
  return EVENTS.filter((event) => event.id.startsWith('upgrade-') && branch.decisions[event.id] === 'buy').length
}

export function getSummary(branch: Branch): BranchSummary {
  const balance = getBalance(branch)
  const attended = branch.decisions['concert-10'] === 'buy'
  const coat = branch.decisions['coat-20'] === 'buy' || branch.decisions['coat-follow-21'] === 'buy'
  const upgrades = getCompletedUpgrades(branch)
  const items = ['stand-06', 'storage-16', 'cup-26'].filter((id) => branch.decisions[id] === 'buy').length
  return {
    branchId: branch.id,
    label: `第 ${branch.number} 局`,
    status: branch.status,
    ending: branch.ending,
    endingLabel: branch.ending ? ENDINGS[branch.ending].label : '游玩中',
    balance,
    endDay: branch.settledDay ?? getCurrentDay(branch),
    attended,
    coat,
    upgrades,
    upgradeSpend: upgrades * 20,
    items,
    seaReady: balance >= MONTH.seaGoal,
    floorReady: balance >= MONTH.floor,
    deficitAmount: branch.deficitAmount,
  }
}

export function getOptionalRecords(branch: Branch): DecisionRecord[] {
  return branch.records.filter((record) => record.kind === 'optional')
}

export function getShoppingBreakdown(branch: Branch): ShoppingBreakdown {
  const grouped = new Map<string, ShoppingBreakdownItem>()
  for (const record of branch.records) {
    if (record.kind !== 'optional' || record.amount >= 0) continue
    const current = grouped.get(record.eventId) ?? { eventId: record.eventId, title: record.title, count: 0, amount: 0, lastDay: 0 }
    current.count += 1
    current.amount += Math.abs(record.amount)
    current.lastDay = Math.max(current.lastDay, record.day)
    grouped.set(record.eventId, current)
  }
  const items = [...grouped.values()].sort((a, b) => b.amount - a.amount || b.lastDay - a.lastDay)
  return {
    items,
    total: items.reduce((sum, item) => sum + item.amount, 0),
    decisions: items.reduce((sum, item) => sum + item.count, 0),
    biggest: items[0] ?? null,
  }
}

export function createRewindBranch(source: Branch, eventId: string, id: string, number: number, librarySeed = source.librarySeed): Branch | null {
  const recordIndex = source.records.findIndex((record) => record.eventId === eventId && record.kind === 'optional')
  if (recordIndex < 0) return null
  const before = source.records.slice(0, recordIndex)
  const after = source.records.slice(recordIndex + 1)
  const decisions: Record<string, string> = {}
  for (const record of before) decisions[record.eventId] = record.optionId
  const inherited: Record<string, string> = {}
  for (const record of after) inherited[record.eventId] = record.optionId
  const timestamp = nowIso()
  return {
    id, number, parentId: source.id, librarySeed, rewindEventId: eventId,
    decisions, inherited, records: before,
    status: 'playing', ending: null, settledDay: null, deficitAmount: 0,
    deficitEventTitle: null, crash: null, createdAt: timestamp, updatedAt: timestamp,
  }
}

export function getComparePair(branches: Branch[], activeBranchId: string | null): [Branch, Branch] | null {
  const active = branches.find((branch) => branch.id === activeBranchId && branch.status === 'settled')
  if (!active) return null
  const parent = active.parentId ? branches.find((branch) => branch.id === active.parentId && branch.status === 'settled') : null
  const other = parent ?? [...branches]
    .filter((branch) => branch.id !== active.id && branch.status === 'settled')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  return other ? [active, other] : null
}

export function needsPurchaseBattle(event: EventDef): boolean {
  if (event.kind !== 'optional') return false
  if (event.scene !== 'upgrade') return true
  return [2, 9, 18, 30].includes(event.day)
}

export function routeOption(route: 'A' | 'B' | 'C' | 'H', event: EventDef): string {
  if (event.kind === 'fixed') return 'pay'
  if (route === 'C') return event.id === 'coat-20' ? 'skip' : 'skip'
  if (route === 'H') return event.id === 'coat-20' ? 'buy' : 'buy'
  if (event.id.startsWith('upgrade-')) return A_UPGRADE_DAYS.has(event.day) ? 'buy' : 'skip'
  if (event.id === 'coat-20') return 'wait'
  if (event.id === 'coat-follow-21') return route === 'B' ? 'buy' : 'skip'
  if (event.id === 'storage-16' || event.id === 'cup-26') return 'skip'
  return 'buy'
}

export function getEventOrThrow(eventId: string): EventDef {
  const event = EVENT_MAP.get(eventId)
  if (!event) throw new Error(`Unknown event: ${eventId}`)
  return event
}
