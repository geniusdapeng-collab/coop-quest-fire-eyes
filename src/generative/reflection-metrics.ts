const STORAGE = 'fire-eyes.playtest-events.v1'
const visit = crypto.randomUUID()

type Metric =
  | 'session_start' | 'entry_ready' | 'stage_entered' | 'page_hidden' | 'page_resume'
  | 'card_revealed' | 'alternatives_compared' | 'egg_visible' | 'accessory_unlocked' | 'accessory_equipped'
  | 'decision_committed' | 'grant_committed' | 'revisit_bookmarked' | 'revisit_card_opened' | 'revisit_card_completed'
  | 'vision_opened' | 'dialogue_resolved' | 'album_completed'

export function trackReflection(name: Metric, detail: { scene?: string; stage?: string; source?: string; outcome?: string; waitMs?: number } = {}) {
  try {
    const prior = JSON.parse(localStorage.getItem(STORAGE) ?? '[]')
    const records: unknown[] = Array.isArray(prior) ? prior.slice(-249) : []
    records.push({ name, ...detail, visit, at: Date.now(), elapsedMs: Math.round(performance.now()) })
    localStorage.setItem(STORAGE, JSON.stringify(records))
  } catch {
    // A blocked storage sandbox leaves gameplay available.
  }
}
