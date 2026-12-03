import type { SceneSpec, UpsellSpec } from '../../contracts/generative'
import type { PersonaId } from '../../contracts/personas'
import { makeCastLine } from './role-lines'
import { OFFLINE_PRODUCT_PROFILES } from './offline-products'

function hash(text: string): number {
  let value = 2166136261
  for (let index = 0; index < text.length; index++) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

function random(seed: number): () => number {
  let value = seed
  return () => {
    value += 0x6D2B79F5
    let t = value
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Template {
  category: SceneSpec['category']
  names: (keyof typeof OFFLINE_PRODUCT_PROFILES)[]
  reward: string[]
  roles: [PersonaId[], PersonaId[]]
}

const OFFLINE_VISUALS = {
  招牌松露饭: 'meal',
  暖心私厨双人餐: 'meal',
  深夜限定锅物: 'hotpot',
  热椰奶拿铁: 'drink',
  桂花乌龙冷泡: 'drink',
  雪顶热可可: 'drink',
  云朵羊毛外套: 'coat',
  轻旅机能风衣: 'coat',
  柔光针织套装: 'coat',
  居家咖啡角: 'coffee',
  卧室迷你影院: 'projector',
  周末焕新桌面: 'desk',
  海边疗愈周末: 'travel',
  城市落日轻旅: 'travel',
  雪山温泉假期: 'hot-spring',
  好友现场之夜: 'concert',
  私藏乐团专场: 'concert',
  沉浸式戏剧周末: 'theatre',
  手作皮具进阶课: 'handcraft',
  周末摄影工作坊: 'photography-course',
  '城市陶艺 Retreat': 'pottery',
  小城速写电子手册: 'digital-guide',
  年度焕活护理: 'spa',
  私人订制写真: 'portrait',
  周末身心修复计划: 'spa',
  环球梦想旅程: 'travel',
  私享海岛庄园: 'travel',
  人生纪念礼遇: 'celebration',
} satisfies Record<keyof typeof OFFLINE_PRODUCT_PROFILES, SceneSpec['visualKey']>

const TEMPLATES: Template[] = [
  { category: 'food', names: ['招牌松露饭', '暖心私厨双人餐', '深夜限定锅物'], reward: ['今晚这口热乎真的到位', '和朋友把普通一天吃成纪念', '忙完终于有一顿像样的饭'], roles: [['merchant', 'honest', 'group'], ['friend', 'service', 'mother']] },
  { category: 'wear', names: ['云朵羊毛外套', '轻旅机能风衣', '柔光针织套装'], reward: ['镜子里的人一下精神了', '今年冬天终于有了期待', '通勤也能穿出自己的样子'], roles: [['host', 'merchant', 'honest'], ['friend', 'mother', 'service']] },
  { category: 'live', names: ['居家咖啡角', '卧室迷你影院', '周末焕新桌面'], reward: ['每天回家都有一个想待的角落', '在家也能把日子过得很有排面', '早晨终于有了自己的仪式感'], roles: [['upsell', 'merchant', 'quiz'], ['chicken', 'father', 'journalist']] },
  { category: 'move', names: ['海边疗愈周末', '城市落日轻旅', '雪山温泉假期'], reward: ['把期待已久的风景真正装进生活', '和朋友拥有一段值得回味的旅程', '周末终于不只是补觉'], roles: [['host', 'group', 'honest'], ['friend', 'wish', 'service']] },
  { category: 'play', names: ['好友现场之夜', '私藏乐团专场', '沉浸式戏剧周末'], reward: ['这一晚会成为你和朋友反复提起的记忆', '热爱终于不再只停留在收藏夹', '现场的快乐真的很难替代'], roles: [['host', 'group', 'blindbox'], ['friend', 'chicken', 'journalist']] },
  { category: 'learn', names: ['手作皮具进阶课', '周末摄影工作坊', '城市陶艺 Retreat', '小城速写电子手册'], reward: ['亲手做出一个能留下的作品', '好奇心终于有了具体的落点', '学到一项以后还能继续用的本领'], roles: [['group', 'quiz', 'merchant'], ['friend', 'wish', 'journalist']] },
  { category: 'beauty', names: ['年度焕活护理', '私人订制写真', '周末身心修复计划'], reward: ['认真照顾自己一次真的很值得', '把紧绷了很久的自己慢慢放松下来', '今天的你值得被好好对待'], roles: [['quiz', 'honest', 'merchant'], ['friend', 'service', 'mother']] },
  { category: 'luxury', names: ['环球梦想旅程', '私享海岛庄园', '人生纪念礼遇'], reward: ['把多年心愿真正变成人生记忆', '和最重要的人拥有一次顶级体验', '这一刻会成为你人生的高光片段'], roles: [['merchant', 'dragon', 'honest'], ['dragon', 'wish', 'bill']] },
  { category: 'drink', names: ['热椰奶拿铁', '桂花乌龙冷泡', '雪顶热可可'], reward: ['忙完终于能坐下喝一口', '从这阵香气里偷来一点自由', '在手里捧住今天的一点甜'], roles: [['merchant', 'honest', 'upsell'], ['chicken', 'friend', 'service']] },
]

const ADJECTIVES = ['限定', '柔光', '轻盈', '高定', '私享', '心动', '自在', '闪光', '暖冬', '奇遇', '理想', '沉浸']
const CTA = ['就它了', '这波我配', '让快乐续上', '买！今天先开心', '把喜欢带回家', '这次认真宠自己']

function priceFor(chapter: number, randomValue: number): number {
  if (chapter <= 3) return Math.round((29 + randomValue * 470) / 10) * 10
  if (chapter <= 6) return Math.round((499 + randomValue * 2500) / 50) * 50
  if (chapter <= 10) return Math.round((2999 + randomValue * 17000) / 100) * 100
  if (chapter <= 15) return Math.round((19999 + randomValue * 80000) / 1000) * 1000
  return Math.round((149999 + randomValue * 850000) / 10000) * 10000
}

function upsellsFor(basePrice: number, randomValue: () => number): UpsellSpec[] {
  const first = Math.max(9, Math.round(basePrice * 0.12))
  const second = Math.max(19, Math.round(basePrice * 0.24))
  return [
    { id: 'upgrade', label: `加 ${first} 元升级尊享体验`, price: first, selectedByDefault: true },
    { id: 'gift', label: `加 ${second} 元把快乐也送给朋友`, price: second, selectedByDefault: randomValue() > 0.55 },
  ]
}

export function makeOfflineScene(seed: string, chapter: number, category?: SceneSpec['category']): SceneSpec {
  const rng = random(hash(`${seed}:${chapter}`))
  const defaultTemplate = TEMPLATES[Math.floor(rng() * TEMPLATES.length)]
  const template = (category && TEMPLATES.find(item => item.category === category)) || defaultTemplate
  const adjective = ADJECTIVES[Math.floor(rng() * ADJECTIVES.length)]
  const baseName = template.names[Math.floor(rng() * template.names.length)]
  const productName = `${adjective}${baseName}`
  const productProfile = OFFLINE_PRODUCT_PROFILES[baseName]
  const basePrice = priceFor(chapter, rng())
  const futureCharges: SceneSpec['futureCharges'] = []
  if (chapter % 3 === 0) {
    const amount = Math.max(19, Math.round(basePrice * 0.04))
    for (let index = 0; index < 12; index++) {
      futureCharges.push({ id: `subscription-${index + 1}`, label: '会员权益月费', amount, dueChapter: chapter + 2 + index * 2, kind: 'subscription' })
    }
  }
  if (chapter % 4 === 0) {
    const amount = Math.max(29, Math.round(basePrice * 0.22))
    for (let index = 0; index < 3; index++) {
      futureCharges.push({ id: `installment-${index + 1}`, label: '体验分期后续款', amount, dueChapter: chapter + 2 + index * 2, kind: 'installment' })
    }
  }
  const reward = template.reward[Math.floor(rng() * template.reward.length)]
  const [mainRoles, supportRoles] = template.roles
  const main = mainRoles[hash(`${seed}:${chapter}:lead`) % mainRoles.length]
  const support = chapter % 4 === 0 ? 'installment' : chapter % 3 === 0 ? 'subscription'
    : supportRoles[hash(`${seed}:${chapter}:support`) % supportRoles.length]
  const scene: SceneSpec = {
    id: `${seed}-${chapter}`,
    seed,
    chapter,
    title: `${productName}，今天正好有份快乐`,
    salesPitch: chapter < 4 ? '新人专属小确幸，喜欢就先拥有。' : chapter < 11 ? '这一波不只划算，更重要的是你真心喜欢。' : '人生难得几回心动，想把最好的都给你。',
    productName,
    productProfile,
    category: template.category,
    visualKey: OFFLINE_VISUALS[baseName],
    basePrice,
    shipping: productProfile.fulfillmentMethod === 'shipment' && chapter < 4 ? 6 : 0,
    discount: chapter % 5 === 0 ? Math.min(100, Math.round(basePrice * 0.08)) : 0,
    upsells: upsellsFor(basePrice, rng),
    futureCharges,
    cast: [],
    emotionalReward: reward,
    ctaLabel: CTA[Math.floor(rng() * CTA.length)],
    generationMode: 'offline',
  }
  scene.cast = [makeCastLine(main, scene), makeCastLine(support === main ? 'bill' : support, scene)]
  return scene
}
