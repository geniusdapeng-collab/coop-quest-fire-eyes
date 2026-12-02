import { z } from 'zod'
import type { SceneSpec } from '../../contracts/generative'

export const AiSceneSchema = z.object({
  title: z.string().min(4).max(60),
  salesPitch: z.string().min(4).max(100),
  productName: z.string().min(2).max(40),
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
  for (const charge of scene.futureCharges) {
    if (charge.dueChapter <= scene.chapter) throw new Error('Future charge must be in the future')
  }
}
