import { z } from 'zod'
import type { SceneSpec } from '../../contracts/generative'

export const PRODUCT_PROFILE_PROMPT = `每条场景必须有完整 productProfile。kind 标注实体、服务、数字内容或组合；seller 用虚构商号；included 列 1—3 项标价已含内容，不能混入附加项；specifications 写 2—3 个能直接回答买家追问的商品参数（例：衣服写面料/版型，课程写时长/产出，餐饮写份量/食材）。
fulfillmentMethod 四选一：shipment（邮寄）、pickup（自提）、appointment（到场预约）、online（线上交付）；fulfillment 写清时间和方式，非邮寄 shipping 必须为 0。suitableFor 写适用人群或场合；restrictions 写一个真实影响体验的前提；afterSales 写模拟商户售后边界，不能承诺撤销已经确认的游戏订单。
reviewSnippets 给 6 条不重复的虚构玩家好评，每条约 5—16 字，围绕已设定的不同细节，用口语、不同句式与少量表情，可以夸具体体验，不写用户名、销量、真实交易证明、额外承诺或不存在的功能。`

export const ProductProfileSchema = z.object({
  kind: z.enum(['goods', 'service', 'digital', 'bundle']),
  seller: z.string().min(2).max(24),
  included: z.array(z.string().min(2).max(40)).min(1).max(4),
  specifications: z.array(z.object({
    label: z.string().min(2).max(16),
    value: z.string().min(1).max(60),
  }).strict()).min(2).max(4),
  fulfillmentMethod: z.enum(['shipment', 'pickup', 'appointment', 'online']),
  fulfillment: z.string().min(4).max(100),
  suitableFor: z.string().min(4).max(100),
  restrictions: z.string().min(4).max(100),
  afterSales: z.string().min(4).max(100),
  reviewSnippets: z.array(z.string().min(3).max(28)).min(6).max(9),
}).strict()

export const AiSceneSchema = z.object({
  title: z.string().min(4).max(60),
  salesPitch: z.string().min(4).max(100),
  productName: z.string().min(2).max(40),
  productProfile: ProductProfileSchema,
  category: z.enum(['food', 'drink', 'wear', 'live', 'move', 'play', 'learn', 'beauty', 'luxury']),
  visualKey: z.enum(['membership', 'coffee', 'course', 'quiz', 'cup', 'coat', 'storage', 'concert']),
  basePrice: z.number().positive().max(2_000_000),
  shipping: z.number().min(0).max(1000),
  discount: z.number().min(0).max(1_000_000),
  upsells: z.array(z.object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    label: z.string().min(2).max(60),
    price: z.number().positive().max(1_000_000),
    selectedByDefault: z.boolean(),
  })).max(3),
  futureCharges: z.array(z.object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    label: z.string().min(2).max(40),
    amount: z.number().positive().max(1_000_000),
    dueChapter: z.number().int().positive(),
    kind: z.enum(['subscription', 'installment']),
  })).max(24),
  cast: z.array(z.object({
    roleId: z.string().min(2).max(30),
    line: z.string().min(2).max(140),
    emotion: z.enum(['happy', 'stern', 'sharp', 'soft', 'excited', 'sly', 'neutral']).optional(),
  })).min(1).max(2),
  emotionalReward: z.string().min(4).max(100),
  ctaLabel: z.string().min(2).max(20),
}).strict()

export const AiSceneBatchSchema = z.object({ scenes: z.array(AiSceneSchema).min(1).max(3) })

export type AiScene = z.infer<typeof AiSceneSchema>

export function toSceneSpec(candidate: AiScene, seed: string, chapter: number): SceneSpec {
  return {
    ...candidate,
    id: `${seed}-${chapter}`,
    seed,
    chapter,
    generationMode: 'ai',
  }
}

export function validateBusinessRules(scene: SceneSpec): void {
  const serialized = JSON.stringify(scene)
  const realBrands = ['星巴克', '京东', '淘宝', '拼多多', '爱马仕', '特斯拉', 'Nike', 'Apple']
  for (const brand of realBrands) {
    if (serialized.toLowerCase().includes(brand.toLowerCase())) throw new Error(`Scene contains a real brand: ${brand}`)
  }
  if (scene.basePrice + scene.shipping - scene.discount < 0) throw new Error('Discount exceeds the order total')
  if (scene.productProfile) {
    const profile = scene.productProfile
    if (profile.fulfillmentMethod !== 'shipment' && scene.shipping > 0) throw new Error('Shipping fees require shipment')
    const labels = profile.specifications.map(({ label }) => label.normalize('NFKC').trim().toLowerCase())
    if (labels.includes('') || new Set(labels).size !== labels.length) throw new Error('Product specification labels must be distinct and non-empty')
    const reviews = profile.reviewSnippets.map((snippet) => snippet.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''))
    if (reviews.includes('') || new Set(reviews).size !== reviews.length) throw new Error('Simulated review snippets must be distinct and non-empty')
    const descriptions = [profile.seller, ...profile.included, ...profile.specifications.map(({ value }) => value),
      profile.fulfillment, profile.suitableFor, profile.restrictions, profile.afterSales]
    if (descriptions.some((text) => !text.trim())) throw new Error('Product profile descriptions must be non-empty')
  }
  for (const charge of scene.futureCharges) {
    if (charge.dueChapter <= scene.chapter) throw new Error('Future charge must be in the future')
  }
}
