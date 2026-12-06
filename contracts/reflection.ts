import type { ReflectionPlay } from './reflection-play'

export const OPENING_BALANCE = 15_000_000
export const POCKETS = ['care', 'future', 'joy'] as const
export type Pocket = typeof POCKETS[number]
export const POCKET_NAMES: Record<Pocket, string> = { care: '节俭预算', future: '长期意愿账户', joy: '即时快乐限额' }
export const DEFAULT_POCKETS: Record<Pocket, number> = { care: 6_000_000, future: 6_000_000, joy: 3_000_000 }

export const DESIRE_TAGS = ['商品需求', '情绪需求', '身份需求', '关系需求', '长期意愿', '即时欲望', '未想清楚'] as const
export type DesireTag = typeof DESIRE_TAGS[number]
export type Horizon = 'now' | 'long' | 'unknown'
export type Speaker = '小鸡' | '生活预演师'
export type Stage = 'entry' | 'entry-check' | 'funding' | 'budget' | 'surface' | 'depth' | 'depth-check'
  | 'vision-invite' | 'vision-name' | 'vision-routine' | 'vision-resources' | 'vision-plan' | 'vision-preview'
  | 'vision-budget' | 'vision-memory' | 'decision' | 'review' | 'complete'
export type Choice = 'buy' | 'pass' | 'delay' | 'alternative' | 'invest'
export const CHOICE_NAMES: Record<Choice, string> = {
  buy: '买下', pass: '放回', delay: '以后再看', alternative: '采用替代方案', invest: '为长期意愿预留',
}
export type Action = 'none' | 'grant' | 'update-scene' | 'open-vision' | 'budget' | 'decision' | 'close'
export type MoneyImpact = 'none' | 'amount' | 'allocation'

export interface MessageOption { id: string; label: string }
export interface ModelReceipt { model: string; responseId: string }
export interface Dialogue {
  role: Speaker
  node: Stage
  text: string
  question?: string
  options: MessageOption[]
  tags: DesireTag[]
  horizon: Horizon
  action: Action
  moneyImpact: MoneyImpact
  source: 'script' | 'model' | 'fallback'
  model?: ModelReceipt
}
export interface Turn { id: string; text: string; reply: Dialogue; at: number; receiptId?: string; fingerprint?: string }

export interface Motivation {
  summary: string
  tags: DesireTag[]
  horizon: Horizon
  status: 'proposed' | 'confirmed' | 'skipped'
}
export interface Memory { title: string; summary: string; scope: 'session' | 'profile'; sourceStart?: number }
export interface Vision {
  phase: 'invited' | 'clarifying' | 'mapping' | 'planning' | 'preview' | 'returning' | 'paused' | 'completed'
  title?: string
  routine?: string
  resources?: { existing: string; paid: string; optional: string }
  steps?: string[]
  acts?: { morning: string; day: string; evening: string }
  sourceStart: number
}

export interface PriceQuote { offerId: string; label: string; now: number; future: { label: string; amount: number; afterChapters: number }[]; total: number }
export interface Offer { id: string; name: string; now: number; detail: string; later?: PriceQuote['future'] }
export interface ReflectionCase {
  id: string; category: string; title: string; image?: string
  product: Offer; alternatives: Offer[]; comparison: string; question: string; motives: string[]
}

export interface TransferMove { from: Pocket; amount: number }
export interface TransferProposal extends TransferMove {
  kind: 'transfer'; to: Pocket; invest?: boolean; additional?: TransferMove
  purchase?: { choice: 'buy' | 'alternative'; quote: PriceQuote }
}
export function transferMoves(transfer: TransferProposal): TransferMove[] {
  const first = { from: transfer.from, amount: transfer.amount }
  return transfer.additional ? [first, transfer.additional] : [first]
}

export type Proposal =
  | { kind: 'grant'; amount: number }
  | { kind: 'budget'; distribution: Record<Pocket, number> }
  | TransferProposal
  | { kind: 'choice'; choice: Choice; quote?: PriceQuote; pocket?: Pocket; revisitAt?: number }
export type ProposalCard = Proposal & { id: string; sceneId?: string; expiresAt: number }
export interface Obligation { id: string; label: string; orderId: string; pocket: Pocket; amount: number; locked: number; dueChapter: number }
export interface Wallet { credited: number; unassigned: number; available: Record<Pocket, number>; paid: number; grantReceipt?: string; legacyCredit?: number }
export interface Receipt {
  id: string; kind: 'grant' | 'budget' | 'transfer' | 'purchase' | 'decision' | 'due' | 'legacy'
  label: string; amount: number; at: number; sceneId?: string; pocket?: Pocket; orderId?: string; future?: number
}
export interface DecisionRecord {
  receiptId: string; sceneId: string; choice: Choice; label: string; amount: number; total: number; at: number; revisitAt?: number
}
export interface ReflectionState {
  kind: 'reflection-v1'; id: string; seed: string; salary: number; revision: number; chapter: number; ownerHash: string
  stage: Stage; sceneIndex: number; openingSceneIndex?: number; paused: boolean; deferredStage?: Stage
  initialMeaning?: Motivation; surface?: string; motive?: Motivation; reply: Dialogue; openingReply: Dialogue; restartRequested?: boolean
  wallet?: Wallet; obligations: Obligation[]; proposal?: ProposalCard; receipts: Receipt[]; decisions: DecisionRecord[]
  history: Turn[]; memory?: Memory; vision?: Vision; visited: string[]; play?: ReflectionPlay
  replay?: { previousIndex: number; recordId: string }
  challenge?: { kind: 'daily' | 'weekly'; queue: number[]; returnIndex: number }
}
export type ReflectionView = Omit<ReflectionState, 'ownerHash' | 'history' | 'seed' | 'salary'> & {
  scene?: ReflectionCase; recent: Turn[]; pastCount: number; playDay: number
}
export const moneyText = (cents: number) => new Intl.NumberFormat('zh-CN', {
  style: 'currency', currency: 'CNY', maximumFractionDigits: 2, minimumFractionDigits: 0,
}).format(cents / 100).replace('CN¥', '¥')
