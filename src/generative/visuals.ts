import type { ProductProfile, SceneSpec } from '@contracts/generative'
import type { ProductVisualKey } from '@contracts/product-visuals'

interface VisualAsset {
  key: ProductVisualKey
  src: string | null
  alt: string | null
  cue: string | null
}

type IllustratedKey = Exclude<ProductVisualKey, 'neutral'>
type Illustration = readonly [file: string, alt: string, cue: string | null]
type IllustrationRule = readonly [key: IllustratedKey, pattern: RegExp, illustration?: Illustration]

const LIBRARY: Record<IllustratedKey, Illustration> = {
  membership: ['fire-membership-v2', '沙发前的电影会员观看场景', 'products/library-high-10'],
  coffee: ['fire-coffee', '咖啡机与现磨咖啡', 'products/library-micro-25'],
  course: ['matched/online-course', '电脑旁的课程笔记与学习材料', 'page'],
  quiz: ['fire-quiz', '线上问答与测评界面', 'products/library-micro-24'],
  cup: ['cup', '带盖保温杯', 'products/scene-cup'],
  coat: ['coat', '冬季外套', 'products/scene-coat'],
  storage: ['fire-storage-v2', '透明收纳盒', 'products/scene-storage'],
  concert: ['concert', '灯光下的现场音乐演出', 'products/scene-concert'],
  drink: ['matched/latte', '一杯现制咖啡饮品', 'pour'],
  meal: ['matched/two-person-dinner', '两人桌上的热菜与配餐', null],
  noodles: ['food-noodles', '一碗热汤面', 'products/food-04'],
  curry: ['food-curry', '一盘咖喱饭', 'products/food-09'],
  burger: ['food-burger', '芝士炸鸡汉堡', 'products/food-07'],
  barbecue: ['food-bbq', '炭火烧烤拼盘', 'products/food-28'],
  hotpot: ['food-hotpot', '汤锅与火锅涮菜', 'products/food-11'],
  projector: ['fire-coffee-v3', '家用投影仪与幕布', 'products/library-high-10'],
  'phone-stand': ['stand', '立在桌面支架上的手机', 'products/scene-stand'],
  desk: ['matched/desk-bundle', '桌垫、桌面小抽屉与理线用品', 'desk'],
  travel: ['matched/city-walk', '步行游览的城市街巷', 'travel'],
  'hot-spring': ['matched/snowy-hot-spring', '雪山旁升起热气的室外温泉', 'products/library-high-07'],
  portrait: ['matched/portrait-studio', '人像摄影棚与布光设备', 'products/library-high-06'],
  aroma: ['fire-quiz-v3', '香水瓶与香氛用品', 'products/library-micro-13'],
  spa: ['matched/spa', '护理室的躺床与毛巾', 'spa'],
  pottery: ['fire-course-v2', '陶艺轮上成形的陶泥', 'products/library-high-05'],
  'photography-course': ['fire-course-v3', '摄影工作坊的相机与照片', 'products/library-high-06'],
  handcraft: ['matched/leathercraft', '皮具手作工作台与工具', 'products/library-high-00'],
  'digital-guide': ['matched/digital-sketch-guide', '平板上的速写手册与练习', 'page'],
  theatre: ['matched/theatre-stage', '开演前的剧场舞台', null],
  camping: ['matched/picnic-mat', '户外草地上的野餐垫', 'wind'],
  bag: ['matched/crossbody-bag', '一只斜挎包', 'zip'],
  gardening: ['matched/gardening-kit', '窗台盆栽与香草种植材料', 'rustle'],
  celebration: ['matched/celebration', '纪念晚宴布置', null],
  cookware: ['matched/frying-pan', '厨房台面上的平底煎锅', null],
}

const NEUTRAL: VisualAsset = { key: 'neutral', src: null, alt: null, cue: null }

const BOTTLED_COFFEE = /冷萃咖啡[^，。；]{0,18}(?:瓶装|[一二两三四五六0-9]\s*瓶)|冷萃[·・][一二两双三四0-9]瓶装/
const BOTTLED_COFFEE_ART: Illustration = ['matched/bottled-cold-brew', '瓶装冷萃黑咖啡', 'ice']

// A match describes the item being sold. Prefer compound terms specific to an object or service.
const RULES: IllustrationRule[] = [
  ['photography-course', /(?:手机|智能手机)(?:摄影|街拍|夜拍|拍照)[^，。；]{0,6}(?:课|营|工作坊|教学)/, ['matched/smartphone-photography', '用手机练习拍摄的课程场景', 'snap']],
  ['photography-course', /(?:摄影|街拍|夜拍|拍照)(?:[^，。；]{0,6})(?:课|营|工作坊|教学)/],
  ['pottery', /陶艺|拉坯课/],
  ['handcraft', /串珠(?:手作|工作坊|手链)|手作串珠|珠饰手作/, ['matched/beadwork', '串珠手作的彩色珠子与工作台', 'rustle']],
  ['handcraft', /手作皮具|皮具手作|皮具制作|皮雕(?:课|体验)/],
  ['digital-guide', /早餐[^，。；]{0,8}(?:手册|指南|食谱|电子书)|(?:电子|图文)早餐食谱/, ['matched/digital-breakfast-guide', '平板上的早餐图文制作手册', 'page']],
  ['digital-guide', /(?:速写|素描)(?:[^，。；]{0,5})(?:手册|指南|电子书)|电子速写手册/],
  ['theatre', /戏剧|舞台剧|话剧|小剧场/],
  ['portrait', /写真|人像约拍|摄影棚拍|一(?:次|场)[^，。；]{0,6}棚拍/],
  ['course', /入门课|公开课|体验课|实操课|训练营|视频课|网课|线上课|课程|七日课/],
  ['quiz', /测评|人格测试|性格测试|心理测试|问答测验/],
  ['projector', /投影(?:仪|设备|机)|卧室迷你影院|便携投影/],
  ['desk', /焕新桌面|桌面(?:整理|理线)套装|桌搭组合/],
  ['storage', /桌面置物架|桌面收纳架|桌上置物架/, ['matched/desk-shelf', '桌面小型置物架', 'desk']],
  ['phone-stand', /手机支架|手机桌面支撑座/],
  ['coffee', /手冲壶|滴滤壶|滤杯(?:和|与|套装)|滤杯和分享壶|手冲(?:器具|套装)|居家咖啡角/, ['matched/hand-pour-brewer', '手冲滤杯、分享壶与冲煮器具', 'pour']],
  ['coffee', /胶囊咖啡机|意式咖啡机|家用咖啡机|咖啡机(?!配件|胶囊)/],
  ['cup', /保温(?:杯|壶)|马克杯|陶瓷杯|水杯|随行杯|奶泡早餐杯|暖杯|杯子|茶杯|酒杯/],
  ['drink', /乌龙冷泡|冷泡(?:乌龙|茶)|冰乌龙|乌龙茶饮/, ['matched/iced-oolong', '有冰块的冷泡乌龙茶', 'ice']],
  ['drink', /热可可|可可饮|热巧克力/, ['matched/cocoa', '带奶油雪顶的一杯热可可', 'steam']],
  ['drink', BOTTLED_COFFEE, BOTTLED_COFFEE_ART],
  ['drink', /黑咖啡|冷萃咖啡|美式(?:咖啡|一杯)|手冲(?:咖啡|晨光杯)|现磨手冲[^，。；]{0,5}一杯/, ['matched/black-coffee', '一杯现制黑咖啡', 'pour']],
  ['drink', /拿铁|燕麦澳白|卡布奇诺|奶咖/],
  ['drink', /芋泥奶茶/, ['food-taro', '一杯芋泥奶茶与搭配小食', 'products/food-29']],
  ['noodles', /汤面|拉面|拌面|面条|担担面|炸酱面|牛肉面|刀削面|乌冬面|阳春面|米线/],
  ['curry', /咖喱(?:饭|鸡|牛|猪|套餐)/],
  ['burger', /汉堡/],
  ['barbecue', /烧烤|烤串|羊肉串|炭烤拼盘/],
  ['cookware', /煎锅|平底锅/],
  ['hotpot', /火锅(?!底料|料包|锅具)|锅物|涮锅/],
  ['meal', /松露(?:菌菇)?饭/, ['upgrade', '一盒热饭套餐', 'products/food-02']],
  ['meal', /双人餐|私厨|热菜套餐|炖牛肉套餐|堂食套餐/],
  ['hot-spring', /温泉(?:假期|之旅|一日|度假|入场|泡汤|券)|雪山温泉|泡汤体验/],
  ['celebration', /人生纪念礼遇|纪念晚宴|纪念日晚宴|庆典礼遇/],
  ['travel', /海边(?:疗愈|民宿|度假)|海岛(?:庄园|轻旅|度假|假期)|海滨(?:酒店|周末)/, ['matched/island-resort', '海岛度假住宿与海湾', 'products/library-micro-19']],
  ['travel', /城市落日轻旅|领队步行游|城市步行|城市漫步|城市轻旅|Citywalk/i],
  ['travel', /环球(?:梦想)?旅程|多地行程规划/, ['matched/city-walk', '旅行途中游览的城市街景', 'travel']],
  ['concert', /现场(?:之夜|演出|演出票)|演唱会|音乐节|乐团专场|乐团单人|音乐会/],
  ['spa', /身心修复|伸展引导|冥想体验|静坐体验|瑜伽课程/, ['matched/wellness-stretching', '安静的伸展与放松空间', 'wind']],
  ['spa', /焕活护理|保湿护理|护理疗程|按摩套餐|SPA|水疗|美容护理/i],
  ['aroma', /香水|香氛|淡香精/],
  ['coat', /针织套装|针织开衫|针织衫|羊毛针织/, ['matched/knitwear', '针织开衫与针织服饰', 'cloth']],
  ['coat', /马甲|羽绒背心|无袖背心/, ['matched/sleeveless-vest', '一件无袖户外马甲', 'cloth']],
  ['coat', /机能风衣|可收纳风衣|轻便风衣|防风轻外套|便携防风衣|户外防风衣/, ['matched/windbreaker', '轻薄可收纳的防风外套', 'cloth']],
  ['coat', /外套|风衣|大衣|夹克|羽绒服/],
  ['storage', /收纳(?:盒|箱|柜|组合)|储物(?:盒|箱|柜)/],
  ['bag', /双肩包|双肩背包|徒步背包|通勤背包|旅行背包/, ['matched/backpack', '一只户外双肩背包', 'zip']],
  ['bag', /斜挎(?:包|小包)|单肩(?:包|小包)|小挎包/],
  ['gardening', /香草[^，。；]{0,8}(?:自种|种植|种子)|(?:自种|种植)[^，。；]{0,8}香草|窗台[^，。；]{0,8}香草|香草组盆/],
  ['camping', /野餐垫|露营地垫|野餐地垫/],
  ['membership', /(?:电影|视频|影视|追剧)(?:[^，。；]{0,7})(?:会员|月卡|年卡|通行证|订阅)|(?:会员|月卡|年卡)(?:[^，。；]{0,5})(?:电影|影视|追剧)/],
]

const SUBJECT_WITHOUT_IMAGE = /炒锅|炒菜锅|铁锅|锅铲|火锅底料|咖啡豆|咖啡粉|咖啡胶囊(?!机)|电脑支架|平板支架|手机壳|摄影器材|备用镜头|投影(?:仪|设备|机)[^，。；]{0,5}(?:收纳包|保护套|镜头|遥控器)|香氛蜡烛|露营帐篷|演出服/

// Old saves used these values for unrelated products. They require support from the item itself.
const LEGACY_KEYS: ReadonlySet<IllustratedKey> = new Set([
  'membership', 'coffee', 'course', 'quiz', 'cup', 'coat', 'storage', 'concert',
])

// These library entries depict a particular subtype. Generic labels such as “饮品” or “旅行”
// alone do not justify showing a latte, a city walk, or a studio shot.
const SPECIFIC_ONLY: ReadonlySet<IllustratedKey> = new Set([
  'drink', 'travel', 'camping', 'bag', 'handcraft', 'digital-guide', 'gardening', 'cookware', 'desk',
])

function asset(key: IllustratedKey, [file, alt, cue]: Illustration): VisualAsset {
  return { key, src: `/products/${file}.webp`, alt, cue }
}

function illustratedSubject(text: string): VisualAsset | null {
  for (const [key, pattern, illustration] of RULES) {
    if (pattern.test(text)) return asset(key, illustration ?? LIBRARY[key])
  }
  return null
}

function knownLibraryKey(value: unknown): value is IllustratedKey {
  return typeof value === 'string' && Object.hasOwn(LIBRARY, value)
}

export function visualForScene(scene: SceneSpec, profile: ProductProfile | null | undefined = scene.productProfile): VisualAsset {
  const title = scene.productName.split(/[，,；;（(]|加赠|附赠|赠送|买即送|下单送|(?<!配)送(?=随行杯|保温杯|投影仪)/, 1)[0].trim()
  const mainItem = profile?.included?.[0]?.trim() ?? ''
  const titleVisual = illustratedSubject(title)

  // Complete experiences and bundles can include one item that looks like a different standalone sale.
  if (titleVisual && ['course', 'photography-course', 'pottery', 'handcraft', 'desk', 'celebration'].includes(titleVisual.key)) {
    return titleVisual
  }
  if (SUBJECT_WITHOUT_IMAGE.test(title) || SUBJECT_WITHOUT_IMAGE.test(mainItem)) return NEUTRAL

  if (BOTTLED_COFFEE.test(mainItem)) return asset('drink', BOTTLED_COFFEE_ART)
  const itemVisual = illustratedSubject(mainItem)
  if (itemVisual && (!titleVisual || itemVisual.key !== titleVisual.key)) return itemVisual
  if (titleVisual) return titleVisual

  const key: unknown = scene.visualKey
  if (!knownLibraryKey(key) || LEGACY_KEYS.has(key) || SPECIFIC_ONLY.has(key)) return NEUTRAL
  return asset(key, LIBRARY[key])
}

export function cueForScene(scene: SceneSpec, profile?: ProductProfile | null): string | null {
  return visualForScene(scene, profile).cue
}
