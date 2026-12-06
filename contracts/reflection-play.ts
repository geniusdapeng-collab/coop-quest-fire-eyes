import type { ReflectionCase, ReflectionState } from './reflection'
import { moneyText } from './reflection'
import { offerQuote, REFLECTION_CASES } from './reflection-catalog'

export const FREE_CASES = ['supper', 'energy', 'world'] as const

export const ALBUM_THEMES = [
  { id: 'table', title: '好好吃一晚', cases: ['supper'] },
  { id: 'life', title: '过得顺手些', cases: ['energy', 'stars', 'dress', 'cosmetics'] },
  { id: 'travel', title: '一起去远方', cases: ['world'] },
  { id: 'family', title: '和重要的人', cases: ['family-photo', 'buggy', 'toy', 'leather', 'camera'] },
] as const

export const shanghaiDay = (at: number) => Math.floor((at + 28_800_000) / 86_400_000)

export interface ReflectionPlay {
  firstDay: number
  preview: number
  findings: Record<string, string>
  equipped?: boolean
  bookmark?: { sceneId: string; dueDay: number }
  lastDaily?: { day: number; sceneId: string }
  albumComplete?: boolean
}

export type PlayAction =
  | { type: 'compare'; sceneId: string; answer: string; source: 'preview' | 'case' | 'daily' | 'album' }
  | { type: 'next-preview' }
  | { type: 'start-wallet' }
  | { type: 'equip' }
  | { type: 'bookmark'; sceneId: string }
  | { type: 'finish-album' }

type PlayState = Pick<ReflectionState, 'play' | 'visited'>

export function discoveredCases(state: PlayState) {
  return [...new Set([...state.visited, ...Object.keys(state.play?.findings ?? {})])]
}

export function albumThemes(state: PlayState) {
  const found = discoveredCases(state)
  return ALBUM_THEMES.map(theme => ({
    ...theme,
    found: found.find(sceneId => (theme.cases as readonly string[]).includes(sceneId)),
  }))
}

export function returnCard(state: PlayState, day: number) {
  const play = state.play
  if (play?.bookmark && play.bookmark.dueDay <= day) {
    return { sceneId: play.bookmark.sceneId, kind: 'letter' as const, complete: false }
  }
  if (play?.lastDaily?.day === day) return { sceneId: play.lastDaily.sceneId, kind: 'daily' as const, complete: true }
  const found = discoveredCases(state)
  const preferred = day === (play?.firstDay ?? day) + 2 ? 'world' : undefined
  const ordered = REFLECTION_CASES.map((_, index) => REFLECTION_CASES[(day + index) % REFLECTION_CASES.length].id)
  const sceneId = preferred && !found.includes(preferred) ? preferred
    : ordered.find(id => !found.includes(id)) ?? ordered[0]
  return { sceneId, kind: 'daily' as const, complete: false }
}

export function caseClue(scene: ReflectionCase, returning = false) {
  const quote = offerQuote(scene.product)
  if (returning) return {
    label: '翻开昨天的另一面',
    hint: '把昨天在意的事，放到一个不同的场景里看看。',
    options: scene.alternatives.map(item => ({
      id: item.id, label: moneyText(offerQuote(item).total) + ' · ' + item.name,
      reveal: item.detail + ' ' + scene.comparison,
    })),
  }
  if (scene.id === 'supper') return {
    label: '翻开私宴价签',
    hint: '含双人料理和桌边服务，酒水另选。先看看另一种过法。',
    options: [
      { id: 'doughnut', label: '看看 ¥12 的甜点', reveal: '甜点留下味道，晚上的安排仍由你自己做。私宴多的是专属座位和桌边服务。' },
      { id: 'tea', label: '看看在家 ¥0 的半小时', reveal: '在家能给自己留一点安静。想省去安排、有人照顾时，私宴提供的是另一种体验。' },
    ],
  }
  if (scene.id === 'energy') return {
    label: '拆开六周私教计划',
    hint: '课程给你教练、时间和场地。看看哪一项可以先在日常里试一次。',
    options: [
      { id: 'one-session', label: '先试一次器械指导', reveal: '¥600 先体验教练沟通和场地，再决定要不要买整套课。' },
      { id: 'seven-days', label: '先用现有条件走十分钟', reveal: '¥0 就能看出下班后哪段时间有余力。付费教练可以补反馈和固定时段。' },
    ],
  }
  if (scene.id === 'world') return {
    label: '猜猜订金之后',
    hint: '首笔订金是 ¥24,000。你觉得两案以后还会发生什么？',
    options: [
      { id: 'deposit-only', label: '付完订金就齐了', reveal: '订金只是一部分。还要锁定 ¥72,000，两案后结清，总承诺 ¥96,000。' },
      { id: 'with-tail', label: '还得留出一笔尾款', reveal: '猜到了。现在付 ¥24,000，另锁 ¥72,000，两案后结清，总承诺 ¥96,000。' },
    ],
  }
  return {
    label: '翻开价签',
    hint: scene.product.detail,
    options: scene.alternatives.map(item => ({
      id: item.id, label: '比较 ' + moneyText(offerQuote(item).total) + ' · ' + item.name,
      reveal: item.detail + ' ' + scene.comparison,
    })).concat({ id: 'original', label: '看看 ' + moneyText(quote.total) + ' 留住什么', reveal: scene.comparison }),
  }
}

export function visionSample(scene: ReflectionCase) {
  if (scene.id === 'energy') return {
    title: '下班后还有一点余力', day: '晚饭后穿上舒服的鞋，走十分钟。',
    existing: '已有一双舒服的鞋和十分钟时间',
  }
  return { title: scene.title, day: scene.alternatives.find(item => item.now === 0)?.detail ?? '留十分钟，先从想试的那一部分开始。', existing: '手边已有的时间和物品' }
}
