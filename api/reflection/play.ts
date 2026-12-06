import { reflectionCase } from '../../contracts/reflection-catalog'
import {
  albumThemes, caseClue, discoveredCases, FREE_CASES, returnCard, shanghaiDay, type PlayAction,
} from '../../contracts/reflection-play'
import type { ReflectionState } from '../../contracts/reflection'
import { option as o, say } from './dialogue'
import { currentCase, openFromPreview } from './engine'

export function applyPlay(state: ReflectionState, action: PlayAction, now: number): boolean {
  const day = shanghaiDay(now)
  const play = state.play ?? { firstDay: shanghaiDay(state.history[0]?.at ?? now), preview: 0, findings: {} }
  const found = discoveredCases(state)
  const preview = FREE_CASES[play.preview]
  switch (action.type) {
  case 'start-wallet':
    if (state.stage !== 'entry' || state.paused || state.wallet || !openFromPreview(state, now)) return false
    break
  case 'next-preview':
    if (state.stage !== 'entry' || !preview || !found.includes(preview) || play.preview >= FREE_CASES.length - 1) return false
    play.preview += 1
    break
  case 'compare': {
    const scene = reflectionCase(action.sceneId)
    const daily = returnCard(state, day)
    const forDaily = action.source === 'daily'
    if (!scene || !caseClue(scene, forDaily && daily.kind === 'letter').options.some(item => item.id === action.answer)) return false
    if (action.source === 'preview' && (state.stage !== 'entry' || scene.id !== preview)) return false
    if (action.source === 'case' && (!state.wallet || scene.id !== currentCase(state)?.id)) return false
    if (forDaily && (daily.sceneId !== scene.id || daily.complete)) return false
    if (action.source === 'album' && !albumThemes(state).some(theme => !theme.found && theme.cases[0] === scene.id)) return false
    if (!play.findings[scene.id]) play.findings[scene.id] = action.answer
    if (forDaily) {
      play.lastDaily = { day, sceneId: scene.id }
      if (daily.kind === 'letter') play.bookmark = undefined
    }
    if (action.source === 'preview') {
      const question = scene.id === 'supper' ? '今晚，你更想留下哪一点' : '刚才哪一种做法最贴近你想要的生活'
      const lead = play.preview === FREE_CASES.length - 1
        ? '三张发现都在图鉴里。接着这张价签，我们可以聊一句，再领模拟金。'
        : '这一面已经收到图鉴。你可以继续翻，也可以跟我说说你的选择。'
      say(state, lead, question, [
        o('object', scene.id === 'supper' ? '想有人帮我安排' : '更想要这件商品'),
        o('feeling', scene.id === 'supper' ? '想留一点安静' : '更想要那种感受'),
        o('skip', '还没想清楚'),
      ])
      state.openingReply = { ...state.reply }
    }
    break
  }
  case 'equip':
    if (found.length < 2) return false
    play.equipped = true
    break
  case 'bookmark':
    if (!found.includes(action.sceneId)) return false
    if (play.bookmark?.sceneId !== action.sceneId) play.bookmark = { sceneId: action.sceneId, dueDay: day + 1 }
    break
  case 'finish-album':
    if (!albumThemes(state).every(theme => theme.found)) return false
    play.albumComplete = true
    break
  }
  state.play = play
  return true
}
