import type { SceneSpec } from '@contracts/generative'

interface VisualAsset {
  image: string
  cue: string
  alt: string
}

type VisualKind = SceneSpec['visualKey'] | 'beauty' | 'device' | 'travel'
type SemanticKind = VisualKind | 'food' | 'taro'

const VISUAL_VARIANTS: Record<VisualKind, VisualAsset[]> = {
  membership: [
    { image: '/products/fire-membership.webp', cue: 'products/library-high-10', alt: '手机视频与会员试用场景' },
    { image: '/products/fire-membership-v2.webp', cue: 'products/library-high-10', alt: '沙发电影与会员权益场景' },
    { image: '/products/fire-membership-v3.webp', cue: 'products/library-high-10', alt: '平板电影与温暖夜晚场景' },
    { image: '/products/fire-coffee-v3.webp', cue: 'products/library-high-10', alt: '卧室投影仪与爆米花影院场景' },
  ],
  coffee: [
    { image: '/products/fire-coffee.webp', cue: 'products/library-micro-25', alt: '居家咖啡机与热咖啡场景' },
    { image: '/products/fire-coffee-v2.webp', cue: 'products/library-micro-25', alt: '咖啡机与分期计算器场景' },
  ],
  course: [
    { image: '/products/fire-course.webp', cue: 'products/library-micro-24', alt: '课程与创作场景' },
    { image: '/products/fire-course-v2.webp', cue: 'products/library-high-05', alt: '陶艺轮与手作体验场景' },
    { image: '/products/fire-course-v3.webp', cue: 'products/library-high-06', alt: '摄影工作坊与相机场景' },
  ],
  quiz: [
    { image: '/products/fire-quiz.webp', cue: 'products/library-micro-24', alt: '个性测评与生活方式场景' },
    { image: '/products/fire-quiz-v2.webp', cue: 'products/library-micro-24', alt: '手机测评与礼盒场景' },
    { image: '/products/fire-quiz-v3.webp', cue: 'products/library-micro-24', alt: '香水与个性推荐场景' },
  ],
  cup: [
    { image: '/products/cup.webp', cue: 'products/scene-cup', alt: '温暖保温杯与热饮场景' },
    { image: '/products/fire-cup-v2.webp', cue: 'products/scene-cup', alt: '雪天窗边热茶与保温杯场景' },
    { image: '/products/fire-cup-v3.webp', cue: 'products/scene-cup', alt: '城市出行与保温杯场景' },
  ],
  coat: [
    { image: '/products/coat.webp', cue: 'products/scene-coat', alt: '冬季服饰场景' },
    { image: '/products/fire-coat-v2.webp', cue: 'products/scene-coat', alt: '精品店羊毛外套场景' },
    { image: '/products/fire-coat-v3.webp', cue: 'products/scene-coat', alt: '雪屋与冬季夹克场景' },
  ],
  storage: [
    { image: '/products/storage.webp', cue: 'products/scene-storage', alt: '清爽居家场景' },
    { image: '/products/fire-storage-v2.webp', cue: 'products/scene-storage', alt: '极简卧室与透明收纳场景' },
    { image: '/products/fire-storage-v3.webp', cue: 'products/scene-storage', alt: '木质层架与组合收纳场景' },
  ],
  concert: [
    { image: '/products/concert.webp', cue: 'products/scene-concert', alt: '现场灯光与演出票场景' },
    { image: '/products/fire-concert-v2.webp', cue: 'products/scene-concert', alt: '金色现场与好友演出场景' },
  ],
  beauty: [
    { image: '/products/fire-quiz-v3.webp', cue: 'products/library-micro-13', alt: '梳妆台香氛与自我护理场景' },
  ],
  device: [
    { image: '/products/stand.webp', cue: 'products/scene-stand', alt: '桌面手机支架与视频通话场景' },
    { image: '/products/fire-coffee-v3.webp', cue: 'products/library-high-10', alt: '卧室投影仪与家庭影院场景' },
  ],
  travel: [
    { image: '/products/fire-concert-v3.webp', cue: 'products/library-micro-19', alt: '海岛日落与朋友旅行场景' },
  ],
}

const FOOD_IMAGES: Record<string, VisualAsset> = {
  upgrade: { image: '/products/upgrade.webp', cue: 'products/food-02', alt: '热乎盖饭与双蛋套餐' },
  noodles: { image: '/products/food-noodles.webp', cue: 'products/food-04', alt: '红油汤面与热汤' },
  curry: { image: '/products/food-curry.webp', cue: 'products/food-09', alt: '咖喱鸡排饭' },
  burger: { image: '/products/food-burger.webp', cue: 'products/food-07', alt: '芝士炸鸡堡' },
  bbq: { image: '/products/food-bbq.webp', cue: 'products/food-28', alt: '炭火烧烤拼盘' },
  hotpot: { image: '/products/food-hotpot.webp', cue: 'products/food-11', alt: '热气腾腾的小火锅' },
  taro: { image: '/products/food-taro.webp', cue: 'products/food-29', alt: '芋泥奶茶与小酥肉' },
}

function semanticVisualKey(scene: SceneSpec): SemanticKind | null {
  const name = scene.productName.toLowerCase()
  if (/咖啡机|手冲|咖啡豆|咖啡粉|胶囊|咖啡角|咖啡套装/.test(name)) return 'coffee'
  if (/保温杯|保温壶|水杯|马克杯|随行杯|暖杯|早餐杯|杯子|茶杯|酒杯/.test(name)) return 'cup'
  if (/饭|面|粥|冒菜|咖喱|松露|烧肉|烤羊|牛排|汉堡|锅|串|关东煮|早餐|便当|私厨/.test(name)) return 'food'
  if (/茶|柠檬|水果茶|奶茶|冰茶|热红酒|热可可|可可|椰奶|拿铁/.test(name)) return 'taro'
  if (/课|工作坊|摄影|陶艺|手作|训练营|课程|打卡|学习/.test(name)) return 'course'
  if (/测评|测试|人格|问答|性格|测试题/.test(name)) return 'quiz'
  if (/收纳|家居|衣柜|盒子|整理|储物|置物/.test(name)) return 'storage'
  if (/外套|风衣|大衣|羽绒|针织|围巾|袜/.test(name)) return 'coat'
  if (/手机|支架|风扇|投影|数码|耳机|平板|电脑|键盘|相机/.test(name)) return 'device'
  if (/香水|香氛|护理|沐浴|发膜|按摩|眼罩|颈枕|美妆|护肤|美容|焕活/.test(name)) return 'beauty'
  if (/演出|音乐|乐团|演唱会|现场|live/.test(name)) return 'concert'
  if (/旅行|旅游|海边|海岛|温泉|滑雪|骑行|轻旅|落日|日落/.test(name)) return 'travel'
  if (/会员|月卡|年卡|订阅|视频|影视|追剧|电影|影院/.test(name)) return 'membership'
  return null
}

function foodVisualForName(name: string): VisualAsset {
  if (/咖喱/.test(name)) return FOOD_IMAGES.curry
  if (/面|粥/.test(name)) return FOOD_IMAGES.noodles
  if (/汉堡/.test(name)) return FOOD_IMAGES.burger
  if (/烤羊|烧烤|串|牛排/.test(name)) return FOOD_IMAGES.bbq
  if (/火锅|冒菜|关东煮|锅/.test(name)) return FOOD_IMAGES.hotpot
  return FOOD_IMAGES.upgrade
}

function sceneHash(scene: SceneSpec): number {
  return [...scene.id].reduce((sum, char) => sum + char.charCodeAt(0), 0)
}

export function visualForScene(scene: SceneSpec): VisualAsset {
  const semantic = semanticVisualKey(scene)
  if (semantic === 'food') return foodVisualForName(scene.productName.toLowerCase())
  if (semantic === 'taro') return FOOD_IMAGES.taro
  const variants = VISUAL_VARIANTS[semantic ?? scene.visualKey]
  return variants[sceneHash(scene) % variants.length]
}

export function cueForScene(scene: SceneSpec): string {
  const name = scene.productName.toLowerCase()
  if (/咖啡机|手冲|咖啡豆|咖啡粉|胶囊|咖啡/.test(name)) return 'products/library-micro-25'
  if (/咖喱/.test(name)) return 'products/food-09'
  if (/面|粥/.test(name)) return 'products/food-04'
  if (/汉堡/.test(name)) return 'products/food-07'
  if (/烤羊|烧烤|串|牛排/.test(name)) return 'products/food-28'
  if (/火锅|冒菜|关东煮|锅/.test(name)) return 'products/food-11'
  if (/饭|松露|烧肉|早餐|便当|私厨/.test(name)) return 'products/food-02'
  if (/奶茶|椰奶|拿铁|水果茶/.test(name)) return 'products/food-29'
  if (/摄影|夜拍|写真/.test(name)) return 'products/library-high-06'
  if (/陶艺/.test(name)) return 'products/library-high-05'
  if (/手作|皮具/.test(name)) return 'products/library-high-00'
  if (/滑雪/.test(name)) return 'products/library-high-09'
  if (/温泉/.test(name)) return 'products/library-high-07'
  if (/旅行|旅游|海边|海岛|骑行|轻旅|落日|日落/.test(name)) return 'products/library-micro-19'
  if (/香水|香氛/.test(name)) return 'products/library-micro-13'
  if (/护理|沐浴|发膜|按摩|眼罩|颈枕|美妆|护肤|美容|焕活/.test(name)) return 'products/library-high-03'
  if (/风扇/.test(name)) return 'products/library-high-01'
  if (/投影|会员|月卡|年卡|订阅|视频|影视|追剧|电影|影院/.test(name)) return 'products/library-high-10'
  if (/手机|支架/.test(name)) return 'products/scene-stand'
  return visualForScene(scene).cue
}
