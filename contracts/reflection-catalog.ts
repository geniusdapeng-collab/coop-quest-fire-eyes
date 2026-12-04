import type { Offer, PriceQuote, ReflectionCase } from './reflection'
import { quoteScene } from './pricing'

function offer(id: string, name: string, yuan: number, detail: string): Offer {
  return { id, name, now: yuan * 100, detail }
}

const picture = (file: string) => '/products/' + file + '.webp'

export const REFLECTION_CASES: readonly ReflectionCase[] = [
  {
    id: 'supper', category: '高端餐饮', title: '这一晚，谁来替我安排', image: picture('matched/two-person-dinner'),
    product: offer('private-dinner', '双人主厨私宴', 6800, '当季双人菜单、专属席位与桌边服务，酒水另行选择，本局没有后续付款。'),
    alternatives: [
      offer('lunch', '主厨午间短菜单', 680, '保留部分料理和桌边服务，使用普通席位。'),
      offer('doughnut', '蜂蜜甜甜圈', 12, '到店自取一份甜点，自己安排剩下的时间。'),
      offer('tea', '在家给自己留半小时', 0, '用手边已有的茶或点心，暂时不安排别的事。'),
    ],
    comparison: '料理、服务与空间都属于这席晚餐；小小的甜点只保留味道。',
    question: '如果只有一份喜欢的甜点，你最想要的感觉还在吗？', motives: ['味道', '被照顾', '给自己放假'],
  },
  {
    id: 'energy', category: '高端健康服务', title: '下班后还有一点余力', image: picture('matched/wellness-stretching'),
    product: offer('training', '六周会所私教计划', 36000, '包含约定时段的一对一训练、教练反馈与场地使用，一次付清。'),
    alternatives: [
      offer('one-session', '单次器械指导', 600, '先体验一次教练沟通与场地安排。'),
      offer('seven-days', '用手边条件试七天', 0, '从自己舒服的一小段日常活动开始。'),
    ],
    comparison: '买单可换教练、时间和场地，生活习惯仍由自己在每天安排。',
    question: '如果先不报私教，你最希望哪件日常变容易？', motives: ['教练反馈', '活动习惯', '下班仍有余力'],
  },
  {
    id: 'world', category: '全球旅行', title: '一趟旅行，还是一段相处时间', image: picture('matched/island-resort'),
    product: {
      ...offer('world-trip', '双人环球旅行套餐', 24000, '跨区交通、酒店及地接。下单支付订金，确认后两章按约结清尾款。'),
      later: [{ label: '环球旅行尾款', amount: 7_200_000, afterChapters: 2 }],
    },
    alternatives: [
      offer('nearby', '周边双人一晚', 2400, '少做跨区规划，保留同行和一个共度的晚上。'),
      offer('weekend', '先和家人约一个周末', 0, '先在线下商量哪段时间能空出来。'),
    ],
    comparison: '目的地、规划服务、与家人共处是三种不同价值。',
    question: '如果只留一个周末，你希望那两天发生什么？', motives: ['看世界', '少做规划', '和家人待几天'],
  },
  {
    id: 'stars', category: '高端休闲', title: '山顶的一个晚上',
    product: offer('stargazing', '山顶观星包场', 8500, '含预约时段、场地、设备和讲解服务。'),
    alternatives: [offer('evening', '楼下散步看夜色', 0, '只留一段无须回复消息的时间。')],
    comparison: '讲解和器材是一部分，安静的夜晚也可以单独留出来。',
    question: '这一晚最想留住的是观星，还是一段安静？', motives: ['兴趣', '安静', '自由'],
  },
  {
    id: 'dress', category: '高级服装', title: '想在重要时刻更自在', image: picture('coat'),
    product: offer('tailoring', '量体定制礼服', 16800, '含量体、试衣和两次尺寸调整。'),
    alternatives: [offer('tailor-repair', '调整现有礼服', 480, '保留旧衣，调整影响活动的尺寸。')],
    comparison: '合身、使用频率和场合感可以分开看。',
    question: '如果衣服没有明示价格，你最在意的那部分会变吗？', motives: ['合身', '被看见', '在场自在'],
  },
  {
    id: 'toy', category: '高端玩具', title: '想收藏，还是享受装配',
    product: offer('mechanism', '限量机械模型', 18800, '含模型部件、装配工具和展示底座。'),
    alternatives: [offer('maker', '旧模型修整体验', 320, '用一小时重新装配或上色。')],
    comparison: '收藏的稀缺性与动手的乐趣可以各自成立。',
    question: '完成装配之后，你最想留下的是什么？', motives: ['收藏', '创造', '同好交流'],
  },
  {
    id: 'buggy', category: '高端宝宝商品', title: '一家人能轻松出门吗',
    product: offer('stroller', '高端轻便婴儿车', 24800, '虚构商品档案列出收折与储物规格，选择时对照实际通行和携带场景。'),
    alternatives: [offer('routine', '先排一次家庭出门预演', 0, '用已有用品核对谁负责携带和哪些路段最费力。')],
    comparison: '便利要和场景、规格和分工核对。购买价格不代表照顾程度。',
    question: '下一次出门，最想让哪一步变得容易？', motives: ['携带便利', '准备充分', '家人分担'],
  },
  {
    id: 'family-photo', category: '高端宝宝服务', title: '留住家人都在的一天', image: picture('matched/portrait-studio'),
    product: offer('documentary', '私人家庭影像', 12800, '含一次上门拍摄、整理与一本成册影像。'),
    alternatives: [offer('daily-film', '用已有设备留一段日常', 0, '让家人轮流拍下一分钟，也留一张合照。')],
    comparison: '专业记录与家人一起在场，都可能值得选择。',
    question: '十年以后，你最想从画面里看见什么？', motives: ['专业记录', '陪伴', '留住记忆'],
  },
  {
    id: 'leather', category: '奢侈品', title: '让成就有一件纪念', image: picture('matched/crossbody-bag'),
    product: offer('collector', '手工皮具收藏款', 52000, '含手工制作、专属刻字与一次保养。'),
    alternatives: [offer('celebrate', '写给自己的成就信', 0, '把这次完成的事记下来，也可以分享给认识的人。')],
    comparison: '可以为做工买单，也可以单独纪念自己完成的事。',
    question: '如果只有你知道这件纪念品的来历，它对你意味着什么？', motives: ['工艺', '纪念成就', '被认可'],
  },
  {
    id: 'camera', category: '高端电子产品', title: '创作的阻碍在哪里', image: picture('matched/smartphone-photography'),
    product: offer('kit', '便携影像创作套组', 32800, '含便携拍摄、收音和灯光组件。'),
    alternatives: [offer('micro-project', '用现有设备完成一次小作品', 0, '选一个一分钟主题，留下最具体的一项设备限制。')],
    comparison: '先分清技术限制和开始创作需要的时间。',
    question: '上一件没拍完的作品，卡在了哪里？', motives: ['设备能力', '创作身份', '作品产出'],
  },
  {
    id: 'cosmetics', category: '高端化妆品', title: '给自己留一个晨间片刻', image: picture('matched/spa'),
    product: offer('cosmetic', '高端妆护与造型套组', 9800, '虚构套组包含造型体验与指定妆护商品。'),
    alternatives: [offer('morning', '重新整理现在手边的用品', 0, '把已经有的物品摆好，先给自己腾出十分钟。')],
    comparison: '可以期待妆感和上手体验，也可以单独保留照顾自己的时间。',
    question: '这一套最想给你带来的是一种妆感，还是一段照顾自己的时间？', motives: ['妆感', '照顾自己', '时间'],
  },
]

export function reflectionCase(id: string) {
  return REFLECTION_CASES.find(item => item.id === id)
}

export function offerQuote(option: Offer): PriceQuote {
  const future = option.later ?? []
  const quote = quoteScene({
    basePrice: option.now, shipping: 0, discount: 0, upsells: [],
    futureCharges: future.map((item, index) => ({
      id: String(index), label: item.label, amount: item.amount, dueChapter: item.afterChapters, kind: 'installment',
    })),
  })
  return { offerId: option.id, label: option.name, now: quote.payable, future, total: quote.totalCommitment }
}
