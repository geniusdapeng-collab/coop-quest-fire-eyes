import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cueForScene, visualForScene } from '@/generative/visuals'
import type { SceneSpec } from '@contracts/generative'

function scene(productName: string, id = `test-${productName}`): SceneSpec {
  return {
    id,
    seed: 'test',
    chapter: 1,
    title: productName,
    salesPitch: '测试',
    productName,
    category: 'food',
    visualKey: 'cup',
    basePrice: 100,
    shipping: 0,
    discount: 0,
    upsells: [],
    futureCharges: [],
    cast: [],
    emotionalReward: '测试',
    ctaLabel: '买',
    generationMode: 'ai',
  }
}

describe('商品语义配图', () => {
  it('松露饭使用餐食图，面条使用汤面图，早餐杯仍是杯子', () => {
    expect(visualForScene(scene('暖冬招牌松露饭')).image).toBe('/products/upgrade.webp')
    expect(visualForScene(scene('辣油牛肉汤面')).image).toBe('/products/food-noodles.webp')
    expect(visualForScene(scene('云朵奶泡早餐杯')).image).toMatch(/\/products\/(?:fire-)?cup/)
  })

  it('咖啡机只使用真正的咖啡场景，不使用投影仪素材', () => {
    for (let index = 0; index < 8; index += 1) {
      const visual = visualForScene(scene('胶囊咖啡机', `coffee-${index}`))
      expect(visual.image).toContain('/products/fire-coffee')
      expect(visual.image).not.toBe('/products/fire-coffee-v3.webp')
    }
    expect(visualForScene(scene('冬日保温杯')).image).toMatch(/\/products\/(?:fire-)?cup/)
  })

  it('课程、测评、收纳、外套、演出与其他品类使用各自场景', () => {
    const cases: [string, RegExp][] = [
      ['周末陶艺工作坊', /\/products\/fire-course/],
      ['人格测评礼盒', /\/products\/fire-quiz/],
      ['透明收纳盒', /\/products\/(?:fire-)?storage/],
      ['羊毛大衣', /\/products\/(?:fire-)?coat/],
      ['好友现场演出票', /\/products\/(?:fire-)?concert/],
      ['焕活香氛护理', /\/products\/fire-quiz-v3/],
      ['海岛轻旅', /\/products\/fire-concert-v3/],
      ['卧室投影仪', /\/products\/(?:stand|fire-coffee-v3)/],
    ]
    for (const [productName, path] of cases) expect(visualForScene(scene(productName)).image).toMatch(path)
  })

  it('音效跟随商品语义，不再从全商品池随机抽取', () => {
    expect(cueForScene(scene('胶囊咖啡机'))).toBe('products/library-micro-25')
    expect(cueForScene(scene('周末摄影工作坊'))).toBe('products/library-high-06')
    expect(cueForScene(scene('番茄肥牛火锅'))).toBe('products/food-11')
    expect(cueForScene(scene('近郊温泉一日券'))).toBe('products/library-high-07')
  })

  it('当前语义映射引用的图片与音效都真实存在', () => {
    for (const productName of ['松露饭', '胶囊咖啡机', '保温杯', '摄影工作坊', '人格测评', '收纳盒', '羊毛大衣', '现场演出票', '香氛护理', '投影仪', '海岛轻旅']) {
      const current = scene(productName)
      const visual = visualForScene(current)
      expect(existsSync(join(process.cwd(), 'public', visual.image)), visual.image).toBe(true)
      const cue = cueForScene(current)
      expect(existsSync(join(process.cwd(), 'public', 'audio', 'cues', `${cue}.mp3`)), cue).toBe(true)
    }
  })
})
