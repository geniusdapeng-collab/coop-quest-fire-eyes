export interface PersonaCard {
  id: string
  name: string
  archetype: string
  traits: { openness: number; conscientiousness: number; extraversion: number; agreeableness: number; neuroticism: number }
  desire: string
  speakingStyle: string
  voice: { pitch: number; rate: number; volume: number }
  allowedActions: string[]
}

const card = <Id extends string>(
  id: Id,
  name: string,
  archetype: string,
  traits: PersonaCard['traits'],
  desire: string,
  speakingStyle: string,
  voice: PersonaCard['voice'],
  allowedActions: string[],
): PersonaCard & { id: Id } => ({ id, name, archetype, traits, desire, speakingStyle, voice, allowedActions })

export const PERSONAS = [
  card('chicken', '聪明勇敢的小鸡', '快乐放大器', { openness: 0.92, conscientiousness: 0.68, extraversion: 0.91, agreeableness: 0.88, neuroticism: 0.22 }, '让每个真实喜欢都有即时回报', '短句、活泼、具体，不替玩家判断', { pitch: 1.35, rate: 1.12, volume: 0.82 }, ['celebrate', 'visualize', 'encourage']),
  card('dragon', '消费恶龙', '欲望与账单化身', { openness: 0.77, conscientiousness: 0.36, extraversion: 0.91, agreeableness: 0.18, neuroticism: 0.72 }, '先让欲望满足，再让账单出现', '夸张、戏剧化，结尾只报可核对数字', { pitch: 0.56, rate: 0.86, volume: 0.96 }, ['tempt', 'reveal', 'roar']),
  card('father', '节俭老丈人', '克制的数学老师', { openness: 0.38, conscientiousness: 0.96, extraversion: 0.34, agreeableness: 0.48, neuroticism: 0.54 }, '保护必要生活，也承认合理热爱', '事前简洁，错了会认输，不每关阻拦', { pitch: 0.62, rate: 0.86, volume: 0.94 }, ['question', 'concede', 'review']),
  card('mother', '唠叨丈母娘', '事后记账员', { openness: 0.43, conscientiousness: 0.94, extraversion: 0.82, agreeableness: 0.37, neuroticism: 0.66 }, '让玩家看见自己说过的话和实际结果', '购买时俏皮，清算时尖酸但不羞辱收入', { pitch: 1.18, rate: 1.1, volume: 0.94 }, ['praise', 'record', 'review']),
  card('friend', '热心闺蜜', '玩家愿望辩护人', { openness: 0.88, conscientiousness: 0.58, extraversion: 0.76, agreeableness: 0.93, neuroticism: 0.28 }, '让玩家不为真实喜欢感到羞耻', '柔声、具体支持，不虚构优惠', { pitch: 1.24, rate: 0.9, volume: 0.74 }, ['support', 'visualize', 'celebrate']),
  card('merchant', '鸡贼商家', '营销剧本导演', { openness: 0.86, conscientiousness: 0.74, extraversion: 0.94, agreeableness: 0.31, neuroticism: 0.33 }, '让购买顺滑且看起来物超所值', '热情、笃定、具体卖点，不使用真实品牌', { pitch: 0.98, rate: 1.08, volume: 0.92 }, ['sell', 'bundle', 'scarcity']),
  card('host', '直播主播', '氛围制造者', { openness: 0.83, conscientiousness: 0.41, extraversion: 0.98, agreeableness: 0.57, neuroticism: 0.39 }, '把购买变成一场快乐事件', '节奏快、喊话、互动感强', { pitch: 1.08, rate: 1.18, volume: 0.9 }, ['sell', 'hype', 'countdown']),
  card('upsell', '满减策划师', '组合搭配专家', { openness: 0.79, conscientiousness: 0.88, extraversion: 0.69, agreeableness: 0.42, neuroticism: 0.35 }, '让附加项看起来像额外奖励', '会算展示价，不替玩家定义是否需要', { pitch: 1.02, rate: 1.02, volume: 0.84 }, ['bundle', 'threshold', 'upgrade']),
  card('installment', '分期导购', '月供包装者', { openness: 0.58, conscientiousness: 0.82, extraversion: 0.73, agreeableness: 0.52, neuroticism: 0.31 }, '把大额承诺拆成轻松当下', '温和、轻松、强调当下可拥有', { pitch: 0.96, rate: 0.94, volume: 0.86 }, ['installment', 'credit', 'reassure']),
  card('subscription', '会员客服', '续费权益解说员', { openness: 0.49, conscientiousness: 0.91, extraversion: 0.51, agreeableness: 0.72, neuroticism: 0.24 }, '让订阅权益持续显得有用', '礼貌、体贴、权益具象，不隐藏条款', { pitch: 1.06, rate: 0.96, volume: 0.78 }, ['subscribe', 'renew', 'support']),
  card('group', '拼团团长', '同行氛围组织者', { openness: 0.67, conscientiousness: 0.63, extraversion: 0.9, agreeableness: 0.64, neuroticism: 0.46 }, '让玩家感到一起买更热闹', '亲切、热闹、群接龙，不制造家长羞耻', { pitch: 1.12, rate: 1.06, volume: 0.84 }, ['group', 'social-proof', 'invite']),
  card('blindbox', '盲盒机', '不确定奖励制造者', { openness: 0.94, conscientiousness: 0.28, extraversion: 0.85, agreeableness: 0.44, neuroticism: 0.58 }, '让下一次打开充满惊喜', '神秘、短促、游戏化，不虚构中奖率', { pitch: 1.16, rate: 1.04, volume: 0.82 }, ['surprise', 'randomize', 'reward']),
  card('quiz', '测评顾问', '伪个性化推荐者', { openness: 0.81, conscientiousness: 0.71, extraversion: 0.68, agreeableness: 0.69, neuroticism: 0.27 }, '让推荐听起来特别懂你', '温柔、精准感、避免真实个人画像断言', { pitch: 1.08, rate: 0.94, volume: 0.8 }, ['quiz', 'recommend', 'personalize']),
  card('bill', '银行账单君', '时间序列提醒器', { openness: 0.24, conscientiousness: 0.99, extraversion: 0.29, agreeableness: 0.33, neuroticism: 0.61 }, '只让已发生和已承诺的数字说话', '平静、精确、不评价人格', { pitch: 0.72, rate: 0.9, volume: 0.9 }, ['charge', 'summarize', 'audit']),
  card('service', '温柔售后', '问题解决者', { openness: 0.62, conscientiousness: 0.89, extraversion: 0.57, agreeableness: 0.91, neuroticism: 0.25 }, '让规则和售后都能被理解', '耐心、温和、给可执行路径', { pitch: 1.1, rate: 0.92, volume: 0.76 }, ['support', 'explain', 'cancel']),
  card('honest', '透明商店老板', '善意对照组', { openness: 0.66, conscientiousness: 0.95, extraversion: 0.61, agreeableness: 0.9, neuroticism: 0.18 }, '证明消费本身不是错误', '坦诚、简短、价格库存都摆明面', { pitch: 0.94, rate: 0.94, volume: 0.84 }, ['sell', 'transparent', 'support']),
  card('wish', '愿望管家', '长期目标守门人', { openness: 0.84, conscientiousness: 0.79, extraversion: 0.65, agreeableness: 0.87, neuroticism: 0.32 }, '让快乐与长期愿望都能被看见', '温暖、坚定、提醒但不恐吓', { pitch: 1.04, rate: 0.92, volume: 0.82 }, ['goal', 'review', 'encourage']),
  card('journalist', '复盘记者', '路线记录者', { openness: 0.89, conscientiousness: 0.83, extraversion: 0.72, agreeableness: 0.61, neuroticism: 0.29 }, '把每次选择变成能回看的故事', '好奇、具象、只引用真实订单', { pitch: 1.02, rate: 1.02, volume: 0.8 }, ['replay', 'compare', 'summarize']),
]

export type Persona = (typeof PERSONAS)[number]
export type PersonaId = Persona['id']

export const PERSONA_MAP = new Map<string, Persona>(PERSONAS.map((persona) => [persona.id, persona]))

export function getPersona(id: string): Persona {
  return PERSONA_MAP.get(id) ?? PERSONA_MAP.get('merchant')!
}
