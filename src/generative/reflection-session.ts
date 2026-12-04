import type { Turn } from '@contracts/reflection'

const STORAGE = 'fire-eyes.reflection.v1'
const DRAFT = 'fire-eyes.reflection.draft'
const validId = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i

export interface Access { sessionId: string; browserKey: string }
export interface PendingMessage {
  expectedRevision: number; messageId: string; text?: string; optionId?: string; proposalId?: string
}

let cached: Access | undefined

function save(access: Access) {
  cached = access
  try { localStorage.setItem(STORAGE, JSON.stringify(access)) } catch { /* The in-tab session remains usable. */ }
}

export function accessForTab(): Access {
  if (cached) return cached
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE) ?? 'null')
    if (value && /^[a-f\d]{32}\.[a-f\d]{32}$/i.test(value.browserKey) && validId.test(value.sessionId)) {
      cached = value as Access
      return cached
    }
  } catch { /* Start a new in-tab session. */ }
  const key = crypto.randomUUID().replaceAll('-', '') + '.' + crypto.randomUUID().replaceAll('-', '')
  const access = { browserKey: key, sessionId: crypto.randomUUID() }
  save(access)
  return access
}

export function legacyRunId() {
  try {
    const value = JSON.parse(localStorage.getItem('fire-eyes.casebook.v1') ?? 'null')?.checkpoint?.runId
    return typeof value === 'string' && validId.test(value) ? value : undefined
  } catch { return undefined }
}

export function recordSession(access: Access) {
  save(access)
}

export function draftFor(sessionId: string): string {
  try { return sessionStorage.getItem(DRAFT + ':' + sessionId) ?? '' } catch { return '' }
}

export function storeDraft(sessionId: string, text: string) {
  try {
    if (text) sessionStorage.setItem(DRAFT + ':' + sessionId, text)
    else sessionStorage.removeItem(DRAFT + ':' + sessionId)
  } catch { /* Quota and private browsing must not interrupt the conversation. */ }
}

export function formatComparison(decisions: { sceneId: string; receiptId: string; total: number }[]) {
  return decisions.filter((record, index) => decisions.findIndex(item => item.sceneId === record.sceneId) !== index)
    .map(record => ({ record, first: decisions.find(item => item.sceneId === record.sceneId)! }))
}

export function userTurnLabel(turn: Turn) {
  return turn.text === '［已移除愿景表达］' ? '这条表达已移除' : turn.text
}
