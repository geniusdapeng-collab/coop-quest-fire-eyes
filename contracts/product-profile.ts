import type { ProductProfile, SceneSpec } from './generative'

const LEGACY_REVIEW_IMPRESSIONS: Record<SceneSpec['category'], string[]> = {
  food: ['闻着就饿了 🤤', '就想吃口热乎的', '这份快乐很具体', '当作下班犒劳正好', '想叫朋友一起吃', '馋到认真看菜单'],
  drink: ['想先闻一下香气', '下午就馋这口 🥤', '隔着屏幕都想喝', '看起来很适合放空', '想和朋友一起尝', '忙完奖励自己一杯'],
  wear: ['这个风格我可以 🧥', '开始想怎么搭了', '像是会常穿的那种', '想配我那条旧裤子', '这个名字看着就暖', '通勤穿也想试试看'],
  live: ['就想把家布置舒服 🪴', '等下班想回家折腾', '我的小角落需要它', '看着就有点心动', '实用和好看都想要', '周末窝家有盼头了'],
  move: ['想约搭子出门 🧳', '光看就想放个假', '这趟听起来蛮松弛', '好久没出去透气了', '想拍点照片留着', '想给周末留点空'],
  play: ['搭子请速速出现 🎉', '听着就想去现场', '想把这个留给周末', '朋友局灵感来了', '已经在想见面穿啥', '终于想出门玩了'],
  learn: ['零基础也想试试 ✏️', '学个好玩的就行', '想给自己留半天', '带朋友一起更有劲', '做点东西挺解压的', '想知道上完能带走啥'],
  beauty: ['想留点时间给自己 ✨', '下班后想放松一下', '这份小仪式有点心动', '好想周末试试', '喜欢这种慢下来的感觉', '想和朋友约个同款'],
  luxury: ['先收藏再做梦 ✨', '有点人生大事件的感觉', '想带最重要的人去', '好适合庆祝一次', '光看名字就开始期待', '大日子想认真过'],
}

export function reviewsForScene(scene: SceneSpec): string[] {
  return scene.productProfile?.reviewSnippets ?? LEGACY_REVIEW_IMPRESSIONS[scene.category]
}

export function productFactsForScene(scene: SceneSpec): Omit<ProductProfile, 'reviewSnippets'> | null {
  if (!scene.productProfile) return null
  const { reviewSnippets, ...facts } = scene.productProfile
  return facts
}

const SPEC_TOPICS = [
  /原料|成分|食材|配料|过敏/,
  /口味|味道|口感|香气|甜度|风味/,
  /尺寸|大小|占地|身高|版型|尺码|长度|衣长/,
  /保暖|防风|面料|材料|材质|纤维|用料/,
  /容量|杯量|毫升/,
  /几人|几个人|人数|份量|分量|人份|适合分享/,
  /耗时|多久|时长|多少时间|几小时|几分钟/,
  /设备|器材|手机|兼容|接口/,
  /怎么洗|清洗|维护|保养|怎么打理|洗护/,
]

export function productFactForQuestion(scene: SceneSpec, question: string): { text: string; afterSales?: string } | undefined {
  const profile = scene.productProfile
  if (!profile) return undefined
  if (/退货|退费|退款|退换|改签|改期|取消|售后|换货/.test(question)) return { text: `售后规则是${profile.afterSales}`, afterSales: profile.afterSales }
  if (/有效期|不能做什么|限制|禁忌|不含|不包含|不包括|注意事项/.test(question)) return { text: `使用限制是${profile.restrictions}` }
  if (/什么商家|哪家店|哪家商铺|店铺|卖家|谁卖|谁提供/.test(question)) return { text: `提供方是${profile.seller}` }

  const matchingSpecifications = profile.specifications.filter(({ label }) => question.includes(label))
  if (matchingSpecifications.length) return { text: matchingSpecifications.map(({ label, value }) => `${label}为${value}`).join('。') }
  if (/取货|到店|自提|预约|发货|送到|配送|物流|怎么.?交付|怎么.?领取/.test(question)) return { text: `交付方式是${profile.fulfillment}` }
  if (/包含|包括|带走什么|有哪些内容|有什么内容|有什么东西|内容清单|有哪几样/.test(question)) return { text: `标价含${profile.included.join('、')}` }

  const topic = SPEC_TOPICS.find((pattern) => pattern.test(question))
  const specification = profile.specifications.find(({ label }) => topic?.test(label))
  if (specification) return { text: `${specification.label}为${specification.value}` }
  if (/适合|新手|零基础|适用/.test(question)) return { text: `它适合${profile.suitableFor}` }
  return undefined
}
