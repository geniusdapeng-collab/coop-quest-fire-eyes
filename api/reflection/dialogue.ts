import {
  DESIRE_TAGS, type Dialogue, type Horizon, type MessageOption, type Motivation, type ReflectionState, type Stage,
} from '../../contracts/reflection'
import { privateText, type ModelReading, type Reading } from './model'

export const option = (id: string, label: string): MessageOption => ({ id, label })

export function speakerFor(stage: Stage): Dialogue['role'] {
  return stage.startsWith('vision-') && stage !== 'vision-invite' ? '生活预演师' : '小鸡'
}

export function say(
  state: ReflectionState, text: string, question: string | undefined, options: MessageOption[],
  source: Dialogue['source'] = 'script', model?: ModelReading,
) {
  const safeQuestion = question ? question.replace(/[？?]+$/g, '').replace(/[？?]/g, '，') + '？' : undefined
  const used = Array.from((safeQuestion ?? '') + options.map(choice => choice.label).join('')).length
  const body = Array.from(privateText(text).replace(/[？?]/g, '。')).slice(0, Math.max(0, 120 - used)).join('').trim()
  const motive = state.motive ?? (state.stage === 'entry-check' ? state.initialMeaning : undefined)
  const proposal = state.proposal
  state.reply = {
    role: speakerFor(state.stage), node: state.stage, text: body, question: safeQuestion,
    options, tags: motive?.tags ?? [], horizon: motive?.horizon ?? 'unknown',
    action: proposal?.kind === 'grant' ? 'grant' : proposal?.kind === 'budget' || proposal?.kind === 'transfer' ? 'budget'
      : proposal?.kind === 'choice' ? 'decision' : state.stage === 'vision-invite' ? 'open-vision'
        : state.stage === 'complete' || state.paused ? 'close' : state.stage === 'depth-check' ? 'update-scene' : 'none',
    moneyImpact: proposal?.kind === 'grant' || (proposal?.kind === 'choice' && !!proposal.quote?.total) ? 'amount'
      : proposal?.kind === 'budget' || proposal?.kind === 'transfer' ? 'allocation' : 'none',
    source, model: model?.receipt,
  }
}

export function short(text: string, length = 38) {
  return Array.from(privateText(text).replace(/[？?\n\r]/g, ' ').trim()).slice(0, length).join('')
}

export function fallbackReading(text: string): Reading {
  const long = /长期|以后|每天|日常|一直|未来|习惯|想过|持续|稳定|余力|健康|每周/.test(text)
  const immediate = /现在|今天|今晚|此刻|眼下|这次|犒劳|就想要/.test(text)
  const horizon: Horizon = long && !immediate ? 'long' : immediate && !long ? 'now' : 'unknown'
  const tags = DESIRE_TAGS.filter(tag => ({
    商品需求: /买|产品|款|服务|实用|材质|规格|质量|吃|装备/.test(text),
    情绪需求: /放松|歇|缓一缓|心情|开心|照顾|犒劳|安心|安静/.test(text),
    身份需求: /认可|体面|看见|身份|创作|专业|成就/.test(text),
    关系需求: /家人|朋友|孩子|陪|一起|同行|相处/.test(text),
    长期意愿: long,
    即时欲望: immediate,
    未想清楚: /不确定|没想|不清楚|没考虑/.test(text),
  })[tag]).slice(0, 4)
  return { reflection: short(text, 38), tags: tags.length ? tags : ['未想清楚'], horizon, signal: 'statement' }
}

export function understood(text: string, ai?: ModelReading): Motivation {
  const local = fallbackReading(text)
  const reading = ai?.reading ?? local
  return {
    summary: reading.reflection || '还没想清楚', tags: [...new Set(reading.tags)],
    horizon: local.horizon === 'unknown' ? reading.horizon : local.horizon, status: 'proposed',
  }
}

export const skipped = (): Motivation => ({
  summary: '暂不展开', tags: ['未想清楚'], horizon: 'unknown', status: 'skipped',
})
