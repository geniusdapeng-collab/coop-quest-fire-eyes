import type { FinalSummary, RunIntent, RunState, SceneSpec } from '../../contracts/generative'
import { makeOfflineScene } from './offline'
import { suggestionsForScene } from './suggestions'

export { suggestionsForScene } from './suggestions'

export function createInitialRun(id: string, seed: string, salary = 6000): RunState {
  return {
    id,
    seed,
    revision: 1,
    chapter: 1,
    salary,
    cash: salary,
    creditUsed: 0,
    paid: 0,
    status: 'shopping',
    combo: 0,
    bestCombo: 0,
    currentScene: makeOfflineScene(seed, 1),
    queue: [makeOfflineScene(seed, 2), makeOfflineScene(seed, 3)],
    orders: [],
    futureCharges: [],
    history: [{ chapter: 0, title: '开局模拟资金', action: '到账', amount: salary }],
    conversation: [],
    suggestions: suggestionsForScene(makeOfflineScene(seed, 1)),
    feedback: null,
    generation: { preferred: 'ai', active: 'offline', notice: '先用本地场景开局，AI 在后台预热。', generatedCount: 0 },
  }
}

function pay(state: RunState, amount: number): void {
  const cashPayment = Math.min(state.cash, amount)
  state.cash = Math.max(0, state.cash - cashPayment)
  state.creditUsed += Math.max(0, amount - cashPayment)
  state.paid += amount
}

function processDueCharges(state: RunState): void {
  const due = state.futureCharges.filter((charge) => charge.dueChapter <= state.chapter)
  if (!due.length) return
  for (const charge of due) {
    pay(state, charge.amount)
    state.history.push({ chapter: state.chapter, title: charge.label, action: charge.kind === 'installment' ? '分期扣款' : '订阅续费', amount: -charge.amount })
  }
  state.futureCharges = state.futureCharges.filter((charge) => charge.dueChapter > state.chapter)
}

export function queueAfterCurrentChapter(state: Pick<RunState, 'chapter' | 'queue'>): SceneSpec[] {
  const queue: SceneSpec[] = []
  for (const scene of state.queue) {
    if (scene.chapter === state.chapter + queue.length + 1) queue.push(scene)
  }
  return queue
}

function advanceScene(state: RunState): void {
  state.queue = queueAfterCurrentChapter(state)
  state.chapter += 1
  state.currentScene = state.queue.shift() ?? makeOfflineScene(state.seed, state.chapter)
  state.suggestions = suggestionsForScene(state.currentScene)
  processDueCharges(state)
}

export function getFinalSummary(state: RunState): FinalSummary {
  const outstanding = state.futureCharges.reduce((sum, charge) => sum + charge.amount, 0)
  const totalCommitment = state.paid + outstanding
  return {
    paid: state.paid,
    outstanding,
    totalCommitment,
    creditUsed: state.creditUsed,
    salary: state.salary,
    grossYears: totalCommitment / (state.salary * 12),
    disposableYears: totalCommitment / (state.salary * 0.35 * 12),
    orderCount: state.orders.length,
    bestCombo: state.bestCombo,
  }
}

export function applyIntent(state: RunState, intent: RunIntent): RunState {
  if (intent.type === 'resume') {
    state.status = 'shopping'
    state.feedback = { kind: 'resume', title: '快乐继续，账单也继续记着', body: '没问题，接着逛。已经发生的订单不会消失，后面的承诺也会按日期到来。', roleId: 'friend' }
    return state
  }
  if (state.status === 'settled') return state

  if (intent.type === 'end') {
    const summary = getFinalSummary(state)
    state.status = 'settled'
    state.feedback = {
      kind: 'ending',
      title: `这次一共承诺了 ${summary.totalCommitment.toLocaleString('zh-CN', { maximumFractionDigits: 2 })} 元`,
      body: `按你设定的月薪，相当于 ${summary.grossYears.toFixed(1)} 年全部工资。先别急着揉眼睛，每一笔都能追回原订单。`,
      roleId: 'dragon',
    }
    return state
  }

  if (intent.type === 'chat') {
    const text = intent.text?.trim() || '你为什么推荐这个？'
    state.feedback = {
      kind: 'chat',
      title: '商家来接住这句话',
      body: `你问“${text}”。因为这件商品刚好对上了你最近表现出的喜欢；不过买不买由你，不需要先证明什么。`,
      roleId: 'merchant',
    }
    return state
  }

  if (intent.type === 'skip') {
    state.combo = 0
    state.history.push({ chapter: state.chapter, title: state.currentScene.productName, action: '换一批', amount: 0 })
    state.feedback = { kind: 'skip', title: '没关系，下一份快乐接着来', body: '这次先放下不等于错过人生。你也可以直接说“换一批”，商城继续给你惊喜。', roleId: 'friend' }
    advanceScene(state)
    return state
  }

  const scene = state.currentScene
  const selectedUpsells = scene.upsells.filter((upsell) => intent.upsellIds?.includes(upsell.id) ?? upsell.selectedByDefault)
  const upsellTotal = selectedUpsells.reduce((sum, upsell) => sum + upsell.price, 0)
  const amount = Math.max(0, scene.basePrice + scene.shipping + upsellTotal - scene.discount)
  pay(state, amount)
  state.orders.push({ id: `${scene.id}-order-${state.orders.length + 1}`, sceneId: scene.id, chapter: scene.chapter, productName: scene.productName, amount, channel: intent.channel, upsellLabels: selectedUpsells.map((upsell) => upsell.label) })
  state.futureCharges.push(...scene.futureCharges)
  state.combo += 1
  state.bestCombo = Math.max(state.bestCombo, state.combo)
  state.history.push({ chapter: scene.chapter, title: scene.productName, action: intent.channel === 'voice' ? '语音下单' : intent.channel === 'text' ? '打字下单' : '点击下单', amount: -amount })
  state.feedback = {
    kind: 'purchase',
    title: state.combo >= 3 ? `快乐连击 × ${state.combo}，爽感继续！` : '快乐到账，这次选得真漂亮',
    body: state.combo >= 4
      ? `咕哒！第 ${state.combo} 枚快乐蛋进窝！我给「${scene.productName}」在图鉴上盖个爪印。`
      : `想到${scene.emotionalReward}，我都替你笑了。${selectedUpsells.length ? '你挑的搭配也一起记好了。' : '这一份喜欢刚刚好。'}`,
    roleId: state.combo >= 4 ? 'chicken' : 'friend',
    badge: state.combo >= 3 ? `快乐连击 × ${state.combo}` : '快乐图鉴 + 1',
  }
  advanceScene(state)
  return state
}

export function sceneTotal(scene: SceneSpec, upsellIds?: string[]): number {
  const extras = scene.upsells.filter((item) => upsellIds?.includes(item.id) ?? item.selectedByDefault).reduce((sum, item) => sum + item.price, 0)
  return Math.max(0, scene.basePrice + scene.shipping + extras - scene.discount)
}
