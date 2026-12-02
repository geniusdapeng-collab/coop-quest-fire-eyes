import type { FireBranch, FireEvent, FireFeedback, FireSummary, ShopSession, TrapOutcome } from './types'

export const FIRE_OPENING_BALANCE = 6000
export const FIRE_TRAP_COUNT = 7

export const FIRE_EVENTS: FireEvent[] = [
  { id: 'trial-02', day: 2, time: '20:00', title: '1 分钱，会员先看七天', subtitle: '小鸡视频体验周，快乐几乎不要钱。', kind: 'trap', trap: 'membership', image: '/products/fire-membership.webp', alt: '手机视频会员与一分钱试用', cue: 'products/scene-concert' },
  { id: 'life-03', day: 3, time: '18:00', title: '第一周吃饭与通勤', subtitle: '必要生活不需要答辩，先把日子安顿好。', kind: 'fixed', image: '/products/upgrade.webp', alt: '本周基础生活', cue: 'home', amount: -350 },
  { id: 'renewal-04', day: 4, time: '08:00', title: '一笔 25 元的会员扣款', subtitle: '七天快乐还没细品，续费先到了。', kind: 'reveal', image: '/products/fire-membership.webp', alt: '会员自动续费账单', cue: 'products/scene-concert', amount: -25, condition: { eventId: 'trial-02', choices: ['subscribe'] } },
  { id: 'trial-clean-04', day: 4, time: '08:00', title: '会员体验到期提醒', subtitle: '这次只有提醒，没有新增扣款。', kind: 'reveal', image: '/products/fire-membership.webp', alt: '会员到期提醒', cue: 'products/scene-concert', amount: 0, condition: { eventId: 'trial-02', choices: ['clean', 'skip'] } },
  { id: 'rent-05', day: 5, time: '10:00', title: '房租日', subtitle: '必要支出按原计划处理，不把基本生活变成辩论。', kind: 'fixed', image: '/products/storage.webp', alt: '出租屋与本月房租', cue: 'home', amount: -2400 },
  { id: 'thermos-06', day: 6, time: '20:00', title: '29 元保温杯，只剩两件', subtitle: '直播价、满减、首月免费，全都挤在同一张商品页。', kind: 'trap', trap: 'thermos', image: '/products/cup.webp', alt: '冬日保温杯直播促销', cue: 'products/scene-cup' },
  { id: 'installment-09', day: 9, time: '21:00', title: '咖啡机每月只要 59 元', subtitle: '一次性 299 元，或者分 12 期慢慢付。', kind: 'trap', trap: 'installment', image: '/products/fire-coffee.webp', alt: '咖啡机与分期账单', cue: 'products/library-micro-25' },
  { id: 'life-10', day: 10, time: '18:00', title: '第二周吃饭与通勤', subtitle: '基本生活如期发生，先留好这部分。', kind: 'fixed', image: '/products/food-noodles.webp', alt: '第二周基础生活', cue: 'home', amount: -400 },
  { id: 'coat-12', day: 12, time: '20:00', title: '最后一件心动外套', subtitle: '倒计时只剩三分钟，主播说卖完再也不补。', kind: 'trap', trap: 'coat', image: '/products/coat.webp', alt: '冬季外套限时直播', cue: 'products/scene-coat' },
  { id: 'coat-reset-15', day: 15, time: '20:03', title: '最后一件，又返场了', subtitle: '你再次路过直播间，倒计时重新跳回三分钟。', kind: 'reveal', image: '/products/coat.webp', alt: '外套倒计时与库存复位', cue: 'products/scene-coat', amount: 0, condition: { eventId: 'coat-12', choices: ['buy', 'skip'] } },
  { id: 'installment-second-16', day: 16, time: '09:00', title: '咖啡机第二期账单', subtitle: '月供不重，但它会准时重复出现。', kind: 'reveal', image: '/products/fire-coffee.webp', alt: '咖啡机第二期分期账单', cue: 'products/library-micro-25', amount: -59, condition: { eventId: 'installment-09', choices: ['installments'] } },
  { id: 'life-17', day: 17, time: '18:00', title: '第三周吃饭与通勤', subtitle: '先把本周日常留出来，再谈其他心愿。', kind: 'fixed', image: '/products/food-curry.webp', alt: '第三周基础生活', cue: 'home', amount: -350 },
  { id: 'course-18', day: 18, time: '19:00', title: '12 次课包，群里已经八家报名', subtitle: '单次 100 元，整包 960 元，先把接龙名单遮住。', kind: 'trap', trap: 'course', image: '/products/fire-course.webp', alt: '画室课程包与课表', cue: 'products/library-high-05' },
  { id: 'quiz-21', day: 21, time: '21:00', title: '测测你适合什么生活套餐', subtitle: '五道题，测出你的专属消费人格。', kind: 'trap', trap: 'quiz', image: '/products/fire-quiz.webp', alt: '个性测评与推荐礼盒', cue: 'products/library-micro-22' },
  { id: 'course-review-22', day: 22, time: '18:00', title: '课表上亮着四个空格', subtitle: '买过的课不会自动变成上过的课。', kind: 'reveal', image: '/products/fire-course.webp', alt: '课程包未使用课次', cue: 'products/library-high-05', amount: 0, condition: { eventId: 'course-18', choices: ['package'] } },
  { id: 'life-24', day: 24, time: '18:00', title: '第四周吃饭与通勤', subtitle: '最后一期基础生活，必要安排继续完成。', kind: 'fixed', image: '/products/food-hotpot.webp', alt: '第四周基础生活', cue: 'home', amount: -400 },
  { id: 'club-26', day: 26, time: '08:00', title: '安心省卡扣了 18 元', subtitle: '首月免费已经结束，接下来轮到月费了。', kind: 'reveal', image: '/products/cup.webp', alt: '安心省卡续费账单', cue: 'products/scene-cup', amount: -18, condition: { eventId: 'thermos-06', choices: ['single-club', 'bundle-club'] } },
  { id: 'honest-28', day: 28, time: '19:00', title: '没有套路的一盆小绿植', subtitle: '89 元含运费，没有倒计时，也没有会员。', kind: 'trap', trap: 'honest', image: '/products/storage.webp', alt: '透明价格的小绿植', cue: 'products/library-micro-14' },
]

export const FIRE_EVENT_MAP = new Map(FIRE_EVENTS.map((event) => [event.id, event]))

export function defaultShopSession(eventId: string): ShopSession {
  return {
    eventId,
    club: true,
    extras: false,
    donation: false,
    openedTerms: false,
    compared: false,
    checkedHistory: false,
    scheduleChecked: false,
    quizReplays: 0,
    answerSet: 0,
    needsExtras: false,
    selectedPlan: 'single',
  }
}

function outcome(
  eventId: string,
  choice: string,
  amount: number,
  fell: boolean,
  summary: string,
  detail: string,
  badge: string,
  voiceKey: string,
): TrapOutcome {
  return { eventId, choice, amount, fell, spotted: !fell, summary, detail, badge, voiceKey }
}

export function resolveTrap(event: FireEvent, shop: ShopSession): TrapOutcome {
  switch (event.trap) {
    case 'membership': {
      if (!shop.club) return outcome(event.id, 'clean', -0.01, false, '1 分钱买七天，已取消自动续费', '你取消了默认续费。会员照样能看七天，到期就停，没有后续账单。', '看见小字', 'fire-trial-clean')
      if (shop.openedTerms) return outcome(event.id, 'subscribe', -0.01, false, '知情开通试用与次月 25 元续费', '你展开过条款，知道第 8 天会续 25 元。愿意继续用就买，至少它不是偷偷冒出来的。', '知情下单', 'fire-trial-aware')
      return outcome(event.id, 'subscribe', -0.01, true, '1 分钱开通，也默认了次月 25 元续费', '七天快乐立即开始，订单细则也替你收好了。至于是试用还是包月，过几天再见。', '先踩一脚', 'fire-trial-fall')
    }
    case 'thermos': {
      if (shop.selectedPlan === 'bundle') {
        const club = shop.club
        const fell = (club && !shop.openedTerms) || !shop.compared
        const aware = shop.compared && (!club || shop.openedTerms)
        return outcome(
          event.id,
          club ? 'bundle-club' : 'bundle',
          -39.1,
          fell && !aware,
          `杯刷杯垫一起凑单，实付 39.10 元${club ? '，另带省卡' : ''}`,
          aware
            ? `你算过单买 35 元、凑单 39.10 元。${shop.needsExtras ? '杯刷和杯垫本来就需要，多花 4.10 元是你自己的安排。' : '你确认愿意为配件多花 4.10 元，满减没有替你做决定。'}`
            : '满减 20 元已经生效，杯刷杯垫也一起到家。到底省了多少，等你和单买比一比。',
          aware ? '满减没绕晕' : '满减小迷糊',
          aware ? 'fire-thermos-bundle-aware' : 'fire-thermos-bundle-fall',
        )
      }
      if (shop.club && !shop.openedTerms) return outcome(event.id, 'single-club', -35, true, '单买保温杯 35 元，默认省卡留在订单里', '单买确实没凑满减，但首月免费的省卡还在订单里。下个月它会不会继续免费，你懂的。', '漏看小勾', 'fire-thermos-single-fall')
      return outcome(event.id, shop.club ? 'single-club' : 'single', -35, false, `单买保温杯 35 元${shop.club ? '，知情保留省卡' : '，无额外套餐'}`, shop.club ? '你看过省卡条款，决定保留。单买和订阅都是知情的。' : '取消省卡，也不为满减买闲置。29 元商品加 6 元运费，35 元就是这笔的全部。', '按需下单', shop.club ? 'fire-thermos-single-club-aware' : 'fire-thermos-single-aware')
    }
    case 'installment': {
      return outcome(event.id, 'installments', -59, !shop.compared, '咖啡机分 12 期，总承诺 708 元', shop.compared ? '你看过全周期总价：59 元只是第一期，12 期合计 708 元。愿意用 409 元价差换周转空间，这是知情选择。' : '每月 59 元看起来没什么压力，先拿回家再说。至于 12 个月加起来是多少，账单会替你记。', shop.compared ? '总价算盘' : '月供很轻松', shop.compared ? 'fire-installment-aware' : 'fire-installment-fall')
    }
    case 'coat': {
      if (shop.checkedHistory) return outcome(event.id, 'buy', -900, false, '看过库存记录后，仍然买下外套', '你发现倒计时和库存都值得怀疑，但喜欢也是真的。不是被“最后一件”催着买，而是你自己选它。', '不被倒计时催单', 'fire-coat-aware')
      return outcome(event.id, 'buy', -900, true, '在倒计时里买下 900 元外套', '外套先穿，库存的事以后再看。别让“最后一件”替你做完全部决定。', '手快了一步', 'fire-coat-fall')
    }
    case 'course': {
      if (shop.scheduleChecked) return outcome(event.id, 'package', -960, false, '知情购买 12 次课包，实际可去 8 次', '你把 12 张课票拖进日历，发现只能去 8 次，折合每次 120 元。仍愿意多付 160 元保留固定席位，这也是算过的选择。', '课表比价格重要', 'fire-course-aware')
      return outcome(event.id, 'package', -960, true, '跟着接龙买 12 次课包，尚未排课表', '八家都报了，先占上再说。至于你家能去几次，等课表出来再算。', '接龙跟了一手', 'fire-course-fall')
    }
    case 'quiz': {
      if (shop.quizReplays > 0) return outcome(event.id, 'buy', -199, false, '换过答案看见同一推荐后，仍买下礼盒', '你换过一组答案，发现推荐没有变。既然还是喜欢，就买的是礼盒，不是“专属人格”四个字。', '推荐不是证据', 'fire-quiz-aware')
      return outcome(event.id, 'buy', -199, true, '买下“专属人格”推荐礼盒', '测评说它特别懂你，礼盒也特别贵。换个答案会不会有别的推荐？先买下来再试也行。', '被懂了一下', 'fire-quiz-fall')
    }
    case 'honest':
      return outcome(event.id, 'buy', -89, false, '89 元含运费，按需要买下小绿植', '价格、运费、库存都摆在明面上，没有会员和倒计时。需要就买，不必为了显得聪明而拒绝一份透明好价。', '放心买也很棒', 'fire-honest-buy')
    default:
      throw new Error(`Unknown trap ${event.trap}`)
  }
}

export function skipOutcome(event: FireEvent): TrapOutcome {
  const badge = event.trap === 'coat' ? '不被倒计时催单' : event.trap === 'quiz' ? '推荐不是证据' : event.trap === 'honest' ? '不需要也不硬买' : '这次先放下'
  return outcome(event.id, 'skip', 0, false, '这次没有下单', event.trap === 'honest' ? '透明好价也不等于必须买。需要时再来，选择权一直在你手里。' : '不买不是唯一答案，但知道为什么放下，同样是一种清醒。', badge, `fire-${event.trap}-skip`)
}

export function alternativeOutcome(event: FireEvent, alternative: 'full' | 'single-course' | 'trial-course'): TrapOutcome {
  if (event.trap === 'installment' && alternative === 'full') return outcome(event.id, 'full', -299, false, '一次性付清咖啡机 299 元', '你打开过总价视图：分期合计 708 元，一次性 299 元。预算允许就直接付清，不让月供遮住总价。', '总价算盘', 'fire-installment-full')
  if (event.trap === 'course' && alternative === 'single-course') return outcome(event.id, 'single-course', -800, false, '按实际可去的 8 次单买，合计 800 元', '不跟接龙买整包，按能去的八次付费。比整包少付 160 元，也不必为四张用不了的课票找理由。', '课表比价格重要', 'fire-course-single')
  if (event.trap === 'course') return outcome(event.id, 'trial-course', -100, false, '先买单次体验课 100 元', '先体验一次，再决定要不要长期安排。孩子喜欢、时间合适、预算允许，三件事可以分开核对。', '先体验再决定', 'fire-course-trial')
  return skipOutcome(event)
}

export function resolveNonTrap(event: FireEvent, branch: FireBranch): FireFeedback {
  if (event.kind === 'fixed') {
    return { eventId: event.id, kind: 'fixed', title: '必要安排，已经办妥', body: '必要的钱就是用来把日子过好的。这笔已按模拟预算记入，不需要为吃饭、通勤和房租参加辩论。', role: '唠叨丈母娘', voiceKey: 'fire-fixed-pay', amount: event.amount ?? 0 }
  }
  if (event.id === 'renewal-04') {
    const previous = branch.outcomes['trial-02']
    const aware = previous && !previous.fell
    return { eventId: event.id, kind: 'reveal', title: aware ? '按你确认的条款续费' : '1 分钱只是入口，25 元才是后续', body: aware ? '你当时看过条款，这 25 元不是偷袭。留着继续用，或者现在去取消后续月份，都由你决定。' : '现在轮到我了。那行浅灰小字不是装饰：默认勾选把七天试用接成了包月。你不是不能买会员，是要知道自己买了多久。', role: '唠叨丈母娘', voiceKey: aware ? 'fire-renewal-aware' : 'fire-renewal-fall', amount: -25, badge: aware ? undefined : '看见小字' }
  }
  if (event.id === 'trial-clean-04') return { eventId: event.id, kind: 'reveal', title: '七天体验结束，没有续费', body: '该看的看完了，该停的也停了。取消自动续费不影响已经买到的七天，这才叫把规则用明白。', role: '唠叨丈母娘', voiceKey: 'fire-trial-clean-reveal', amount: 0, badge: '看见小字' }
  if (event.id === 'coat-reset-15') return { eventId: event.id, kind: 'reveal', title: '最后一件，又成了新的一批', body: '上个月就剩两件，这个月还是那两件。怎么，这两件会自己下蛋？倒计时是页面元素，不是库存证明。', role: '唠叨丈母娘', voiceKey: 'fire-coat-reset', amount: 0, badge: '不被倒计时催单' }
  if (event.id === 'installment-second-16') {
    const aware = branch.outcomes['installment-09'] && !branch.outcomes['installment-09'].fell
    return { eventId: event.id, kind: 'reveal', title: aware ? '第二期，按原计划到账' : '月供不重，但会准时重来', body: aware ? '你早就看过 12 期总价，这一期只是计划的一部分。别忘了后面还有十期。' : '每月 59 元听着很轻，12 次站在一起就是 708 元。一次性 299 元和分期 708 元，差的不是数字游戏，是 409 元。', role: '唠叨丈母娘', voiceKey: aware ? 'fire-installment-second-aware' : 'fire-installment-second-fall', amount: -59, badge: '总价算盘' }
  }
  if (event.id === 'course-review-22') {
    const aware = branch.outcomes['course-18'] && !branch.outcomes['course-18'].fell
    return { eventId: event.id, kind: 'reveal', title: aware ? '四张课票用不上，你早就知道' : '每次 80 元，最后变成了 120 元', body: aware ? '你买之前就排过课表，多付的 160 元是固定席位成本。值不值由你判断，至少账没有藏起来。' : '12 次只去得了 8 次，960 元除以 8，就是每次 120 元。单次购买明明只要 100 元。接龙人数不能替你去上课。', role: '唠叨丈母娘', voiceKey: aware ? 'fire-course-review-aware' : 'fire-course-review-fall', amount: 0, badge: '课表比价格重要' }
  }
  if (event.id === 'club-26') {
    const previous = branch.outcomes['thermos-06']
    const aware = previous && !previous.fell
    return { eventId: event.id, kind: 'reveal', title: aware ? '省卡续费，在你预期之内' : '首月免费，次月可不免费', body: aware ? '你保留省卡时看过条款，这 18 元属于已知成本。继续用或取消下月，都别让它悄悄溜走。' : '保温杯那次凑单之外，你还顺手留了一张省卡。首月 0 元不等于永远 0 元，免的是第一个月，不是后面每一个月。', role: '唠叨丈母娘', voiceKey: aware ? 'fire-club-aware' : 'fire-club-fall', amount: -18, badge: '看见小字' }
  }
  throw new Error(`No reveal copy for ${event.id}`)
}

export function getFireSummary(branch: FireBranch): FireSummary {
  const outcomes = Object.values(branch.outcomes).filter((outcome) => FIRE_EVENT_MAP.get(outcome.eventId)?.kind === 'trap')
  const badges = outcomes.map((outcome) => ({ eventId: outcome.eventId, label: outcome.badge, spotted: outcome.spotted }))
  const spottedCount = outcomes.filter((outcome) => outcome.spotted).length
  const fallCount = outcomes.filter((outcome) => outcome.fell).length
  return {
    balance: branch.records.at(-1)?.after ?? 0,
    optionalSpend: branch.records.filter((record) => ['optional', 'renewal'].includes(record.kind) && record.amount < 0).reduce((sum, record) => sum + Math.abs(record.amount), 0),
    trapCount: outcomes.length,
    spottedCount,
    fallCount,
    badges,
    title: spottedCount >= 6 ? '火眼金睛' : spottedCount >= 4 ? '醒得漂亮' : '学费交在模拟里',
    description: spottedCount >= 6
      ? '你不是一味不买，而是会看条款、算总价，也敢为真正喜欢的东西下单。'
      : spottedCount >= 4
        ? '你已经能识破不少套路。剩下几次踩坑也不是白交学费，回溯一次就能练成新经验。'
        : '这次被营销带着走了几步，但所有学费都只发生在模拟世界。带着免疫卡再来一局。',
  }
}

export function money(value: number): string {
  return Math.abs(value).toLocaleString('zh-CN', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })
}
