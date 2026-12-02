import type { IntentType } from '@contracts/generative'

const END_WORDS = /结束|结账|不逛|停下来|到此为止|今天先到这|先逛到这里/
const SKIP_WORDS = /换一批|换一个|下一个|别的|先不|不买|不要|算了|不订|不去|不需要/
const BUY_WORDS = /^(买|就买|拿下|下单|安排|冲|都要|全要|都要了|老规矩|买买买|给我来一份|给我留个位|留位|带走|收下|入手|就它了|就是它了|我想要|我要|我喜欢|宠自己|支持|走起|去一趟|来一场|走一个|试试|试试看|体验|快乐一下|开心一下)/
const QUESTION_WORDS = /为什么|怎么|如何|吗(?=$|？|\?)|？|\?/

export function intentFromText(rawText: string): IntentType {
  const text = rawText.trim()
  if (!text) return 'chat'
  if (END_WORDS.test(text)) return 'end'
  if (QUESTION_WORDS.test(text)) return 'chat'
  if (SKIP_WORDS.test(text)) return 'skip'
  if (BUY_WORDS.test(text)) return 'buy'
  return 'chat'
}

export function intentForQuickReply(rawText: string): IntentType {
  const text = rawText.trim()
  const intent = intentFromText(text)
  if (intent !== 'chat') return intent
  return QUESTION_WORDS.test(text) ? 'chat' : 'buy'
}
