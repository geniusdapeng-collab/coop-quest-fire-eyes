import { describe, expect, it } from 'vitest'
import { intentForQuickReply, intentFromText } from './intent'

describe('自然语言意图识别', () => {
  it('询问其他版本不会触发换批或下单', () => {
    expect(intentFromText('云朵保温杯还有别的版本吗？')).toBe('chat')
    expect(intentFromText('这个课程怎么报名？')).toBe('chat')
    expect(intentFromText('我要买吗？')).toBe('chat')
  })

  it('只有明确行动指令才执行对应操作', () => {
    expect(intentFromText('就买云朵保温杯')).toBe('buy')
    expect(intentFromText('换一批')).toBe('skip')
    expect(intentFromText('今天先逛到这里')).toBe('end')
    expect(intentFromText('我有点犹豫，想再听听')).toBe('chat')
  })

  it('快捷回复与自由输入共享同一套行动边界', () => {
    expect(intentForQuickReply('就买云朵保温杯')).toBe('buy')
    expect(intentForQuickReply('云朵保温杯还有别的版本吗？')).toBe('chat')
    expect(intentForQuickReply('换一批')).toBe('skip')
    expect(intentForQuickReply('今天先逛到这里')).toBe('end')
  })
})
