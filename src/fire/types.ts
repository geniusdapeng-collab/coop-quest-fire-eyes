export type FireScreen = 'title' | 'intro' | 'shop' | 'feedback' | 'settlement' | 'rewind' | 'paused'
export type TrapKind = 'membership' | 'thermos' | 'installment' | 'coat' | 'course' | 'quiz' | 'honest'
export type FireRole = '节俭老丈人' | '唠叨丈母娘' | '热心闺蜜' | '发薪月旁白'

export interface TrapCondition {
  eventId: string
  choices: string[]
}

export interface FireEvent {
  id: string
  day: number
  time: string
  title: string
  subtitle: string
  kind: 'trap' | 'fixed' | 'reveal'
  trap?: TrapKind
  image: string
  alt: string
  cue: string
  amount?: number
  condition?: TrapCondition
}

export interface ShopSession {
  eventId: string
  club: boolean
  extras: boolean
  donation: boolean
  openedTerms: boolean
  compared: boolean
  checkedHistory: boolean
  scheduleChecked: boolean
  quizReplays: number
  answerSet: number
  needsExtras: boolean
  selectedPlan: 'single' | 'bundle'
}

export interface TrapOutcome {
  eventId: string
  choice: string
  amount: number
  fell: boolean
  spotted: boolean
  summary: string
  detail: string
  badge: string
  voiceKey: string
}

export interface FireRecord {
  eventId: string
  day: number
  title: string
  detail: string
  amount: number
  before: number
  after: number
  kind: 'income' | 'fixed' | 'optional' | 'renewal'
}

export interface FireBranch {
  id: string
  number: number
  parentId: string | null
  rewindEventId: string | null
  outcomes: Record<string, TrapOutcome>
  records: FireRecord[]
  status: 'playing' | 'settled'
  createdAt: string
  updatedAt: string
}

export interface FireFeedback {
  eventId: string
  kind: 'purchase' | 'fixed' | 'reveal'
  title: string
  body: string
  role: FireRole
  voiceKey: string
  amount: number
  badge?: string
}

export interface FireSnapshot {
  version: 1
  screen: FireScreen
  resumeScreen: FireScreen
  branches: FireBranch[]
  activeBranchId: string | null
  shop: ShopSession | null
  feedback: FireFeedback | null
  notice: string | null
}

export interface FireSummary {
  balance: number
  optionalSpend: number
  trapCount: number
  spottedCount: number
  fallCount: number
  badges: { eventId: string; label: string; spotted: boolean }[]
  title: string
  description: string
}
