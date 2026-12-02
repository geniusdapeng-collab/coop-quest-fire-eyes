import { describe, expect, it } from 'vitest'
import { makeOfflineScene } from './offline'
import { selectRoleSpeakers } from './director'

function scene() {
  return {
    ...makeOfflineScene('role-selection', 2),
    cast: [
      { roleId: 'merchant', line: '卖点', emotion: 'excited' as const },
      { roleId: 'friend', line: '支持', emotion: 'soft' as const },
    ],
  }
}

describe('多角色对话分工', () => {
  it('商品细节由场景主角回答，闺蜜补充感受', () => {
    expect(selectRoleSpeakers(scene(), '这件风衣版型怎么样？')).toEqual(['merchant', 'friend'])
  })

  it('价格问题引入老丈人的不同立场', () => {
    expect(selectRoleSpeakers(scene(), '这个价格真的值吗？')).toEqual(['merchant', 'father'])
  })

  it('点名角色优先回答，另一位角色补充', () => {
    expect(selectRoleSpeakers(scene(), '老丈人，你觉得它最打动人的地方是什么？')).toEqual(['father', 'friend'])
    expect(selectRoleSpeakers(scene(), '闺蜜，你觉得适合我吗？')).toEqual(['friend', 'father'])
  })

  it('任何场景都返回两位不同角色', () => {
    const current = { ...scene(), cast: [{ roleId: 'friend', line: '支持', emotion: 'soft' as const }] }
    const speakers = selectRoleSpeakers(current, '说说你的看法')
    expect(speakers).toHaveLength(2)
    expect(new Set(speakers).size).toBe(2)
  })
})
