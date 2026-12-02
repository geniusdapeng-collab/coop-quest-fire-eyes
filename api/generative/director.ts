import { generateObject, generateText } from 'ai'
import { Annotation, END, START, StateGraph } from '@langchain/langgraph'
import type { SceneSpec } from '../../contracts/generative'
import { AiSceneSchema, toSceneSpec, validateBusinessRules, type AiScene } from './schema'
import { makeOfflineScene } from './offline'
import { listModels, classifyAiError, AiUnavailable, AiMisconfigured, ContentRejected } from '../ai/ai-client'
import { kimiGw } from '../ai/provider'
import { PERSONA_MAP } from '../../contracts/personas'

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
  modelPromise ??= listModels().then((result) => result.defaultModelId)
  return modelPromise
}

function degradationMessage(error: unknown): string {
  const classified = classifyAiError(error)
  if (classified instanceof AiUnavailable) return 'AI 额度暂不可用，已切换为本地无限生成。'
  if (classified instanceof AiMisconfigured) return 'AI 尚未完成部署配置，当前先使用本地无限生成。'
  if (classified instanceof ContentRejected) return '这次生成未通过内容校验，已换用本地场景。'
  return 'AI 暂时有点忙，先不让你等待，已切换本地场景。'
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

export async function generateNextScene(seed: string, chapter: number, recentTitles: string[]): Promise<{ scene: SceneSpec; notice: string | null }> {
  const result = await director.invoke({ seed, chapter, recentTitles, candidate: null, scene: null, error: null })
  return {
    scene: result.scene ?? makeOfflineScene(seed, chapter),
    notice: result.error,
  }
}

export async function generateRoleReply(scene: SceneSpec, question: string): Promise<{ text: string; notice: string | null }> {
  try {
    const model = await defaultModel()
    const result = await generateText({
      model: kimiGw(model),
      prompt: `你是当前模拟商城里的角色。用中文自然短句回答玩家，最多 80 字。
只谈当前虚构商品和订单，不提供真实财务建议，不编造额外优惠，不引导真实支付。
当前商品：${scene.productName}；当前价格：${scene.basePrice} 元；生活想象：${scene.emotionalReward}。
玩家问题：${question}`,
      providerOptions: { 'kimi-gw': { max_completion_tokens: 240 } },
    })
    const text = result.text.trim()
    if (!text) return { text: `这件${scene.productName}最打动人的，是${scene.emotionalReward}。喜欢就可以进一步了解，不必为了被推荐而勉强自己。`, notice: null }
    return { text, notice: null }
  } catch (error) {
    return { text: `你问“${question}”。因为这件商品刚好对上了你最近表现出的喜欢；不过买不买由你，不需要先证明什么。`, notice: degradationMessage(error) }
  }
}
