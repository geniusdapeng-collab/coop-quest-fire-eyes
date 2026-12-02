import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { createRouter, publicQuery } from './middleware'
import { createInitialRun, applyIntent, getFinalSummary, queueAfterCurrentChapter, suggestionsForScene } from './generative/order-engine'
import { generateNextScenes, generateRoleReplies } from './generative/director'
import { normalizeCast } from './generative/role-lines'
import { findRun, insertRun, updateRun } from './queries/runs'
import { listModels } from './ai/ai-client'
import { synthesizeSpeech, voiceStatus, warmSpeech } from './generative/voice'

const runIdSchema = z.string().uuid()
const intentSchema = z.object({
  runId: runIdSchema,
  type: z.enum(['buy', 'skip', 'chat', 'end', 'resume']),
  channel: z.enum(['click', 'text', 'voice']),
  text: z.string().max(500).optional(),
  upsellIds: z.array(z.string().max(40)).max(10).optional(),
})

async function requireRun(runId: string) {
  const state = await findRun(runId)
  if (!state) throw new TRPCError({ code: 'NOT_FOUND', message: '副本不存在或已过期，请重新开局。' })
  state.currentScene = normalizeCast(state.currentScene)
  state.conversation ??= []
  state.suggestions ??= ['就买这个', '为什么推荐这个？', '还有别的吗？', '我想听点夸夸', '今天先逛到这里']
  return state
}

export const fireRunRouter = createRouter({
  create: publicQuery
    .input(z.object({ salary: z.number().int().min(1000).max(1_000_000).default(6000), seed: z.string().min(3).max(64).optional(), mode: z.enum(['ai', 'offline']).default('ai') }))
    .mutation(async ({ input }) => {
      const id = crypto.randomUUID()
      const seed = input.seed ?? crypto.randomUUID().replaceAll('-', '').slice(0, 16)
      const state = createInitialRun(id, seed, input.salary)
      if (input.mode === 'ai') {
        const { scenes, notice } = await generateNextScenes(seed, 1, 3, [])
        state.currentScene = scenes[0]
        state.queue = scenes.slice(1)
        state.suggestions = suggestionsForScene(state.currentScene)
        const generatedCount = scenes.filter((scene) => scene.generationMode === 'ai').length
        state.generation.active = generatedCount > 0 ? 'ai' : 'offline'
        state.generation.generatedCount = generatedCount
        state.generation.notice = notice ?? (generatedCount > 0 ? 'AI 开场场景已就绪。' : 'AI 暂不可用，已使用本地开场。')
        warmSpeech(scenes)
      } else {
        state.generation.preferred = 'offline'
        state.generation.notice = '已选择本地无限生成。'
      }
      await insertRun(state)
      return { state, summary: null }
    }),

  get: publicQuery.input(z.object({ runId: runIdSchema })).query(async ({ input }) => {
    const state = await requireRun(input.runId)
    return { state, summary: state.status === 'settled' ? getFinalSummary(state) : null }
  }),

  act: publicQuery.input(intentSchema).mutation(async ({ input }) => {
    const state = await requireRun(input.runId)
    if (input.type === 'chat' && state.status === 'shopping') {
      const question = input.text?.trim() || '你为什么推荐这个？'
      const sceneId = state.currentScene.id
      const { replies, suggestions, checkoutQuote } = await generateRoleReplies({ ...state.currentScene, chapter: state.chapter }, question, state.conversation, state.generation.preferred === 'offline', input.upsellIds)
      const primary = replies[0]
      const degradedCount = replies.filter((reply) => reply.notice).length
      const notice = degradedCount === 0 ? undefined : degradedCount === replies.length ? replies[0].notice : '一位角色本次使用本地接话，可重试整组回复。'
      const turn = { id: crypto.randomUUID(), chapter: state.chapter, question, answer: primary.text, roleId: primary.roleId, channel: input.channel, suggestions, notice, replies, checkoutQuote }
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const latest = await requireRun(input.runId)
        if (latest.status !== 'shopping' || latest.currentScene.id !== sceneId) return { state: latest, summary: null }
        const expectedRevision = latest.revision
        latest.feedback = { kind: 'chat', title: '两位角色来接住这句话', body: primary.text, roleId: primary.roleId }
        latest.conversation = [...latest.conversation.filter((item) => item.id !== turn.id), turn].slice(-10)
        latest.suggestions = suggestions
        latest.generation.notice = notice ?? null
        if (await updateRun(latest, expectedRevision)) return { state: latest, summary: null }
      }
      throw new TRPCError({ code: 'CONFLICT', message: '对话更新冲突，请重试；已生成的回答不会重复扣取模型调用。' })
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const latest = await requireRun(input.runId)
      const expectedRevision = latest.revision
      applyIntent(latest, input)
      if (await updateRun(latest, expectedRevision)) {
        return { state: latest, summary: latest.status === 'settled' ? getFinalSummary(latest) : null }
      }
    }
    throw new TRPCError({ code: 'CONFLICT', message: '订单更新冲突，请重新读取副本后再确认。' })
  }),

  prefetch: publicQuery.input(z.object({ runId: runIdSchema })).mutation(async ({ input }) => {
    const state = await requireRun(input.runId)
    if (state.status === 'settled') return { state, summary: getFinalSummary(state) }
    if (state.generation.preferred === 'offline') return { state, summary: null }
    const expectedRevision = state.revision
    const queue = queueAfterCurrentChapter(state)
    const missing = Math.max(0, 2 - queue.length)
    if (!missing && queue.length === state.queue.length) return { state, summary: null }

    const recentTitles = [...state.history.slice(-6).map((item) => item.title), state.currentScene.title, ...queue.map((scene) => scene.title)]
    const { scenes, notice } = missing
      ? await generateNextScenes(state.seed, state.chapter + queue.length + 1, missing, recentTitles)
      : { scenes: [], notice: null }
    const generatedCount = scenes.filter((scene) => scene.generationMode === 'ai').length
    const next = {
      ...state,
      queue: [...queue, ...scenes],
      generation: {
        ...state.generation,
        active: generatedCount > 0 ? 'ai' as const : state.generation.active,
        generatedCount: state.generation.generatedCount + generatedCount,
        notice: notice ?? (generatedCount > 0 ? 'AI 场景已就绪。' : state.generation.notice),
      },
    }
    if (!await updateRun(next, expectedRevision)) return { state: await requireRun(input.runId), summary: null }
    warmSpeech(scenes)
    return { state: next, summary: null }
  }),

  aiStatus: publicQuery.query(async () => {
    const result = await listModels()
    return { configured: true, defaultModelId: result.defaultModelId, availableModels: result.models.length }
  }),

  voiceStatus: publicQuery.query(async () => voiceStatus()),

  speak: publicQuery
    .input(z.object({
      text: z.string().min(1).max(240),
      roleId: z.string().min(1).max(40).default('merchant'),
      emotion: z.enum(['happy', 'stern', 'sharp', 'soft', 'excited', 'sly', 'neutral']).default('neutral'),
    }))
    .mutation(async ({ input }) => {
      const status = await voiceStatus()
      if (!status.available) return { available: false, audioBase64: null, sampleRate: 0, engine: status.engine }
      const audio = await synthesizeSpeech(input.text, input.roleId, input.emotion)
      return { available: true, ...audio }
    }),
})
