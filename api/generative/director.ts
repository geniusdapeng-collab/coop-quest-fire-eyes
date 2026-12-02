import { generateObject, generateText } from 'ai'
import { Annotation, END, START, StateGraph } from '@langchain/langgraph'
import type { RoleEmotion, RoleReply, SceneSpec } from '../../contracts/generative'
import { AiSceneBatchSchema, AiSceneSchema, toSceneSpec, validateBusinessRules, type AiScene } from './schema'
import { makeOfflineScene } from './offline'
import { listModels, classifyAiError, AiUnavailable, AiMisconfigured, ContentRejected } from '../ai/ai-client'
import { customModelId, kimiGw } from '../ai/provider'
import { PERSONA_MAP, type PersonaCard } from '../../contracts/personas'
import { log } from '../lib/logger'
import { suggestionsForScene } from './suggestions'

const AI_SCENE_TIMEOUT_MS = 45_000
const AI_REPLY_TIMEOUT_MS = 30_000

const DirectorState = Annotation.Root({
  seed: Annotation<string>,
  chapter: Annotation<number>,
  recentTitles: Annotation<string[]>,
  candidate: Annotation<AiScene | null>,
  scene: Annotation<SceneSpec | null>,
  error: Annotation<string | null>,
})

let modelPromise: Promise<string> | null = null
async function defaultModel(): Promise<string> {
  modelPromise ??= customModelId() ? Promise.resolve(customModelId()!) : listModels().then((result) => result.defaultModelId)
  return modelPromise
}

function degradationMessage(error: unknown): string {
  const classified = classifyAiError(error)
  if (classified instanceof AiUnavailable) return 'AI 额度暂不可用，已切换为本地无限生成。'
  if (classified instanceof AiMisconfigured) return 'AI 尚未完成部署配置，当前先使用本地无限生成。'
  if (classified instanceof ContentRejected) return '这次生成未通过内容校验，已换用本地场景。'
  return 'AI 暂时有点忙，先不让你等待，已切换本地场景。'
}

function replyDegradationMessage(error: unknown): string {
  const classified = classifyAiError(error)
  if (classified instanceof AiUnavailable) return 'AI 额度暂不可用，这次由本地角色接话。'
  if (classified instanceof AiMisconfigured) return 'AI 尚未完成部署配置，这次由本地角色接话。'
  if (classified instanceof ContentRejected) return '这句话暂未通过内容校验，请换个说法再试。'
  return 'AI 暂时有点忙，这次由本地角色接话；可点“重试 AI 回复”。'
}

export function createDirector() {
  const graph = new StateGraph(DirectorState)
    .addNode('design', async (state) => {
      try {
        const model = await defaultModel()
        const result = await generateObject({
          model: kimiGw(model),
          schema: AiSceneSchema,
          prompt: `为中文消费养成游戏《小鸡下蛋之火眼金睛》生成第 ${state.chapter} 章的模拟商城场景。
目标：让用户觉得丝滑、心动、值得买，不要教育玩家，不要提前揭穿陷阱。
只生成虚构商品和营销剧本，不涉及真实品牌、真实商户、真实金融产品、医疗、政治、成人内容。
章节价格曲线：1-3 章 20-500 元；4-6 章 500-3000 元；7-10 章 3000-20000 元；11-15 章 20000-100000 元；16 章后可到 100 万元。
当前章节：${state.chapter}。
必须给出具体商品、具体生活想象、行动按钮文案、1-2 个附加项和 1-2 位角色短台词。
futureCharges 可以是会员月费或后续分期，但必须注明 label、amount、dueChapter、kind；不需要就返回空数组。
避免与最近商品重复：${state.recentTitles.join('、') || '暂无'}。
角色只能从这些 id 选择：${[...PERSONA_MAP.keys()].join('、')}。
输出严格符合 Schema，不要额外文字。`,
          providerOptions: { 'kimi-gw': { max_completion_tokens: 1800 } },
          abortSignal: AbortSignal.timeout(AI_SCENE_TIMEOUT_MS),
        })
        return { candidate: result.object, error: null }
      } catch (error) {
        return { candidate: null, scene: makeOfflineScene(state.seed, state.chapter), error: degradationMessage(error) }
      }
    })
    .addNode('validate', (state) => {
      if (!state.candidate) return {}
      try {
        const scene = toSceneSpec(state.candidate, state.seed, state.chapter)
        validateBusinessRules(scene)
        return { scene, error: null }
      } catch {
        return { scene: makeOfflineScene(state.seed, state.chapter), error: '生成结果未通过业务校验，已换用本地场景。' }
      }
    })
    .addNode('cast', (state) => {
      if (!state.scene) return {}
      const cast = state.scene.cast.map((line, index) => PERSONA_MAP.has(line.roleId)
        ? line
        : { roleId: index === 0 ? 'merchant' : 'friend', line: line.line })
      return { scene: { ...state.scene, cast } }
    })
    .addEdge(START, 'design')
    .addEdge('design', 'validate')
    .addEdge('validate', 'cast')
    .addEdge('cast', END)
  return graph.compile()
}

const director = createDirector()

const ORCA_GUIDE = JSON.stringify(
  [...PERSONA_MAP.values()].map((persona) => ({
    id: persona.id,
    traits: persona.traits,
    desire: persona.desire,
    style: persona.speakingStyle,
  })),
)

const BatchState = Annotation.Root({
  seed: Annotation<string>,
  startChapter: Annotation<number>,
  count: Annotation<number>,
  recentTitles: Annotation<string[]>,
  candidates: Annotation<AiScene[]>,
  scenes: Annotation<SceneSpec[]>,
  error: Annotation<string | null>,
})

const batchDirector = new StateGraph(BatchState)
  .addNode('design', async (state) => {
    try {
      const model = await defaultModel()
      const result = await generateObject({
        model: kimiGw(model),
        schema: AiSceneBatchSchema,
        prompt: `为中文消费养成游戏《小鸡下蛋之火眼金睛》连续生成 ${state.count} 个模拟商城场景，从第 ${state.startChapter} 章开始。
目标：先让玩家丝滑心动地买，不提前教育、不提前揭穿陷阱；后续账单由程序计算。
必须输出 ${state.count} 个不同的虚构商品与营销剧本，商品、生活想象、角色短台词都要有明显差异，不能复读模板。
章节价格曲线：1-3 章 20-500 元；4-6 章 500-3000 元；7-10 章 3000-20000 元；11-15 章 20000-100000 元；16 章后可到 100 万元。
必须给出具体商品、具体生活想象、行动按钮、1-2 个附加项和 1-2 位角色短台词。
futureCharges 可以是会员月费或后续分期，不需要就返回空数组；dueChapter 必须晚于对应章节。
角色及人格（参考 ORCA BigFive）：${ORCA_GUIDE}
让不同人格影响措辞、情绪和接话方式，角色必须说具体商品相关的话，不要说“本期商品”之类的空泛模板。
避免与最近商品重复：${state.recentTitles.join('、') || '暂无'}。
输出严格符合 Schema，不要额外文字。`,
        providerOptions: { 'kimi-gw': { max_completion_tokens: 3200, reasoning_effort: 'low' } },
        abortSignal: AbortSignal.timeout(AI_SCENE_TIMEOUT_MS),
      })
      return { candidates: result.object.scenes, error: null }
    } catch (error) {
      return { candidates: [], scenes: Array.from({ length: state.count }, (_, index) => makeOfflineScene(state.seed, state.startChapter + index)), error: degradationMessage(error) }
    }
  })
  .addNode('validate', (state) => {
    if (!state.candidates.length) return {}
    const scenes = state.candidates.map((candidate, index) => {
      try {
        const scene = toSceneSpec(candidate, state.seed, state.startChapter + index)
        validateBusinessRules(scene)
        return scene
      } catch {
        return makeOfflineScene(state.seed, state.startChapter + index)
      }
    })
    return { scenes, error: null }
  })
  .addNode('cast', (state) => {
    if (!state.scenes.length) return {}
    const scenes = state.scenes.map((scene) => ({
      ...scene,
      cast: scene.cast.map((line, index) => PERSONA_MAP.has(line.roleId) ? line : { roleId: index === 0 ? 'merchant' : 'friend', line: line.line }),
    }))
    return { scenes }
  })
  .addEdge(START, 'design')
  .addEdge('design', 'validate')
  .addEdge('validate', 'cast')
  .addEdge('cast', END)

const compiledBatchDirector = batchDirector.compile()

export async function generateNextScenes(seed: string, startChapter: number, count: number, recentTitles: string[]): Promise<{ scenes: SceneSpec[]; notice: string | null }> {
  const result = await compiledBatchDirector.invoke({ seed, startChapter, count, recentTitles, candidates: [], scenes: [], error: null })
  const scenes = result.scenes.length ? result.scenes : Array.from({ length: count }, (_, index) => makeOfflineScene(seed, startChapter + index))
  return { scenes, notice: result.error }
}

export async function generateNextScene(seed: string, chapter: number, recentTitles: string[]): Promise<{ scene: SceneSpec; notice: string | null }> {
  const result = await director.invoke({ seed, chapter, recentTitles, candidate: null, scene: null, error: null })
  return {
    scene: result.scene ?? makeOfflineScene(seed, chapter),
    notice: result.error,
  }
}

const ROLE_ALIASES: Record<string, string[]> = {
  father: ['老丈人', '岳父', '数学老师'],
  mother: ['丈母娘', '岳母'],
  chicken: ['小鸡', '鸡宝'],
  dragon: ['恶龙', '龙龙'],
  friend: ['闺蜜'],
}

function namedRole(question: string): PersonaCard | undefined {
  const aliasRoleEntry = Object.entries(ROLE_ALIASES).find(([, names]) => names.some((name) => question.includes(name)))
  return aliasRoleEntry ? PERSONA_MAP.get(aliasRoleEntry[0]) : [...PERSONA_MAP.values()].find((persona) => question.includes(persona.name))
}

function sceneLeadRole(scene: SceneSpec): PersonaCard {
  return PERSONA_MAP.get(scene.cast[0]?.roleId) ?? PERSONA_MAP.get('merchant')!
}

export function selectRoleSpeakers(scene: SceneSpec, question: string): string[] {
  const primary = namedRole(question) ?? sceneLeadRole(scene)
  let secondary: PersonaCard | undefined
  if (primary.id === 'friend') secondary = PERSONA_MAP.get('father')
  else if (primary.id === 'father') secondary = PERSONA_MAP.get('friend')
  else if (/值|贵|价格|预算|划算|分期|续费|会员|买吗|要买/.test(question)) secondary = PERSONA_MAP.get('father')
  else secondary = PERSONA_MAP.get(scene.cast[1]?.roleId) ?? PERSONA_MAP.get('friend')
  if (!secondary || secondary.id === primary.id) {
    secondary = ['friend', 'father', 'mother', 'merchant', 'chicken']
      .map((roleId) => PERSONA_MAP.get(roleId)!)
      .find((persona) => persona.id !== primary.id)
  }
  return [primary.id, secondary!.id]
}

function emotionForRole(roleId: string): RoleEmotion {
  if (roleId === 'father') return 'stern'
  if (roleId === 'mother') return 'sharp'
  if (roleId === 'friend') return 'soft'
  if (roleId === 'chicken') return 'happy'
  if (['merchant', 'host', 'group', 'upsell'].includes(roleId)) return 'excited'
  return 'neutral'
}

function fallbackRoleText(scene: SceneSpec, question: string, speaker: PersonaCard): string {
  const shortQuestion = question.slice(0, 32)
  const shortProduct = scene.productName.slice(0, 16)
  if (speaker.id === 'father') return `你问“${shortQuestion}”，我先看${scene.basePrice}元能换来多少真实使用。${shortProduct}可以喜欢，但别被热闹替你决定。`
  if (speaker.id === 'friend') return `我懂你被${shortProduct}打动的点：${scene.emotionalReward}。你的喜欢值得被听见，我们可以慢慢把细节问清楚。`
  if (speaker.id === 'mother') return `话都说得漂亮，${scene.basePrice}元也是真金白银。${shortProduct}哪里值、哪里只是包装，记到账上再看。`
  if (speaker.id === 'chicken') return `咕！${shortProduct}最让人开心的是“${scene.emotionalReward}”。先听听自己是不是真的想要，不用赶着回答。`
  return `你问“${shortQuestion}”。${scene.emotionalReward}，这是${shortProduct}最打动人的地方；页面没写的细节，我不会替你编。`
}

export async function generateRoleReply(scene: SceneSpec, question: string, history: { question: string; answer: string }[] = [], forcedRoleId?: string): Promise<{ text: string; roleId: string; suggestions: string[]; notice: string | null; emotion: RoleEmotion }> {
  const speaker = (forcedRoleId ? PERSONA_MAP.get(forcedRoleId) : namedRole(question)) ?? sceneLeadRole(scene)
  const followUps = suggestionsForScene(scene, history.length + 1, [question, ...history.map((turn) => turn.question)])
  try {
    const model = await defaultModel()
    const result = await generateText({
      model: kimiGw(model),
      prompt: `你扮演《小鸡下蛋之火眼金睛》里的「${speaker.name}」，角色原型：${speaker.archetype}。
ORCA BigFive 人格：${JSON.stringify(speaker.traits)}。
角色目标：${speaker.desire}。说话风格：${speaker.speakingStyle}。
只谈当前虚构商品、订单和玩家感受，不提供真实财务建议，不编造额外优惠，不引导真实支付。
当前商品：${scene.productName}；当前价格：${scene.basePrice} 元；运费：${scene.shipping} 元；展示优惠：${scene.discount} 元。
营销剧本：${scene.salesPitch}。生活想象：${scene.emotionalReward}。
附加项：${JSON.stringify(scene.upsells)}。后续费用：${JSON.stringify(scene.futureCharges)}。
最近对话：${JSON.stringify(history)}。
玩家刚刚说：${question}。
另一位角色也会同时回答。请直接亮出你的立场和具体细节，不要主持、不要复述问题、不要模仿客服。资料没写的参数或规则要明确说未注明，不能编造。
请完全用该人格回答，用 30—100 字给出有细节、有立场的回答。只输出回答正文，不要 JSON、不要解释。`,
      providerOptions: { 'kimi-gw': { max_completion_tokens: 420, reasoning_effort: 'low' } },
      abortSignal: AbortSignal.timeout(AI_REPLY_TIMEOUT_MS),
    })
    const text = result.text.trim()
    if (!text) throw new Error('Empty role reply')
    return { text, roleId: speaker.id, suggestions: followUps, notice: null, emotion: emotionForRole(speaker.id) }
  } catch (error) {
    const classified = classifyAiError(error)
    log.warn('AI role reply degraded', { errorType: classified.name, reason: classified.message, roleId: speaker.id, sceneId: scene.id })
    return {
      text: fallbackRoleText(scene, question, speaker),
      roleId: speaker.id,
      suggestions: followUps,
      notice: replyDegradationMessage(error),
      emotion: emotionForRole(speaker.id),
    }
  }
}

export async function generateRoleReplies(scene: SceneSpec, question: string, history: { question: string; answer: string }[] = []): Promise<{ replies: RoleReply[]; suggestions: string[] }> {
  const roleIds = selectRoleSpeakers(scene, question)
  const generated = await Promise.all(roleIds.map((roleId) => generateRoleReply(scene, question, history, roleId)))
  return {
    replies: generated.map((reply) => ({ roleId: reply.roleId, text: reply.text, emotion: reply.emotion, notice: reply.notice ?? undefined })),
    suggestions: generated[0]?.suggestions ?? suggestionsForScene(scene),
  }
}
