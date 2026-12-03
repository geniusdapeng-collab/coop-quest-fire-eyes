import type { ProductVisualKey } from './product-visuals'
import type { CaseInfo } from './casebook'

export type GenerationMode = 'ai' | 'offline'
export type PlayMode = 'casebook' | 'infinite'
export type RunPersistence = 'database' | 'local' | 'memory'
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
  orderId?: string
  sceneId?: string
}

export type RoleEmotion = 'happy' | 'stern' | 'sharp' | 'soft' | 'excited' | 'sly' | 'neutral'

export interface CastLine {
  roleId: string
  line: string
  emotion?: RoleEmotion
}

export interface RoleReply {
  roleId: string
  text: string
  emotion: RoleEmotion
  notice?: string
}

export interface ConversationTurn {
  id: string
  chapter: number
  question: string
  answer: string
  roleId: string
  channel: InteractionChannel
  suggestions: string[]
  notice?: string
  replies?: RoleReply[]
  checkoutQuote?: string
}

export interface ProductProfile {
  kind: 'goods' | 'service' | 'digital' | 'bundle'
  seller: string
  included: string[]
  specifications: { label: string; value: string }[]
  fulfillmentMethod: 'shipment' | 'pickup' | 'appointment' | 'online'
  fulfillment: string
  suitableFor: string
  restrictions: string
  afterSales: string
  reviewSnippets: string[]
}

export interface SceneSpec {
  id: string
  seed: string
  chapter: number
  title: string
  salesPitch: string
  productName: string
  productProfile?: ProductProfile
  category: 'food' | 'drink' | 'wear' | 'live' | 'move' | 'play' | 'learn' | 'beauty' | 'luxury'
  visualKey: ProductVisualKey
  caseInfo?: CaseInfo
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

export interface LedgerEntry {
  id?: string
  orderId?: string
  sceneId?: string
  chargeId?: string
  chapter: number
  title: string
  action: string
  amount: number
}

export interface DecisionFeedback {
  type: 'buy' | 'skip'
  sceneId: string
  productName: string
  amount: number
  dueCharges: LedgerEntry[]
  orderId?: string
}

export interface RunFeedback {
  kind: 'purchase' | 'fixed' | 'reveal' | 'skip' | 'chat' | 'ending' | 'resume'
  title: string
  body: string
  roleId: string
  badge?: string
  decision?: DecisionFeedback
  purchasedScene?: SceneSpec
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
  playMode?: PlayMode
  casebook?: { id: string; totalCases: number; completedCases: number; date?: string; replayCaseId?: string }
  currentScene: SceneSpec
  queue: SceneSpec[]
  orders: OrderRecord[]
  futureCharges: FutureChargeSpec[]
  history: LedgerEntry[]
  conversation: ConversationTurn[]
  suggestions: string[]
  feedback: RunFeedback | null
  actionReceipts?: Record<string, string>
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
  persistence?: RunPersistence
}

export interface RunIntent {
  runId: string
  type: IntentType
  channel: InteractionChannel
  text?: string
  upsellIds?: string[]
  sceneId?: string
  actionId?: string
}
