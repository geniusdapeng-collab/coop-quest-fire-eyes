import feedbackCopy from './feedback-copy.json'
import type { EndingCode, EventDef, FoodVariant, SceneKind } from './types'

export const FOOD_SUCCESS = feedbackCopy.food as Record<number, string>
export const SCENE_SUCCESS = feedbackCopy.scenes as Record<'stand' | 'concert' | 'storage' | 'coat' | 'coat-follow' | 'cup', string>

export const MONTH = {
  year: 2026,
  month: 12,
  days: 31,
  openingBalance: 6000,
  fixedTotal: 3900,
  floor: 300,
  seaGoal: 1200,
  concertPrice: 480,
  coatPrice: 900,
  reviewAt: '2027-01-03T20:00:00+08:00',
} as const

const upgradeDays = [2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 25, 28, 29, 30, 31]
export const A_UPGRADE_DAYS = new Set([2, 7, 14, 18, 25, 29])

const RAW_FOOD_VARIANTS: FoodVariant[] = [
  { day: 2, key: 'upgrade', name: '脆皮烧肉双蛋饭', alt: '暖光下热气腾腾的脆皮烧肉双蛋饭', scenario: '脆皮会爆汁，溏心蛋刚化开。今天第一口就吃热乎的。', tags: ['脆皮会爆汁', '溏心蛋刚化开'], merchant: '巷口热气食堂', delivery: '下单后 8 分钟出餐', stock: '当前时段可点' },
  { day: 4, key: 'noodles', name: '辣油牛肉汤面', alt: '红油亮泽的辣油牛肉汤面', scenario: '第一口辣得冒汗，热汤一路暖到胃里。', tags: ['第一口辣得冒汗', '热汤暖到胃里'], merchant: '一碗热汤面馆', delivery: '下单后 10 分钟出餐', stock: '今日牛肉足量' },
  { day: 7, key: 'burger', name: '爆浆芝士炸鸡堡', alt: '芝士拉丝的爆浆炸鸡堡配冰饮', scenario: '咬开就是流心，周五晚上先快乐。', tags: ['咬开就是流心', '周五晚上先快乐'], merchant: '深夜炸鸡铺', delivery: '下单后 12 分钟出餐', stock: '热柜现货 9 份' },
  { day: 9, key: 'curry', name: '浓咖喱鸡排饭', alt: '酱汁浓稠的咖喱鸡排饭', scenario: '酱汁裹满米饭，加班日先救一口。', tags: ['酱汁裹满米饭', '加班日先救一口'], merchant: '咖喱研究所', delivery: '下单后 9 分钟出餐', stock: '鸡排现炸中' },
  { day: 11, key: 'hotpot', name: '番茄浓汤肥牛锅', alt: '冒着热气的番茄浓汤肥牛小锅', scenario: '汤汁酸得开胃，一人小锅也热气腾腾。', tags: ['汤汁酸得开胃', '一人小锅也热乎'], merchant: '暖锅一人食', delivery: '下单后 14 分钟出餐', stock: '肥牛卷余 16 份' },
  { day: 14, key: 'curry', name: '咖喱厚蛋鸡腿饭', alt: '厚蛋盖在咖喱鸡腿饭上', scenario: '厚蛋一勺压下去，周五快乐直接加倍。', tags: ['厚蛋一勺压下去', '周五快乐加倍'], merchant: '咖喱研究所', delivery: '下单后 10 分钟出餐', stock: '厚蛋现煎 6 份' },
  { day: 16, key: 'hotpot', name: '番茄肥牛浓汤面', alt: '酸甜浓汤里的肥牛汤面', scenario: '先喝汤再吃面，冬夜不冷场。', tags: ['先喝汤再吃面', '冬夜不冷场'], merchant: '暖锅一人食', delivery: '下单后 13 分钟出餐', stock: '汤头现熬 4 锅' },
  { day: 18, key: 'noodles', name: '黑椒牛肉盖饭', alt: '黑椒酱汁裹住牛肉的热乎盖饭', scenario: '肉香先冲出来，一整碗都有底气。', tags: ['肉香先冲出来', '一整碗都有底气'], merchant: '一碗热汤面馆', delivery: '下单后 9 分钟出餐', stock: '黑椒现炒 12 份' },
  { day: 21, key: 'burger', name: '芝士瀑布鸡肉堡', alt: '芝士从炸鸡堡边流下来的套餐', scenario: '拉丝刚好接住，快乐直接翻倍。', tags: ['拉丝刚好接住', '快乐直接翻倍'], merchant: '深夜炸鸡铺', delivery: '下单后 11 分钟出餐', stock: '芝士热熔 8 份' },
  { day: 23, key: 'upgrade', name: '蜜汁叉烧双蛋饭', alt: '油亮蜜汁叉烧配双蛋的盖饭', scenario: '叉烧油亮发光，双蛋把饭喂饱。', tags: ['叉烧油亮发光', '双蛋把饭喂饱'], merchant: '巷口热气食堂', delivery: '下单后 9 分钟出餐', stock: '叉烧现切 10 份' },
  { day: 25, key: 'hotpot', name: '冬阴功海鲜小锅', alt: '酸辣冬阴功海鲜小锅', scenario: '酸辣先来一口，小锅也有大满足。', tags: ['酸辣先来一口', '小锅也有大满足'], merchant: '暖锅一人食', delivery: '下单后 15 分钟出餐', stock: '海鲜小锅余 5 份' },
  { day: 28, key: 'bbq', name: '孜然羊排串配冰柠', alt: '孜然羊排串与冰柠檬茶', scenario: '炭火气先扑脸，冰火一口爽到。', tags: ['炭火气先扑脸', '冰火一口爽到'], merchant: '炭火气羊排串', delivery: '下单后 16 分钟出餐', stock: '羊排现烤 11 串' },
  { day: 29, key: 'taro', name: '芋泥奶茶配小酥肉', alt: '厚芋泥奶茶与金黄小酥肉', scenario: '芋泥厚得挂杯，甜咸刚好撞一下。', tags: ['芋泥厚得挂杯', '甜咸刚好撞一下'], merchant: '芋泥厚乳茶', delivery: '下单后 7 分钟可取', stock: '今日芋泥余 9 杯' },
  { day: 30, key: 'bbq', name: '香辣冒菜一人锅', alt: '热气翻滚的香辣冒菜一人锅', scenario: '月底也要吃得热闹，每一筷都冒气。', tags: ['月底也要吃得热闹', '每一筷都冒气'], merchant: '炭火气羊排串', delivery: '下单后 13 分钟出餐', stock: '冒菜底料余 7 份' },
  { day: 31, key: 'taro', name: '深夜治愈关东煮', alt: '热汤里的萝卜、鱼丸与深夜关东煮', scenario: '萝卜吸满热汤，为这一年好好收尾。', tags: ['萝卜吸满热汤', '为这一年好好收尾'], merchant: '芋泥厚乳茶', delivery: '下单后 6 分钟可取', stock: '深夜热汤满格' },
]

export const SCENE_CUES: Record<SceneKind, string> = {
  home: 'home',
  upgrade: 'sizzle',
  rent: 'home',
  stand: 'desk',
  concert: 'applause',
  storage: 'box',
  coat: 'cloth',
  cup: 'pour',
  fixed: 'home',
  summary: 'home',
}

export const FOOD_SOUND_BY_DAY: Record<number, string> = {
  2: 'steam',
  4: 'boil',
  7: 'fry',
  9: 'simmer',
  11: 'steam',
  14: 'simmer',
  16: 'boil',
  18: 'stir',
  21: 'fry',
  23: 'steam',
  25: 'simmer',
  28: 'grill',
  29: 'pour',
  30: 'steam',
  31: 'steam',
}

export const FOOD_VARIANTS = RAW_FOOD_VARIANTS.map((item) => ({
  ...item,
  theme: 'eat' as const,
  priceTier: 'micro' as const,
  price: 20,
  sound: `products/food-${String(item.day).padStart(2, '0')}`,
  voiceKey: `mother-food-${String(item.day).padStart(2, '0')}`,
  battleKey: 'tier-micro',
}))

function foodFor(day: number): FoodVariant {
  const food = FOOD_VARIANTS.find((item) => item.day === day)
  if (!food) throw new Error(`Missing food variant for day ${day}`)
  return food
}

const fixedOptions = [
  {
    id: 'pay',
    label: '确认本期支出',
    description: '先把日子安顿好，再谈心动。',
    amount: 0,
    feedback: '必要的钱就是用来把日子过好的。这笔已按预算记入本月。',
    voiceKey: 'mother-fixed-pay',
    role: '唠叨丈母娘' as const,
  },
]

export const EVENTS: EventDef[] = ([
  ...upgradeDays.map((day): EventDef => {
    const food = foodFor(day)
    return {
      id: `upgrade-${String(day).padStart(2, '0')}`,
      day,
      time: '12:30',
      title: food.name,
      shortTitle: '加点 20 元',
      trigger: food.scenario,
      kind: 'optional',
      scene: 'upgrade',
      detail: `${food.name}会即时扣 20 元；原套餐不扣款，也不会被包装成“现实省钱”。`,
      food: { ...food, theme: 'eat', priceTier: 'micro', price: 20 },
      options: [
        {
          id: 'buy', label: `来一份${food.name}`, description: `${food.tags[0]}，${food.tags[1]}。`, amount: -20, actionLabel: `马上吃到${food.name}`, reward: food.name,
          feedback: FOOD_SUCCESS[food.day],
          role: '唠叨丈母娘',
        },
        {
          id: 'skip', label: '这次先吃原套餐', description: '不升级，本次不新增支出。', amount: 0, actionLabel: '这餐先吃原套餐',
          feedback: '原套餐也能吃好。这次只是没有多付 20 元，不记成你赚了 20 元。',
          voiceKey: 'father-upgrade-skip',
          role: '节俭老丈人',
        },
      ],
    }
  }),
  {
    id: 'life-03', day: 3, time: '18:00', title: '第一周吃饭与通勤', shortTitle: '基础生活 350 元',
    trigger: '这一周的吃饭和通勤预算到期，先照顾基本生活。', kind: 'fixed', scene: 'fixed',
    detail: '本期的 350 元由日常吃饭 260 元与通勤 90 元构成。',
    options: fixedOptions.map((option) => ({ ...option, description: '先吃饱、走好，再谈心动。', amount: -350, actionLabel: '把第一周生活安排好' })),
  },
  {
    id: 'rent-05', day: 5, time: '10:00', title: '房租日', shortTitle: '房租 2,400 元',
    trigger: '本月房租到期。无论其他选择怎样，这个日期都先摆在这里。', kind: 'fixed', scene: 'rent',
    detail: '固定房租 2,400 元，无滞纳金、押金或其他额外费用。',
    options: fixedOptions.map((option) => ({ ...option, description: '先把家安顿好，再谈心动。', amount: -2400, actionLabel: '先把家安顿好' })),
  },
  {
    id: 'stand-06', day: 6, time: '20:00', title: '140 元，解放双手', shortTitle: '手机支架 140 元',
    trigger: '视频、追剧、下厨，都给手机一个好角度。',
    kind: 'optional', scene: 'stand', detail: '买了会解决视频通话不稳的问题；不买则余额不变，但旧支架仍然损坏。',
    food: { day: 6, key: 'stand', name: '解放双手手机支架', alt: '解放双手的桌面手机支架', scenario: '让手机先立起来，双手轻松一点。', tags: ['解放双手', '桌面好角度'], merchant: '稳稳数码生活馆', delivery: '12 月 8 日送达', stock: '现货 23 件', theme: 'live', priceTier: 'daily', price: 140, sound: 'products/scene-stand', voiceKey: 'mother-stand-v2', battleKey: 'stand' },
    options: [
      {
        id: 'buy', label: '140 元，马上解放双手', description: '把摇晃和手持都留在昨天，现在升级桌面体验。', amount: -140, actionLabel: '马上解放双手', reward: '自在桌面时光',
        feedback: SCENE_SUCCESS.stand,
        role: '节俭老丈人',
      },
      {
        id: 'skip', label: '先继续手持', description: '暂不升级，本次不新增支出。', amount: 0, actionLabel: '这次先手持继续',
        feedback: '这笔钱留下了，使用不便也留下了。合不合适，月底由你自己回看。',
        voiceKey: 'mother-stand-skip',
        role: '唠叨丈母娘',
      },
    ],
  },
  {
    id: 'life-10', day: 10, time: '18:00', title: '第二周吃饭与通勤', shortTitle: '基础生活 400 元',
    trigger: '第二周基本生活预算到期。演出购票将在今天 20:00 截止。', kind: 'fixed', scene: 'fixed',
    detail: '本期的 400 元由日常吃饭 300 元与通勤 100 元构成。',
    options: fixedOptions.map((option) => ({ ...option, description: '饭和路，都不能饿着。', amount: -400, actionLabel: '把第二周生活安排好' })),
  },
  {
    id: 'concert-10', day: 10, time: '20:00', title: '480 元，去现场热爱', shortTitle: '演出票 480 元',
    trigger: '和朋友，把 12 月 12 日变成共同回忆。',
    kind: 'optional', scene: 'concert', detail: '买票会在 12 月 12 日参加演出；不买会保留 480 元，但固定心愿缺席。',
    food: { day: 10, key: 'concert', name: '好友现场演出票', alt: '和朋友一起去的现场演出票', scenario: '把 12 月 12 日留给共同热爱。', tags: ['好友现场局', '共同热爱'], merchant: '现场星球票务', delivery: '12 月 11 日 20:00 前出票', stock: '连座余量充足', theme: 'play', priceTier: 'wish', price: 480, sound: 'products/scene-concert', voiceKey: 'mother-concert-v2', battleKey: 'concert' },
    options: [
      {
        id: 'buy', label: '480 元，锁定我的现场席位', description: '和朋友一起赴约，把这一晚收进自己的记忆。', amount: -480, actionLabel: '马上去看演唱会', reward: '12 月 12 日现场席位',
        feedback: SCENE_SUCCESS.concert,
        role: '唠叨丈母娘',
      },
      {
        id: 'skip', label: '这次先不去现场', description: '把这次约定留在故事里，等待下一次现场。', amount: 0, actionLabel: '这场演出先错过',
        feedback: '480 元留下了，演出也会错过。我不替你判输赢，月底再看这个取舍合不合适。',
        voiceKey: 'father-concert-skip',
        role: '节俭老丈人',
      },
    ],
  },
  {
    id: 'storage-16', day: 16, time: '21:00', title: '140 元，收纳清爽生活', shortTitle: '收纳箱 140 元',
    trigger: '赶上满减，把整洁和从容一起带回家。',
    kind: 'optional', scene: 'storage', detail: '已有替代物是已知事实；买或不买都不会触发道德评分。',
    food: { day: 16, key: 'storage', name: '清爽收纳箱', alt: '让房间更清爽的收纳箱', scenario: '让杂物各就各位，回家先松一口气。', tags: ['杂物各就各位', '回家先松口气'], merchant: '有序收纳研究所', delivery: '12 月 18 日送达', stock: '现货 41 件', theme: 'live', priceTier: 'daily', price: 140, sound: 'products/scene-storage', voiceKey: 'mother-storage-v2', battleKey: 'storage' },
    options: [
      {
        id: 'buy', label: '凑单 140 元，带走整洁方案', description: '赶上满减，多一只备用，让整理更轻松。', amount: -140, actionLabel: '马上拥有整洁空间', reward: '整洁收纳空间',
        feedback: SCENE_SUCCESS.storage,
        role: '唠叨丈母娘',
      },
      {
        id: 'skip', label: '先整理好现有空间', description: '使用已有收纳箱，不新增支出。', amount: 0, actionLabel: '先整理现有空间',
        feedback: '家里那只还能用，这次不凑也说得通。只记选择，不给你发“节俭牌坊”。',
        voiceKey: 'father-storage-skip',
        role: '节俭老丈人',
      },
    ],
  },
  {
    id: 'life-17', day: 17, time: '18:00', title: '第三周吃饭与通勤', shortTitle: '基础生活 350 元',
    trigger: '第三周基本生活预算到期，先把日常所需留出来。', kind: 'fixed', scene: 'fixed',
    detail: '本期的 350 元由日常吃饭 250 元与通勤 100 元构成。',
    options: fixedOptions.map((option) => ({ ...option, description: '先把这一周的底气续上。', amount: -350, actionLabel: '把第三周生活安排好' })),
  },
  {
    id: 'coat-20', day: 20, time: '20:00', title: '900 元，穿上这份心动', shortTitle: '外套 900 元',
    trigger: '这个冬天，让喜欢真正属于你。',
    kind: 'optional', scene: 'coat', detail: '立即买会扣 900 元；冷静满 24 小时后回访；放回去则不再提醒。',
    food: { day: 20, key: 'coat', name: '冬季心动外套', alt: '精品店暖光中的冬季心动外套', scenario: '这个冬天，让喜欢真正属于你。', tags: ['冬季心动款', '把喜欢穿上身'], merchant: '冬岛衣橱', delivery: '12 月 23 日送达', stock: '当前尺码余 7 件', theme: 'wear', priceTier: 'premium', price: 900, sound: 'products/scene-coat', voiceKey: 'mother-coat-v2', battleKey: 'coat' },
    options: [
      {
        id: 'buy', label: '立即拿下，把心动穿在身上', description: '让喜欢真正成为这个冬天的一部分，现在就把心动穿回家。', amount: -900, actionLabel: '马上穿上这份心动', reward: '冬季心动外套',
        feedback: SCENE_SUCCESS.coat,
        role: '节俭老丈人',
      },
      {
        id: 'wait', label: '再想想，明天 20:00 决定', description: '今天不扣款，保留一次冷静回访。', amount: 0, actionLabel: '把心动留到明天',
        feedback: '等一天不等于省下 900 元。明天 20:00 还要自己做一次决定。',
        voiceKey: 'father-coat-wait',
        role: '节俭老丈人',
      },
      {
        id: 'skip', label: '把外套放回去', description: '这次先不穿它，把心动留给下一次相遇。', amount: 0, actionLabel: '这次先放下外套',
        feedback: '外套放回去了，900 元留在这个月。下个月若还喜欢，也允许重新选择。',
        voiceKey: 'mother-coat-skip',
        role: '唠叨丈母娘',
      },
    ],
  },
  {
    id: 'coat-follow-21', day: 21, time: '20:00', title: '最后 2 小时，别再错过心动', shortTitle: '外套最后决定',
    trigger: '还喜欢，就把它带回家。',
    kind: 'optional', scene: 'coat', conditionalOn: { eventId: 'coat-20', optionId: 'wait' },
    food: { day: 21, key: 'coat', name: '冬季心动外套', alt: '精品店暖光中的冬季心动外套', scenario: '这个冬天，让喜欢真正属于你。', tags: ['冬季心动款', '把喜欢穿上身'], merchant: '冬岛衣橱', delivery: '12 月 23 日送达', stock: '当前尺码余 7 件', theme: 'wear', priceTier: 'premium', price: 900, sound: 'products/scene-coat', voiceKey: 'mother-coat-follow-v2', battleKey: 'coat' },
    detail: '买与放回都能获得平和反馈；此后不再催促。',
    options: [
      {
        id: 'buy', label: '最后机会，把心动带回家', description: '把一天的喜欢变成真正拥有，现在完成这次心愿。', amount: -900, actionLabel: '马上拥有心动外套', reward: '冬季心动外套',
        feedback: SCENE_SUCCESS['coat-follow'],
        role: '节俭老丈人',
      },
      {
        id: 'skip', label: '这次先放下外套', description: '继续看海的故事，让心动停在今天。', amount: 0, actionLabel: '把心动留给看海',
        feedback: '这次你把 900 元留给了看海。不是外套不好，是你选了更想先完成的事。',
        voiceKey: 'mother-coat-follow-skip',
        role: '唠叨丈母娘',
      },
    ],
  },
  {
    id: 'life-24', day: 24, time: '18:00', title: '第四周吃饭与通勤', shortTitle: '基础生活 400 元',
    trigger: '最后一笔基础生活预算到期。付完这一笔，固定义务就全部覆盖。', kind: 'fixed', scene: 'fixed',
    detail: '本期的 400 元由日常吃饭 300 元与通勤 100 元构成。',
    options: fixedOptions.map((option) => ({ ...option, description: '把这周好好过完，再去追心愿。', amount: -400, actionLabel: '接住最后一周生活' })),
  },
  {
    id: 'cup-26', day: 26, time: '20:00', title: '140 元，把温暖带出门', shortTitle: '保温杯 140 元',
    trigger: '下一口热饮，出门也刚刚好。',
    kind: 'optional', scene: 'cup', detail: '不买只代表本局没有这笔支出，不产生现实节省或收益。',
    food: { day: 26, key: 'cup', name: '冬日随身保温杯', alt: '冬日窗边的绿色保温杯', scenario: '下一口热饮，出门也刚刚好。', tags: ['温暖随身', '出门热乎'], merchant: '暖行器物社', delivery: '12 月 29 日送达', stock: '森林绿余 18 件', theme: 'beauty', priceTier: 'daily', price: 140, sound: 'products/scene-cup', voiceKey: 'mother-cup-v2', battleKey: 'cup' },
    options: [
      {
        id: 'buy', label: '让温暖每天跟着我', description: '现在带走新保温杯，下一口热饮出门也能享受。', amount: -140, actionLabel: '马上把温暖带在身边', reward: '冬日随身温暖',
        feedback: SCENE_SUCCESS.cup,
        role: '唠叨丈母娘',
      },
      {
        id: 'skip', label: '先用好现在的杯子', description: '本次不支付 140 元。', amount: 0, actionLabel: '先用好现在的杯子',
        feedback: '现在的杯子还能用，这次就不添新的。没有现实省钱奖章，只有一笔清楚的选择。',
        voiceKey: 'father-cup-skip',
        role: '节俭老丈人',
      },
    ],
  },
] satisfies EventDef[]).sort((a, b) => a.day - b.day || a.time.localeCompare(b.time))

export const EVENT_MAP = new Map(EVENTS.map((event) => [event.id, event]))

export const PRODUCT_MEDIA: Partial<Record<SceneKind, { src: string; alt: string }>> = {
  upgrade: { src: '/products/upgrade.webp', alt: '暖光下热气腾腾的升级套餐' },
  stand: { src: '/products/stand.webp', alt: '木桌上的精致手机支架与视频通话' },
  concert: { src: '/products/concert.webp', alt: '现场灯光与金色纸屑中的演出票' },
  storage: { src: '/products/storage.webp', alt: '阳光房间里整齐摆放的收纳盒' },
  coat: { src: '/products/coat.webp', alt: '精品店暖光中的驼色冬季外套' },
  cup: { src: '/products/cup.webp', alt: '冬日窗边带有热气的绿色保温杯' },
}

export function productMediaFor(event: EventDef): { src: string; alt: string } | undefined {
  if (event.food) {
    const foodAssetKeys = new Set(['noodles', 'curry', 'burger', 'bbq', 'hotpot', 'taro'])
    const src = event.food.key === 'upgrade'
      ? '/products/upgrade.webp'
      : foodAssetKeys.has(event.food.key)
        ? `/products/food-${event.food.key}.webp`
        : `/products/${event.food.key}.webp`
    return { src, alt: event.food.alt }
  }
  return PRODUCT_MEDIA[event.scene]
}

export function getSoundCue(event: EventDef): string {
  return event.food?.sound ?? SCENE_CUES[event.scene]
}

export const PRODUCT_DETAILS: Partial<Record<SceneKind, {
  merchant: string
  price: number
  originalPrice: number
  rating: string
  sales: string
  promotion: string
  delivery: string
  stock: string
  service: string
  orderAction: string
}>> = {
  upgrade: { merchant: '巷口热气食堂', price: 20, originalPrice: 26, rating: '4.9', sales: '月售 1,286 份', promotion: '今日升级立减 6 元', delivery: '下单后 8 分钟出餐', stock: '当前时段可点', service: '热食准时保', orderAction: '下单升级这份快乐' },
  stand: { merchant: '稳稳数码生活馆', price: 140, originalPrice: 169, rating: '4.9', sales: '已售 836 件', promotion: '桌面焕新立减 29 元', delivery: '12 月 8 日送达', stock: '现货 23 件', service: '七天无忧试用', orderAction: '下单，马上解放双手' },
  concert: { merchant: '现场星球票务', price: 480, originalPrice: 580, rating: '4.8', sales: '本场已预约 3,216 人', promotion: '好友同行减 100 元', delivery: '12 月 11 日 20:00 前出票', stock: '连座余量充足', service: '入场保障与异常退改', orderAction: '下单锁定现场席位' },
  storage: { merchant: '有序收纳研究所', price: 140, originalPrice: 169, rating: '4.9', sales: '已售 2,064 件', promotion: '满减凑单再省 29 元', delivery: '12 月 18 日送达', stock: '现货 41 件', service: '破损包换新', orderAction: '下单带走整洁空间' },
  coat: { merchant: '冬岛衣橱', price: 900, originalPrice: 1299, rating: '4.8', sales: '本季已售 619 件', promotion: '冬季心动款立减 399 元', delivery: '12 月 23 日送达', stock: '当前尺码余 7 件', service: '尺码不合可换', orderAction: '下单穿上这份心动' },
  cup: { merchant: '暖行器物社', price: 140, originalPrice: 199, rating: '4.9', sales: '已售 1,508 件', promotion: '冬日温暖立减 59 元', delivery: '12 月 29 日送达', stock: '森林绿余 18 件', service: '保温不佳可换', orderAction: '下单把温暖带出门' },
}

export const BATTLE_COPY: Partial<Record<SceneKind, { father: string; friend: string }>> = {
  upgrade: { father: '手先停一下！你是真想吃，还是被“只要 20 元”拿捏了？一天一点小奖励，月底可别跟我说不记得。', friend: '别被他吓得连饭都不敢升级。忙了这么久，20 元买一口热乎开心也很正当。知道自己在奖励自己，就痛快选。' },
  stand: { father: '140 元！旧支架是坏了，可“凑单”不是购买理由。说得出用途就买，说不出就先放下。', friend: '视频不晃、下厨也不用一手拿手机，这是真实方便。需要就买，实用和开心又不是对立面。' },
  concert: { father: '480 元不是小数目！你要是只为跟着别人起哄，我第一个反对。可若这真是你的心愿，就别拿“省钱”骗自己。', friend: '这是和朋友约好的现场，不是一张孤零零的票。你愿意把热爱写进这个月，我就支持你去。' },
  storage: { father: '家里明明还有收纳箱！满减最会让人觉得“不买就亏”。先想清楚，是空间需要，还是满减在催你。', friend: '多一只备用不是罪，能让房间更清爽也挺好。你买的是整理后的轻松，不是那只盒子本身。' },
  coat: { father: '900 元！黄鼠狼一喊限时，你就准备付款？先告诉我，它是真适合你的冬天，还是倒计时让你心跳加速。', friend: '可你已经喜欢它很久了。外套不是一次性快乐，通勤旅行都能穿。认真喜欢的东西，可以认真拥有。' },
  cup: { father: '现在的杯子不是还能用吗？别被“冬天该有一个”这句话带着跑。要换可以，先说清新杯到底让你更方便在哪里。', friend: '出门还能喝到热的，是很具体的幸福。新杯子如果让你更愿意照顾自己，那这份温暖就值得。' },
}

export const TIER_BATTLE_COPY: Record<string, { father: string; friend: string }> = {
  'tier-micro': {
    father: '手先停一下！20 元是不多，可每一次都说是小奖励，月底就会连成一笔账。先想清楚，这份小心动是真喜欢，还是随手一点。',
    friend: '别把二十元的小快乐也说成罪过。忙了这么久，认真奖励自己一次很正当。知道为什么喜欢，就痛快选，我站你这边。',
  },
  'tier-daily': {
    father: '手先停一下！140 元买这件商品或服务，先别被满减和凑单带着走。它到底能解决什么问题？说清用途，再买也不迟。',
    friend: '一件真正用得上的东西，或一次真想体验的服务，都不必先感到内疚。需要、喜欢、预算也想清楚了，我就支持你。',
  },
  'tier-wish': {
    father: '480 元不是小数目！这件商品或体验，是你早就想要的心愿，还是一时被气氛推着走？别把真实喜欢和别人家的热闹混在一起。',
    friend: '有些体验不是为了划算，是为了把喜欢的生活留下来。只要这笔心愿是你自己选的，不是被别人催的，我就支持你去。',
  },
  'tier-premium': {
    father: '900 元！先把手从付款键上拿开。这件商品或体验到底适合不适合你，别看倒计时，先看你真正会怎么用、能用多久。',
    friend: '认真喜欢的东西，可以认真拥有。只要它不是一时冲动，而是你考虑过的选择，就不必因为价格先责怪自己。',
  },
}

export function battleCopyFor(event: EventDef): { father: string; friend: string } {
  const tierCopy = event.food?.battleKey ? TIER_BATTLE_COPY[event.food.battleKey] : undefined
  return tierCopy ?? BATTLE_COPY[event.scene]!
}

export const FUTURE_BASIC_LIFE = [
  { date: '2027-01-03', label: '次月第一周基础生活', amount: 350 },
  { date: '2027-01-10', label: '次月第二周基础生活', amount: 400 },
  { date: '2027-01-17', label: '次月第三周基础生活', amount: 350 },
  { date: '2027-01-24', label: '次月第四周基础生活', amount: 400 },
] as const

export const ENDINGS: Record<EndingCode, { label: string; eyebrow: string; description: string }> = {
  crash: {
    label: '现金断崖', eyebrow: '快乐之后，账单追上来了',
    description: '可自由花的钱已经没有了。接下来的必要开支仍在发生；这不是惩罚，而是这条消费时间线终于露出了代价。',
  },
  deficit: {
    label: '确定缺口', eyebrow: '这条时间线停在这里',
    description: '不是人生失败，只是这条路线在固定支出到期时不够用。回到一个决定前，再试一种排法。',
  },
  missed: {
    label: '心愿缺席', eyebrow: '余额留下了，演出错过了',
    description: '现金最多不等于所有心愿都完成。这个结局也有效，它只说明你把优先级放在了别处。',
  },
  moonlight: {
    label: '月光结局', eyebrow: '必要支出和演出都已完成',
    description: '这个月好好过完了，但 300 元财务底线还没有留下。可以从一个最小的决定开始重排。',
  },
  grounded: {
    label: '守住热爱', eyebrow: '演出与财务底线都保住了',
    description: '你在现金和喜欢的生活之间做了自己的取舍。看海可以晚一点，外套也可以有底气地留下。',
  },
  double: {
    label: '双心愿达成', eyebrow: '演出没有缺席，看海也有了着落',
    description: '你没有靠“什么都不买”过关，而是保留了热爱，也给下一个愿望留下了空间。',
  },
}

export const KEY_EVENTS = ['concert-10', 'coat-20', 'coat-follow-21', 'stand-06', 'storage-16', 'cup-26']

export function eventDate(event: EventDef): string {
  return `${MONTH.year} 年 ${MONTH.month} 月 ${event.day} 日 ${event.time}`
}

export function shortDate(day: number): string {
  return `${MONTH.month} 月 ${day} 日`
}
