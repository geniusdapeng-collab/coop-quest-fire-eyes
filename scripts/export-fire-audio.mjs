import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(new URL('../', import.meta.url).pathname)
const output = resolve(process.argv[2] || '/tmp/fire-audio-manifest.json')
const server = await createServer({ root, configFile: false, logLevel: 'silent', appType: 'custom', server: { middlewareMode: true } })

try {
  const content = await server.ssrLoadModule('/src/fire/content.ts')
  const { excerpt } = await server.ssrLoadModule('/src/game/speech.ts')
  const entries = new Map()
  function add(key, text, role) {
    const spoken = excerpt(text)
    if (entries.has(key) && entries.get(key).text !== spoken) throw new Error(`Voice key ${key} has two different texts`)
    if (!entries.has(key)) {
      const profile = role === '热心闺蜜'
        ? { voice: 'zh-CN-XiaoyiNeural', rate: '-6%', pitch: '+5Hz' }
        : { voice: 'zh-CN-XiaoxiaoNeural', rate: '+8%', pitch: '+5Hz' }
      entries.set(key, { key, text: spoken, role, ...profile })
    }
  }
  function addOutcome(outcome) { add(outcome.voiceKey, outcome.detail, outcome.fell ? '唠叨丈母娘' : '热心闺蜜') }
  function session(eventId, patch = {}) { return { ...content.defaultShopSession(eventId), ...patch } }
  function event(id) { return content.FIRE_EVENT_MAP.get(id) }

  addOutcome(content.resolveTrap(event('trial-02'), session('trial-02', { club: true, openedTerms: false })))
  addOutcome(content.resolveTrap(event('trial-02'), session('trial-02', { club: true, openedTerms: true })))
  addOutcome(content.resolveTrap(event('trial-02'), session('trial-02', { club: false })))
  addOutcome(content.skipOutcome(event('trial-02')))

  addOutcome(content.resolveTrap(event('thermos-06'), session('thermos-06', { selectedPlan: 'bundle', donation: true, club: true, openedTerms: true, compared: true, needsExtras: true })))
  addOutcome(content.resolveTrap(event('thermos-06'), session('thermos-06', { selectedPlan: 'bundle', donation: true, club: true, openedTerms: false, compared: false })))
  addOutcome(content.resolveTrap(event('thermos-06'), session('thermos-06', { selectedPlan: 'single', club: true, openedTerms: false })))
  addOutcome(content.resolveTrap(event('thermos-06'), session('thermos-06', { selectedPlan: 'single', club: true, openedTerms: true })))
  addOutcome(content.resolveTrap(event('thermos-06'), session('thermos-06', { selectedPlan: 'single', club: false })))
  addOutcome(content.skipOutcome(event('thermos-06')))

  addOutcome(content.resolveTrap(event('installment-09'), session('installment-09', { compared: false })))
  addOutcome(content.resolveTrap(event('installment-09'), session('installment-09', { compared: true })))
  addOutcome(content.alternativeOutcome(event('installment-09'), 'full'))
  addOutcome(content.skipOutcome(event('installment-09')))

  addOutcome(content.resolveTrap(event('coat-12'), session('coat-12', { checkedHistory: true })))
  addOutcome(content.resolveTrap(event('coat-12'), session('coat-12', { checkedHistory: false })))
  addOutcome(content.skipOutcome(event('coat-12')))

  addOutcome(content.resolveTrap(event('course-18'), session('course-18', { scheduleChecked: true })))
  addOutcome(content.resolveTrap(event('course-18'), session('course-18', { scheduleChecked: false })))
  addOutcome(content.alternativeOutcome(event('course-18'), 'single-course'))
  addOutcome(content.alternativeOutcome(event('course-18'), 'trial-course'))
  addOutcome(content.skipOutcome(event('course-18')))

  addOutcome(content.resolveTrap(event('quiz-21'), session('quiz-21', { quizReplays: 1, answerSet: 2 })))
  addOutcome(content.resolveTrap(event('quiz-21'), session('quiz-21', { quizReplays: 0, answerSet: 1 })))
  addOutcome(content.skipOutcome(event('quiz-21')))

  addOutcome(content.resolveTrap(event('honest-28'), session('honest-28')))
  addOutcome(content.skipOutcome(event('honest-28')))

  add(content.resolveNonTrap(event('life-03'), { outcomes: {} }).voiceKey, content.resolveNonTrap(event('life-03'), { outcomes: {} }).body, '唠叨丈母娘')
  for (const fell of [true, false]) {
    let feedback = content.resolveNonTrap(event('renewal-04'), { outcomes: { 'trial-02': { fell, choice: 'subscribe' } } })
    add(feedback.voiceKey, feedback.body, '唠叨丈母娘')
    feedback = content.resolveNonTrap(event('installment-second-16'), { outcomes: { 'installment-09': { fell, choice: 'installments' } } })
    add(feedback.voiceKey, feedback.body, '唠叨丈母娘')
    feedback = content.resolveNonTrap(event('course-review-22'), { outcomes: { 'course-18': { fell, choice: 'package' } } })
    add(feedback.voiceKey, feedback.body, '唠叨丈母娘')
    feedback = content.resolveNonTrap(event('club-26'), { outcomes: { 'thermos-06': { fell, choice: 'single-club' } } })
    add(feedback.voiceKey, feedback.body, '唠叨丈母娘')
  }
  for (const [eventId, choice] of [['trial-clean-04', 'clean'], ['coat-reset-15', 'buy']]) {
    const feedback = content.resolveNonTrap(event(eventId), { outcomes: { [event(eventId).condition.eventId]: { choice, fell: false } } })
    add(feedback.voiceKey, feedback.body, '唠叨丈母娘')
  }
  add('fire-deficit', '这条时间线在这里停住了。不是人生失败，是这张账单确实排不过去。', '唠叨丈母娘')

  const manifest = { products: [], cues: [], tts: [...entries.values()] }
  writeFileSync(output, JSON.stringify(manifest, null, 2))
  console.log(`Fire Eyes audio manifest: ${output}`)
  console.log(`Explicit dialogue MP3s: ${manifest.tts.length}`)
} finally {
  await server.close()
}
