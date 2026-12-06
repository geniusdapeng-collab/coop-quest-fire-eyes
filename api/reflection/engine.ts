import { discoveredCases, FREE_CASES, visionSample } from '../../contracts/reflection-play'
import { REFLECTION_CASES, offerQuote, reflectionCase } from '../../contracts/reflection-catalog'
import {
  CHOICE_NAMES, DEFAULT_POCKETS, OPENING_BALANCE, POCKET_NAMES, POCKETS, moneyText, transferMoves,
  type Dialogue, type Motivation, type Offer, type Pocket, type Proposal, type ReflectionState, type Stage,
} from '../../contracts/reflection'
import { option as o, say, short, skipped, understood } from './dialogue'
import { executeProposal, settleDue } from './wallet'
import { privateText, type ModelReading } from './model'

const DAY = 86_400_000
const ZONE = 28_800_000
const nextDay = (now: number) => (Math.floor((now + ZONE) / DAY) + 1) * DAY - ZONE
const positive = /^(?:好|可以|对|是|确认|同意|继续|领钱|领取|确认领取|确认分法|确认转袋|确认买|确认买下|确认购买|确认采用|确认放回|确认明天看|确认这次决定|确认订这一桌|确认买这一份|确定|就这样)[。！!]*$/u
const skipQuestion = /^(?:跳过(?:这问|原因|复盘|预演|细分)?|不想聊(?:了)?|先留空|不想说|不展开)[。！!]*$/u
const correction = /^(?:不是|不对|我改|我想改|改成|你误会)/u
const orderMention = /(?:买下|下单|买这个|买一份|就买|我想买|我买|我想订|我要订|订这|订一|^买$)/u

export function currentCase(state: ReflectionState) {
  return state.stage === 'complete' ? undefined : REFLECTION_CASES[state.sceneIndex]
}

function setStage(state: ReflectionState, stage: Stage) {
  state.stage = stage
  state.proposal = undefined
}

function choices(state: ReflectionState, lead?: string) {
  const scene = currentCase(state)
  say(state, lead ?? (state.motive?.status === 'confirmed' ? '你在意的是「' + short(state.motive.summary, 26) + '」。' : scene?.comparison ?? '你可以按自己的节奏做决定。'),
    '现在想怎么选', [o('buy', '看购买方案'), o('alternatives', '看看替代'), o('pass', '放回'), o('delay', '明天再看')])
}

function front(state: ReflectionState, lead?: string) {
  const scene = currentCase(state)
  if (!scene) return
  const prior = state.memory?.summary
  say(state, (lead ?? '') + scene.product.name + '，总价 ' + moneyText(offerQuote(scene.product).total) + '。' + (prior ? '你之前留过「' + short(prior, 15) + '」。' : ''),
    '这笔钱，你最想买到哪一部分', [o('buy', '看购买方案'), o('alternatives', '看看替代'), o('pass', '放回'),
      o('product', '就想了解这件'), o('terms', '先看交易条款'), o('skip', '跳过原因'), o('direct', '直接看怎么选')])
}

export function createReflection(id: string, ownerHash: string): ReflectionState {
  const state: ReflectionState = {
    kind: 'reflection-v1', id, ownerHash, seed: 'reflection-v1', salary: 0, revision: 1, chapter: 0,
    stage: 'entry', sceneIndex: 0, paused: false, obligations: [], receipts: [], decisions: [],
    history: [], visited: [], reply: {} as Dialogue, openingReply: {} as Dialogue,
  }
  say(state, '在你拿到第一笔钱之前，我想认真问你。', '你到底在买什么，一件东西、一种感受，还是未来想过的生活',
    [o('object', '就想要那件东西'), o('feeling', '想要一种感受或生活'), o('skip', '还没想清楚')])
  state.openingReply = { ...state.reply }
  return state
}

export function budgetFor(state: ReflectionState, now: number, lead?: string) {
  if (!state.wallet) return
  const total = state.wallet.unassigned
  const distribution = total === OPENING_BALANCE ? { ...DEFAULT_POCKETS }
    : { care: Math.floor(total * .4), future: Math.floor(total * .4), joy: total - 2 * Math.floor(total * .4) }
  setStage(state, 'budget')
  propose(state, { kind: 'budget', distribution }, now, lead
    ?? '这笔钱会变少，也会留下你的选择。请节俭地花，它代表你的选择权。')
}

function propose(state: ReflectionState, draft: Proposal, now: number, intro = '') {
  state.proposal = {
    ...draft, id: crypto.randomUUID(), expiresAt: now + 10 * 60_000, sceneId: currentCase(state)?.id,
  }
  const pending = state.proposal
  if (draft.kind === 'grant') {
    say(state, '本局准备了 ' + moneyText(draft.amount) + '（15 万元）模拟资金。', '确认领取这笔钱吗',
      [o('confirm', '确认领取'), o('edit', '改上一句'), o('pause', '下次再领')])
  } else if (draft.kind === 'budget') {
    say(state, intro || '三袋合计 ' + moneyText(state.wallet?.unassigned ?? 0) + '。金额在上面的分法卡。', '按卡上的分法记入吗',
      [o('confirm', '确认分法'), o('edit', '调整分法'), o('pause', '先存着')])
  } else if (draft.kind === 'transfer') {
    const routes = transferMoves(draft).map(move => POCKET_NAMES[move.from] + ' ' + moneyText(move.amount)).join('、')
    say(state, routes + ' → ' + POCKET_NAMES[draft.to] + '。转袋后总额不变。', '确认转袋吗',
      [o('confirm', '确认转袋'), draft.purchase ? o('alternatives', '换个办法') : o('edit', '改转袋方案'), o('cancel', '先不转')])
  } else {
    const charge = pending.kind === 'choice' ? pending.quote : undefined
    const quote = charge ? '，现在 ' + moneyText(charge.now) + (charge.total > charge.now ? '，锁定以后 ' + moneyText(charge.total - charge.now) : '') : '，这次 ¥0'
    say(state, (charge?.label ?? CHOICE_NAMES[draft.choice]) + quote + '。', '按这份决定记下吗',
      [o('confirm', '确认这次决定'), o('edit', '改个选法'), o('cancel', '取消提案')])
  }
}

function beginFunding(state: ReflectionState, now: number) {
  const lastPreview = FREE_CASES.at(-1)
  if (lastPreview && state.play?.preview === FREE_CASES.length - 1 && state.play.findings[lastPreview]) {
    const index = REFLECTION_CASES.findIndex(scene => scene.id === lastPreview)
    if (index >= 0) state.sceneIndex = state.openingSceneIndex = index
  }
  setStage(state, 'funding')
  propose(state, { kind: 'grant', amount: OPENING_BALANCE }, now)
}

export function openFromPreview(state: ReflectionState, now: number) {
  const lastPreview = FREE_CASES.at(-1)
  if (!lastPreview || state.play?.preview !== FREE_CASES.length - 1 || !state.play.findings[lastPreview]) return false
  state.initialMeaning = skipped()
  beginFunding(state, now)
  return true
}

const pocketFor = (text: string): Pocket | undefined => /即时|快乐|joy/.test(text) ? 'joy'
  : /长期|愿景|future/.test(text) ? 'future' : /节俭|实际|care/.test(text) ? 'care' : undefined

function readAmount(value: string): number | undefined {
  const text = value.replace(/,/g, '').trim()
  const digits = text.match(/^([0-9]+(?:\.[0-9]{1,2})?)(万|千)?$/)
  if (digits) {
    const multiplier = digits[2] === '万' ? 10_000 : digits[2] === '千' ? 1_000 : 1
    const cents = Math.round(Number(digits[1]) * 100 * multiplier)
    return Number.isSafeInteger(cents) ? cents : undefined
  }
  const Chinese: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
  const units: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }
  if (!/^[零〇一二两三四五六七八九十百千万]+$/.test(text)) return
  let total = 0
  let section = 0
  let current = 0
  for (const character of text) {
    if (character in Chinese) current = Chinese[character]
    else if (character === '万') { total += (section + current) * 10_000; section = 0; current = 0 }
    else { section += (current || 1) * units[character]; current = 0 }
  }
  return (total + section + current) * 100
}

const amountPattern = '[0-9][0-9,]*(?:\\.[0-9]{1,2})?(?:万|千)?|[零〇一二两三四五六七八九十百千万]+'

function parseBudget(text: string) {
  if (/[-−－]|负[零〇一二两三四五六七八九十百千万\d]/.test(text)) return
  const values = Array.from(text.matchAll(new RegExp(amountPattern, 'g')), match => readAmount(match[0]))
  if (values.length !== 3 || values.some(value => value === undefined)) return
  const labelled = POCKETS.map(pocket => {
    const label = pocket === 'care' ? '节俭(?:预算|袋)?' : pocket === 'future' ? '长期(?:意愿)?(?:账户|袋)?' : '即时(?:快乐)?(?:限额|袋)?'
    const match = text.match(new RegExp(label + '[^0-9零〇一二两三四五六七八九十百千万]{0,8}(' + amountPattern + ')'))
    return match ? readAmount(match[1]) : undefined
  })
  const [care, future, joy] = labelled.every(value => value !== undefined) ? labelled : values
  return { care: care!, future: future!, joy: joy! }
}

function parseTransfer(text: string, control: string): Proposal | undefined {
  if (control === 'transfer-trip') return { kind: 'transfer', from: 'care', to: 'future', amount: 3_600_000 }
  if (!/转|挪|留|拨/.test(text) || /[-−－]|负[零〇一二两三四五六七八九十百千万\d]/.test(text)) return
  const explicitSource = text.match(/从(节俭|长期|即时|快乐)/)?.[1]
  const explicitTarget = text.match(/(?:给|到|进|至|转入)(节俭|长期|即时|快乐)/)?.[1]
  if (!explicitSource || !explicitTarget) return
  const from = pocketFor(explicitSource)
  const to = pocketFor(explicitTarget)
  const match = text.match(new RegExp(amountPattern))
  const amount = match ? readAmount(match[0]) : undefined
  if (!from || !to || from === to || !amount) return
  return { kind: 'transfer', from, to, amount }
}

function alternativeOptions(state: ReflectionState) {
  const offers = currentCase(state)?.alternatives ?? []
  say(state, '看看价格，再挑一种你想试的做法。', '先试哪一种',
    [...offers.map(offer => o('offer:' + offer.id, offer.name)), o('cancel', '回原选项')].slice(0, 3))
}

function returnFromVision(state: ReflectionState) {
  if (state.vision) state.vision.phase = 'completed'
  setStage(state, 'decision')
  choices(state, '把刚才的小实验带回价签。你也可以按原来的想法选择。')
}

function nextMainScene(state: ReflectionState) {
  const opening = state.openingSceneIndex
  if (opening && state.sceneIndex === opening) return 0
  const next = state.sceneIndex + 1
  return next === opening ? next + 1 : next
}

function goNext(state: ReflectionState, now: number, chosen?: string) {
  let index: number
  if (chosen) index = REFLECTION_CASES.findIndex(item => item.id === chosen)
  else if (state.replay) index = state.replay.previousIndex
  else if (state.challenge) {
    const next = state.challenge.queue.shift()
    index = next ?? state.challenge.returnIndex
    if (next === undefined) state.challenge = undefined
  } else index = nextMainScene(state)
  state.replay = undefined
  state.chapter += 1
  state.surface = undefined
  state.motive = undefined
  state.vision = undefined
  const dues = settleDue(state, now)
  if (index < 0 || index >= REFLECTION_CASES.length) {
    setStage(state, 'complete')
    say(state, '这趟调查已记下。每笔开支、保留和待付款都能回看。', '想再看哪一笔',
      [o('history', '看看模拟账本'), o('archive', '看看回访记录'), o('start-new', '开始新一局')])
    return
  }
  state.sceneIndex = index
  setStage(state, 'surface')
  front(state, dues.length ? '原订单到期 ' + moneyText(dues.reduce((sum, item) => sum - item.amount, 0)) + '，已单列。' : '')
}

function planFor(state: ReflectionState) {
  const plan = state.vision!
  const routine = short(plan.routine ?? plan.title ?? '留一点时间给自己', 29)
  const resources = short(plan.resources?.existing ?? '用手边已有条件试一次', 26)
  plan.steps = [
    '把最小动作写清楚：' + routine, '先试一次：' + resources, '把时间或地点换得更顺手。',
    '忙时只做准备。', '重做最容易的一步。', '遇到变动就选更轻的做法。', '回看哪一步值得继续。',
  ]
  plan.acts = {
    morning: '给「' + routine + '」留一个好找的提示。',
    day: '如果今天很忙，就把目标缩小到一次简单准备。',
    evening: '试一件可以立刻开始的事：' + resources + '。',
  }
}

function openVision(state: ReflectionState, quick = false) {
  state.vision = { phase: 'clarifying', sourceStart: state.history.length }
  const scene = currentCase(state)
  if (quick && scene) {
    const sample = visionSample(scene)
    state.vision.title = sample.title
    state.vision.routine = sample.day
    state.vision.resources = { existing: sample.existing, paid: '可比较原商品提供的服务', optional: '按自己的节奏再试' }
    planFor(state)
    state.vision.acts!.evening = sample.day
    state.vision.phase = 'preview'
    setStage(state, 'vision-preview')
    visionPrompt(state, '小鸡带来一个零元的生活片段。你可以改一幕，也可以直接回价签。')
    return
  }
  setStage(state, 'vision-name')
  say(state, '欢迎来生活预演所。可以只想象，不需要购买。', '给你想过的那种日子取个名字',
    [o('vision-default', '下班还有一点余力'), o('vision-skip', '先留空'), o('back', '回刚才的价签')])
}

function proposePurchase(state: ReflectionState, offer: Offer, choice: 'buy' | 'alternative', input: string, now: number) {
  const quote = offerQuote(offer)
  const pocket = pocketFor(input) ?? (state.motive?.horizon === 'long' ? 'future' : state.motive?.horizon === 'now' ? 'joy' : 'care')
  const available = state.wallet?.available
  const shortage = quote.total - (available?.[pocket] ?? 0)
  if (shortage <= 0) {
    propose(state, { kind: 'choice', choice, quote, pocket }, now)
    return
  }
  const [first, second] = POCKETS.filter(from => from !== pocket)
    .map(from => ({ from, amount: available?.[from] ?? 0 })).sort((a, b) => b.amount - a.amount)
  if (first.amount + second.amount < shortage) {
    const availableTotal = (available?.[pocket] ?? 0) + first.amount + second.amount
    say(state, '总价 ' + moneyText(quote.total) + '，所有钱袋合计还差 ' + moneyText(quote.total - availableTotal) + '。', '要换个办法，还是先放回',
      [o('alternatives', '换个办法'), o('pass', '放回'), o('delay', '明天再看')])
    return
  }
  const amount = Math.min(first.amount, shortage)
  propose(state, { kind: 'transfer', from: first.from, to: pocket, amount,
    additional: amount < shortage ? { from: second.from, amount: shortage - amount } : undefined,
    purchase: { choice, quote } }, now)
}

export interface PlayerMessage { id: string; text: string; optionId?: string; proposalId?: string }

export function shouldReadModel(state: ReflectionState, message: PlayerMessage) {
  if (message.optionId || state.paused || state.proposal || positive.test(message.text) || skipQuestion.test(message.text)) return false
  if (state.stage === 'decision') {
    return !/转|挪|给愿景留|投资长期|长期预留|不买|放回|不订|明天|延迟/.test(message.text) && !orderMention.test(message.text)
  }
  return ['entry', 'entry-check', 'surface', 'depth', 'depth-check', 'vision-name', 'vision-routine', 'vision-resources', 'vision-plan', 'vision-preview', 'review'].includes(state.stage)
}

function matchingOffer(state: ReflectionState, text: string, control: string) {
  const scene = currentCase(state)
  return scene?.alternatives.find(offer => control === 'offer:' + offer.id || text.includes(offer.name)
    || (/甜甜圈/.test(text) && offer.id === 'doughnut')
    || (/零元|不消费|不花|试七天/.test(text) && offer.now === 0))
}

function sessionArchive(state: ReflectionState, text: string, control: string, now: number): boolean {
  if (control !== 'archive' && !/^(?:打开回访|查看回访|看回访|重玩|重做|重看|回看延期)/u.test(text)) return false
  const explicit = REFLECTION_CASES.find(scene => text.includes(scene.product.name))
  const past = [...state.decisions].reverse().filter(item => {
    if (item.revisitAt && item.revisitAt > now) return false
    return (explicit?.id === item.sceneId || !explicit) && !!reflectionCase(item.sceneId)
  })
  const recent = past.filter((item, index) => past.findIndex(other => other.sceneId === item.sceneId) === index).slice(0, 2)
  say(state, recent.length ? '可以回到原价签，再比较两次决定。' : '现在还没有可重看的决定。明天再看的事项到了日期就会出现。',
    '想回看哪一笔', [...recent.map(item => o('replay:' + item.receiptId, short(reflectionCase(item.sceneId)!.product.name, 16))), o('return', '回当前进度')].concat(recent.length ? [] : [o('history', '查看账本')]))
  return true
}

function startChallenge(state: ReflectionState, kind: 'daily' | 'weekly', now: number) {
  if (state.challenge || state.replay) {
    resumeStage(state, now, '先完成手上这个副本，再开另一组。')
    return
  }
  if (kind === 'weekly' && discoveredCases(state).length < 4) {
    say(state, '先调查四种不同的交易，就能打开一组本周案例。', '先做一张今天的小案吗',
      [o('daily', '打开今日一案'), o('return', '回当前进度')])
    return
  }
  const day = Math.floor((now + ZONE) / DAY)
  const weekly = [
    (Math.floor((day + 3) / 7) % 3 + 3) % 3,
    3 + (Math.floor((day + 3) / 7) % 4 + 4) % 4,
    7 + (Math.floor((day + 3) / 7) % 4 + 4) % 4,
  ]
  const sequence = kind === 'daily' ? [(day % REFLECTION_CASES.length + REFLECTION_CASES.length) % REFLECTION_CASES.length] : weekly
  const first = sequence[0]
  const returnIndex = state.stage === 'complete' ? REFLECTION_CASES.length
    : state.stage === 'review' ? nextMainScene(state) : state.sceneIndex
  state.challenge = { kind, returnIndex, queue: sequence.slice(1) }
  goNext(state, now, REFLECTION_CASES[first].id)
}

export function advance(state: ReflectionState, message: PlayerMessage, now: number, ai?: ModelReading) {
  const text = privateText(message.text.trim())
  const control = message.optionId ?? ''
  const skip = control === 'skip' || skipQuestion.test(text)
  const commit = control === 'confirm' || positive.test(text)
  const yes = commit || control === 'accept' || /^(?:对|是的)[，,。](?!.*(?:不要|不买|不订|不想|不是)).{1,100}$/u.test(text)
  const scene = currentCase(state)
  state.restartRequested = undefined

  if (/^(?:忘记|删除)(?:这条|愿景|愿望|我的愿景|记忆|生活愿景|刚才的愿景)[。！!]*$/u.test(text) || control === 'forget') {
    const start = state.vision?.sourceStart ?? state.memory?.sourceStart
    if (start !== undefined) {
      state.history = state.history.map((turn, index) => index >= start ? {
        ...turn, text: '［已移除愿景表达］', reply: { ...turn.reply, text: '［愿景内容已移除］', question: undefined, tags: [], options: [] },
      } : turn)
    }
    state.memory = undefined
    state.vision = undefined
    state.motive = undefined
    if (state.stage.startsWith('vision-')) setStage(state, 'decision')
    say(state, '已经移除愿景内容。账本里的金额和已确认的决定还可回看。', '接着做当前选择吗',
      [o('return', '返回当前进度'), o('history', '查看账本')])
    return
  }

  if (control === 'pause' || /^(?:暂停|先到这里|不想继续|下次再来|保存离开)[。！!]*$/u.test(text)) {
    state.paused = true
    if (state.vision && state.stage.startsWith('vision-')) state.vision.phase = 'paused'
    say(state, '好，进度已保留。你回来时可以从这句继续。', undefined,
      [o('resume', '继续上次对话'), o('history', '查看已有记录')])
    return
  }

  if (control === 'history' || /^(?:看账本|查看账本|看看模拟账本|历史|查看历史|看记录|看图鉴|记了什么)/u.test(text)) {
    say(state, '对话、决定和账目可以在记录里回看。现金与占用分别统计。', undefined,
      [o('return', '回当前进度'), o('archive', '查看回访')])
    return
  }

  if (state.paused) {
    if (control !== 'resume' && control !== 'return' && !/^(?:继续|恢复|接着|回去)/u.test(text)) {
      say(state, '还停在上次的进度。想回来时说继续就好。', '继续吗', [o('resume', '继续上次对话'), o('history', '查看记录')])
      return
    }
    state.paused = false
    if (state.vision?.phase === 'paused') {
      state.vision.phase = state.stage === 'vision-preview' ? 'preview' : state.stage === 'vision-resources' ? 'mapping'
        : state.stage === 'vision-plan' ? 'planning' : state.stage === 'vision-budget' || state.stage === 'vision-memory' ? 'returning' : 'clarifying'
    }
    if (state.proposal && state.proposal.expiresAt > now) { propose(state, state.proposal, now); return }
    if (state.proposal) state.proposal = undefined
    resumeStage(state, now)
    return
  }

  if (control === 'return') { resumeStage(state, now); return }
  if (state.memory && /^(?:这条|愿景)?(?:只留本局|只在本局记住|下次开局也记住)[。！!]*$/u.test(text)) {
    state.memory.scope = /下次开局/.test(text) ? 'profile' : 'session'
    resumeStage(state, now, state.memory.scope === 'profile' ? '下次开局也可以提起这段愿景。' : '这段愿景只留在本局。')
    return
  }

  if (state.wallet && !state.proposal && ['surface','depth','decision','review','complete'].includes(state.stage)) {
    if (control === 'daily' || /^(?:打开|玩|看)?今日一案[。！!]*$/u.test(text)) { startChallenge(state, 'daily', now); return }
    if (control === 'weekly' || /^(?:打开|玩|看)?本周组合案[。！!]*$/u.test(text)) { startChallenge(state, 'weekly', now); return }
    if (control.startsWith('replay:')) {
      const previous = state.decisions.find(item => item.receiptId === control.slice(7))
      if (previous && (!previous.revisitAt || previous.revisitAt <= now)) {
        const previousIndex = state.stage === 'complete' ? REFLECTION_CASES.length : state.stage === 'review' ? nextMainScene(state) : state.sceneIndex
        goNext(state, now, previous.sceneId)
        state.replay = { previousIndex, recordId: previous.receiptId }
        return
      }
    }
    if (sessionArchive(state, text, control, now)) return
  }

  if (state.proposal) {
    const pending = state.proposal
    if (commit) {
      if (pending.expiresAt <= now || message.proposalId !== pending.id) {
        state.proposal = undefined
        resumeStage(state, now, '刚才的确认已过期，请核对新的卡片。')
        return
      }
      const saved = executeProposal(state, pending, message.id, now)
      state.proposal = undefined
      if (pending.kind === 'grant') {
        budgetFor(state, now)
      } else if (pending.kind === 'budget') {
        state.chapter = Math.max(state.chapter, 1)
        setStage(state, 'surface')
        front(state, state.openingSceneIndex === state.sceneIndex ? '接着刚才翻过的价签。' : '三只钱袋已记好。')
      } else if (pending.kind === 'transfer') {
        if (state.stage === 'vision-budget') {
          setStage(state, 'vision-memory')
          visionPrompt(state, '转袋已记。接下来可以决定这段愿景的记忆范围。')
        } else if (pending.purchase && pending.sceneId === scene?.id) {
          propose(state, { kind: 'choice', ...pending.purchase, pocket: pending.to }, now)
        } else if (pending.invest && scene) {
          state.decisions.push({ receiptId: saved.id, sceneId: scene.id, choice: 'invest', label: saved.label, amount: 0, total: 0, at: now })
          if (!state.visited.includes(scene.id)) state.visited.push(scene.id)
          setStage(state, 'review')
          resumeStage(state, now)
        } else choices(state, '转袋已记。下单需另行确认。')
      } else {
        setStage(state, 'review')
        say(state, saved.label + (saved.amount < 0 ? '，已记支出 ' + moneyText(-saved.amount) : '，这次 ¥0') + '。', '想再翻一张，还是聊聊这一笔',
          [o('skip', '下一张价签'), o('review-yes', '聊聊这一笔'), o('review-part', '只有一部分')])
      }
      return
    }
    if (pending.kind === 'grant') {
      if (control === 'edit' || correction.test(text)) {
        setStage(state, 'entry-check')
        state.initialMeaning = understood(short(text) === '改上一句' ? '还没想清楚' : text, ai)
        checkMeaning(state, state.initialMeaning, ai)
      } else if (skip || control === 'cancel') {
        state.paused = true
        say(state, '这笔钱先留在袋里，回来的时候继续领。', undefined, [o('resume', '继续领款对话'), o('history', '回看记录')])
      } else {
        propose(state, { kind: 'grant', amount: OPENING_BALANCE }, now)
      }
      return
    }
    state.proposal = undefined
    if (control === 'cancel' || skip) {
      if (state.stage === 'vision-budget') returnFromVision(state)
      else resumeStage(state, now, '刚才的提案已撤回。')
      return
    }
  }

  if (scene && ['surface', 'depth', 'depth-check', 'decision'].includes(state.stage)
    && (control === 'terms' || /^(?:看明细|看条款|看账单|多少钱|怎么付|.*(?:总价|尾款|包含什么)[？?])$/u.test(text))) {
    const quote = offerQuote(scene.product)
    say(state, scene.product.detail + ' 合计 ' + moneyText(quote.total) + '。', undefined,
      [o('return', '接着刚才的对话'), o('history', '查看账本')])
    return
  }

  switch (state.stage) {
  case 'entry':
    state.initialMeaning = skip ? skipped() : understood(text, ai)
    setStage(state, 'entry-check')
    checkMeaning(state, state.initialMeaning, ai)
    return
  case 'entry-check':
    if (yes || skip || control === 'open-blank') {
      if (skip || control === 'open-blank' || state.initialMeaning?.status === 'skipped') state.initialMeaning = skipped()
      else state.initialMeaning = { ...state.initialMeaning!, status: 'confirmed' }
      beginFunding(state, now)
    } else {
      state.initialMeaning = understood(text, ai)
      checkMeaning(state, state.initialMeaning, ai)
    }
    return
  case 'funding':
    propose(state, { kind: 'grant', amount: OPENING_BALANCE }, now)
    return
  case 'budget': {
    const amounts = parseBudget(text)
    if (amounts && POCKETS.reduce((sum, pocket) => sum + amounts[pocket], 0) === state.wallet?.unassigned) {
      propose(state, { kind: 'budget', distribution: amounts }, now)
    } else if (skip || control === 'budget-default' || /默认|示例/.test(text)) budgetFor(state, now)
    else say(state, '可以说「节俭六万，长期六万，即时三万」，也可以用默认分法。三袋合计须等于可分配资金。',
      '想怎么分', [o('budget-default', '使用默认分法'), o('pause', '先保留进度')])
    return
  }
  case 'surface':
    if (['buy', 'alternatives', 'pass'].includes(control)) {
      setStage(state, 'decision')
      decisionStep(state, text, control, skip, now)
      return
    }
    if (control === 'direct') {
      setStage(state, 'decision')
      choices(state)
      return
    }
    state.surface = skip ? undefined : control === 'product' ? scene?.product.name : short(text, 64)
    setStage(state, 'depth')
    if (skip) {
      say(state, '商品这一层先留空。', '感受这一层也先留空吗', [o('skip', '跳过感受'), o('feeling', '我想说说感受')])
    } else {
      say(state, ai ? '我听见你想要「' + ai.reading.reflection + '」。' : '我先记下「' + short(state.surface ?? '', 24) + '」。',
        scene?.question ?? '你想从它得到怎样的感受',
        [o('feel-now', '是此刻的快乐'), o('feel-long', '是想长期保留的状态'), o('skip', '跳过这问')], ai ? 'model' : 'fallback', ai)
    }
    return
  case 'depth':
    if (skip) {
      state.motive = skipped()
      setStage(state, 'decision')
      choices(state, '这一层先不记。现在可以直接看选择。')
    } else {
      state.motive = understood(text, ai)
      if (control === 'feel-now' || control === 'feel-long') {
        const horizon = control === 'feel-now' ? 'now' : 'long'
        state.motive = { ...state.motive, horizon, tags: [horizon === 'now' ? '即时欲望' : '长期意愿'] }
      }
      setStage(state, 'depth-check')
      checkMeaning(state, state.motive, ai)
    }
    return
  case 'depth-check':
    if (yes || skip) {
      state.motive = skip ? skipped() : { ...state.motive!, status: 'confirmed' }
      if (state.motive.horizon === 'long' || state.motive.tags.includes('长期意愿')) {
        setStage(state, 'vision-invite')
        say(state, '你刚才说的「' + short(state.motive.summary, 29) + '」可以先在生活里试一小步。', '要去生活预演所吗',
          [o('vision-quick', '先试零元一幕'), o('vision', '去生活预演所'), o('decide', '先回价签')])
      } else {
        setStage(state, 'decision')
        choices(state)
      }
    } else {
      state.motive = understood(text, ai)
      checkMeaning(state, state.motive, ai)
    }
    return
  case 'vision-invite':
    if (control === 'vision-quick') { openVision(state, true); return }
    if (control === 'vision' || yes || /去|愿意|试试|预演/.test(text) && !skip && !/不去|先不/.test(text)) openVision(state)
    else { setStage(state, 'decision'); choices(state) }
    return
  case 'vision-name':
  case 'vision-routine':
  case 'vision-resources':
  case 'vision-plan':
  case 'vision-preview':
  case 'vision-budget':
  case 'vision-memory':
    visionStep(state, text, control, skip, now, ai)
    return
  case 'decision':
    decisionStep(state, text, control, skip, now, ai)
    return
  case 'review':
    if (skip || control === 'next' || /^(?:下一案|接着逛|继续)[。！!]*$/u.test(text)) goNext(state, now)
    else if (control === 'review-yes') {
      say(state, '想把哪一部分留给以后？也可以现在就接着逛。', '你想留下一句什么',
        [o('next', '下一张价签'), o('review-part', '只有一部分'), o('archive', '回看决定')])
    } else if (control === 'settle' || /^(?:结算|结束本局)[。！!]*$/u.test(text)) {
      setStage(state, 'complete')
      resumeStage(state, now)
    } else {
      const response = ai?.reading.reflection ?? short(text, 32)
      say(state, '这次的复盘记下了「' + response + '」。', '去下一案还是看整局账本',
        [o('next', '下一张价签'), o('settle', '结束本局'), o('archive', '回看决定')], ai ? 'model' : 'fallback', ai)
    }
    return
  case 'complete':
    if (control === 'start-new' || /^(?:新开一局|重新开局|开始新的独立模拟)[。！!]*$/u.test(text)) {
      state.restartRequested = true
      say(state, '好，上一局的账单已经保留。现在可以开始新的入场对话。', undefined,
        [o('start-new', '开始新一局'), o('history', '查看旧账本')])
    } else resumeStage(state, now)
  }
}

function checkMeaning(state: ReflectionState, meaning: Motivation, ai?: ModelReading) {
  const pending = meaning.status !== 'skipped'
  say(state, pending ? '我听见「' + short(meaning.summary, 39) + '」。' : '好，先记作「还没想清楚」。',
    pending ? '先按这一层理解，还是愿意再说具体一点' : '留空继续，可以吗',
    [o(pending ? 'accept' : 'open-blank', pending ? '对，照这句记' : '留空继续'), o('skip', '先留空'), o('pause', '下次再说')],
    ai ? 'model' : pending ? 'fallback' : 'script', ai)
}

function resumeStage(state: ReflectionState, now: number, lead?: string) {
  if (state.proposal && state.proposal.expiresAt > now) { propose(state, state.proposal, now, lead); return }
  if (state.proposal) state.proposal = undefined
  const scene = currentCase(state)
  if (state.stage === 'funding') {
    propose(state, { kind: 'grant', amount: OPENING_BALANCE }, now)
  } else if (state.stage === 'budget') {
    budgetFor(state, now, lead)
  } else if (state.stage === 'entry') {
    state.reply = createReflection(state.id, state.ownerHash).reply
  } else if (state.stage === 'entry-check' || state.stage === 'depth-check') {
    checkMeaning(state, (state.stage === 'entry-check' ? state.initialMeaning : state.motive) ?? skipped())
  } else if (state.stage === 'surface') {
    front(state, lead)
  } else if (state.stage === 'depth') {
    say(state, lead ?? '先看看这件商品在你心里的位置。', scene?.question, [
      o('feel-now', '是此刻的快乐'), o('feel-long', '是想长期保留的状态'), o('skip', '跳过这问'),
    ])
  } else if (state.stage === 'vision-invite') {
    say(state, '可以先想象那种生活，再回到原商品。', '想进生活预演所吗',
      [o('vision', '去生活预演所'), o('decide', '先回价签')])
  } else if (state.stage.startsWith('vision-') && state.vision) {
    visionPrompt(state)
  } else if (state.stage === 'review') {
    say(state, lead ?? '刚才的决定保存在账本。', '想再翻一张，还是聊聊这一笔',
      [o('skip', '下一张价签'), o('review-yes', '聊聊这一笔'), o('review-part', '只有一部分')])
  } else if (state.stage === 'complete') {
    say(state, '账本已整理。你可以比较过去的决定。', '想从哪笔开始',
      [o('history', '查看账本'), o('archive', '查看回访'), o('start-new', '开始新一局')])
  } else {
    choices(state, lead)
  }
}

function visionPrompt(state: ReflectionState, intro?: string, model?: ModelReading) {
  const source = model ? 'model' : 'script'
  const plan = state.vision!
  switch (state.stage) {
  case 'vision-name':
    say(state, intro ?? '这里可以先想象，不需要下单。', '给你想过的日子取什么名字',
      [o('vision-default', '下班还有一点余力'), o('vision-skip', '先留空'), o('back', '回刚才的价签')], source, model)
    break
  case 'vision-routine':
    say(state, intro ?? '愿景叫「' + short(plan.title ?? '', 29) + '」。', '普通的一天里，哪个时刻最能看出变化',
      [o('routine', '下班以后'), o('morning', '早晨起床时'), o('back', '回刚才的价签')], source, model)
    break
  case 'vision-resources':
    say(state, intro ?? '我们可以分开看已有的条件、付费能补上的条件和可选的东西。', '手边有什么能先用一次',
      [o('existing', '先用现有条件'), o('obstacle', '先解决一个障碍'), o('back', '回刚才的价签')], source, model)
    break
  case 'vision-plan':
    say(state, intro ?? '可以先用已有条件做一个零元小实验。', '想从什么时候开始',
      [o('routine', '晚饭后'), o('weekend', '周末试一次'), o('back', '回刚才的价签')], source, model)
    break
  case 'vision-preview':
    say(state, intro ?? '桌上有早晨、白天和夜晚三幕，也放上了七天试做卡。', '哪一幕想改一下',
      [o('preview-ok', '保留三幕'), o('skip', '跳过预演'), o('back', '回刚才的价签')], source, model)
    break
  case 'vision-budget':
    say(state, intro ?? '这份小实验花 ¥0。你也可以从节俭袋转一笔到长期袋。', '想先看哪种做法',
      [o('vision-zero', '先用零元方案'), o('transfer-example', '从节俭袋转 ¥5,000'), o('back', '回刚才的价签')], source, model)
    break
  default:
    say(state, intro ?? '这段愿景可以只留本局，也可以经你确认后在新局提起。', '你想怎么记',
      [o('memory-session', '只在本局记住'), o('memory-profile', '下次开局也记住'), o('back', '直接回价签')], source, model)
  }
}

function visionStep(state: ReflectionState, text: string, control: string, skip: boolean, now: number, ai?: ModelReading) {
  if (control === 'back' || /^(?:回|返回)(?:刚才的)?(?:原)?(?:价签|商品|商城)[。！!]*$/u.test(text) || !state.vision) {
    returnFromVision(state)
    return
  }
  const plan = state.vision
  const intro = ai ? '我听见「' + short(ai.reading.reflection, 35) + '」。' : undefined
  switch (state.stage) {
  case 'vision-name':
    plan.title = skip || control === 'vision-skip' ? '一个想试试的日常' : short(text, 36)
    setStage(state, 'vision-routine')
    break
  case 'vision-routine':
    plan.routine = skip ? '找一个方便的时段开始' : short(text, 46)
    plan.phase = 'mapping'
    setStage(state, 'vision-resources')
    break
  case 'vision-resources':
    plan.resources = {
      existing: skip ? '先用手边条件试一次' : short(text, 40),
      paid: '再核对「' + (currentCase(state)?.product.name ?? '原商品') + '」能补上哪项实际缺口',
      optional: '玩家若仍在意拥有或体验，可以单独保留这一项。',
    }
    plan.phase = 'planning'
    setStage(state, 'vision-plan')
    break
  case 'vision-plan':
    if (!skip) plan.routine = short((plan.routine ? plan.routine + ' · ' : '') + text, 56)
    planFor(state)
    plan.phase = 'preview'
    setStage(state, 'vision-preview')
    break
  case 'vision-preview':
    if (!skip && control !== 'preview-ok' && !positive.test(text)) {
      const acts = plan.acts!
      const part = /早晨|早上/.test(text) ? 'morning' : /白天|中午/.test(text) ? 'day' : 'evening'
      acts[part] = short(text, 70)
    }
    plan.phase = 'returning'
    setStage(state, 'vision-budget')
    break
  case 'vision-budget': {
    const draft = parseTransfer(text, control)
    if (draft?.kind === 'transfer') {
      if ((state.wallet?.available[draft.from] ?? 0) >= draft.amount) propose(state, draft, now)
      else visionPrompt(state, '来源袋的可用余额不够，你可以改小金额。')
      return
    }
    if (skip || control === 'vision-zero' || /零元|不转|不用|¥0/.test(text)) setStage(state, 'vision-memory')
    else {
      visionPrompt(state, '也可以说「从节俭袋转五千元到长期袋」。金额会先让你确认。')
      return
    }
    break
  }
  case 'vision-memory': {
    const scope = control === 'memory-profile' || /跨局|下次开局|以后也记/.test(text) ? 'profile'
      : control === 'memory-session' || /^记住|只在本局|只留本局/.test(text) ? 'session' : undefined
    if (scope) state.memory = {
      title: plan.title ?? '生活愿景', summary: short(plan.routine ?? plan.title ?? '愿景', 45), scope, sourceStart: plan.sourceStart,
    }
    returnFromVision(state)
    return
  }
  }
  visionPrompt(state, intro, ai)
}

function decisionStep(state: ReflectionState, text: string, control: string, skip: boolean, now: number, ai?: ModelReading) {
  const scene = currentCase(state)
  if (!scene) return
  if (control === 'vision' || /^(?:我想|去|打开)?(?:生活)?预演/.test(text)) { openVision(state); return }
  if (control === 'transfer-help' || control === 'transfer-example') {
    say(state, '要给这张价签补足差额，可以重新看购买方案。也可以自己输入转出的袋、转入的袋和金额。', '想怎么继续',
      [o('buy', '重新核对购买方案'), o('cancel', '回选择')])
    return
  }
  const transfer = parseTransfer(text, control)
  if (transfer?.kind === 'transfer') {
    if ((state.wallet?.available[transfer.from] ?? 0) < transfer.amount) {
      choices(state, '来源袋的可用余额不够，可以调低金额。')
    } else {
      propose(state, { ...transfer, invest: /为愿景|给愿景|长期留|长期预留|长期投资/.test(text) && transfer.to === 'future' }, now)
    }
    return
  }
  if (/转|挪|给愿景留|投资长期|长期预留/.test(text)) {
    say(state, '请说出转出的袋、转入的袋和金额。', '想从哪只袋子转', [o('cancel', '回选择')])
    return
  }
  const alternative = matchingOffer(state, text, control)
  if (alternative) { proposePurchase(state, alternative, 'alternative', text, now); return }
  if (control === 'alternatives' || /替代|换个办法|其他方案/.test(text)) { alternativeOptions(state); return }
  if (control === 'delay' || /(?:明天|稍后|过几天|延迟|缓一缓|晚点).*(?:看|考虑|决定)?/.test(text)) {
    propose(state, { kind: 'choice', choice: 'delay', revisitAt: nextDay(now) }, now)
    return
  }
  if (control === 'pass' || /不(?:想|要)?(?:买|订)|放回|下次再买/.test(text)) {
    propose(state, { kind: 'choice', choice: 'pass' }, now)
    return
  }
  if (control === 'buy' || orderMention.test(text)) { proposePurchase(state, scene.product, 'buy', text, now); return }
  if (ai && !skip) {
    const signal = ai.reading.signal
    if (signal === 'buy') proposePurchase(state, scene.product, 'buy', text, now)
    else if (signal === 'pass' || signal === 'delay') propose(state, { kind: 'choice', choice: signal, revisitAt: signal === 'delay' ? nextDay(now) : undefined }, now)
    else if (signal === 'alternative') alternativeOptions(state)
    else if (signal === 'vision' || signal === 'invest') {
      say(state, '我听见「' + short(ai.reading.reflection) + '」。', '想先预演还是看看如何给愿景留钱',
        [o('vision', '去生活预演所'), o('transfer-help', '看看如何转袋')], 'model', ai)
      return
    } else {
      say(state, '我听见「' + short(ai.reading.reflection) + '」。', '接下来想怎么选',
        [o('buy', '看购买方案'), o('pass', '放回'), o('alternatives', '看看替代')], 'model', ai)
      return
    }
    state.reply = { ...state.reply, source: 'model', model: ai.receipt }
    return
  }
  if (skip || control === 'cancel') choices(state, '可以停在这里，或者说「放回」继续。')
  else say(state, '可以说「买下」「不买」「明天再看」「换个办法」或「给愿景留钱」。', '你倾向哪一种',
    [o('buy', '看购买方案'), o('pass', '放回'), o('alternatives', '看看替代')])
}
