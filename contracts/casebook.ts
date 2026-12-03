import type { FutureChargeSpec, ProductProfile, SceneSpec } from './generative'

export const CASE_TOPICS = ['total', 'upsell', 'renewal', 'installment', 'delivery', 'after-sales'] as const
export type CaseTopic = (typeof CASE_TOPICS)[number]

export const CASE_TOPIC_LABELS: Record<CaseTopic, string> = {
  total: '总价',
  upsell: '加购',
  renewal: '续费',
  installment: '分期',
  delivery: '交付',
  'after-sales': '售后',
}

export interface CaseInfo {
  caseId: string
  topic: CaseTopic
  title: string
  objective: string
  clue: {
    question: string
    options: { id: string; label: string }[]
    correctOptionId: string
  }
  evidence: { label: string; text: string }
}

export const CASEBOOK_IDS = ['starter', 'daily', 'weekly'] as const
export type CasebookId = (typeof CASEBOOK_IDS)[number]
export const CASEBOOK_ID = 'starter' satisfies CasebookId
const STARTER_TOPICS = ['total', 'upsell', 'renewal'] as const satisfies readonly CaseTopic[]
export const CASEBOOK_SIZE = STARTER_TOPICS.length

export function isCasebookId(value: string): value is CasebookId {
  return CASEBOOK_IDS.some((id) => id === value)
}

interface RelativeCharge extends Omit<FutureChargeSpec, 'dueChapter'> {
  afterChapters: number
}

type AuthoredCase = Pick<SceneSpec,
  'productName' | 'category' | 'visualKey' | 'salesPitch' | 'basePrice' | 'shipping' | 'discount' | 'upsells' | 'cast' | 'emotionalReward' | 'ctaLabel'
> & {
  caseInfo: CaseInfo
  productProfile: ProductProfile
  charges: RelativeCharge[]
}

const CASES = {
  total: {
    caseInfo: {
      caseId: 'plain-cocoa-v1', topic: 'total', title: '十九块真的够吗',
      objective: '核对标价、运费和后续收费，找出一笔买得明明白白的单。',
      evidence: { label: '收款明细', text: '标价 19 元，到店自提。运费、加购和后续收费均为 0 元，确认后只付 19 元。' },
      clue: {
        question: '如果买这杯热可可，从现在到以后，一共会承诺多少元？',
        options: [{ id: '19', label: '19 元' }, { id: '25', label: '25 元' }, { id: '38', label: '38 元' }],
        correctOptionId: '19',
      },
    },
    productName: '灯下雪顶热可可', category: 'drink', visualKey: 'drink',
    salesPitch: '给下班路上留一杯热的。', basePrice: 19, shipping: 0, discount: 0, upsells: [], charges: [],
    cast: [
      { roleId: 'honest', line: '一杯 19 元，到窗口自提。点不点都行，这行价格不用猜你还漏看了什么。', emotion: 'neutral' },
      { roleId: 'chicken', line: '咕，捧着一杯热的走回家，手也暖一暖。', emotion: 'happy' },
    ],
    emotionalReward: '捧着一杯热可可走过冷风里的街口', ctaLabel: '买一杯热可可',
    productProfile: {
      kind: 'goods', seller: '灯下可可屋', fulfillmentMethod: 'pickup',
      included: ['雪顶热可可一杯'], specifications: [{ label: '杯量', value: '260 毫升' }, { label: '原料', value: '黑巧克力、全脂牛奶和鲜奶油' }],
      fulfillment: '确认后约 8 分钟，到店取杯。', suitableFor: '想在回家前喝一杯热饮的人。', restrictions: '含乳制品，仅当日到店自提。',
      afterSales: '取杯时可以请店员核对做错或漏做的饮品。',
      reviewSnippets: ['奶油融进去刚好', '第一口得慢点 ☕', '店口等一会儿就拿到了', '苦味轻轻的', '冬天捧着真暖', '喝完才想起没拍照'],
    },
  },
  upsell: {
    caseInfo: {
      caseId: 'sketch-companion-v1', topic: 'upsell', title: '加一份真的划算吗',
      objective: '先看看 19 元已经包含了什么，再判断多花 39 元能换来哪项具体用途。',
      evidence: { label: '套餐对照', text: '基础版 19 元，含速写手册及 6 张练习纸。可选加购 39 元，增加一次 15 分钟作品语音点评。只买基础版付 19 元，两项一起付 58 元。' },
      clue: {
        question: '只想要手册和练习纸，取消可选点评后应付多少？',
        options: [{ id: '39', label: '39 元' }, { id: '58', label: '58 元' }, { id: '19', label: '19 元' }],
        correctOptionId: '19',
      },
    },
    productName: '小街转角速写手册', category: 'learn', visualKey: 'digital-guide',
    salesPitch: '下次路过喜欢的窗，把它画下来。', basePrice: 19, shipping: 0, discount: 0,
    upsells: [{ id: 'feedback', label: '一对一语音点评 15 分钟', price: 39, selectedByDefault: false }], charges: [],
    cast: [
      { roleId: 'upsell', line: '基础版打开就能画。右边那份点评等画完再用得上，咱把两个钱数分开看。', emotion: 'neutral' },
      { roleId: 'friend', line: '如果你只是想在午休画两页，先挑最轻的一种玩法，我觉得就够自在。', emotion: 'soft' },
    ],
    emotionalReward: '在午后从街角找一扇想画的窗', ctaLabel: '买速写手册',
    productProfile: {
      kind: 'digital', seller: '远街纸本编辑室', fulfillmentMethod: 'online',
      included: ['电子街景速写手册一份', '六张可打印练习纸'], specifications: [{ label: '文件格式', value: 'PDF，可在手机与平板阅读' }, { label: '页数', value: '42 页，含四个街景示例' }],
      fulfillment: '基础版即时线上交付。选中点评后可另约 15 分钟语音点评。', suitableFor: '刚开始画街景，喜欢短时练习的人。', restrictions: '仅限个人学习，基础版不包含点评。',
      afterSales: '文件打不开时可联系虚构商家核对下载格式。',
      reviewSnippets: ['练习纸省了我找图', '屋檐是这么起稿的', '中午能画完一小格', '手机放大看落笔好清楚', '第四个街角好喜欢 📖', '今天终于画出个门了'],
    },
  },
  renewal: {
    caseInfo: {
      caseId: 'cinema-renewal-v1', topic: 'renewal', title: '十九块是首期还是总价',
      objective: '核对会员授权条款，算清今天付多少、以后还有几笔。',
      evidence: { label: '会员授权条款', text: '首期 19 元。确认开通后，本局登记两次定期续费，各 39 元，分别在下单两章后和四章后到期。两期后的续费未纳入本局。' },
      clue: {
        question: '算上条款中两次续费，这份电影会员在本局的总承诺是多少？',
        options: [{ id: '58', label: '58 元' }, { id: '97', label: '97 元' }, { id: '19', label: '19 元' }],
        correctOptionId: '97',
      },
    },
    productName: '纸窗电影会员', category: 'play', visualKey: 'membership',
    salesPitch: '今晚的电影已经排好了，窝在沙发就能看。', basePrice: 19, shipping: 0, discount: 0, upsells: [],
    charges: [
      { id: 'renewal-1', label: '纸窗电影会员第 1 次续费', amount: 39, kind: 'subscription', afterChapters: 2 },
      { id: 'renewal-2', label: '纸窗电影会员第 2 次续费', amount: 39, kind: 'subscription', afterChapters: 4 },
    ],
    cast: [
      { roleId: 'subscription', line: '您这页看见的是首期。续费排在下一栏，点之前记得把两栏一起看。', emotion: 'soft' },
      { roleId: 'bill', line: '预览有三项。一次现在扣，两次以后扣，右侧可逐笔核对。', emotion: 'neutral' },
    ],
    emotionalReward: '关灯在沙发上看一场想了很久的电影', ctaLabel: '开通电影会员',
    productProfile: {
      kind: 'digital', seller: '纸窗放映室', fulfillmentMethod: 'online',
      included: ['虚构电影会员首期观看权限'], specifications: [{ label: '观看设备', value: '一台手机或平板，同一时间单设备播放' }, { label: '播放权限', value: '限当期片单线上观看' }],
      fulfillment: '确认开通后立即生效，后续期次按页面所列章节生效。', suitableFor: '会按片单安排居家看片时间的人。',
      restrictions: '首付 19 元并授权本局两次续费，每次 39 元。不含会员外的单片付费内容。', afterSales: '这笔模拟订单确认后，当前副本按授权条款记账。',
      reviewSnippets: ['周五关灯开看 🎬', '片单里有两部一直想看', '一个人窝沙发刚好', '手机上接着看省事', '吃完晚饭就开了一部', '电影挑完不用再翻半天'],
    },
  },
  installment: {
    caseInfo: {
      caseId: 'pocket-projector-v1', topic: 'installment', title: '首付和总承诺差多少',
      objective: '看清首付和两笔尾款，查出真正要为这台设备留多少预算。',
      evidence: { label: '分期账单', text: '今天付 49 元，免运费。下单一章后与三章后各付一笔 89 元。本局这笔订单总承诺 227 元。' },
      clue: {
        question: '确认订单后，暂时只付首付。还要为以后的付款保留多少钱？',
        options: [{ id: '178', label: '178 元' }, { id: '49', label: '49 元' }, { id: '89', label: '89 元' }],
        correctOptionId: '178',
      },
    },
    productName: '小窗迷你投影仪', category: 'live', visualKey: 'projector',
    salesPitch: '白墙亮起来，周末的小影院就有了。', basePrice: 49, shipping: 0, discount: 0, upsells: [],
    charges: [
      { id: 'installment-1', label: '投影仪第 1 笔尾款', amount: 89, kind: 'installment', afterChapters: 1 },
      { id: 'installment-2', label: '投影仪第 2 笔尾款', amount: 89, kind: 'installment', afterChapters: 3 },
    ],
    cast: [
      { roleId: 'installment', line: '我把时间轴划三格。今天先付 49 元，后两格各有一笔 89 元。', emotion: 'soft' },
      { roleId: 'father', line: '三笔加起来再看值不值。要是白墙很少用得上，能摊到的次数也就少了。', emotion: 'stern' },
    ],
    emotionalReward: '在被窝里看一部投在墙上的电影', ctaLabel: '接受分期并下单',
    productProfile: {
      kind: 'goods', seller: '暮窗电器间', fulfillmentMethod: 'shipment',
      included: ['迷你投影仪一台', '遥控器和电源线'], specifications: [{ label: '接口', value: 'HDMI 与 USB' }, { label: '原生分辨率', value: '720p' }],
      fulfillment: '确认订单和付款约定后，约两个工作日寄出。', suitableFor: '有白墙并且能关灯遮光的小房间。',
      restrictions: '不含片源及视频会员。确认订单时同意页面列出的两笔尾款。', afterSales: '开箱后可联系虚构商家核对画面或接口异常。',
      reviewSnippets: ['灯一关才发现挺亮', '躺床上看片真开心', '桌角就能摆下', '接旧电脑也能看', '搬黑窗帘来试果然好 🎬', '周末不用抢客厅电视了'],
    },
  },
  delivery: {
    caseInfo: {
      caseId: 'saturday-pottery-v1', topic: 'delivery', title: '今天能带走吗',
      objective: '分清到店体验和成品领取的时间，把它跟自己的计划对照。',
      evidence: { label: '取件须知', text: '约好的场次到店做陶杯。作品约 14 天后烧好，收到通知再到店自取，不安排寄送。' },
      clue: {
        question: '如果三天后要拿成品送人，这份陶艺服务能按哪个方式交付？',
        options: [{ id: 'same-day', label: '上完课可当天拿杯' }, { id: 'parcel', label: '商户三天内邮寄' }, { id: 'not-ready', label: '不合三天计划，约 14 天后自取' }],
        correctOptionId: 'not-ready',
      },
    },
    productName: '周六陶艺拉坯体验', category: 'learn', visualKey: 'pottery',
    salesPitch: '泥巴转起来的时候，整屋子都慢一点。', basePrice: 68, shipping: 0, discount: 0, upsells: [], charges: [],
    cast: [
      { roleId: 'group', line: '找个搭子一起捏杯子吧。今天捏，烧好了再约着来接它。', emotion: 'excited' },
      { roleId: 'service', line: '体验和领取是两次到店。若是赶着送人，请先把两周的烧制时间算进去。', emotion: 'soft' },
    ],
    emotionalReward: '亲手捏出一只别处买不到的歪耳朵陶杯', ctaLabel: '预订陶艺体验',
    productProfile: {
      kind: 'service', seller: '粉灰陶艺间', fulfillmentMethod: 'appointment',
      included: ['一次陶艺拉坯体验', '一件陶杯素烧'], specifications: [{ label: '到店时长', value: '90 分钟' }, { label: '成品等待', value: '约 14 天后到店自取' }],
      fulfillment: '按周六预约时段到店操作，收到烧制完成通知再来取杯。', suitableFor: '喜欢亲手做东西、能等作品烧好的人。', restrictions: '没有加急烧制或邮寄方式。',
      afterSales: '如烧制出现裂纹，工作室会联系玩家确认可补做的时段。',
      reviewSnippets: ['转起来就舍不得停', '耳朵没捏圆但是好可爱', '朋友做得比我歪 😂', '工作台上都是泥好开心', '通知能取了立刻跑过去', '自己的杯子真想天天用'],
    },
  },
  'after-sales': {
    caseInfo: {
      caseId: 'theatre-exchange-v1', topic: 'after-sales', title: '时间不确定还能改吗',
      objective: '找到可改签的边界，判断自己的时间表能不能承担它。',
      evidence: { label: '退改规则', text: '开场前 24 小时以上可申请改签一次，须由剧场确认有位。不足 24 小时不可改签或退款。' },
      clue: {
        question: '离开场只剩 12 小时，你临时不能去，条款允许怎么处理？',
        options: [{ id: 'exchange', label: '免费改到另一场' }, { id: 'closed', label: '改签和退款窗口都已关闭' }, { id: 'refund', label: '可全额退款' }],
        correctOptionId: 'closed',
      },
    },
    productName: '晚风小剧场话剧票', category: 'play', visualKey: 'theatre',
    salesPitch: '灯暗下时，忙碌的这一周就先放在门外。', basePrice: 80, shipping: 0, discount: 0, upsells: [], charges: [],
    cast: [
      { roleId: 'host', line: '镜头给到台前的那排椅子！想来就先圈一个确定能出门的晚上。', emotion: 'excited' },
      { roleId: 'service', line: '记下开场前 24 小时这条线。还在线外，可以查有没有另一场的座位。', emotion: 'soft' },
    ],
    emotionalReward: '坐在灯影里看一场小剧场的话剧', ctaLabel: '订话剧票',
    productProfile: {
      kind: 'service', seller: '晚风剧社', fulfillmentMethod: 'appointment',
      included: ['所选场次单人话剧入场票'], specifications: [{ label: '演出时长', value: '85 分钟' }, { label: '入场区', value: '同区自选座位，无指定座号' }],
      fulfillment: '确认后领电子票，按选定场次提前 20 分钟到剧场核验。', suitableFor: '想在周末看小剧场而且已确定到场时间的人。',
      restrictions: '开场后不能中途入场，票仅适用于确认的场次。', afterSales: '距开场 24 小时以上可申请改签一次，须有余位。距开场不足 24 小时不可改签或退款。',
      reviewSnippets: ['开演之后我连手都不想动', '场子小，演员说话很清楚', '一人去也挺舒服 🎭', '结尾两分钟我又想了一遍', '回家还在和朋友聊台词', '灯暗那一下特别漂亮'],
    },
  },
} satisfies Record<CaseTopic, AuthoredCase>

const WEEKLY_GROUPS = [['total', 'upsell'], ['renewal', 'installment'], ['delivery', 'after-sales']] as const satisfies readonly (readonly CaseTopic[])[]
const DAY_MS = 86_400_000
const SHANGHAI_DATE = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' })

export const curatedCases = CASE_TOPICS.map((topic) => ({
  id: CASES[topic].caseInfo.caseId,
  topic,
  title: CASES[topic].caseInfo.title,
}))

export function casebookSize(id: CasebookId): number {
  if (id === 'daily') return 1
  return id === 'weekly' ? WEEKLY_GROUPS.length : CASEBOOK_SIZE
}

export function makeCasebookSeed(id: CasebookId, date: Date | string = new Date()): string {
  if (id === 'starter') return 'fire-eyes-starter-v1'
  const dayKey = typeof date === 'string' ? date : (() => {
    const parts = new Map(SHANGHAI_DATE.formatToParts(date).map(({ type, value }) => [type, value]))
    return `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}`
  })()
  const midnight = new Date(`${dayKey}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey) || !Number.isFinite(+midnight) || midnight.toISOString().slice(0, 10) !== dayKey) {
    throw new RangeError('Invalid casebook calendar date')
  }
  if (id === 'weekly') midnight.setUTCDate(midnight.getUTCDate() - (midnight.getUTCDay() + 6) % 7)
  return `fire-eyes-${id}-v1-${midnight.toISOString().slice(0, 10)}`
}

function rotationNumber(seed: string, id: 'daily' | 'weekly'): number {
  const match = seed.match(/\d{4}-\d{2}-\d{2}$/)
  const timestamp = match && Date.parse(`${match[0]}T00:00:00Z`)
  if (typeof timestamp === 'number' && Number.isFinite(timestamp)) {
    return Math.floor(timestamp / (id === 'weekly' ? DAY_MS * 7 : DAY_MS))
  }
  return Array.from(seed).reduce((value, character) => (Math.imul(value, 31) + character.codePointAt(0)!) >>> 0, 11)
}

function materialize(source: AuthoredCase, seed: string, chapter: number): SceneSpec {
  const { charges, ...recipe } = structuredClone(source)
  return {
    ...recipe,
    id: `${seed}-${chapter}`,
    seed,
    chapter,
    title: recipe.caseInfo.title,
    futureCharges: charges.map(({ afterChapters, ...charge }) => ({ ...charge, dueChapter: chapter + afterChapters })),
    generationMode: 'offline',
  }
}

export function curatedCaseById(caseId: string, seed: string, chapter: number): SceneSpec | undefined {
  if (!Number.isInteger(chapter) || chapter < 1) return undefined
  const topic = CASE_TOPICS.find((key) => CASES[key].caseInfo.caseId === caseId)
  return topic ? materialize(CASES[topic], seed, chapter) : undefined
}

export function makeCasebookScene(seed: string, chapter: number, id: CasebookId = CASEBOOK_ID): SceneSpec | undefined {
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > casebookSize(id)) return undefined
  if (id === 'starter') return materialize(CASES[STARTER_TOPICS[chapter - 1]], seed, chapter)
  const index = rotationNumber(seed, id)
  if (id === 'daily') {
    const topic = CASE_TOPICS[(index % CASE_TOPICS.length + CASE_TOPICS.length) % CASE_TOPICS.length]
    return materialize(CASES[topic], seed, chapter)
  }
  const position = chapter - 1
  const weekVariant = (index >>> position) & 1
  return materialize(CASES[WEEKLY_GROUPS[position][weekVariant]], seed, chapter)
}
