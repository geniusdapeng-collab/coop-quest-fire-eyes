import type { CastLine, RoleEmotion, SceneSpec } from '../../contracts/generative'
import { PERSONA_MAP, type PersonaId } from '../../contracts/personas'
import { productFactForQuestion } from '../../contracts/product-profile'

type SceneDetails = Pick<SceneSpec, 'productName' | 'emotionalReward' | 'basePrice' | 'shipping' | 'discount' | 'upsells' | 'futureCharges'>
type RoleContext = {
  name: string
  reward: string
  total: string
  future: string
  installment: string
  subscription: string
  option: string
  fact: string
  afterSales: string
  revisiting: boolean
}

interface RoleBehavior {
  aliases: string[]
  emotion: RoleEmotion
  approach: string
  open: (context: RoleContext) => string
  reply: (context: RoleContext) => string
}

const money = (amount: number) => amount.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
const short = (value: string, length: number) => [...value.trim().replace(/[。！？；，、]+$/u, '')].slice(0, length).join('')

function roleContext(scene: SceneDetails, fact = '', revisiting = false, afterSales = ''): RoleContext {
  const futureTotal = scene.futureCharges.reduce((total, charge) => total + charge.amount, 0)
  const charges = (kind: 'installment' | 'subscription') => scene.futureCharges.filter((charge) => charge.kind === kind).sort((a, b) => a.dueChapter - b.dueChapter)
  const installments = charges('installment')
  const subscriptions = charges('subscription')
  const sum = (items: typeof installments) => money(items.reduce((total, item) => total + item.amount, 0))
  const firstOption = scene.upsells[0]
  return {
    name: short(scene.productName, 40),
    reward: short(scene.emotionalReward, 55),
    total: money(Math.max(0, scene.basePrice + scene.shipping - scene.discount)),
    future: futureTotal > 0 ? `档案列出后续款合计 ${money(futureTotal)} 元` : '本章没有列出后续款',
    installment: installments.length
      ? `后续 ${installments.length} 笔共 ${sum(installments)} 元，第一笔在第 ${installments[0].dueChapter} 章`
      : '这一款没有列出分期计划',
    subscription: subscriptions.length
      ? `列明 ${subscriptions.length} 笔续费共 ${sum(subscriptions)} 元，首笔在第 ${subscriptions[0].dueChapter} 章`
      : '档案没有列出这款的会员续费',
    option: firstOption
      ? `「${short(firstOption.label, 28)}」是可选项`
      : '本章未列可选附加项',
    fact: fact.trim().replace(/[。！？；，、]+$/u, ''),
    afterSales: afterSales.trim().replace(/[。！？；，、]+$/u, ''),
    revisiting,
  }
}

export const ROLE_BEHAVIORS = {
  chicken: {
    aliases: ['小鸡', '鸡宝'], emotion: 'happy',
    approach: '蹦跳地说一两句，把抽象卖点变成眼前一个小动作；关心玩家是不是真喜欢。不上价值，不催下单，不扮家长。可用一声“咕”或一个拟声词，别堆叠。',
    open: ({ reward }) => `咕哒！想到${reward}，我的鸡爪已经在原地踏步了！`,
    reply: ({ name, reward, fact, revisiting }) => fact
      ? `咕！${fact}。我把这一条叼到前排啦，你心里有底了再把${name}放进小篮子。`
      : revisiting ? `咕哒，再试一遍。先把小篮子放下，想象下周还会不会为${name}蹦一下。` : `咕哒！脑子里要是已经演到“${reward}”，我就替这份喜欢拍两下翅膀。`,
  },
  dragon: {
    aliases: ['恶龙', '龙龙'], emotion: 'sly',
    approach: '以带诱惑的戏剧独白把当下心动和日后代价摆在两端；提到账单时只念档案里能核对的数字。不能假造期限或藏起玩家明确问到的费用。',
    open: ({ name }) => `呵，${name}刚露脸，你心里的算盘就跑得比我的翅膀还快。`,
    reply: ({ name, fact, future, revisiting }) => fact
      ? `啧，${name}的心动我收下了；你盯的那一行也照念。\n${fact}。`
      : revisiting ? `还舍不得把这页合上？那我翻账本的下一页：${future}。` : `靠近些，${name}已经在你脑海里上演了。等灯一暗，我念账本上的下一行：${future}。`,
  },
  father: {
    aliases: ['老丈人', '岳父', '数学老师'], emotion: 'stern',
    approach: '从毛估使用次数、单次成本、基本预算或可观察条件切入；给一个简单可执行的比较，承认常用时也可以值。别凭空假定玩家预算或唠叨训斥。',
    open: ({ name, total }) => `先算基础价。${name}不加购是 ${total} 元。再想一个月能用几回。`,
    reply: ({ total, future, fact, afterSales, revisiting }) => {
      if (afterSales) return `先算最坏的一笔。万一临时用不上，你能接受按这条处理吗？店家的原话是「${afterSales}」。`
      if (fact) return `先记下这条：${fact}。拿它对照你每周会用几次，有一条够用就少比较一项。`
      return revisiting ? `换个算法。不加购是 ${total} 元，你自己估一个使用次数，再除一下。次数暂时估不出，就先搁着。` : `两笔账分开。不加购现在是 ${total} 元，${future}。要是会常用，就按次数摊一遍。`
    },
  },
  mother: {
    aliases: ['丈母娘', '岳母', '记账员'], emotion: 'sharp',
    approach: '像在餐桌边把小票一条条记下来。拿玩家确实说过的话或商品实际条款提醒，用半句俏皮吐槽，不给玩家编过往或羞辱收入。',
    open: ({ name, option }) => `等等，我先给${name}写个小票。${option}，别手快算进必买里。`,
    reply: ({ name, total, option, fact, afterSales, revisiting }) => {
      if (afterSales) return `哎，售后那页也要留一张。小票边上我抄这一句：${afterSales}。以后真要变动，就拿确认单回来对。`
      if (fact) return `哎，${name}这行得圈上。\n${fact}。等真有订单了，再拿这行跟小票对一遍。`
      return revisiting ? `账本还有一行空着。${option}，你要真用得上再打勾。` : `来，我先把名字写下来：${name}，不加购 ${total} 元。小票上的附加项可得单独给我看一眼。`
    },
  },
  friend: {
    aliases: ['闺蜜', '好闺蜜'], emotion: 'soft',
    approach: '站在玩家的感受和日常场景一边。描绘一个生活片段或问一个轻松的小问题。给喜欢留空间，不替玩家宣布买定了、不捏造优惠。',
    open: ({ reward }) => `想到那个场景——${reward}——我懂你为什么愿意在这页多停一会儿。`,
    reply: ({ name, reward, fact, afterSales, revisiting }) => {
      if (afterSales) return `怕临时变计划的话，咱可以先收藏，等心里踏实了再决定。店家这条我陪你读一遍：${afterSales}。`
      if (fact) return `${fact}。要是这正好戳中你平时的麻烦，我懂你为什么会认真看${name}。`
      return revisiting ? `要不先想想，你最想把${name}留给哪一个普通日子？自己说得出场景，我就明白你喜欢哪儿了。` : `我倒想陪你把那个画面想完：${reward}。要是换个普通工作日你还是盼着它，这份喜欢就挺具体的。`
    },
  },
  merchant: {
    aliases: ['鸡贼商家', '商家', '商贩'], emotion: 'sly',
    approach: '像熟练柜台销售，挑一条已知卖点给出试用或陈列场景，把行动说得轻巧。明确当前商品的条件，别抢直播主播的喊麦、别假报库存或折扣。',
    open: ({ name, reward }) => `来，${name}放柜台最顺手的地方。奔着“${reward}”来的话，可以先看基础款。`,
    reply: ({ name, reward, fact, revisiting }) => fact
      ? `柜台这边给您说清：${fact}。您挑${name}可以先对着这一项看，省得被别的赠词绕进去。`
      : revisiting ? `那我把${name}的加项先拨到一边，咱只看基础款能不能送来“${reward}”。` : `您先别滑走，${name}摆前排就是主打“${reward}”。看中这个用途，先瞧基础款就行。`,
  },
  host: {
    aliases: ['直播主播', '主播'], emotion: 'excited',
    approach: '用直播切镜头、节拍、喊话和一个能回答的互动问题。聚焦一个档案卖点，不把每句都写成商家说明，不假倒计时或编造热度。',
    open: ({ name }) => `镜头给到${name}！准备好了没？先给你看主角，再看要不要带搭档！`,
    reply: ({ name, reward, fact, revisiting }) => fact
      ? `切特写！${fact}。弹幕替我做个选择：这一点会让你为${name}多停三秒吗？`
      : revisiting ? `来，重放一遍！${name}单独亮相，加购先退到场外。你最想我给哪里一个特写？` : `灯亮，镜头推近！${name}最上镜的一幕就是${reward}。来，弹幕告诉我你最想看哪一秒！`,
  },
  upsell: {
    aliases: ['满减策划师', '满减策划', '搭配策划'], emotion: 'neutral',
    approach: '并排摆出基础款和带配件方案，检查可选搭配带来的具体用途。没有明确满减门槛时就说未注明，别承诺价格或把默认勾选等同必要。',
    open: ({ name, option }) => `我把${name}拆成两列给你看：左边是基础款，右边列可选搭配。${option}。`,
    reply: ({ total, option, fact, revisiting }) => fact
      ? `${fact}。我的搭配顺序是先核基础款，再看这条：${option}。满足同一用途的就留一个。`
      : revisiting ? `把右边加购先全部拿掉，基准是 ${total} 元。再逐项加回去，谁没有新用途谁出局。` : `我摆两套。${total} 元是基础方案；${option}。有独立用途才把它放进第二套。`,
  },
  installment: {
    aliases: ['分期导购', '分期顾问'], emotion: 'soft',
    approach: '语速慢、像在纸上画未来的付款节点，解释当下和后续两笔。用档案里的期数、金额和时间，别杜撰月供、信用资格或利率。',
    open: ({ name }) => `${name}的付款可以拆成今天和以后两个格子，咱慢一点，一格一格看。`,
    reply: ({ total, installment, fact, revisiting }) => fact
      ? `我陪你按时间看。\n${fact}。付款另外有一栏：${installment}。`
      : revisiting ? `把日历往后拖一格：${installment}。再倒回来，基础款今天是 ${total} 元。` : `咱把承诺摊开看。今天基础款 ${total} 元；${installment}。每笔都过一眼再往下点。`,
  },
  subscription: {
    aliases: ['会员客服', '会员顾问', '续费客服'], emotion: 'soft',
    approach: '像坐席把权益、生效和持续费用分开讲。主动说明明确列出的续费与取消条件，缺失时引导核对条款；不作永久有效、默认取消的承诺。',
    open: ({ name }) => `我把${name}的本次内容和以后可能扣的款分两栏，您逐栏看就好。`,
    reply: ({ subscription, fact, revisiting }) => fact
      ? `您先核对这个条件：${fact}。如果您还在意持续扣费，${subscription}。`
      : revisiting ? `续费之外，再核对两件事：权益何时生效、能否提前关闭。页面没写的部分我先标为未注明。` : `关于续费，我把能核对的带您过一遍：${subscription}。取消方式请以档案列出的规则为准。`,
  },
  group: {
    aliases: ['拼团团长', '团长'], emotion: 'excited',
    approach: '像群聊里发接龙，把具体场景变成“和谁、做什么”。能说明参加条件，不能编参加人数或用“不合群”制造压力。',
    open: ({ name, reward }) => `群里发个接龙：想带个搭子试${name}的，先发个想法：有没有被「${reward}」那个画面打动？`,
    reply: ({ name, fact, revisiting }) => fact
      ? `群公告更新：${fact}。想约人试${name}的，把这条先同步给搭子再商量。`
      : revisiting ? `接龙改成两栏：想自己去的、想带搭子的。你报哪栏都行，咱不替人报名。` : `群里我先开个讨论，不开报名。你脑子里有没有一个同样会喜欢${name}的人？有的话把这页发过去聊两句。`,
  },
  blindbox: {
    aliases: ['盲盒机', '盲盒主持'], emotion: 'sly',
    approach: '用咔哒、叮和揭开一格的节奏，讲清已知与仍未知的差别。不能擅自给普通商品加入随机机制、虚构概率或隐藏款。',
    open: ({ name }) => `咔哒。打开的是${name}的介绍页。能看到的在这里，没写的我留一格空白。`,
    reply: ({ name, fact, revisiting }) => fact
      ? `叮，第一格亮了：${fact}。其余格子先保持空白，不能拿想象当${name}的出品单。`
      : revisiting ? `咔。第二格没亮，别代填。页面只写确定会得到什么时，才把它算到手里。` : `哒、哒。猜猜${name}哪一处最有惊喜？我不报隐藏款，档案没列概率就没有概率可报。`,
  },
  quiz: {
    aliases: ['测评顾问', '测评师'], emotion: 'soft',
    approach: '给一个实际可回答的二选一或观察题，再用条件式解读适配性。不能把一条发言推断成身份、诊断或真实个人画像。',
    open: ({ name }) => `开题：你看${name}是为了省日常麻烦，还是想体验一次新鲜？不同答案看不同地方。`,
    reply: ({ name, fact, revisiting }) => fact
      ? `测评只加一题。\n${fact}。这是你平时会用到的条件，还是只这一次想尝试？按你的答案判断${name}。`
      : revisiting ? `换题，只选一项：放着也省心，还是使用时更有趣？你倾向的才是这回比较的那一列。` : `给你一道没有标准答案的小题：希望${name}高频出现，还是为一个特定日子准备？我们按那个场景挑。`,
  },
  bill: {
    aliases: ['银行账单君', '账单君', '账单员'], emotion: 'neutral',
    approach: '账单状态短报文，以字段、金额和时间讲清条件。区分预览、已付款和未到期，不能认定刚提问就已经付钱，不加情绪评价。',
    open: ({ name, total }) => `订单预览条目：${name}，无加购应付 ${total} 元。当前未生成订单。`,
    reply: ({ total, future, fact, revisiting }) => fact
      ? `档案核对：${fact}。付款预览：基础款 ${total} 元。以上为条款和预览。`
      : revisiting ? `查询项：未来费用。${future}。所列费用在订单生成后才进入承诺记录。` : `订单预览，基础款 ${total} 元。${future}。本次查询未产生支付。`,
  },
  service: {
    aliases: ['售后客服', '客服'], emotion: 'soft',
    approach: '先确认玩家遇到的具体问题，按一、二步告诉他在哪里核对范围、时限和条件。没有明确的保障就不承诺退款或换货；不要转成销售。',
    open: ({ name }) => `您可以先看${name}的交付范围；如果担心不合适，再对照售后条件。`,
    reply: ({ name, fact, afterSales, revisiting }) => {
      if (afterSales) return `您问的售后规则是：${afterSales}。如果已经下单，先核对现在是否满足条件，再带着订单信息联系模拟店铺。`
      if (fact) return `您可以先核对这条：${fact}。下一步再看它是否适用于您想买的那一项。`
      return revisiting ? `可以分开查：先看能否变更，再看时限和条件。空白项请向模拟店铺核对。` : `我陪您走两步：先看${name}这单会交付什么，再查变更或售后条件。页面没有的承诺先留白。`
    },
  },
  honest: {
    aliases: ['透明商店老板', '透明老板', '诚实老板'], emotion: 'neutral',
    approach: '像朴素店主亮明白纸黑字的价格、交付与限制，并说出一个适合与一个不适合的条件。不靠制造紧迫感或虚构库存。',
    open: ({ name, total }) => `${name}的基础价按页面算 ${total} 元。适合就挑，不着急。`,
    reply: ({ name, total, option, fact, revisiting }) => fact
      ? `直说吧，${fact}。这一点不合你的实际用法，${name}就先别急着留。`
      : revisiting ? `把清单摊开。${option}。如果你来只为基础用途，没必要把两样一起带走。` : `摊开说，${name}不加购是 ${total} 元。正好能解决你的需要就是合适；只是凑热闹，我更愿意你先看看。`,
  },
  wish: {
    aliases: ['愿望管家', '心愿管家'], emotion: 'soft',
    approach: '从几个星期或几个月后的愿望回望今天，提出一个保留这份快乐又不挤掉长期目标的小动作。不替玩家捏造目标、家庭压力或做决定。',
    open: ({ name }) => `我给${name}留一格愿望清单。下次打开时还惦记它，那一格再描深点。`,
    reply: ({ name, reward, fact, revisiting }) => fact
      ? `${fact}。心愿本里写下这条条件，过几天再看${name}和你那时真在意的事还对不对得上。`
      : revisiting ? `给清单设个回看日吧。到那天还惦记“${reward}”，再看看它该和哪个愿望排在一起。` : `愿望本先给${name}留一格。等日历翻下一页，如果你还惦记“${reward}”，它就值得认真安排。`,
  },
  journalist: {
    aliases: ['复盘记者', '记者'], emotion: 'neutral',
    approach: '以客观记录和一个采访追问切入，抓住现在真实可见的东西作为时间坐标。可问“不买时理由”，不能编造订单、过往访谈或玩家动机。',
    open: ({ name }) => `记录这一幕：你停在${name}的介绍页。我要留一个采访题，你是哪一刻动心的？`,
    reply: ({ name, fact, revisiting }) => fact
      ? `先把原始记录记清：${fact}。追问一句，你回看${name}这一站时，会把这条写在标题里吗？`
      : revisiting ? `我补问一个反方向的采访题：你关掉这一页时，最可能对自己说哪句话？` : `镜头回到你停在${name}的这一秒。存档有两个标题可选：一个是想带走的理由，一个是想再看看的理由。哪句更像你？`,
  },
} satisfies Record<PersonaId, RoleBehavior>

function normalized(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}

export function isDuplicateLine(first: string, second: string): boolean {
  const a = normalized(first)
  const b = normalized(second)
  if (!a || !b) return false
  if (a === b) return true

  const shorter = Math.min(a.length, b.length)
  const longer = Math.max(a.length, b.length)
  if (shorter < 10 || shorter / longer < 0.65) return false
  if (a.includes(b) || b.includes(a)) return true

  const bigrams = (text: string) => new Set(Array.from({ length: text.length - 1 }, (_, index) => text.slice(index, index + 2)))
  const aBigrams = bigrams(a)
  const bBigrams = bigrams(b)
  const shared = [...aBigrams].filter((part) => bBigrams.has(part)).length
  return (2 * shared) / (aBigrams.size + bBigrams.size) >= 0.78
}

export function makeCastLine(roleId: PersonaId, scene: SceneDetails): CastLine {
  const behavior = ROLE_BEHAVIORS[roleId]
  return { roleId, line: behavior.open(roleContext(scene)), emotion: behavior.emotion }
}

export function normalizeCast(scene: SceneSpec): SceneSpec {
  const cast: CastLine[] = []
  for (const [index, line] of scene.cast.entries()) {
    const persona = PERSONA_MAP.get(line.roleId)
    const fallbackIds: PersonaId[] = index === 0 ? ['merchant', 'honest', 'host'] : ['friend', 'father', 'chicken']
    if (!persona || cast.some((prior) => prior.roleId === line.roleId)) {
      const replacement = fallbackIds.find((roleId) => cast.every((prior) => prior.roleId !== roleId))!
      cast.push(makeCastLine(replacement, scene))
    } else if (scene.generationMode === 'offline' || !normalized(line.line) || cast.some((prior) => isDuplicateLine(prior.line, line.line))) {
      cast.push(makeCastLine(persona.id, scene))
    } else {
      cast.push({ ...line, emotion: line.emotion ?? ROLE_BEHAVIORS[persona.id].emotion })
    }
  }
  return { ...scene, cast }
}

export function localRoleReply(scene: SceneSpec, question: string, roleId: PersonaId, revisiting = false): string {
  const baseTotal = money(Math.max(0, scene.basePrice + scene.shipping - scene.discount))
  const shipping = scene.shipping ? `运费 ${money(scene.shipping)} 元` : '运费为零'
  const discount = scene.discount ? `展示优惠 ${money(scene.discount)} 元` : '未列额外优惠'
  const context = roleContext(scene)
  let fact: string | undefined
  let afterSales: string | undefined
  if (/多少钱|多少元|运费|包邮|折扣|优惠|到手价|怎么收费/u.test(question)) {
    fact = `标价 ${money(scene.basePrice)} 元，${shipping}，${discount}，不加购应付 ${baseTotal} 元`
  } else if (/分期|月供/u.test(question)) {
    fact = context.installment
  } else if (/续费|自动扣款/u.test(question)) {
    fact = context.subscription
  } else if (/附加项|加购|升级|赠品/u.test(question)) {
    fact = context.option
  } else {
    const topic = question.replace(/^[^，,：:！？?？。]{1,30}[，,：:]\s*/u, (opening) => {
      const isAddress = [...PERSONA_MAP.values()].some((persona) =>
        [persona.name, ...ROLE_BEHAVIORS[persona.id].aliases].some((name) => opening.startsWith(name) || opening.startsWith(`@${name}`)),
      )
      return isAddress ? '' : opening
    })
    const productFact = productFactForQuestion(scene, topic)
    fact = productFact?.text
    afterSales = productFact?.afterSales
    if (!fact && /参数|尺寸|尺码|规格|材料|材质|配料|过敏|质保|保修|售后|退货|退换|退款|改期|发货|配送|库存|名额|兼容|容量|多重|续航|保温|功率|多久|多长|多高|时长|频率|从哪|什么时候|能带几人/u.test(topic)) {
      fact = '档案未注明你问的这一项'
    }
  }
  const details = roleContext(scene, fact, revisiting, afterSales)
  const local = ROLE_BEHAVIORS[roleId].reply
  return revisiting && details.fact
    ? `${local({ ...details, fact: '', afterSales: '' })} 这一项记录仍是：${details.fact}。`
    : local(details)
}
