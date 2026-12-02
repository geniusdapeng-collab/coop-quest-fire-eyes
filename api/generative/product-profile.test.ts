import { describe, expect, it } from 'vitest'
import type { SceneSpec } from '../../contracts/generative'
import { productFactForQuestion, productFactsForScene, reviewsForScene } from '../../contracts/product-profile'
import { makeOfflineScene } from './offline'
import { OFFLINE_PRODUCT_PROFILES } from './offline-products'
import { AiSceneSchema, toSceneSpec, validateBusinessRules } from './schema'
import { suggestionsForScene } from './suggestions'

const coatProfile = OFFLINE_PRODUCT_PROFILES.轻旅机能风衣
const coat: SceneSpec = {
  ...makeOfflineScene('coat-profile', 1),
  productName: '限定轻旅机能风衣', category: 'wear', shipping: 6, discount: 0, productProfile: coatProfile,
}

describe('商品与服务档案', () => {
  it('走实际本地生成器覆盖全部档案、9 类商品与 4 种交付方式', () => {
    const visualsBySeller = new Map<string, SceneSpec['visualKey']>()
    const categories = new Set<string>()
    const fulfillmentMethods = new Set<string>()
    const productKinds = new Set<string>()
    for (let index = 0; index < 300; index += 1) {
      const scene = makeOfflineScene(`profile-coverage-${index}`, 1 + index % 20)
      const { id, seed, chapter, generationMode, ...candidate } = scene
      const parsed = AiSceneSchema.parse(candidate)
      expect(() => validateBusinessRules({ ...toSceneSpec(parsed, seed, chapter), id, generationMode })).not.toThrow()
      expect(reviewsForScene(scene)).toEqual(parsed.productProfile.reviewSnippets)
      visualsBySeller.set(parsed.productProfile.seller, parsed.visualKey)
      categories.add(scene.category)
      fulfillmentMethods.add(parsed.productProfile.fulfillmentMethod)
      productKinds.add(parsed.productProfile.kind)
    }
    expect(new Set(visualsBySeller.keys())).toEqual(new Set(Object.values(OFFLINE_PRODUCT_PROFILES).map(({ seller }) => seller)))
    expect(categories.size).toBe(9)
    expect(fulfillmentMethods.size).toBe(4)
    expect(productKinds.size).toBe(4)
    const expectedVisuals = {
      招牌松露饭: 'meal', 深夜限定锅物: 'hotpot', 热椰奶拿铁: 'drink', 卧室迷你影院: 'projector',
      周末焕新桌面: 'desk', 雪山温泉假期: 'hot-spring', 周末摄影工作坊: 'photography-course',
      '城市陶艺 Retreat': 'pottery', 私人订制写真: 'portrait',
    } satisfies Partial<Record<keyof typeof OFFLINE_PRODUCT_PROFILES, SceneSpec['visualKey']>>
    for (const [product, visualKey] of Object.entries(expectedVisuals)) {
      const { seller } = OFFLINE_PRODUCT_PROFILES[product as keyof typeof OFFLINE_PRODUCT_PROFILES]
      expect(visualsBySeller.get(seller), product).toBe(visualKey)
    }
  })

  it('结构化 AI 输出可选具体视觉键、中性和原有键，拒绝外部图片地址', () => {
    const { id: _id, seed: _seed, chapter: _chapter, generationMode: _mode, ...candidate } = coat
    for (const visualKey of ['coat', 'portrait', 'bag', 'neutral']) {
      expect(AiSceneSchema.parse({ ...candidate, visualKey }).visualKey).toBe(visualKey)
    }
    expect(AiSceneSchema.safeParse({ ...candidate, visualKey: 'https://example.com/untrusted.png' }).success).toBe(false)
  })

  it('AI 场景必须有完整档案，购物数字与模拟评价不能混用', () => {
    const { id, seed, chapter, generationMode, ...candidate } = coat
    expect(AiSceneSchema.safeParse({ ...candidate, productProfile: undefined }).success).toBe(false)
    expect(AiSceneSchema.safeParse({ ...candidate, productProfile: { ...coatProfile, specifications: [] } }).success).toBe(false)
    const scene = { ...toSceneSpec(AiSceneSchema.parse(candidate), seed, chapter), generationMode, id }
    expect(() => validateBusinessRules(scene)).not.toThrow()
    expect(() => validateBusinessRules({ ...scene, productProfile: { ...coatProfile, fulfillmentMethod: 'appointment' } })).toThrow('Shipping fees require shipment')
    expect(() => validateBusinessRules({
      ...scene, productProfile: { ...coatProfile, reviewSnippets: ['好看！', '好看 😍', ...coatProfile.reviewSnippets.slice(2)] },
    })).toThrow('Simulated review snippets must be distinct')
    expect(() => validateBusinessRules({
      ...scene, productProfile: { ...coatProfile, specifications: [{ label: '版型', value: '宽松' }, { label: ' 版型', value: '紧身' }] },
    })).toThrow('Product specification labels must be distinct')
    expect(productFactsForScene(scene)).not.toHaveProperty('reviewSnippets')
  })

  it('追问版型、面料、售后与标价所含内容时读回当前商品事实', () => {
    expect(productFactForQuestion(coat, '这件风衣版型怎样，面料是什么？')?.text).toContain('直筒中长')
    expect(productFactForQuestion(coat, '这件风衣防风保暖到底靠什么？')?.text).toContain('防泼水尼龙')
    expect(productFactForQuestion(coat, '穿过以后我还能退换吗？')?.afterSales).toContain('无穿着痕迹')
    expect(productFactForQuestion(coat, '这个价格包含哪些东西？')?.text).toContain('便携收纳袋')
    expect(productFactForQuestion(coat, '有保价吗？')).toBeUndefined()
    const questions = Array.from({ length: 8 }, (_, round) => suggestionsForScene(coat, round).slice(1, -2)).flat()
    expect(questions.every((question) => productFactForQuestion(coat, question))).toBe(true)
    expect(questions.some((question) => question.includes('衣长'))).toBe(true)
    const initialQuestion = suggestionsForScene(coat)[1]
    expect(suggestionsForScene(coat, 1, [initialQuestion])).not.toContain(initialQuestion)
  })

  it('旧存档缺少档案仍可消费和显示模拟印象，且不会为角色编商品规格', () => {
    const oldScene = { ...coat, productProfile: undefined }
    expect(productFactsForScene(oldScene)).toBeNull()
    expect(productFactForQuestion(oldScene, '这件风衣多久寄出？')).toBeUndefined()
    expect(reviewsForScene(oldScene)).toHaveLength(6)
    expect(reviewsForScene(oldScene)).not.toEqual(coatProfile.reviewSnippets)
    expect(suggestionsForScene(oldScene)).toHaveLength(5)
  })
})
