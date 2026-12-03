import type { FinalSummary, LedgerEntry, PlayMode, RunIntent, RunState, SceneSpec } from '../../contracts/generative'
import { quoteScene } from '../../contracts/pricing'
import { makeOfflineScene } from './offline'
import { suggestionsForScene } from './suggestions'

export { suggestionsForScene } from './suggestions'

export function createInitialRun(id: string, seed: string, salary = 6000, options: {
  playMode?: PlayMode
  casebook?: RunState['casebook']
  scenes?: SceneSpec[]
} = {}): RunState {
  const openingCash = options.casebook ? options.casebook.id === 'starter' ? 150 : 240 : salary
  const initial = [1, 2, 3].map((chapter, index) => options.scenes?.[index] ?? makeOfflineScene(seed, chapter))
  return {
    id,
    seed,
    revision: 1,
    chapter: 1,
    salary,
    cash: openingCash,
    creditUsed: 0,
    paid: 0,
    status: 'shopping',
    combo: 0,
    bestCombo: 0,
    playMode: options.playMode ?? 'infinite',
    casebook: options.casebook,
    currentScene: initial[0],
    queue: initial.slice(1),
    orders: [],
    futureCharges: [],
    history: [{ id: `${id}:funds`, chapter: 0, title: '开局模拟资金', action: '到账', amount: openingCash }],
    conversation: [],
    suggestions: suggestionsForScene(initial[0]),
    feedback: null,
    generation: { preferred: 'ai', active: 'offline', notice: null, generatedCount: 0 },
  }
}

function pay(state: RunState, amount: number): void {
  const cashPayment = Math.min(state.cash, amount)
  state.cash = Math.max(0, state.cash - cashPayment)
  state.creditUsed += Math.max(0, amount - cashPayment)
  state.paid += amount
}

function processDueCharges(state: RunState): LedgerEntry[] {
  const due = state.futureCharges.filter((charge) => charge.dueChapter <= state.chapter)
  const ledger = due.map((charge, index): LedgerEntry => {
    pay(state, charge.amount)
    return {
      id: `${state.id}:due:${state.history.length + index}:${charge.id}`,
      chargeId: charge.id,
      orderId: charge.orderId,
      sceneId: charge.sceneId,
      chapter: state.chapter,
      title: charge.label,
      action: charge.kind === 'installment' ? '分期扣款' : '订阅续费',
      amount: -charge.amount,
    }
  })
  state.history.push(...ledger)
  state.futureCharges = state.futureCharges.filter((charge) => charge.dueChapter > state.chapter)
  return ledger
}

export function queueAfterCurrentChapter(state: Pick<RunState, 'chapter' | 'queue'>): SceneSpec[] {
  const queue: SceneSpec[] = []
  for (const scene of state.queue) {
    if (scene.chapter === state.chapter + queue.length + 1) queue.push(scene)
  }
  return queue
}

function advanceScene(state: RunState): LedgerEntry[] {
  if (state.casebook && state.chapter <= state.casebook.totalCases) state.casebook.completedCases = state.chapter
  state.queue = queueAfterCurrentChapter(state)
  state.chapter += 1
  state.currentScene = state.queue.shift() ?? makeOfflineScene(state.seed, state.chapter)
  state.suggestions = suggestionsForScene(state.currentScene)
  return processDueCharges(state)
}

export function getFinalSummary(state: RunState): FinalSummary {
  const outstanding = state.futureCharges.reduce((sum, charge) => sum + charge.amount, 0)
  const totalCommitment = state.paid + outstanding
  const annualSalary = state.salary * 12
  return {
    paid: state.paid,
    outstanding,
    totalCommitment,
    creditUsed: state.creditUsed,
    salary: state.salary,
    grossYears: annualSalary > 0 ? totalCommitment / annualSalary : 0,
    disposableYears: annualSalary > 0 ? totalCommitment / (annualSalary * 0.35) : 0,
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

  const scene = state.currentScene
  const isCurated = Boolean(state.casebook && state.chapter <= state.casebook.totalCases)
  if (intent.type === 'skip') {
    if (!isCurated) state.combo = 0
    state.history.push({ id: `${state.id}:skip:${scene.id}`, sceneId: scene.id, chapter: state.chapter, title: scene.productName, action: '放回', amount: 0 })
    const dueCharges = advanceScene(state)
    state.feedback = {
      kind: 'skip',
      title: '这件放回了',
      body: '这件商品没有生成模拟订单。',
      roleId: 'friend',
      decision: { type: 'skip', sceneId: scene.id, productName: scene.productName, amount: 0, dueCharges },
    }
    return state
  }

  const { selectedUpsells, payable: amount, futureCharges } = quoteScene(scene, intent.upsellIds)
  pay(state, amount)
  const orderId = `${state.id}:${scene.id}:order:${state.orders.length + 1}`
  state.orders.push({ id: orderId, sceneId: scene.id, chapter: scene.chapter, productName: scene.productName, amount, channel: intent.channel, upsellLabels: selectedUpsells.map((upsell) => upsell.label) })
  state.futureCharges.push(...futureCharges.map((charge, index) => ({
    ...charge, id: `${orderId}:charge:${index + 1}:${charge.id}`, orderId, sceneId: scene.id,
  })))
  if (!isCurated) {
    state.combo += 1
    state.bestCombo = Math.max(state.bestCombo, state.combo)
  }
  state.history.push({
    id: `${orderId}:paid`, orderId, sceneId: scene.id, chapter: scene.chapter, title: scene.productName,
    action: intent.channel === 'voice' ? '语音下单' : intent.channel === 'text' ? '打字下单' : '点击下单', amount: amount ? -amount : 0,
  })
  const dueCharges = advanceScene(state)
  state.feedback = {
    kind: 'purchase',
    title: isCurated ? '这件已记入模拟账本' : state.combo >= 3 ? `快乐连击 × ${state.combo}，爽感继续！` : '快乐到账，这次选得真漂亮',
    body: isCurated ? '你可以在账本里核对这次选择的金额。' : state.combo >= 4
      ? `咕哒！第 ${state.combo} 枚快乐蛋进窝！我给「${scene.productName}」在图鉴上盖个爪印。`
      : `想到${scene.emotionalReward}，我都替你笑了。${selectedUpsells.length ? '你挑的搭配也一起记好了。' : '这一份喜欢刚刚好。'}`,
    roleId: state.combo >= 4 ? 'chicken' : 'friend',
    badge: isCurated ? undefined : state.combo >= 3 ? `快乐连击 × ${state.combo}` : '快乐图鉴 + 1',
    decision: { type: 'buy', sceneId: scene.id, productName: scene.productName, amount, orderId, dueCharges },
    purchasedScene: scene,
  }
  return state
}

export function sceneTotal(scene: SceneSpec, upsellIds?: string[]): number {
  return quoteScene(scene, upsellIds).payable
}
