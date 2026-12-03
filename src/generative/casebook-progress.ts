import type { InteractionChannel, SceneSpec } from '@contracts/generative'
import type { CaseTopic } from '@contracts/casebook'

const STORAGE_KEY = 'fire-eyes.casebook.v1'
const EVENT_KEY = 'fire-eyes.events.v1'

export const ACCESSORIES = [
  { id: 'amber', name: '蜜糖扣环', cost: 2 },
  { id: 'mint', name: '薄荷星扣', cost: 4 },
] as const

type AccessoryId = typeof ACCESSORIES[number]['id']

export interface CaseChoice {
  action: 'buy' | 'skip'
  now: number
  upsellLabels?: string[]
  future: number
  total: number
}

export interface CaseDiscovery {
  caseId: string
  topic: CaseTopic
  productName: string
  identified: string
  snapshot?: SceneSpec
  first: CaseChoice
  latest: CaseChoice
  discoveredAt: number
  reviewedAt: number
}

export interface DecisionAttempt {
  id: string
  scene: SceneSpec
  type: 'buy' | 'skip'
  reviewed: boolean
  selected: string[]
  channel?: InteractionChannel
  text?: string
}

export interface GameCheckpoint {
  runId: string
  screen: 'shop' | 'feedback' | 'settlement'
  sceneId?: string
  chapter?: number
  evidenceSceneId?: string
  judgments?: number
  reserve?: number
  confirmedScene?: SceneSpec
  pending?: DecisionAttempt
}

export interface CasebookProfile {
  version: 1
  openedAt: number
  firstDiscoveryDate?: string
  checkpoint?: GameCheckpoint
  discoveries: Record<string, CaseDiscovery>
  accessories: AccessoryId[]
  equipped?: AccessoryId
  previewDate?: string
  pinnedCase?: { caseId: string; pinnedOn: string }
}

function initialProfile(): CasebookProfile {
  return { version: 1, openedAt: Date.now(), discoveries: {}, accessories: [] }
}

export function readCasebook(): CasebookProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return initialProfile()
    const value: CasebookProfile = JSON.parse(raw)
    if (value.version !== 1 || typeof value.openedAt !== 'number' ||
      !value.discoveries || typeof value.discoveries !== 'object' || Array.isArray(value.discoveries) ||
      !Array.isArray(value.accessories)) return initialProfile()
    return value
  } catch {
    return initialProfile()
  }
}

export function saveCasebook(value: CasebookProfile): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function isCasebookStorage(event: StorageEvent): boolean {
  return event.key === STORAGE_KEY
}

const shanghaiDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function gameDate(time = Date.now()): string {
  const parts = shanghaiDate.formatToParts(new Date(time))
  return ['year', 'month', 'day'].map(kind => parts.find(part => part.type === kind)?.value).join('-')
}

export function daySince(date: string, previousDate: string): number {
  return Math.floor((Date.parse(date) - Date.parse(previousDate)) / 86_400_000)
}

export function sortedDiscoveries(profile: CasebookProfile): CaseDiscovery[] {
  return Object.values(profile.discoveries).sort((a, b) => b.reviewedAt - a.reviewedAt)
}

export function eggBalance(profile: CasebookProfile): number {
  const spent = ACCESSORIES.filter(item => profile.accessories.includes(item.id)).reduce((sum, item) => sum + item.cost, 0)
  return Math.max(0, Object.keys(profile.discoveries).length - spent)
}

export function equipAccessory(profile: CasebookProfile, id: AccessoryId): CasebookProfile {
  if (profile.accessories.includes(id)) return { ...profile, equipped: id }
  const item = ACCESSORIES.find(accessory => accessory.id === id)
  if (!item || eggBalance(profile) < item.cost) return profile
  return { ...profile, accessories: [...profile.accessories, id], equipped: id }
}

export function recordDiscovery(
  profile: CasebookProfile, scene: SceneSpec, choice: CaseChoice, now = Date.now(),
): CasebookProfile {
  if (!scene.caseInfo) return profile
  const { caseId, topic, evidence } = scene.caseInfo
  const existing = Object.hasOwn(profile.discoveries, caseId) ? profile.discoveries[caseId] : undefined
  const discovery: CaseDiscovery = existing ? { ...existing, latest: choice, reviewedAt: now } : {
    caseId, topic, productName: scene.productName, identified: evidence.text, snapshot: scene,
    first: choice, latest: choice, discoveredAt: now, reviewedAt: now,
  }
  return {
    ...profile,
    firstDiscoveryDate: profile.firstDiscoveryDate ?? gameDate(now),
    discoveries: { ...profile.discoveries, [caseId]: discovery },
  }
}

type EventName =
  'landing_view' | 'first_interactive' | 'evidence_revealed' | 'decision_committed' |
  'reward_granted' | 'cosmetic_equipped' | 'resume_result' | 'settlement_view' |
  'challenge_started' | 'challenge_completed' | 'case_pinned' | 'ad_offer_seen' | 'ad_opt_in' | 'ad_cancelled' | 'ad_completed'

export function trackCasebook(name: EventName, fields: Record<string, string | number | boolean> = {}): void {
  try {
    const events = JSON.parse(localStorage.getItem(EVENT_KEY) ?? '[]')
    const history = Array.isArray(events) ? events.slice(-249) : []
    localStorage.setItem(EVENT_KEY, JSON.stringify([
      ...history, { id: crypto.randomUUID(), date: new Date().toISOString(), name, ...fields },
    ]))
  } catch {
    // A browser storage failure never blocks play.
  }
}
