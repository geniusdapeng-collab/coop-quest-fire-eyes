export type GenerationMode = 'ai' | 'offline'
export type InteractionChannel = 'click' | 'text' | 'voice'
export type IntentType = 'buy' | 'skip' | 'chat' | 'end' | 'resume'

export interface UpsellSpec {
  id: string
  label: string
  price: number
  selectedByDefault: boolean
}

export interface FutureChargeSpec {
  id: string
  label: string
  amount: number
  dueChapter: number
  kind: 'subscription' | 'installment'
}

export interface CastLine {
  roleId: string
  line: string
}

export interface SceneSpec {
  id: string
  seed: string
  chapter: number
  title: string
  salesPitch: string
  productName: string
  category: 'food' | 'drink' | 'wear' | 'live' | 'move' | 'play' | 'learn' | 'beauty' | 'luxury'
  visualKey: 'membership' | 'coffee' | 'course' | 'quiz' | 'cup' | 'coat' | 'storage' | 'concert'
  basePrice: number
  shipping: number
  discount: number
  upsells: UpsellSpec[]
  futureCharges: FutureChargeSpec[]
  cast: CastLine[]
  emotionalReward: string
  ctaLabel: string
  generationMode: GenerationMode
}

export interface OrderRecord {
  id: string
  sceneId: string
  chapter: number
  productName: string
  amount: number
  channel: InteractionChannel
  upsellLabels: string[]
}

export interface RunFeedback {
  kind: 'purchase' | 'skip' | 'chat' | 'ending' | 'resume'
  title: string
  body: string
  roleId: string
  badge?: string
}

export interface RunState {
  id: string
  seed: string
  revision: number
  chapter: number
  salary: number
  cash: number
  creditUsed: number
  paid: number
  status: 'shopping' | 'settled'
  combo: number
  bestCombo: number
  currentScene: SceneSpec
  queue: SceneSpec[]
  orders: OrderRecord[]
  futureCharges: FutureChargeSpec[]
  history: { chapter: number; title: string; action: string; amount: number }[]
  feedback: RunFeedback | null
  generation: {
    preferred: GenerationMode
    active: GenerationMode
    notice: string | null
    generatedCount: number
  }
}

export interface FinalSummary {
  paid: number
  outstanding: number
  totalCommitment: number
  creditUsed: number
  salary: number
  grossYears: number
  disposableYears: number
  orderCount: number
  bestCombo: number
}

export interface RunResponse {
  state: RunState
  summary: FinalSummary | null
}

export interface RunIntent {
  runId: string
  type: IntentType
  channel: InteractionChannel
  text?: string
  upsellIds?: string[]
}
