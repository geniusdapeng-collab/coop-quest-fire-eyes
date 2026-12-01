export type Screen =
  | 'title'
  | 'onboarding'
  | 'map'
  | 'event'
  | 'feedback'
  | 'settlement'
  | 'replay'
  | 'rewind'
  | 'compare'
  | 'decision'
  | 'product-detail'
  | 'battle'
  | 'paused'

export type EventKind = 'fixed' | 'optional'
export type SceneKind =
  | 'home'
  | 'upgrade'
  | 'rent'
  | 'stand'
  | 'concert'
  | 'storage'
  | 'coat'
  | 'cup'
  | 'fixed'
  | 'summary'

export type EndingCode = 'deficit' | 'crash' | 'missed' | 'moonlight' | 'grounded' | 'double'
export type CardStatus = 'pending' | 'done' | 'skipped' | 'rescheduled'

export interface FoodVariant {
  day: number
  key: string
  name: string
  alt: string
  scenario: string
  tags: string[]
  merchant: string
  delivery: string
  stock: string
  theme?: 'eat' | 'drink' | 'wear' | 'live' | 'move' | 'play' | 'learn' | 'beauty'
  priceTier?: 'micro' | 'daily' | 'wish' | 'premium'
  price?: number
  originalPrice?: number
  promotion?: string
  orderAction?: string
  successText?: string
  sound?: string
  voiceKey?: string
  battleKey?: string
}

export interface OptionDef {
  id: string
  label: string
  description: string
  amount: number
  actionLabel?: string
  reward?: string
  feedback: string
  voiceKey?: string
  role: '节俭老丈人' | '唠叨丈母娘' | '发薪月旁白'
}

export interface EventDef {
  id: string
  day: number
  time: string
  title: string
  shortTitle: string
  trigger: string
  kind: EventKind
  scene: SceneKind
  options: OptionDef[]
  detail?: string
  food?: FoodVariant
  conditionalOn?: { eventId: string; optionId: string }
}

export interface DecisionRecord {
  eventId: string
  optionId: string
  day: number
  time: string
  title: string
  optionLabel: string
  kind: EventKind | 'income'
  amount: number
  before: number
  after: number
}

export interface CashCrash {
  day: number
  balance: number
  required: number
  shortfall: number
  remainingMonthDays: number
  items: { date: string; label: string; amount: number }[]
}

export interface Branch {
  id: string
  number: number
  librarySeed: number
  parentId: string | null
  rewindEventId: string | null
  decisions: Record<string, string>
  inherited: Record<string, string>
  records: DecisionRecord[]
  status: 'playing' | 'settled'
  ending: EndingCode | null
  settledDay: number | null
  deficitAmount: number
  deficitEventTitle: string | null
  crash: CashCrash | null
  createdAt: string
  updatedAt: string
}

export interface FeedbackState {
  branchId: string
  eventId: string
  optionId: string
  before: number
  after: number
  amount: number
  role: OptionDef['role']
  text: string
  voiceKey?: string
  crash: CashCrash | null
}

export interface DecisionCard {
  id: string
  branchId: string
  eventId: string
  title: string
  amount: number
  decisionDate: string
  reason: string
  reviewAt: string
  status: CardStatus
  createdAt: string
  updatedAt: string
}

export interface GameSnapshot {
  version: 1
  screen: Screen
  resumeScreen: Screen
  decisionReturn: 'title' | 'settlement'
  activeBranchId: string | null
  branches: Branch[]
  nextLibrarySeed: number
  cards: DecisionCard[]
  feedback: FeedbackState | null
  cardDraftEventId: string | null
  detailEventId: string | null
  battleReturn: 'event' | 'product-detail'
  notice: string | null
}

export interface ShoppingBreakdownItem {
  eventId: string
  title: string
  count: number
  amount: number
  lastDay: number
}

export interface ShoppingBreakdown {
  items: ShoppingBreakdownItem[]
  total: number
  decisions: number
  biggest: ShoppingBreakdownItem | null
}

export interface BranchSummary {
  branchId: string
  label: string
  status: Branch['status']
  ending: EndingCode | null
  endingLabel: string
  balance: number
  endDay: number
  attended: boolean
  coat: boolean
  upgrades: number
  upgradeSpend: number
  items: number
  seaReady: boolean
  floorReady: boolean
  deficitAmount: number
}
