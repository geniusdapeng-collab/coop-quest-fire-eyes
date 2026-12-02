import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PERSONAS, type PersonaId } from '../../contracts/personas'
import { AiUnavailable } from '../ai/ai-client'
import { makeOfflineScene } from './offline'
import { generateNextScenes, generateRoleReplies, selectRoleSpeakers } from './director'
import { isDuplicateLine, localRoleReply, normalizeCast, ROLE_BEHAVIORS } from './role-lines'

const { askModel, askSceneModel } = vi.hoisted(() => ({ askModel: vi.fn(), askSceneModel: vi.fn() }))
vi.mock('ai', async (importOriginal) => ({
  ...await importOriginal<typeof import('ai')>(),
  generateText: askModel,
  generateObject: askSceneModel,
}))
vi.mock('../ai/provider', () => ({
  customModelId: () => 'role-test',
  kimiGw: () => 'unconnected-role-test-model',
}))
vi.mock('../lib/logger', () => ({ log: { warn: vi.fn() } }))

beforeEach(() => {
  askModel.mockReset()
  askSceneModel.mockReset()
})

function scene() {
  return {
    ...makeOfflineScene('role-selection', 2),
    cast: [
      { roleId: 'merchant', line: '卖点', emotion: 'excited' as const },
      { roleId: 'friend', line: '支持', emotion: 'soft' as const },
    ],
  }
}

describe('多角色对话分工', () => {
  it('商品细节由场景主角回答，闺蜜补充感受', () => {
    expect(selectRoleSpeakers(scene(), '这件风衣版型怎么样？')).toEqual(['merchant', 'friend'])
  })

  it('价格问题引入老丈人的不同立场', () => {
    expect(selectRoleSpeakers(scene(), '这个价格真的值吗？')).toEqual(['merchant', 'father'])
  })

  it('点名角色优先回答，另一位角色补充', () => {
    expect(selectRoleSpeakers(scene(), '老丈人，你觉得它最打动人的地方是什么？')).toEqual(['father', 'friend'])
    expect(selectRoleSpeakers(scene(), '闺蜜，你觉得适合我吗？')).toEqual(['friend', 'father'])
  })

  it('任何场景都返回两位不同角色', () => {
    const current = { ...scene(), cast: [{ roleId: 'friend', line: '支持', emotion: 'soft' as const }] }
    const speakers = selectRoleSpeakers(current, '说说你的看法')
    expect(speakers).toHaveLength(2)
    expect(new Set(speakers).size).toBe(2)
  })
})

describe('18 位角色的实际分工', () => {
  it.each(PERSONAS.map((persona) => [persona.name, persona.id] as const))('点名 %s 时，由对应角色先答', (name, id) => {
    const [first, second] = selectRoleSpeakers(scene(), `${name}，你怎么看这件？`)
    expect(first).toBe(id)
    expect(first).not.toBe(second)
  })

  it('按称呼出现顺序安排两位角色，并在没有点满两位时处理专项问题', () => {
    expect(selectRoleSpeakers(scene(), '账单君和消费恶龙，请各说一条。')).toEqual(['bill', 'dragon'])
    expect(selectRoleSpeakers(scene(), '客服和老丈人，如果不合身怎么办？')).toEqual(['service', 'father'])
    expect(selectRoleSpeakers(scene(), '会员客服和老丈人，续费规则是什么？')).toEqual(['subscription', 'father'])
    expect(selectRoleSpeakers(scene(), '如果不合身，售后怎么规定？')).toEqual(['merchant', 'service'])
    const live = { ...scene(), cast: [{ roleId: 'host', line: '镜头' }, { roleId: 'friend', line: '支持' }] }
    expect(selectRoleSpeakers(live, '这件商品的商家叫什么？')).toEqual(['host', 'friend'])
    expect(selectRoleSpeakers(live, '商家，你先讲一下。')).toEqual(['merchant', 'service'])
    expect(selectRoleSpeakers(scene(), '分期后续月供怎么算？')).toEqual(['merchant', 'installment'])
    expect(selectRoleSpeakers(scene(), '万一要改期，去哪里问？')).toEqual(['merchant', 'service'])
    expect(selectRoleSpeakers(scene(), '买了要自动续费吗？')).toEqual(['merchant', 'subscription'])
    expect(selectRoleSpeakers(scene(), '有必要选附加项吗？')).toEqual(['merchant', 'upsell'])
  })

  it('连续生成 144 个本地场景，18 位角色自然出现且同场台词无重复', () => {
    const appeared = new Set<string>()
    for (const seed of ['role-selection', 'alpha', 'beta', 'spring', 'summer', 'autumn']) {
      for (let chapter = 1; chapter <= 24; chapter += 1) {
        const { cast: [first, second] } = makeOfflineScene(seed, chapter)
        expect(first.roleId).not.toBe(second.roleId)
        expect(isDuplicateLine(first.line, second.line)).toBe(false)
        appeared.add(first.roleId).add(second.roleId)
      }
    }
    expect(appeared).toEqual(new Set(PERSONAS.map((persona) => persona.id)))
  })

  it('相同开放式问题让各角色执行不同的口头动作并采用不同的措辞', () => {
    const expected = {
      chicken: '翅膀', dragon: '账本', father: '按次数摊', mother: '小票', friend: '普通工作日',
      merchant: '基础款', host: '弹幕', upsell: '摆两套', installment: '摊开看', subscription: '续费',
      group: '报名', blindbox: '隐藏款', quiz: '标准答案', bill: '订单预览', service: '走两步',
      honest: '摊开说', wish: '愿望本', journalist: '存档',
    } satisfies Record<PersonaId, string>
    const output = PERSONAS.map((persona) => {
      const text = localRoleReply(scene(), '你怎么看这件？', persona.id)
      expect(text).toContain(expected[persona.id])
      expect(ROLE_BEHAVIORS[persona.id].approach).toBeTruthy()
      return text
    })
    for (const [index, first] of output.entries()) {
      for (const second of output.slice(index + 1)) expect(isDuplicateLine(first, second)).toBe(false)
    }
  })

  it('未知角色和重复角色获替代，出现相近台词时保留合法角色并改用其本地台词', () => {
    const current = { ...scene(), generationMode: 'ai' as const }
    const repeated = '这个档案里已经写明了全部规则，你可以按需要决定。'
    const cast = normalizeCast({ ...current, cast: [
      { roleId: 'made-up', line: '不能塞进商家嘴里的台词' },
      { roleId: 'merchant', line: '这句不能冒名成闺蜜' },
    ] }).cast
    expect(cast.map((line) => line.roleId)).toEqual(['merchant', 'friend'])
    expect(cast.every((line) => !line.line.includes('不能'))).toBe(true)

    const rewritten = normalizeCast({ ...current, cast: [
      { roleId: 'merchant', line: repeated },
      { roleId: 'host', line: repeated + '！' },
    ] }).cast
    expect(rewritten.map((line) => line.roleId)).toEqual(['merchant', 'host'])
    expect(rewritten[0].line).toBe(repeated)
    expect(rewritten[1].line).toContain('镜头')
  })
})

const first = '柜台给您报清楚，基础款按展示价结算，再看右侧哪些附加项对得上用途。'
const second = '先算会用几次。如果这件一年只能派上一次用场，我会把钱先留在口袋里。'

function modelReply(first: string, second?: string) {
  askModel.mockResolvedValue({ text: JSON.stringify({ first, second }) })
}

describe('模型输出与本地角色接话', () => {
  const checkoutScene = {
    ...scene(), basePrice: 26, shipping: 0, discount: 3,
    upsells: [{ id: 'oat', label: '换燕麦奶', price: 5, selectedByDefault: true }],
    futureCharges: [{ id: 'later', label: '续费', kind: 'subscription' as const, dueChapter: 3, amount: 10 }],
  }
  const amountQuestion = '丈母娘和账单君，不选附加项现在要付多少钱，以后续费怎么算？'

  it.each(['不加购应付 26 元', '不加购应付二十六块', '现在要付二十六', '这件包邮，都是免费的'])('金额问题由订单引擎报价，拦住角色的 %s', async (wrong) => {
    modelReply(`我先把小票摊桌上：${wrong}，你可以先查条款再决定。`, '账单君提醒你看清下方试算，把本次付款与以后承诺分开核对。')
    const result = await generateRoleReplies(checkoutScene, amountQuestion)
    expect(result.checkoutQuote).toContain('不加购应付 23 元，按提问时勾选的加购，应付 28 元')
    expect(result.checkoutQuote).toContain('续费 1 笔，共 10 元')
    expect(result.replies[0].notice).toContain('订单引擎')
    expect(result.replies[0].text).not.toContain(wrong)
    expect(result.replies[1].notice).toBeUndefined()
    const request = askModel.mock.calls[0][0]
    const sent = JSON.parse(request.prompt)
    expect(request.system).toContain('订单卡已列出试算和后续费用')
    expect(sent.currentProduct).not.toHaveProperty('basePayable')
    expect(sent.currentProduct).not.toHaveProperty('hasSelectedUpsells')
  })

  it('账单角色不读出数据字段', async () => {
    modelReply('先把当前选中的搭配拆开看，别让购物车悄悄替你做主。', '本轮 hasSelectedUpsells 为 false，订单预览条件已生成。')
    const result = await generateRoleReplies(checkoutScene, amountQuestion, [], false, [])
    expect(result.replies[0].notice).toBeUndefined()
    expect(result.replies[1].notice).toBeDefined()
    expect(result.replies[1].text).not.toContain('hasSelectedUpsells')
  })

  it('空的加购选择不会自动套回默认项，商品规格仍允许 AI 引用数字', async () => {
    const quote = await generateRoleReplies(checkoutScene, amountQuestion, [], true, [])
    expect(quote.checkoutQuote).toContain('不加购应付 23 元，提问时未勾选加购')
    expect(quote.checkoutQuote).not.toContain('28 元')
    modelReply('这一款的容量是 360 毫升，你可以拿手边常用的杯子比一比。', second)
    const detail = await generateRoleReplies(checkoutScene, '老丈人，这个杯子有多少毫升？')
    expect(detail.checkoutQuote).toBeUndefined()
    expect(detail.replies[0].notice).toBeUndefined()
    expect(detail.replies[0].text).toContain('360 毫升')
  })

  it('一次调用同时写两位角色，角色身份由服务端固定，档案中的模拟评价不作为事实输入', async () => {
    modelReply(first, second)
    const current = scene()
    const result = await generateRoleReplies(current, '价格值吗？')
    expect(result.replies).toEqual([
      { roleId: 'merchant', text: first, emotion: 'sly' },
      { roleId: 'father', text: second, emotion: 'stern' },
    ])
    expect(askModel).toHaveBeenCalledTimes(1)
    const sent = JSON.parse(askModel.mock.calls[0][0].prompt)
    expect(sent.first.actions).toContain('sell')
    expect(sent.second.approach).toContain('单次成本')
    expect(sent.currentProduct.productProfile.seller).toBe(current.productProfile?.seller)
    expect(sent.currentProduct.productProfile).not.toHaveProperty('reviewSnippets')
  })

  it.each([
    ['exact', first],
    ['formatting', '　柜台给您报清楚！基础款按展示价结算——再看右侧哪些附加项对得上用途？ '],
    ['near', '柜台给您说清楚，基础款按展示价结算，再看右侧哪些附加项对得上用途吧。'],
    ['missing', undefined],
    ['punctuation only', ' ！？ '],
    ['generic and too short', '我觉得挺好，你自己看看吧。'],
  ])('局部拒绝 %s 的模型回答，并保留另一位正常输出', async (_name, duplicate) => {
    modelReply(first, duplicate)
    const { replies } = await generateRoleReplies(scene(), '价格值吗？')
    expect(replies[0]).toMatchObject({ roleId: 'merchant', text: first })
    expect(replies[0].notice).toBeUndefined()
    expect(replies[1]).toMatchObject({ roleId: 'father', text: expect.stringContaining('按次数摊'), notice: expect.stringContaining('本地角色') })
    expect(isDuplicateLine(replies[0].text, replies[1].text)).toBe(false)
    expect(askModel).toHaveBeenCalledTimes(1)
  })

  it('屏蔽本章短期复读，但不把其他商品的对话发送给模型', async () => {
    modelReply(first, second)
    const current = scene()
    const oldQuestion = '旧商品单独记忆'
    const latestQuestion = '这件商品也看一下'
    const { replies } = await generateRoleReplies(current, '价格值吗？', [
      { chapter: current.chapter - 1, question: oldQuestion, answer: second, roleId: 'father' },
      { chapter: current.chapter, question: latestQuestion, answer: first, roleId: 'merchant' },
    ])
    expect(replies[0].notice).toBeDefined()
    expect(replies[1].notice).toBeUndefined()
    expect(askModel.mock.calls[0][0].prompt).toContain(latestQuestion)
    expect(askModel.mock.calls[0][0].prompt).not.toContain(oldQuestion)
  })

  it('模型配额耗尽时两人接话不复读，未知参数明确说明，显式本地模式不发请求', async () => {
    askModel.mockRejectedValueOnce(new AiUnavailable('test'))
    const base = scene()
    const { productProfile, ...legacy } = base
    const question = '这件的材质和尺寸是什么？'
    const onlineFailure = await generateRoleReplies(legacy, question)
    expect(onlineFailure.replies).toHaveLength(2)
    for (const reply of onlineFailure.replies) {
      expect(reply.text).toContain('未注明')
      expect(reply.notice).toContain('额度')
    }
    const localResult = await generateRoleReplies(legacy, question, [{
      roleId: onlineFailure.replies[0].roleId,
      question,
      answer: onlineFailure.replies[0].text,
      replies: onlineFailure.replies,
    }], true)
    expect(localResult.replies[0].text).not.toBe(onlineFailure.replies[0].text)
    expect(localResult.replies.every((reply) => reply.text.includes('未注明'))).toBe(true)
    expect(isDuplicateLine(localResult.replies[0].text, localResult.replies[1].text)).toBe(false)
    expect(askModel).toHaveBeenCalledTimes(1)
  })

  it('完整保留较长售后条款的限制条件', async () => {
    const base = scene()
    const afterSales = '预约前可在模拟店铺内提交修改请求；店铺确认后会记录预约日期与适用商品，请对照页面中的适用范围和交付时段，需要修改的玩家应该在出发前确认；若商品已经核销，则无法取消。'
    const current = { ...base, productProfile: { ...base.productProfile!, afterSales } }
    const { replies } = await generateRoleReplies(current, '温柔售后和账单君，退款规则是什么？', [], true)
    expect(replies.every((reply) => reply.text.includes('若商品已经核销，则无法取消。'))).toBe(true)
  })

  it('同一项售后事实让老丈人评估风险，售后解释处理流程', async () => {
    const current = scene()
    const afterSales = current.productProfile!.afterSales.replace(/[。！？；，、]+$/u, '')
    const { replies } = await generateRoleReplies(current, '老丈人和客服，如果临时用不上，售后怎么处理？', [], true)
    expect(replies.map((reply) => reply.roleId)).toEqual(['father', 'service'])
    expect(replies[0].text).toContain('先算最坏的一笔')
    expect(replies[0].text).not.toContain('每周')
    expect(replies[1].text).toContain('带着订单信息联系模拟店铺')
    expect(replies.every((reply) => reply.text.includes(afterSales))).toBe(true)
    expect(isDuplicateLine(replies[0].text, replies[1].text)).toBe(false)
  })

  it('已有产品参数可回答，教学式角色与生活陪伴角色保留各自说法', async () => {
    const base = scene()
    const specification = base.productProfile!.specifications[0]
    const { replies } = await generateRoleReplies(base, `老丈人和闺蜜，${specification.label}是什么？`, [], true)
    expect(replies[0].text).toContain('每周')
    expect(replies[1].text).toContain('平时')
    expect(replies.every((reply) => reply.text.includes(specification.value))).toBe(true)
    expect(isDuplicateLine(replies[0].text, replies[1].text)).toBe(false)
    expect(askModel).not.toHaveBeenCalled()
  })
})

describe('场景连续生成', () => {
  it('模型少返回的章节用本地补齐，预生成仍有连续唯一的 ID', async () => {
    const { id, seed, chapter, generationMode, ...candidate } = makeOfflineScene('fill-queue', 3)
    askSceneModel.mockResolvedValueOnce({ object: { scenes: [candidate] } })
    const { scenes, notice } = await generateNextScenes(seed, chapter, 3, [])
    expect(scenes.map((entry) => entry.chapter)).toEqual([3, 4, 5])
    expect(scenes.map((entry) => entry.id)).toEqual([id, 'fill-queue-4', 'fill-queue-5'])
    expect(scenes.map((entry) => entry.generationMode)).toEqual(['ai', 'offline', 'offline'])
    expect(notice).toContain('2 个场景')
  })
})
