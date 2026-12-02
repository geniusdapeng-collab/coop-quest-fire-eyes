import { generateObject, generateText } from 'ai'
import { Annotation, END, START, StateGraph } from '@langchain/langgraph'
import type { SceneSpec } from '../../contracts/generative'
import { AiSceneBatchSchema, AiSceneSchema, toSceneSpec, validateBusinessRules, type AiScene } from './schema'
import { makeOfflineScene } from './offline'
import { listModels, classifyAiError, AiUnavailable, AiMisconfigured, ContentRejected } from '../ai/ai-client'
import { customModelId, kimiGw } from '../ai/provider'
import { PERSONA_MAP } from '../../contracts/personas'
import { log } from '../lib/logger'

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

export async function generateRoleReply(scene: SceneSpec, question: string, history: { question: string; answer: string }[] = []): Promise<{ text: string; roleId: string; suggestions: string[]; notice: string | null }> {
  const aliases: Record<string, string[]> = {
    father: ['老丈人', '岳父', '数学老师'],
    mother: ['丈母娘', '岳母'],
    chicken: ['小鸡', '鸡宝'],
    dragon: ['恶龙', '龙龙'],
    friend: ['闺蜜'],
  }
  const aliasRoleEntry = Object.entries(aliases).find(([, names]) => names.some((name) => question.includes(name)))
  const namedRole = aliasRoleEntry ? PERSONA_MAP.get(aliasRoleEntry[0]) : [...PERSONA_MAP.values()].find((persona) => question.includes(persona.name))
  const speaker = namedRole ?? PERSONA_MAP.get(scene.cast[0]?.roleId) ?? PERSONA_MAP.get('merchant')!
  const followUps = [
    `就买${scene.productName.slice(0, 12)}`,
    `${scene.productName.slice(0, 12)}适合我吗？`,
    `${scene.productName.slice(0, 12)}还有别的版本吗？`,
    '今天先逛到这里',
  ]
  try {
    const model = await defaultModel()
    const result = await generateText({
      model: kimiGw(model),
      prompt: `你扮演《小鸡下蛋之火眼金睛》里的「${speaker.name}」，角色原型：${speaker.archetype}。
ORCA BigFive 人格：${JSON.stringify(speaker.traits)}。
角色目标：${speaker.desire}。说话风格：${speaker.speakingStyle}。
只谈当前虚构商品、订单和玩家感受，不提供真实财务建议，不编造额外优惠，不引导真实支付。
当前商品：${scene.productName}；当前价格：${scene.basePrice} 元；生活想象：${scene.emotionalReward}。
最近对话：${JSON.stringify(history)}。
玩家刚刚说：${question}。
请完全用该人格回答，最多 100 字，具体、有情绪，像真实角色而不是客服模板。只输出回答正文，不要 JSON、不要解释。`,
      providerOptions: { 'kimi-gw': { max_completion_tokens: 420, reasoning_effort: 'low' } },
      abortSignal: AbortSignal.timeout(AI_REPLY_TIMEOUT_MS),
    })
    const text = result.text.trim()
    if (!text) throw new Error('Empty role reply')
    return { text, roleId: speaker.id, suggestions: followUps, notice: null }
  } catch (error) {
    const classified = classifyAiError(error)
    log.warn('AI role reply degraded', { errorType: classified.name, reason: classified.message, roleId: speaker.id, sceneId: scene.id })
    return {
      text: `你问“${question}”。${scene.emotionalReward}，这才是这件商品最打动人的地方。喜欢可以进一步了解，不必为了被推荐而勉强自己。`,
      roleId: speaker.id,
      suggestions: followUps,
      notice: replyDegradationMessage(error),
    }
  }
}
