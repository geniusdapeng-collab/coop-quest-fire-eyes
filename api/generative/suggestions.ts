import type { SceneSpec } from '../../contracts/generative'

function hashText(text: string): number {
  return [...text].reduce((sum, char) => ((sum * 31) + char.charCodeAt(0)) >>> 0, 7)
}

function legacyQuestions(scene: SceneSpec): string[] {
  const name = scene.productName.toLowerCase()
  const short = scene.productName.slice(0, 12)
  const questions: string[] = []
  const add = (...items: string[]) => questions.push(...items)

  if (/外套|风衣|大衣|羽绒|针织|围巾|袜/.test(name)) {
    add(
      `${short}小个子穿会不会压身高？`,
      `${short}防风保暖到底靠什么？`,
      `${short}通勤和旅行分别怎么搭？`,
      `${short}版型偏宽松还是修身？`,
    )
  }
  if (/饭|面|粥|冒菜|咖喱|松露|烧肉|烤羊|牛排|汉堡|锅|串|关东煮|早餐|便当|私厨/.test(name)) {
    add(
      `${short}几个人分享刚刚好？`,
      `${short}最突出的口味和口感是什么？`,
      `第一次吃${short}，先留意哪个细节？`,
      `${short}会不会容易腻，怎么搭更舒服？`,
    )
  }
  if (/咖啡机|手冲|咖啡豆|咖啡粉|胶囊|咖啡角|咖啡套装/.test(name)) {
    add(
      `新手用${short}多久能上手？`,
      `${short}每天清洁麻烦吗？`,
      `${short}后续耗材要关心哪些？`,
      `${short}更适合奶咖还是黑咖？`,
      `小户型摆${short}会不会占地方？`,
    )
  }
  if (/课|工作坊|摄影|陶艺|手作|训练营|课程|打卡|学习/.test(name)) {
    add(
      `零基础能跟上${short}吗？`,
      `${short}每次要投入多少时间？`,
      `上完${short}能做出什么具体作品？`,
      `${short}适合一个人还是结伴去？`,
    )
  }
  if (/保温杯|保温壶|水杯|马克杯|随行杯|暖杯|早餐杯|杯子|茶杯|酒杯/.test(name)) {
    add(
      `${short}装满后带着会勒手吗？`,
      `${short}保温和保冷哪个更拿手？`,
      `${short}杯口和缝隙好不好清洗？`,
      `${short}通勤放包里方便吗？`,
    )
  }
  if (/测评|测试|人格|问答|性格|测试题/.test(name)) {
    add(
      `答完${short}大概要多久？`,
      `${short}的结果会给出什么具体建议？`,
      `${short}适合和朋友一起测吗？`,
    )
  }
  if (/收纳|家居|衣柜|盒子|整理|储物|置物/.test(name)) {
    add(
      `${short}最适合装哪些东西？`,
      `小户型摆${short}会不会反而占地方？`,
      `${short}叠放和日常取用方便吗？`,
    )
  }
  if (/手机|支架|风扇|投影|数码|耳机|平板|电脑|键盘|相机/.test(name)) {
    add(
      `${short}和我的设备兼容吗？`,
      `挑${short}最该先看哪个参数？`,
      `${short}安装和日常收纳麻烦吗？`,
      `${short}最适合放在哪个生活角落？`,
    )
  }
  if (/香水|香氛|护理|沐浴|发膜|按摩|眼罩|颈枕|美妆|护肤|美容|焕活/.test(name)) {
    add(
      `${short}的香味偏清爽还是浓郁？`,
      `敏感肌了解${short}该先问什么？`,
      `${short}怎么用更容易坚持下来？`,
      `${short}最放松的使用场景是什么？`,
    )
  }
  if (/演出|音乐|乐团|演唱会|现场|live/.test(name)) {
    add(
      `${short}现场更炸还是更温柔？`,
      `第一次去${short}要注意什么？`,
      `${short}哪个瞬间最值得期待？`,
      `${short}适合带哪位朋友一起去？`,
    )
  }
  if (/旅行|旅游|海边|海岛|温泉|滑雪|骑行|轻旅|落日|日落/.test(name)) {
    add(
      `${short}对体力要求高吗？`,
      `去${short}前要准备什么装备？`,
      `${short}最值得期待的路线是哪一段？`,
      `${short}适合独处还是约朋友？`,
    )
  }
  if (/会员|月卡|年卡|订阅|视频|影视|追剧|电影|影院/.test(name)) {
    add(
      `${short}的权益里哪项最常用？`,
      `${short}适合一个人用还是全家一起？`,
      `开通${short}前要先确认哪些规则？`,
    )
  }

  add(
    `你最推荐${short}的哪个细节？`,
    `${short}适合什么样的日常场景？`,
    `买${short}之前，我还该想清楚什么？`,
    `${short}最容易被忽略的亮点是什么？`,
  )
  return [...new Set(questions)]
}

function orderQuestions(scene: SceneSpec, product: string): string[] {
  const questions = []
  if (scene.basePrice >= 500) questions.push(`${scene.basePrice}元买${product}，最值得的是哪部分？`)
  if (scene.shipping > 0) questions.push(`买${product}时，运费和附加项怎么算？`)
  if (scene.upsells[0]) questions.push(`${product}的“${scene.upsells[0].label.slice(0, 14)}”适合我吗？`)
  if (scene.futureCharges[0]) questions.push(`${product}之后，${scene.futureCharges[0].label.slice(0, 16)}怎么算？`)
  return questions
}

function profileQuestions(scene: SceneSpec, product: string): string[] {
  return [
    ...(scene.productProfile?.specifications ?? []).map(({ label }) => `${product}的${label}具体是什么？`),
    `${product}的标价包含哪些东西？`,
    `${product}适合什么样的人？`,
    `${product}怎么交付？`,
    `${product}有哪些使用限制？`,
    `${product}的售后规则是什么？`,
  ]
}

export function suggestionsForScene(scene: SceneSpec, variant = 0, excluded: string[] = []): string[] {
  const short = scene.productName.slice(0, 12)
  const omitted = new Set(excluded)
  const details = scene.productProfile ? profileQuestions(scene, short) : legacyQuestions(scene)
  const order = orderQuestions(scene, short).filter((question) => !omitted.has(question))
  const pool = (scene.productProfile ? details : [...details, ...order]).filter((question) => !omitted.has(question))
  const index = hashText(scene.id) + Math.max(0, variant)
  const offset = pool.length ? (index + Math.max(0, variant)) % pool.length : 0
  const orderQuestion = scene.productProfile && order.length ? order[index % order.length] : undefined
  const detailCount = orderQuestion ? 2 : 3
  const questions = Array.from({ length: Math.min(detailCount, pool.length) }, (_, index) => pool[(offset + index) % pool.length])
  if (orderQuestion) questions.push(orderQuestion)
  return [`就买${short}`, ...questions, '今天先逛到这里']
}
