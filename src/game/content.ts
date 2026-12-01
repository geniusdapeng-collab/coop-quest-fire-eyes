import type { EndingCode, EventDef, SceneKind } from './types'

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

const fixedOptions = [
  {
    id: 'pay',
    label: '确认本期支出',
    description: '必要生活不进入辩论，只把日期和金额记清楚。',
    amount: 0,
    feedback: '必要的钱就是用来把日子过好的。这笔已按预算记入本月。',
    role: '唠叨丈母娘' as const,
  },
]

export const EVENTS: EventDef[] = ([
  ...upgradeDays.map((day): EventDef => ({
    id: `upgrade-${String(day).padStart(2, '0')}`,
    day,
    time: '12:30',
    title: '一口升级，快乐加倍',
    shortTitle: '加点 20 元',
    trigger: '只要 20 元，今天这餐就更满足一点。',
    kind: 'optional',
    scene: 'upgrade',
    detail: '加点会即时扣 20 元；原套餐不扣款，也不会被包装成“现实省钱”。',
    options: [
      {
        id: 'buy', label: '加 20 元，升级这份快乐', description: '更丰盛的套餐现在到手，给今天加一点满足。', amount: -20, actionLabel: '马上获得这份快乐', reward: '快乐升级餐',
        feedback: '恭喜你把这个小愿望变成热乎乎的一餐，快乐现在就到。',
        role: '唠叨丈母娘',
      },
      {
        id: 'skip', label: '这次先吃原套餐', description: '不升级，本次不新增支出。', amount: 0,
        feedback: '原套餐也能吃好。这次只是没有多付 20 元，不记成你赚了 20 元。',
        role: '节俭老丈人',
      },
    ],
  })),
  {
    id: 'life-03', day: 3, time: '18:00', title: '第一周吃饭与通勤', shortTitle: '基础生活 350 元',
    trigger: '这一周的吃饭和通勤预算到期，先照顾基本生活。', kind: 'fixed', scene: 'fixed',
    detail: '本期的 350 元由日常吃饭 260 元与通勤 90 元构成。',
    options: fixedOptions.map((option) => ({ ...option, amount: -350 })),
  },
  {
    id: 'rent-05', day: 5, time: '10:00', title: '房租日', shortTitle: '房租 2,400 元',
    trigger: '本月房租到期。无论其他选择怎样，这个日期都先摆在这里。', kind: 'fixed', scene: 'rent',
    detail: '固定房租 2,400 元，无滞纳金、押金或其他额外费用。',
    options: fixedOptions.map((option) => ({ ...option, amount: -2400 })),
  },
  {
    id: 'stand-06', day: 6, time: '20:00', title: '140 元，解放双手', shortTitle: '手机支架 140 元',
    trigger: '视频、追剧、下厨，都给手机一个好角度。',
    kind: 'optional', scene: 'stand', detail: '买了会解决视频通话不稳的问题；不买则余额不变，但旧支架仍然损坏。',
    options: [
      {
        id: 'buy', label: '140 元，马上解放双手', description: '把摇晃和手持都留在昨天，现在升级桌面体验。', amount: -140, actionLabel: '马上解放双手', reward: '自在桌面时光',
        feedback: '恭喜你把舒适角度带回了家，接下来的每次视频都更自在。',
        role: '节俭老丈人',
      },
      {
        id: 'skip', label: '先继续手持', description: '暂不升级，本次不新增支出。', amount: 0,
        feedback: '这笔钱留下了，使用不便也留下了。合不合适，月底由你自己回看。',
        role: '唠叨丈母娘',
      },
    ],
  },
  {
    id: 'life-10', day: 10, time: '18:00', title: '第二周吃饭与通勤', shortTitle: '基础生活 400 元',
    trigger: '第二周基本生活预算到期。演出购票将在今天 20:00 截止。', kind: 'fixed', scene: 'fixed',
    detail: '本期的 400 元由日常吃饭 300 元与通勤 100 元构成。',
    options: fixedOptions.map((option) => ({ ...option, amount: -400 })),
  },
  {
    id: 'concert-10', day: 10, time: '20:00', title: '480 元，去现场热爱', shortTitle: '演出票 480 元',
    trigger: '和朋友，把 12 月 12 日变成共同回忆。',
    kind: 'optional', scene: 'concert', detail: '买票会在 12 月 12 日参加演出；不买会保留 480 元，但固定心愿缺席。',
    options: [
      {
        id: 'buy', label: '480 元，锁定我的现场席位', description: '和朋友一起赴约，把这一晚收进自己的记忆。', amount: -480, actionLabel: '马上去看演唱会', reward: '12 月 12 日现场席位',
        feedback: '恭喜你锁定了现场席位，12 月 12 日的热爱已经有了着落。',
        role: '唠叨丈母娘',
      },
      {
        id: 'skip', label: '这次先不去现场', description: '把这次约定留在故事里，等待下一次现场。', amount: 0,
        feedback: '480 元留下了，演出也会错过。我不替你判输赢，月底再看这个取舍合不合适。',
        role: '节俭老丈人',
      },
    ],
  },
  {
    id: 'storage-16', day: 16, time: '21:00', title: '140 元，收纳清爽生活', shortTitle: '收纳箱 140 元',
    trigger: '赶上满减，把整洁和从容一起带回家。',
    kind: 'optional', scene: 'storage', detail: '已有替代物是已知事实；买或不买都不会触发道德评分。',
    options: [
      {
        id: 'buy', label: '凑单 140 元，带走整洁方案', description: '赶上满减，多一只备用，让整理更轻松。', amount: -140, actionLabel: '马上拥有整洁空间', reward: '整洁收纳空间',
        feedback: '恭喜你把新的收纳空间带回家了，下一次整理会更轻松。',
        role: '唠叨丈母娘',
      },
      {
        id: 'skip', label: '先整理好现有空间', description: '使用已有收纳箱，不新增支出。', amount: 0,
        feedback: '家里那只还能用，这次不凑也说得通。只记选择，不给你发“节俭牌坊”。',
        role: '节俭老丈人',
      },
    ],
  },
  {
    id: 'life-17', day: 17, time: '18:00', title: '第三周吃饭与通勤', shortTitle: '基础生活 350 元',
    trigger: '第三周基本生活预算到期，先把日常所需留出来。', kind: 'fixed', scene: 'fixed',
    detail: '本期的 350 元由日常吃饭 250 元与通勤 100 元构成。',
    options: fixedOptions.map((option) => ({ ...option, amount: -350 })),
  },
  {
    id: 'coat-20', day: 20, time: '20:00', title: '900 元，穿上这份心动', shortTitle: '外套 900 元',
    trigger: '这个冬天，让喜欢真正属于你。',
    kind: 'optional', scene: 'coat', detail: '立即买会扣 900 元；冷静满 24 小时后回访；放回去则不再提醒。',
    options: [
      {
        id: 'buy', label: '立即拿下，把心动穿在身上', description: '让喜欢真正成为这个冬天的一部分，现在就把心动穿回家。', amount: -900, actionLabel: '马上穿上这份心动', reward: '冬季心动外套',
        feedback: '恭喜你把心动外套穿回了家，这个冬天多了一份期待。',
        role: '节俭老丈人',
      },
      {
        id: 'wait', label: '再想想，明天 20:00 决定', description: '今天不扣款，保留一次冷静回访。', amount: 0,
        feedback: '等一天不等于省下 900 元。明天 20:00 还要自己做一次决定。',
        role: '节俭老丈人',
      },
      {
        id: 'skip', label: '把外套放回去', description: '这次先不穿它，把心动留给下一次相遇。', amount: 0,
        feedback: '外套放回去了，900 元留在这个月。下个月若还喜欢，也允许重新选择。',
        role: '唠叨丈母娘',
      },
    ],
  },
  {
    id: 'coat-follow-21', day: 21, time: '20:00', title: '最后 2 小时，别再错过心动', shortTitle: '外套最后决定',
    trigger: '还喜欢，就把它带回家。',
    kind: 'optional', scene: 'coat', conditionalOn: { eventId: 'coat-20', optionId: 'wait' },
    detail: '买与放回都能获得平和反馈；此后不再催促。',
    options: [
      {
        id: 'buy', label: '最后机会，把心动带回家', description: '把一天的喜欢变成真正拥有，现在完成这次心愿。', amount: -900, actionLabel: '马上拥有心动外套', reward: '冬季心动外套',
        feedback: '恭喜你抓住了仍然喜欢的东西，这件外套终于属于你了。',
        role: '节俭老丈人',
      },
      {
        id: 'skip', label: '这次先放下外套', description: '继续看海的故事，让心动停在今天。', amount: 0,
        feedback: '这次你把 900 元留给了看海。不是外套不好，是你选了更想先完成的事。',
        role: '唠叨丈母娘',
      },
    ],
  },
  {
    id: 'life-24', day: 24, time: '18:00', title: '第四周吃饭与通勤', shortTitle: '基础生活 400 元',
    trigger: '最后一笔基础生活预算到期。付完这一笔，固定义务就全部覆盖。', kind: 'fixed', scene: 'fixed',
    detail: '本期的 400 元由日常吃饭 300 元与通勤 100 元构成。',
    options: fixedOptions.map((option) => ({ ...option, amount: -400 })),
  },
  {
    id: 'cup-26', day: 26, time: '20:00', title: '140 元，把温暖带出门', shortTitle: '保温杯 140 元',
    trigger: '下一口热饮，出门也刚刚好。',
    kind: 'optional', scene: 'cup', detail: '不买只代表本局没有这笔支出，不产生现实节省或收益。',
    options: [
      {
        id: 'buy', label: '让温暖每天跟着我', description: '现在带走新保温杯，下一口热饮出门也能享受。', amount: -140, actionLabel: '马上把温暖带在身边', reward: '冬日随身温暖',
        feedback: '恭喜你把随身温暖安排上了，冬日出门多了一件值得期待的小事。',
        role: '唠叨丈母娘',
      },
      {
        id: 'skip', label: '先用好现在的杯子', description: '本次不支付 140 元。', amount: 0,
        feedback: '现在的杯子还能用，这次就不添新的。没有现实省钱奖章，只有一笔清楚的选择。',
        role: '节俭老丈人',
      },
    ],
  },
] satisfies EventDef[]).sort((a, b) => a.day - b.day || a.time.localeCompare(b.time))

export const EVENT_MAP = new Map(EVENTS.map((event) => [event.id, event]))

export const PRODUCT_MEDIA: Partial<Record<SceneKind, { src: string; alt: string; url: string }>> = {
  upgrade: { src: '/products/upgrade.webp', alt: '暖光下热气腾腾的升级套餐', url: 'https://www.meituan.com/' },
  stand: { src: '/products/stand.webp', alt: '木桌上的精致手机支架与视频通话', url: 'https://search.jd.com/Search?keyword=%E6%89%8B%E6%9C%BA%E6%94%AF%E6%9E%B6' },
  concert: { src: '/products/concert.webp', alt: '现场灯光与金色纸屑中的演出票', url: 'https://www.damai.cn/' },
  storage: { src: '/products/storage.webp', alt: '阳光房间里整齐摆放的收纳盒', url: 'https://search.jd.com/Search?keyword=%E6%94%B6%E7%BA%B3%E7%AE%B1' },
  coat: { src: '/products/coat.webp', alt: '精品店暖光中的驼色冬季外套', url: 'https://search.jd.com/Search?keyword=%E5%86%AC%E5%AD%A3%E5%A4%96%E5%A5%97' },
  cup: { src: '/products/cup.webp', alt: '冬日窗边带有热气的绿色保温杯', url: 'https://search.jd.com/Search?keyword=%E4%BF%9D%E6%B8%A9%E6%9D%AF' },
}

export const FUTURE_BASIC_LIFE = [
  { date: '2027-01-03', label: '次月第一周基础生活', amount: 350 },
  { date: '2027-01-10', label: '次月第二周基础生活', amount: 400 },
  { date: '2027-01-17', label: '次月第三周基础生活', amount: 350 },
  { date: '2027-01-24', label: '次月第四周基础生活', amount: 400 },
] as const

export const ENDINGS: Record<EndingCode, { label: string; eyebrow: string; description: string }> = {
  crash: {
    label: '现金断崖', eyebrow: '恭喜之后，账单追上来了',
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
