import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { createRouter, publicQuery } from './middleware'
import { createInitialRun, applyIntent, getFinalSummary } from './generative/order-engine'
import { generateNextScene, generateRoleReply } from './generative/director'
import { findRun, insertRun, updateRun } from './queries/runs'
import { listModels } from './ai/ai-client'
import { synthesizeChinese, voiceStatus } from './generative/voice'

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
  return state
}

export const fireRunRouter = createRouter({
  create: publicQuery
    .input(z.object({ salary: z.number().int().min(1000).max(1_000_000).default(6000), seed: z.string().min(3).max(64).optional() }))
    .mutation(async ({ input }) => {
      const id = crypto.randomUUID()
      const seed = input.seed ?? crypto.randomUUID().replaceAll('-', '').slice(0, 16)
      const state = createInitialRun(id, seed, input.salary)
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
      const reply = await generateRoleReply(state.currentScene, input.text?.trim() || '你为什么推荐这个？')
      state.feedback = { kind: 'chat', title: '商家来接住这句话', body: reply.text, roleId: 'merchant' }
      state.generation.notice = reply.notice
      const saved = await updateRun(state, state.revision)
      if (!saved) return { state: await requireRun(input.runId), summary: null }
      return { state, summary: null }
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
    const missing = Math.max(0, 2 - state.queue.length)
    const recentTitles = state.history.slice(-6).map((item) => item.title)
    const jobs = Array.from({ length: missing }, (_, index) => generateNextScene(state.seed, state.chapter + state.queue.length + index, recentTitles))
    for (const job of jobs) {
      const { scene, notice } = await job
      state.queue.push(scene)
      if (scene.generationMode === 'ai') {
        state.generation.active = 'ai'
        state.generation.generatedCount += 1
      }
      state.generation.notice = notice ?? (scene.generationMode === 'ai' ? 'AI 场景已就绪。' : state.generation.notice)
    }
    const saved = await updateRun(state, state.revision)
    if (!saved) return { state: await requireRun(input.runId), summary: null }
    return { state, summary: null }
  }),

  aiStatus: publicQuery.query(async () => {
    const result = await listModels()
    return { configured: true, defaultModelId: result.defaultModelId, availableModels: result.models.length }
  }),

  voiceStatus: publicQuery.query(() => voiceStatus()),

  speak: publicQuery
    .input(z.object({ text: z.string().min(1).max(240), roleId: z.string().min(1).max(40).default('merchant') }))
    .mutation(async ({ input }) => {
      const status = voiceStatus()
      if (!status.available) return { available: false, audioBase64: null, sampleRate: 0, engine: status.engine }
      const audio = await synthesizeChinese(input.text, input.roleId)
      return { available: true, ...audio, engine: status.engine }
    }),
})
