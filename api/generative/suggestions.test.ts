import { describe, expect, it } from 'vitest'
import type { SceneSpec } from '../../contracts/generative'
import { suggestionsForScene } from './suggestions'

function scene(productName: string, overrides: Partial<SceneSpec> = {}): SceneSpec {
  return {
    id: `scene-${productName}`,
    seed: 'suggestions',
    chapter: 1,
    title: productName,
    salesPitch: '测试卖点',
    productName,
    category: 'wear',
    visualKey: 'coat',
    basePrice: 399,
    shipping: 0,
    discount: 0,
    upsells: [],
    futureCharges: [],
    cast: [],
    emotionalReward: '测试生活想象',
    ctaLabel: '就它了',
    generationMode: 'ai',
    ...overrides,
  }
}

describe('商品属性驱动的快捷问题', () => {
  it('风衣围绕版型、保暖与穿搭，而不是复读通用夸奖', () => {
    const current = scene('限定轻旅机能风衣')
    const all = Array.from({ length: 6 }, (_, variant) => suggestionsForScene(current, variant)).flat()
    expect(all.some((item) => item.includes('小个子'))).toBe(true)
    expect(all.some((item) => item.includes('防风保暖'))).toBe(true)
    expect(all.some((item) => item.includes('怎么搭'))).toBe(true)
    expect(all.some((item) => item.includes('值得夸吗'))).toBe(false)
  })

  it('咖啡机、课程和食品分别提出用户真正关心的问题', () => {
    const coffee = Array.from({ length: 6 }, (_, variant) => suggestionsForScene(scene('晨光胶囊咖啡机'), variant)).flat()
    const course = Array.from({ length: 6 }, (_, variant) => suggestionsForScene(scene('周末摄影工作坊'), variant)).flat()
    const food = Array.from({ length: 6 }, (_, variant) => suggestionsForScene(scene('高定招牌松露饭'), variant)).flat()
    expect(coffee.some((item) => item.includes('清洁'))).toBe(true)
    expect(coffee.some((item) => item.includes('耗材'))).toBe(true)
    expect(course.some((item) => item.includes('零基础'))).toBe(true)
    expect(course.some((item) => item.includes('多少时间'))).toBe(true)
    expect(food.some((item) => item.includes('几个人'))).toBe(true)
    expect(food.some((item) => item.includes('口味'))).toBe(true)
  })

  it('价格、运费、附加项和后续费用会进入关注点', () => {
    const current = scene('限定轻旅机能风衣', {
      basePrice: 2699,
      shipping: 12,
      upsells: [{ id: 'gift', label: '同行朋友保暖围巾', price: 79, selectedByDefault: false }],
      futureCharges: [{ id: 'club', label: '会员续费', amount: 19, dueChapter: 4, kind: 'subscription' }],
    })
    const all = Array.from({ length: 12 }, (_, variant) => suggestionsForScene(current, variant)).flat()
    expect(all.some((item) => item.includes('2699元'))).toBe(true)
    expect(all.some((item) => item.includes('运费'))).toBe(true)
    expect(all.some((item) => item.includes('保暖围巾'))).toBe(true)
    expect(all.some((item) => item.includes('会员续费'))).toBe(true)
  })

  it('同一商品后续轮次换一组问题，且每轮不重复', () => {
    const current = scene('周末摄影工作坊')
    const first = suggestionsForScene(current, 0)
    const next = suggestionsForScene(current, 1)
    expect(first).not.toEqual(next)
    expect(new Set(first).size).toBe(first.length)
    expect(next.slice(1, -1).every((item) => item.includes('周末摄影工作坊'))).toBe(true)
  })
})
