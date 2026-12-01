import type { FoodVariant } from './types'

export type LifeTheme = 'eat' | 'drink' | 'wear' | 'live' | 'move' | 'play' | 'learn' | 'beauty'
export type PriceTier = 'micro' | 'daily' | 'wish' | 'premium'

export interface LibraryItem extends FoodVariant {
  theme: LifeTheme
  priceTier: PriceTier
  price: number
  orderLabel: string
  orderAction: string
  successText: string
}

export const LIFE_THEMES: Record<LifeTheme, { label: string; tagline: string }> = {
  eat: { label: '吃', tagline: '先让胃快乐' },
  drink: { label: '喝', tagline: '把快乐倒满杯' },
  wear: { label: '穿', tagline: '把好心情穿上身' },
  live: { label: '住', tagline: '让日常松一点' },
  move: { label: '行', tagline: '把路走成风景' },
  play: { label: '玩', tagline: '把今天玩出花' },
  learn: { label: '学', tagline: '给好奇心加餐' },
  beauty: { label: '美', tagline: '把自己照顾明白' },
}

export const MICRO_SOUND_BY_NAME: Record<string, string> = {
  '深夜汤包四只': 'steam',
  '芝士年糕小份': 'simmer',
  '蜜汁鸡翅两只': 'grill',
  '葱油拌面加溏心蛋': 'stir',
  '热椰奶拿铁': 'pour',
  '桂花米酒小盏': 'ice',
  '姜汁热可乐': 'bubble',
  '生椰芒果冻': 'ice',
  '羊绒暖袜一双': 'cloth',
  '手绘帆布束口袋': 'zip',
  '自发热暖贴一包': 'snap',
  '彩色条纹围巾': 'rustle',
  '星空贴纸一页': 'home',
  '除味香氛小样': 'spa',
  '迷你绿植补水杯': 'pour',
  '旧物惊喜盲盒': 'box',
  '地铁一日漫游票': 'travel',
  '共享单车三日卡': 'wheels',
  '夜间雨伞租借': 'rain',
  '江边日落骑行卡': 'travel',
  '桌游局一小时': 'dice',
  '复古游戏币二十枚': 'coin',
  '街机拍照打印一张': 'camera',
  '口袋灯谜卡一包': 'dice',
  '小众漫画电子特刊': 'page',
  '二十分钟手冲体验': 'kettle',
  '城市角落盖章卡': 'stamp',
  '发膜一片': 'spa',
  '迷你按摩球': 'towel',
  '静音颈枕十五分钟': 'spa',
  '热红酒试饮杯': 'kettle',
  '热敷眼罩一枚': 'spa',
}

export const HIGH_SOUND_BY_NAME: Record<string, string> = {
  '手作皮具体验课': 'pen',
  '家用静音小风扇': 'whirr',
  '城市轻旅骑行次卡': 'wheels',
  '有机香氛沐浴套装': 'spa',
  '小众乐团 Live 票': 'applause',
  '双人陶艺体验课': 'chalk',
  '城市夜拍写真体验': 'camera',
  '近郊温泉一日券': 'spa',
  '轻奢羊毛大衣': 'cloth',
  '周末滑雪一日票': 'wind',
  '迷你家用投影仪': 'keyboard',
  '家庭私厨四人餐': 'home',
}

const RAW_MICRO_LIBRARY: LibraryItem[] = [
  { day: 0, key: 'upgrade', name: '深夜汤包四只', alt: '笼屉里热气腾腾的小汤包', scenario: '皮薄先咬个小口，热汤一下就把夜晚叫醒。', tags: ['先咬小口', '热汤把夜叫醒'], merchant: '巷口热气食堂', delivery: '下单后 8 分钟出餐', stock: '笼屉现蒸 6 笼', theme: 'eat', priceTier: 'micro', price: 20, orderLabel: '来一笼深夜汤包', orderAction: '马上吃到热汤包', successText: '你把深夜汤包，变成了天黑以后最懂事的一口热乎。' },
  { day: 0, key: 'hotpot', name: '芝士年糕小份', alt: '裹着芝士热酱的糯叽叽年糕', scenario: '年糕糯得能拉丝，忙完一口就松下来。', tags: ['糯得拉丝', '一口松下来'], merchant: '暖锅一人食', delivery: '下单后 10 分钟出餐', stock: '芝士现熔 8 份', theme: 'eat', priceTier: 'micro', price: 20, orderLabel: '来一份芝士年糕', orderAction: '马上糯叽叽一下', successText: '你把芝士年糕，变成了忙完以后不用硬撑的一口软乎。' },
  { day: 0, key: 'bbq', name: '蜜汁鸡翅两只', alt: '蜜汁发亮的烤鸡翅', scenario: '皮有点焦，肉还冒汁，今晚就值得加鸡腿。', tags: ['皮焦肉嫩', '今晚加鸡腿'], merchant: '炭火气羊排串', delivery: '下单后 12 分钟出餐', stock: '鸡翅现烤 9 对', theme: 'eat', priceTier: 'micro', price: 20, orderLabel: '来两只蜜汁鸡翅', orderAction: '今晚给自己加鸡腿', successText: '你把蜜汁鸡翅，变成了今晚不必解释的快乐加菜。' },
  { day: 0, key: 'noodles', name: '葱油拌面加溏心蛋', alt: '葱油拌面与流心溏心蛋', scenario: '葱香先扑过来，溏心蛋再把这一碗救回来。', tags: ['葱香先扑来', '溏心蛋救场'], merchant: '一碗热汤面馆', delivery: '下单后 7 分钟出餐', stock: '溏心蛋余 12 颗', theme: 'eat', priceTier: 'micro', price: 20, orderLabel: '来碗葱油拌面加蛋', orderAction: '马上吃到这口葱香', successText: '你把葱油拌面加溏心蛋，变成了再普通不过却很治愈的一餐。' },
  { day: 0, key: 'taro', name: '热椰奶拿铁', alt: '杯口带热气的椰奶拿铁', scenario: '椰香软一点，咖啡苦一点，今天刚刚好。', tags: ['椰香软一点', '今天刚刚好'], merchant: '芋泥厚乳茶', delivery: '下单后 6 分钟可取', stock: '现磨热饮 15 杯', theme: 'drink', priceTier: 'micro', price: 20, orderLabel: '来杯热椰奶拿铁', orderAction: '马上喝口热椰香', successText: '你把热椰奶拿铁，变成了手忙脚乱时刚刚好的缓冲。' },
  { day: 0, key: 'cup', name: '桂花米酒小盏', alt: '带桂花香气的小盏米酒', scenario: '桂花香先到，微醺慢一点，今晚不赶时间。', tags: ['桂花香先到', '今晚不赶时间'], merchant: '芋泥厚乳茶', delivery: '下单后 5 分钟可取', stock: '桂花酒酿余 6 盏', theme: 'drink', priceTier: 'micro', price: 20, orderLabel: '来一盏桂花米酒', orderAction: '慢慢喝完这一盏', successText: '你把桂花米酒，变成了不用赶时间的微醺小时光。' },
  { day: 0, key: 'cup', name: '姜汁热可乐', alt: '冒着姜香热气的可乐', scenario: '气泡还在跳，姜味暖上来，冷天也能开心冒泡。', tags: ['气泡在跳', '冷天也冒泡'], merchant: '芋泥厚乳茶', delivery: '下单后 5 分钟可取', stock: '热姜汁现煮 8 杯', theme: 'drink', priceTier: 'micro', price: 20, orderLabel: '来杯姜汁热可乐', orderAction: '马上暖到冒泡', successText: '你把姜汁热可乐，变成了冷天里又暖又跳的开心水。' },
  { day: 0, key: 'taro', name: '生椰芒果冻', alt: '冷藏后的生椰芒果冻', scenario: '芒果先甜一步，椰香轻轻跟上，下午也值得被哄一下。', tags: ['芒果先甜一步', '下午哄一下'], merchant: '芋泥厚乳茶', delivery: '冷藏即取 4 份', stock: '芒果冻余 7 盒', theme: 'drink', priceTier: 'micro', price: 20, orderLabel: '来一份生椰芒果冻', orderAction: '马上吃点甜的', successText: '你把生椰芒果冻，变成了下午三点的轻松小奖励。' },
  { day: 0, key: 'coat', name: '羊绒暖袜一双', alt: '柔软羊绒暖袜', scenario: '脚趾先暖起来，出门那点冷风也没那么难挨。', tags: ['脚趾先暖', '冷风好挨点'], merchant: '冬岛衣橱', delivery: '12 月 5 日送达', stock: '暖袜余 14 双', theme: 'wear', priceTier: 'micro', price: 20, orderLabel: '来双羊绒暖袜', orderAction: '先把脚暖起来', successText: '你把羊绒暖袜，变成了出门时不再怕冷的小底气。' },
  { day: 0, key: 'coat', name: '手绘帆布束口袋', alt: '带手绘图案的帆布束口袋', scenario: '杂物一下有了家，今天出门也轻一点。', tags: ['杂物有了家', '出门轻一点'], merchant: '冬岛衣橱', delivery: '12 月 6 日送达', stock: '手绘袋余 8 只', theme: 'wear', priceTier: 'micro', price: 20, orderLabel: '来个手绘束口袋', orderAction: '把轻松装进去', successText: '你把帆布束口袋，变成了出门时轻快一点的收纳搭子。' },
  { day: 0, key: 'coat', name: '自发热暖贴一包', alt: '冬季便携自发热暖贴', scenario: '暖宝宝先热起来，等车的风也不用硬扛。', tags: ['先热起来', '等车不硬扛'], merchant: '冬岛衣橱', delivery: '12 月 5 日送达', stock: '暖贴余 20 包', theme: 'wear', priceTier: 'micro', price: 20, orderLabel: '来包自发热暖贴', orderAction: '先给自己一点暖', successText: '你把发热暖贴，变成了冷风里不用硬扛的小温暖。' },
  { day: 0, key: 'coat', name: '彩色条纹围巾', alt: '彩色条纹柔软围巾', scenario: '给冬天添点颜色，镜子里的自己也亮一点。', tags: ['冬天添点色', '镜子亮一点'], merchant: '冬岛衣橱', delivery: '12 月 7 日送达', stock: '条纹围巾余 5 条', theme: 'wear', priceTier: 'micro', price: 20, orderLabel: '来条彩色围巾', orderAction: '给冬天添点颜色', successText: '你把彩色围巾，变成了冬天里一眼就能看见的好心情。' },
  { day: 0, key: 'storage', name: '星空贴纸一页', alt: '贴在床头的小小星空贴纸', scenario: '抬头就是小星空，睡前也有一点浪漫。', tags: ['抬头小星空', '睡前小浪漫'], merchant: '有序收纳研究所', delivery: '12 月 8 日送达', stock: '星空贴纸余 18 页', theme: 'live', priceTier: 'micro', price: 20, orderLabel: '来一页星空贴纸', orderAction: '把星空贴回家', successText: '你把星空贴纸，变成了睡前抬头就能看见的微小浪漫。' },
  { day: 0, key: 'cup', name: '除味香氛小样', alt: '清新房间除味香氛小样', scenario: '房间先清新起来，回家的空气也软一点。', tags: ['房间先清新', '回家空气软点'], merchant: '有序收纳研究所', delivery: '12 月 8 日送达', stock: '香氛小样余 13 瓶', theme: 'live', priceTier: 'micro', price: 20, orderLabel: '来瓶除味香氛', orderAction: '让房间好闻一点', successText: '你把除味香氛，变成了回家就能闻到的轻松空气。' },
  { day: 0, key: 'storage', name: '迷你绿植补水杯', alt: '给桌面迷你绿植补水的杯子', scenario: '给那盆小家伙喝口水，也给自己添点生机。', tags: ['给绿植喝水', '桌面添生机'], merchant: '有序收纳研究所', delivery: '12 月 9 日送达', stock: '补水杯余 11 只', theme: 'live', priceTier: 'micro', price: 20, orderLabel: '来个绿植补水杯', orderAction: '给生活浇点水', successText: '你把绿植补水杯，变成了桌面也会呼吸的一点生机。' },
  { day: 0, key: 'storage', name: '旧物惊喜盲盒', alt: '装着旧物惊喜的小盲盒', scenario: '不知道会翻到什么，旧物也能带来一点新鲜。', tags: ['旧物有惊喜', '今天有点新鲜'], merchant: '有序收纳研究所', delivery: '12 月 10 日送达', stock: '旧物盲盒余 6 只', theme: 'live', priceTier: 'micro', price: 20, orderLabel: '开个旧物盲盒', orderAction: '给今天来点惊喜', successText: '你把旧物盲盒，变成了平凡一天里突然冒头的小惊喜。' },
  { day: 0, key: 'cup', name: '地铁一日漫游票', alt: '城市地铁一日漫游票', scenario: '今天不设目的地，坐到哪里算哪里。', tags: ['不设目的地', '坐到哪算哪'], merchant: '现场星球票务', delivery: '出票后 10 分钟生效', stock: '电子票即时发', theme: 'move', priceTier: 'micro', price: 20, orderLabel: '来张一日漫游票', orderAction: '今天随便逛一逛', successText: '你把地铁漫游票，变成了不必赶目的地的小出走。' },
  { day: 0, key: 'cup', name: '共享单车三日卡', alt: '城市共享单车三日卡', scenario: '三天慢慢骑，风从身边过去也算休息。', tags: ['三天慢慢骑', '把风当休息'], merchant: '现场星球票务', delivery: '开卡后 5 分钟生效', stock: '骑行卡余 20 张', theme: 'move', priceTier: 'micro', price: 20, orderLabel: '来张单车三日卡', orderAction: '把风骑进生活', successText: '你把单车三日卡，变成了迎着风也不赶路的小自由。' },
  { day: 0, key: 'cup', name: '夜间雨伞租借', alt: '夜色里可租借的透明雨伞', scenario: '雨突然来也不怕，今天这把伞先借你撑。', tags: ['雨来也不怕', '有伞先撑着'], merchant: '现场星球票务', delivery: '附近网点立即可借', stock: '可借雨伞 12 把', theme: 'move', priceTier: 'micro', price: 20, orderLabel: '来把夜间雨伞', orderAction: '先借把伞挡雨', successText: '你把夜间雨伞，变成了雨里也不用狼狈的小体面。' },
  { day: 0, key: 'concert', name: '江边日落骑行卡', alt: '江边日落骑行路线卡', scenario: '把日落骑进今天，晚风顺便也收进兜里。', tags: ['把日落骑来', '晚风收进兜'], merchant: '现场星球票务', delivery: '路线卡即时发送', stock: '日落路线开放中', theme: 'move', priceTier: 'micro', price: 20, orderLabel: '来张日落骑行卡', orderAction: '去追一场日落', successText: '你把江边日落骑行卡，变成了今天只属于自己的晚风时刻。' },
  { day: 0, key: 'concert', name: '桌游局一小时', alt: '暖光桌游室里的一小时', scenario: '一小时不当大人，输一局也能笑出声。', tags: ['不当大人', '输了也能笑'], merchant: '现场星球票务', delivery: '预约后 30 分钟开局', stock: '桌游位余 4 桌', theme: 'play', priceTier: 'micro', price: 20, orderLabel: '来玩一小时桌游', orderAction: '开局开心一下', successText: '你把桌游一小时，变成了不当大人也能笑出来的快乐。' },
  { day: 0, key: 'concert', name: '复古游戏币二十枚', alt: '街机厅里的一小把复古游戏币', scenario: '投一枚就有期待，今天再来一局也不怕。', tags: ['投币有期待', '再来一局'], merchant: '现场星球票务', delivery: '到店即取游戏币', stock: '复古机台 6 台', theme: 'play', priceTier: 'micro', price: 20, orderLabel: '来把复古游戏币', orderAction: '再投一局快乐', successText: '你把复古游戏币，变成了下一局一定会更好的期待。' },
  { day: 0, key: 'concert', name: '街机拍照打印一张', alt: '复古街机风格即拍即打印照片', scenario: '咔嚓一下留住今天，纸质照片也会讲故事。', tags: ['咔嚓留今天', '照片会讲故事'], merchant: '现场星球票务', delivery: '现场 1 分钟打印', stock: '相纸余 32 张', theme: 'play', priceTier: 'micro', price: 20, orderLabel: '来张即拍照片', orderAction: '把今天打印出来', successText: '你把即拍照片，变成了能握在手里的小小今天。' },
  { day: 0, key: 'concert', name: '口袋灯谜卡一包', alt: '能和朋友互猜的口袋灯谜卡', scenario: '随手翻一张就开猜，谁输谁请笑一次。', tags: ['随手翻一张', '输的人请笑'], merchant: '现场星球票务', delivery: '即买即玩 3 包', stock: '灯谜卡余 16 包', theme: 'play', priceTier: 'micro', price: 20, orderLabel: '来包口袋灯谜', orderAction: '开一局小灯谜', successText: '你把口袋灯谜卡，变成了随时能开场的小小聚会。' },
  { day: 0, key: 'concert', name: '小众漫画电子特刊', alt: '平板里的小众漫画特刊', scenario: '翻一页就停一下，今天的好奇心先别睡。', tags: ['翻页停一下', '好奇心别睡'], merchant: '现场星球票务', delivery: '电子版即时开通', stock: '特刊在线可读', theme: 'learn', priceTier: 'micro', price: 20, orderLabel: '来本小众漫画特刊', orderAction: '给好奇心翻一页', successText: '你把小众漫画特刊，变成了今天继续好奇下去的小小入口。' },
  { day: 0, key: 'stand', name: '二十分钟手冲体验', alt: '二十分钟手冲咖啡体验', scenario: '水温慢慢来，今天的节奏也慢一点。', tags: ['水温慢慢来', '节奏慢一点'], merchant: '稳稳数码生活馆', delivery: '预约后当天可体验', stock: '体验位余 6 席', theme: 'learn', priceTier: 'micro', price: 20, orderLabel: '来次手冲体验', orderAction: '给自己慢 20 分钟', successText: '你把二十分钟手冲体验，变成了可以慢下来照顾自己的小练习。' },
  { day: 0, key: 'stand', name: '城市角落盖章卡', alt: '城市小店探索盖章卡', scenario: '走到哪盖到哪，今天这座城也有点好玩。', tags: ['走到哪盖到哪', '城市也好玩'], merchant: '现场星球票务', delivery: '电子卡即时领取', stock: '盖章路线 3 条', theme: 'learn', priceTier: 'micro', price: 20, orderLabel: '来张角落盖章卡', orderAction: '去盖一个今天', successText: '你把城市盖章卡，变成了逛街也能收集快乐的小任务。' },
  { day: 0, key: 'stand', name: '发膜一片', alt: '旅行装滋润发膜', scenario: '头发先喝饱水，忙完也该宠自己一下。', tags: ['头发喝饱水', '忙完宠一下'], merchant: '暖行器物社', delivery: '12 月 6 日送达', stock: '发膜余 22 片', theme: 'beauty', priceTier: 'micro', price: 20, orderLabel: '来片滋润发膜', orderAction: '先宠自己一下', successText: '你把滋润发膜，变成了忙完以后照顾自己的小仪式。' },
  { day: 0, key: 'stand', name: '迷你按摩球', alt: '掌心大小的放松按摩球', scenario: '掌心滚一滚，肩膀也跟着松一点。', tags: ['掌心滚一滚', '肩膀松一点'], merchant: '暖行器物社', delivery: '12 月 7 日送达', stock: '按摩球余 17 只', theme: 'beauty', priceTier: 'micro', price: 20, orderLabel: '来个迷你按摩球', orderAction: '把紧绷揉松点', successText: '你把迷你按摩球，变成了工作间隙随手可得的小放松。' },
  { day: 0, key: 'cup', name: '静音颈枕十五分钟', alt: '安静休息角的静音颈枕体验', scenario: '给自己一刻不说话，脖子也终于能歇会儿。', tags: ['一刻不说话', '脖子歇会儿'], merchant: '暖行器物社', delivery: '休息角即到即用', stock: '静音位余 5 席', theme: 'beauty', priceTier: 'micro', price: 20, orderLabel: '来次静音颈枕体验', orderAction: '让自己静一刻', successText: '你把静音颈枕十五分钟，变成了不用讲话也能回血的小空白。' },
  { day: 0, key: 'storage', name: '热红酒试饮杯', alt: '带果香热气的一小杯热红酒', scenario: '果香先热起来，今晚小口喝也很快乐。', tags: ['果香先热起来', '小口也快乐'], merchant: '芋泥厚乳茶', delivery: '到店即取试饮杯', stock: '今日试饮 12 杯', theme: 'beauty', priceTier: 'micro', price: 20, orderLabel: '来杯热红酒试饮', orderAction: '给今晚添点香', successText: '你把热红酒试饮杯，变成了今晚只属于自己的小小庆典。' },
  { day: 0, key: 'cup', name: '热敷眼罩一枚', alt: '柔软遮光的热敷眼罩', scenario: '眼睛先暗下来，世界暂时不用回答。', tags: ['眼睛先暗下来', '世界先等等'], merchant: '暖行器物社', delivery: '12 月 6 日送达', stock: '热敷眼罩余 19 枚', theme: 'beauty', priceTier: 'micro', price: 20, orderLabel: '来枚热敷眼罩', orderAction: '让眼睛歇一下', successText: '你把热敷眼罩，变成了忙完以后终于能闭眼休息的小片刻。' },
]

const PRAISE_OPENERS = [
  '太会选了！',
  '这一单选得漂亮！',
  '快乐直接拉满！',
  '眼光绝了！',
  '这钱花得太有灵气了！',
  '会生活，更会宠自己！',
  '干得漂亮！',
  '今天最懂你的就是你自己！',
]

const PRAISE_CLOSERS = [
  '这一手，必须狠狠夸。',
  '会选到这种程度，真该给你鼓掌。',
  '你把日子过明白了，也把快乐拿捏了。',
  '这波操作，漂亮得很有水平。',
  '这才叫把钱花成了喜欢。',
  '你值得，这份快乐也值得。',
  '会奖励自己的人，真的会发光。',
  '这眼光，快乐都得给你让路。',
]

function praise(text: string, index: number): string {
  return `${PRAISE_OPENERS[index % PRAISE_OPENERS.length]}${text}${PRAISE_CLOSERS[(index * 3 + 1) % PRAISE_CLOSERS.length]}`
}

export const MICRO_LIBRARY = RAW_MICRO_LIBRARY.map((item, index) => ({
  ...item,
  successText: praise(item.successText, index),
  sound: `products/library-micro-${String(index).padStart(2, '0')}`,
  voiceKey: `product-micro-${String(index).padStart(2, '0')}`,
  battleKey: `tier-${item.priceTier}`,
}))

const RAW_HIGH_TIER_LIBRARY: LibraryItem[] = [
  { day: 0, key: 'stand', name: '手作皮具体验课', alt: '暖光手作桌上的皮具材料', scenario: '两针一线慢慢缝，手里的时间也沉下来。', tags: ['两针一线', '手时间沉下来'], merchant: '稳稳数码生活馆', delivery: '预约后 7 天内可约', stock: '体验席余 5 位', theme: 'learn', priceTier: 'daily', price: 140, originalPrice: 180, promotion: '体验课立减 40 元', orderLabel: '来场皮具体验课', orderAction: '下单去缝点喜欢', successText: '你把皮具体验课，变成了双手也能记住的专注时光。' },
  { day: 0, key: 'stand', name: '家用静音小风扇', alt: '桌面静音循环小风扇', scenario: '风轻一点，桌面舒服一点，夏天工作也没那么闷。', tags: ['风轻一点', '桌面舒服点'], merchant: '稳稳数码生活馆', delivery: '12 月 8 日送达', stock: '现货 23 台', theme: 'live', priceTier: 'daily', price: 140, originalPrice: 179, promotion: '桌面焕新立减 39 元', orderLabel: '来台静音小风扇', orderAction: '下单让桌面舒服点', successText: '你把静音小风扇，变成了工作时不被打扰的小清风。' },
  { day: 0, key: 'cup', name: '城市轻旅骑行次卡', alt: '城市河边轻快骑行装备', scenario: '两小时不赶景点，随便骑也很好。', tags: ['不赶景点', '随便骑也好'], merchant: '现场星球票务', delivery: '开卡后 15 分钟生效', stock: '骑行次卡余 16 张', theme: 'move', priceTier: 'daily', price: 140, originalPrice: 180, promotion: '轻旅立减 40 元', orderLabel: '来张轻旅骑行卡', orderAction: '下单去骑两小时', successText: '你把轻旅骑行卡，变成了不赶行程也很舒服的两小时。' },
  { day: 0, key: 'cup', name: '有机香氛沐浴套装', alt: '有机香氛沐浴小样套装', scenario: '洗个热水澡，今天那些紧绷先冲掉一半。', tags: ['热水澡一泡', '紧绷冲一半'], merchant: '暖行器物社', delivery: '12 月 9 日送达', stock: '沐浴套装余 12 盒', theme: 'beauty', priceTier: 'daily', price: 140, originalPrice: 188, promotion: '冬日护理立减 48 元', orderLabel: '来套香氛沐浴装', orderAction: '下单洗个放松澡', successText: '你把香氛沐浴套装，变成了回家后先放松一半的洗澡时间。' },
  { day: 0, key: 'concert', name: '小众乐团 Live 票', alt: '小剧场里温暖的乐团现场', scenario: '小剧场也能大声唱，这一晚不只是路过。', tags: ['小剧场大声唱', '今晚不路过'], merchant: '现场星球票务', delivery: '演出前 2 小时出票', stock: '本场余票 21 张', theme: 'play', priceTier: 'wish', price: 480, originalPrice: 580, promotion: '好友同行减 100 元', orderLabel: '来张乐团 Live 票', orderAction: '下单去现场唱一晚', successText: '你把小众乐团 Live 票，变成了和朋友一起大声唱的那一晚。' },
  { day: 0, key: 'concert', name: '双人陶艺体验课', alt: '陶轮前一起捏泥巴的双手', scenario: '捏歪了也没关系，一起做出来的才有纪念。', tags: ['捏歪没关系', '一起做纪念'], merchant: '现场星球票务', delivery: '预约后 14 天内可约', stock: '双人席余 3 组', theme: 'play', priceTier: 'wish', price: 480, originalPrice: 560, promotion: '双人同行减 80 元', orderLabel: '来场双人陶艺课', orderAction: '下单去捏个纪念', successText: '你把双人陶艺课，变成了两个人一起捏出来的小纪念。' },
  { day: 0, key: 'concert', name: '城市夜拍写真体验', alt: '夜色城市里的小型摄影棚与灯光', scenario: '灯光亮起来，今晚的你值得一张好看照片。', tags: ['灯光亮起来', '今晚值得好看'], merchant: '现场星球票务', delivery: '拍摄后 48 小时出片', stock: '夜拍档余 4 组', theme: 'beauty', priceTier: 'wish', price: 480, originalPrice: 620, promotion: '夜拍体验立减 140 元', orderLabel: '来组夜拍写真', orderAction: '下单拍张好看的', successText: '你把城市夜拍体验，变成了今晚也能留下好看模样的闪光。' },
  { day: 0, key: 'cup', name: '近郊温泉一日券', alt: '近郊热气袅袅的温泉池', scenario: '一天先别努力了，泡进热气里再说。', tags: ['先别努力了', '泡进热气里'], merchant: '现场星球票务', delivery: '电子券当日可预约', stock: '温泉名额余 8 位', theme: 'beauty', priceTier: 'wish', price: 480, originalPrice: 580, promotion: '冬日泡汤立减 100 元', orderLabel: '来张近郊温泉券', orderAction: '下单去泡个暖和', successText: '你把近郊温泉一日券，变成了不用努力也能被治愈的一天。' },
  { day: 0, key: 'coat', name: '轻奢羊毛大衣', alt: '精品店暖光中的轻奢羊毛大衣', scenario: '好剪裁穿久一点，今年冬天也体面一点。', tags: ['好剪裁耐穿', '冬天体面点'], merchant: '冬岛衣橱', delivery: '12 月 23 日送达', stock: '当前尺码余 7 件', theme: 'wear', priceTier: 'premium', price: 900, originalPrice: 1299, promotion: '冬季心动款立减 399 元', orderLabel: '来件轻奢羊毛大衣', orderAction: '下单穿上这份体面', successText: '你把羊毛大衣，变成了冷风里也能体面前进的期待。' },
  { day: 0, key: 'coat', name: '周末滑雪一日票', alt: '雪场里飞驰而下的滑雪者', scenario: '周末先去摔一跤，冷风也能把烦恼吹散。', tags: ['周末摔一跤', '冷风吹散烦恼'], merchant: '现场星球票务', delivery: '出票后 24 小时生效', stock: '周末雪票余 9 张', theme: 'play', priceTier: 'premium', price: 900, originalPrice: 1180, promotion: '周末雪票立减 280 元', orderLabel: '来张周末滑雪票', orderAction: '下单去雪里疯一天', successText: '你把周末滑雪一日票，变成了冷风里也能大笑出来的释放。' },
  { day: 0, key: 'stand', name: '迷你家用投影仪', alt: '卧室里的小小家用投影仪', scenario: '把一面墙变成电影院，今晚在家也有大场面。', tags: ['墙面变影院', '在家大场面'], merchant: '稳稳数码生活馆', delivery: '12 月 22 日送达', stock: '迷你投影余 6 台', theme: 'live', priceTier: 'premium', price: 900, originalPrice: 1199, promotion: '居家影院立减 299 元', orderLabel: '来台迷你投影仪', orderAction: '下单把影院搬回家', successText: '你把迷你投影仪，变成了在家也能开一场大电影的小宇宙。' },
  { day: 0, key: 'hotpot', name: '家庭私厨四人餐', alt: '围桌而坐的丰盛家庭私厨四人餐', scenario: '四个人好好吃顿饭，家的味道也该排上日程。', tags: ['四人好好吃饭', '家味排上日程'], merchant: '暖锅一人食', delivery: '私厨预约后 48 小时确认', stock: '本周私厨余 2 场', theme: 'eat', priceTier: 'premium', price: 900, originalPrice: 1280, promotion: '家庭私厨立减 380 元', orderLabel: '来场家庭私厨餐', orderAction: '下单把家人聚齐', successText: '你把家庭私厨四人餐，变成了全家人终于能坐下来的团圆饭。' },
]

export const HIGH_TIER_LIBRARY = RAW_HIGH_TIER_LIBRARY.map((item, index) => ({
  ...item,
  successText: praise(item.successText, index + 3),
  sound: `products/library-high-${String(index).padStart(2, '0')}`,
  voiceKey: `product-high-${String(index).padStart(2, '0')}`,
  battleKey: `tier-${item.priceTier}`,
}))

export const THEME_CUES: Record<LifeTheme, string> = {
  eat: 'sizzle',
  drink: 'pour',
  wear: 'cloth',
  live: 'home',
  move: 'travel',
  play: 'play',
  learn: 'page',
  beauty: 'spa',
}

export function getLibraryItemSound(item: LibraryItem): string {
  return item.sound ?? THEME_CUES[item.theme]
}

export function mulberry32(seed: number): () => number {
  return () => {
    let t = seed += 0x6D2B79F5
    t = Math.imul(t ^ t >>> 15, t | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

export interface BudgetProfile {
  tiers: PriceTier[]
  maxTicket: number
  label: string
}

export function getBudgetProfile(income: number): BudgetProfile {
  if (income < 3000) return { tiers: ['micro'], maxTicket: 30, label: '微心动优先' }
  if (income < 6000) return { tiers: ['micro', 'daily'], maxTicket: 240, label: '微心动＋日常好物' }
  if (income < 9000) return { tiers: ['micro', 'daily', 'wish'], maxTicket: 700, label: '日常＋心愿好物' }
  return { tiers: ['micro', 'daily', 'wish', 'premium'], maxTicket: 1200, label: '心愿＋高客单惊喜' }
}

export function getMicroBatch(seed: number): LibraryItem[] {
  const random = mulberry32(seed * 9973 + 17)
  const pool = MICRO_LIBRARY.slice()
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1))
    const current = pool[index]
    pool[index] = pool[swap]
    pool[swap] = current
  }
  const days = [2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 25, 28, 29, 30, 31]
  return pool.slice(0, days.length).map((item, index) => ({ ...item, day: days[index] }))
}

export function getHighTierVariant(seed: number, tier: Exclude<PriceTier, 'micro'>): LibraryItem {
  const pool = HIGH_TIER_LIBRARY.filter((item) => item.priceTier === tier)
  return pool[seed % pool.length]
}
