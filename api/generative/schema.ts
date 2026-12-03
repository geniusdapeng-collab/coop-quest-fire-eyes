import { z } from 'zod'
import type { SceneSpec } from '../../contracts/generative'
import { quoteScene } from '../../contracts/pricing'
import { VISUAL_KEYS } from '../../contracts/product-visuals'

export const PRODUCT_PROFILE_PROMPT = `每条场景必须有完整 productProfile。kind 标注实体、服务、数字内容或组合；seller 用虚构商号；included 列 1—3 项标价已含内容，不能混入附加项；specifications 写 2—3 个能直接回答买家追问的商品参数（例：衣服写面料/版型，课程写时长/产出，餐饮写份量/食材）。
fulfillmentMethod 四选一：shipment（邮寄）、pickup（自提）、appointment（到场预约）、online（线上交付）；fulfillment 写清时间和方式，非邮寄 shipping 必须为 0。suitableFor 写适用人群或场合；restrictions 写一个真实影响体验的前提；afterSales 写模拟商户售后边界，不能承诺撤销已经确认的游戏订单。
reviewSnippets 给 6 条不重复的虚构玩家好评，每条约 5—16 字，围绕已设定的不同细节，用口语、不同句式与少量表情，可以夸具体体验，不写用户名、销量、真实交易证明、额外承诺或不存在的功能。
visualKey 只从 Schema 枚举中选。根据 productName 和 included 里的主项选图，included 第一项写标价实际购买的主商品或服务。营销气氛、附加项、赠品和额外扣费都不参与选图。没有相符枚举用 neutral。不要生成图片链接。
常见区分：普通餐食 meal，面食 noodles，咖喱 curry，汉堡 burger，烧烤 barbecue，供食用的锅物 hotpot，煎锅等厨具 cookware；成品手冲咖啡等饮品 drink，手冲壶等咖啡器具 coffee，保温杯等独立容器 cup，手冲入门课等通用课程 course。摄影课 photography-course，写真服务 portrait，手作课 handcraft，陶艺 pottery，电子手册 digital-guide。居家投影设备 projector，影视订阅 membership，演唱会 concert，戏剧 theatre，旅游 travel，温泉 hot-spring，护理 spa，香氛 aroma。衣服 coat，收纳用品 storage，手机支架 phone-stand，桌面配件 desk，露营或野餐 camping，箱包 bag，园艺 gardening，庆祝仪式 celebration，测评服务 quiz。`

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
  visualKey: z.enum(VISUAL_KEYS),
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

const AI_PRICE_BANDS = [
  [3, 20, 500],
  [6, 500, 3_000],
  [10, 3_000, 20_000],
  [15, 20_000, 100_000],
  [Infinity, 150_000, 1_000_000],
] as const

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
  const band = AI_PRICE_BANDS.find(([lastChapter]) => scene.chapter <= lastChapter)
  if (!band || scene.basePrice < band[1] || scene.basePrice > band[2]) throw new Error('Price is outside the chapter budget')
  const maxQuote = quoteScene(scene, scene.upsells.map(item => item.id))
  if (maxQuote.totalCommitment > band[2] * 3) throw new Error('Order commitment is outside the chapter budget')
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
  if (new Set(scene.upsells.map(({ id }) => id)).size !== scene.upsells.length) throw new Error('Upsell IDs must be distinct')
  if (new Set(scene.futureCharges.map(({ id }) => id)).size !== scene.futureCharges.length) throw new Error('Future charge IDs must be distinct')
}
