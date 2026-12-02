import { statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { makeOfflineScene } from '../../api/generative/offline'
import { OFFLINE_PRODUCT_PROFILES } from '../../api/generative/offline-products'
import type { ProductProfile, SceneSpec } from '@contracts/generative'
import { cueForScene, visualForScene } from './visuals'

const publicRoot = fileURLToPath(new URL('../../public/', import.meta.url))
const neutral = { key: 'neutral', src: null, alt: null, cue: null }

function scene(productName: string, category: SceneSpec['category'], visualKey: SceneSpec['visualKey'], productProfile?: ProductProfile): SceneSpec {
  return {
    id: 'test-scene', seed: 'test', chapter: 1, title: productName, productName, category, visualKey, productProfile,
    salesPitch: '下单另赠双人晚餐', basePrice: 100, shipping: 0, discount: 0,
    upsells: [{ id: 'gift', label: '加一份咖啡机', price: 20, selectedByDefault: true }],
    futureCharges: [{ id: 'renewal', label: '影视会员费', amount: 15, dueChapter: 2, kind: 'subscription' }],
    cast: [], emotionalReward: '测试', ctaLabel: '买', generationMode: 'ai',
  }
}

function goods(included: string[], fulfillmentMethod: ProductProfile['fulfillmentMethod'] = 'shipment'): ProductProfile {
  return {
    kind: 'goods', seller: '测试商户', included, specifications: [], fulfillmentMethod,
    fulfillment: '按订单交付', suitableFor: '测试', restrictions: '无', afterSales: '按订单处理', reviewSnippets: [],
  }
}

function expectIllustration(current: SceneSpec, key: SceneSpec['visualKey'], file: string) {
  const visual = visualForScene(current)
  const src = `/products/${file}.webp`
  expect(visual, current.productName).toMatchObject({ key, src, alt: expect.any(String) })
  expect(statSync(join(publicRoot, src)).size, `图片 ${src}`).toBeGreaterThan(0)
  expect(cueForScene(current)).toBe(visual.cue)
  if (visual.cue) expect(statSync(join(publicRoot, 'audio/cues', `${visual.cue}.mp3`)).size).toBeGreaterThan(0)
}

const offlineIllustrations = {
  招牌松露饭: 'upgrade',
  暖心私厨双人餐: 'matched/two-person-dinner',
  深夜限定锅物: 'food-hotpot',
  热椰奶拿铁: 'matched/latte',
  桂花乌龙冷泡: 'matched/iced-oolong',
  雪顶热可可: 'matched/cocoa',
  云朵羊毛外套: 'coat',
  轻旅机能风衣: 'matched/windbreaker',
  柔光针织套装: 'matched/knitwear',
  居家咖啡角: 'matched/hand-pour-brewer',
  卧室迷你影院: 'fire-coffee-v3',
  周末焕新桌面: 'matched/desk-bundle',
  海边疗愈周末: 'matched/island-resort',
  城市落日轻旅: 'matched/city-walk',
  雪山温泉假期: 'matched/snowy-hot-spring',
  好友现场之夜: 'concert',
  私藏乐团专场: 'concert',
  沉浸式戏剧周末: 'matched/theatre-stage',
  手作皮具进阶课: 'matched/leathercraft',
  周末摄影工作坊: 'fire-course-v3',
  '城市陶艺 Retreat': 'fire-course-v2',
  小城速写电子手册: 'matched/digital-sketch-guide',
  年度焕活护理: 'matched/spa',
  私人订制写真: 'matched/portrait-studio',
  周末身心修复计划: 'matched/wellness-stretching',
  环球梦想旅程: 'matched/city-walk',
  私享海岛庄园: 'matched/island-resort',
  人生纪念礼遇: 'matched/celebration',
} satisfies Record<keyof typeof OFFLINE_PRODUCT_PROFILES, string>

type VisualCase = readonly [name: string, category: SceneSpec['category'], modelKey: SceneSpec['visualKey'], expectedKey: SceneSpec['visualKey'], file: string, profile?: ProductProfile]

const generatedIllustrations: VisualCase[] = [
  ['蛋壳手冲晨光杯', 'drink', 'coffee', 'drink', 'matched/black-coffee', goods(['现磨手冲中杯一杯', '可食用蛋壳杯套一枚'], 'pickup')],
  ['小鸡爪·便携手冲壶套装', 'live', 'cup', 'coffee', 'matched/hand-pour-brewer', goods(['便携手冲壶一件', '滤杯一只'])],
  ['三刻钟手冲入门课', 'learn', 'coffee', 'course', 'matched/online-course'],
  ['小火苗手机摄影七日课', 'learn', 'course', 'photography-course', 'matched/smartphone-photography'],
  ['蛋黄绒斜挎小包', 'wear', 'coat', 'bag', 'matched/crossbody-bag'],
  ['窗台香草·自种组合盒', 'live', 'storage', 'gardening', 'matched/gardening-kit'],
  ['轻野·周末野餐垫组合', 'move', 'concert', 'camping', 'matched/picnic-mat'],
  ['咕咕晨光冷萃·双瓶装', 'drink', 'drink', 'drink', 'matched/bottled-cold-brew', goods(['冷萃咖啡 300ml × 2 瓶'], 'pickup')],
  ['冷萃咖啡', 'drink', 'drink', 'drink', 'matched/bottled-cold-brew', goods(['冷萃咖啡一次提走两瓶'], 'pickup')],
  ['七日晨光·早餐图文手册', 'learn', 'digital-guide', 'digital-guide', 'matched/digital-breakfast-guide'],
  ['轻量双肩旅行背包', 'wear', 'coat', 'bag', 'matched/backpack'],
  ['冬日无袖背心', 'wear', 'coat', 'coat', 'matched/sleeveless-vest'],
  ['桌面置物架', 'live', 'storage', 'storage', 'matched/desk-shelf'],
  ['不粘煎锅', 'live', 'hotpot', 'cookware', 'matched/frying-pan'],
  ['串珠手作工作坊', 'learn', 'course', 'handcraft', 'matched/beadwork'],
  ['桂花乌龙冷泡（赠投影仪）', 'drink', 'projector', 'drink', 'matched/iced-oolong', goods(['冷泡乌龙茶一瓶', '投影仪一台'], 'pickup')],
  ['晨光限定', 'live', 'cup', 'projector', 'fire-coffee-v3', goods(['微型投影设备一台', '保温杯一个'])],
]
const generatedCases = generatedIllustrations.map(([name, category, modelKey, expectedKey, file, profile]) => ({
  name, category, modelKey, expectedKey, file, profile,
}))

describe('商品配图回归', () => {
  it('每种离线商品使用匹配的图片，引用的媒体文件存在', () => {
    const samples = new Map<string, SceneSpec>()
    for (let index = 0; index < 256; index += 1) {
      const generated = makeOfflineScene(`visual-regression-${index}`, index % 20 + 1)
      const seller = generated.productProfile?.seller
      if (seller) samples.set(seller, generated)
    }
    for (const [name, profile] of Object.entries(OFFLINE_PRODUCT_PROFILES)) {
      const current = samples.get(profile.seller)
      if (!current) throw new Error(`缺少离线商品样本：${name}`)
      expectIllustration(current, current.visualKey, offlineIllustrations[name as keyof typeof offlineIllustrations])
    }
  })

  it.each(generatedCases)('为 $name 选取主商品的配图', ({ name, category, modelKey, expectedKey, file, profile }) => {
    const current = scene(name, category, modelKey, profile)
    expectIllustration(current, expectedKey, file)
    expect(visualForScene({ ...current, id: 'different-scene-id' })).toEqual(visualForScene(current))
  })

  it('实体折叠边桌没有对应图片时，不套用桌垫和理线套装的配图', () => {
    const current = scene('奶油白折叠边桌', 'live', 'desk', goods(['奶油白折叠边桌一张']))
    expect(visualForScene(current)).toEqual(neutral)
  })

  it.each([undefined, null, 'membership', 'unknown-old-key', 'https://example.com/image.webp', 'constructor'])(
    '旧存档 visualKey 为 %s 时使用中性展示，忽略赠品、推广和后续扣费',
    (visualKey) => {
      const base = scene('星河礼遇', 'luxury', 'neutral', goods(['权益资料包', '羊毛大衣一件']))
      const persisted: SceneSpec = JSON.parse(JSON.stringify({ ...base, visualKey }))
      expect(visualForScene(persisted)).toEqual(neutral)
      expect(cueForScene(persisted)).toBeNull()
    },
  )
})
