import { createHash } from 'node:crypto'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { CASEBOOK_ID, CASEBOOK_IDS, casebookSize, curatedCaseById, makeCasebookScene, makeCasebookSeed } from '../contracts/casebook'
import type { RunIntent, RunPersistence, RunResponse, RunState, SceneSpec } from '../contracts/generative'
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
  sceneId: z.string().min(1).max(128).optional(),
  actionId: z.string().min(1).max(128).optional(),
})

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const day = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(+day) && day.toISOString().slice(0, 10) === value
}, '请选择有效的剧本日期')

async function requireRun(runId: string) {
  const stored = await findRun(runId)
  if (!stored) throw new TRPCError({ code: 'NOT_FOUND', message: '找不到这个副本。可以回到首页开一局。' })
  const { state } = stored
  if (!state.currentScene.caseInfo) state.currentScene = normalizeCast(state.currentScene)
  state.playMode ??= 'infinite'
  state.conversation ??= []
  state.suggestions ??= suggestionsForScene(state.currentScene)
  return stored
}

function respond(state: RunState, persistence: RunPersistence): RunResponse {
  return { state, persistence, summary: state.status === 'settled' ? getFinalSummary(state) : null }
}

function inCasebook(state: RunState): boolean {
  return Boolean(state.casebook && state.casebook.completedCases < state.casebook.totalCases)
}

function actionFingerprint({ type, channel, sceneId, text, upsellIds }: RunIntent): string {
  const details = JSON.stringify([type, channel, sceneId ?? null, text?.trim() ?? null, upsellIds ? [...new Set(upsellIds)].sort() : null])
  return createHash('sha256').update(details).digest('hex')
}

function alreadyApplied(state: RunState, actionId: string | undefined, fingerprint: string): boolean {
  const receipts = state.actionReceipts
  if (!actionId || !receipts || !Object.hasOwn(receipts, actionId)) return false
  if (receipts[actionId] !== fingerprint) throw new TRPCError({ code: 'CONFLICT', message: '这次操作编号已被用于另一项选择，请重新确认。' })
  return true
}

function rememberAction(state: RunState, actionId: string | undefined, fingerprint: string): void {
  if (actionId) state.actionReceipts = { ...state.actionReceipts, [actionId]: fingerprint }
}

function requireScene(state: RunState, sceneId: string): void {
  if (state.status !== 'shopping' || state.currentScene.id !== sceneId) {
    throw new TRPCError({ code: 'CONFLICT', message: '这一章已经推进或结算。已保留先前记录，请读回当前副本后再操作。' })
  }
}

const pendingSceneBatches = new Map<string, Promise<RunResponse>>()

async function fillSceneQueue(runId: string): Promise<RunResponse> {
  const { state, persistence } = await requireRun(runId)
  const preparingStarter = state.casebook?.id === CASEBOOK_ID && !state.casebook.replayCaseId
    && state.chapter === state.casebook.totalCases
  if (state.status === 'settled' || (inCasebook(state) && !preparingStarter) || state.generation.preferred === 'offline') {
    return respond(state, persistence)
  }
  const queue = queueAfterCurrentChapter(state)
  const missing = Math.max(0, 2 - queue.length)
  if (!missing) return respond(state, persistence)

  const recentTitles = [...state.history.slice(-6).map(item => item.title), state.currentScene.title, ...queue.map(scene => scene.title)]
  const { scenes, notice } = await generateNextScenes(state.seed, state.chapter + queue.length + 1, missing, recentTitles)
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { state: latest, persistence: latestPersistence } = await requireRun(runId)
    if (latest.status === 'settled') return respond(latest, latestPersistence)
    const latestQueue = queueAfterCurrentChapter(latest)
    const available = scenes.filter(scene => scene.chapter > latest.chapter + latestQueue.length)
    const additions = queueAfterCurrentChapter({ chapter: latest.chapter, queue: [...latestQueue, ...available] }).slice(latestQueue.length)
    if (!additions.length) return respond(latest, latestPersistence)

    const generatedCount = additions.filter(scene => scene.generationMode === 'ai').length
    const next = {
      ...latest,
      queue: [...latestQueue, ...additions],
      generation: {
        ...latest.generation,
        active: generatedCount > 0 ? 'ai' as const : latest.generation.active,
        generatedCount: latest.generation.generatedCount + generatedCount,
        notice: notice ?? 'AI 场景已就绪。',
      },
    }
    const saved = await updateRun(next, latest.revision)
    if (saved) {
      warmSpeech(additions)
      return respond(next, saved)
    }
  }
  const actual = await requireRun(runId)
  return respond(actual.state, actual.persistence)
}

export function buildFireRunRouter(allowLegacyCreate = false) {
  return createRouter({
  create: publicQuery
    .input(z.object({
      salary: z.number().int().min(1000).max(1_000_000).default(6000),
      seed: z.string().min(3).max(64).optional(),
      mode: z.enum(['ai', 'offline']).default('ai'),
      playMode: z.enum(['casebook', 'infinite']).default('infinite'),
      casebookId: z.enum(CASEBOOK_IDS).optional(),
      casebookDate: dateSchema.optional(),
      replayCaseId: z.string().min(1).max(80).optional(),
    }))
    .mutation(async ({ input }) => {
      if (!allowLegacyCreate) {
        throw new TRPCError({ code: 'FORBIDDEN', message: '新副本请从小鸡的入场对话开始。' })
      }
      const id = crypto.randomUUID()
      const casebookId = input.casebookId ?? CASEBOOK_ID
      const authored = input.playMode === 'casebook'
      const anchor = authored ? makeCasebookSeed(casebookId, input.casebookDate) : undefined
      const seed = input.seed ?? anchor ?? crypto.randomUUID().replaceAll('-', '').slice(0, 16)
      const scenes: SceneSpec[] = []
      if (input.replayCaseId) {
        const replay = authored && curatedCaseById(input.replayCaseId, seed, 1)
        if (!replay) throw new TRPCError({ code: 'BAD_REQUEST', message: '找不到可以复玩的案例。' })
        scenes.push(replay)
      } else if (authored) {
        for (let chapter = 1; chapter <= casebookSize(casebookId); chapter += 1) {
          const scene = makeCasebookScene(seed, chapter, casebookId)
          if (!scene) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: '固定案例未能加载。' })
          scenes.push(scene)
        }
      }
      const casebook = authored ? {
        id: casebookId, totalCases: scenes.length, completedCases: 0, replayCaseId: input.replayCaseId,
        date: anchor?.match(/\d{4}-\d{2}-\d{2}$/)?.[0],
      } : undefined
      const state = createInitialRun(id, seed, input.salary, { playMode: input.playMode, casebook, scenes })
      state.generation.preferred = input.mode
      return respond(state, await insertRun(state))
    }),

  get: publicQuery.input(z.object({ runId: runIdSchema })).query(async ({ input }) => {
    const { state, persistence } = await requireRun(input.runId)
    return respond(state, persistence)
  }),

  act: publicQuery.input(intentSchema).mutation(async ({ input }) => {
    const stored = await requireRun(input.runId)
    const { state } = stored
    const fingerprint = actionFingerprint(input)
    if (alreadyApplied(state, input.actionId, fingerprint)) return respond(state, stored.persistence)
    const sceneId = input.sceneId ?? state.currentScene.id
    if (input.type === 'chat') {
      requireScene(state, sceneId)
      const question = input.text?.trim() || '你为什么推荐这个？'
      const { replies, suggestions, checkoutQuote } = await generateRoleReplies(
        { ...state.currentScene, chapter: state.chapter }, question, state.conversation,
        inCasebook(state) || state.generation.preferred === 'offline', input.upsellIds,
      )
      const primary = replies[0]
      const degradedCount = replies.filter((reply) => reply.notice).length
      const notice = degradedCount === 0 ? undefined : degradedCount === replies.length ? replies[0].notice : '一位角色本次使用本地接话，可重试整组回复。'
      const turn = { id: crypto.randomUUID(), chapter: state.chapter, question, answer: primary.text, roleId: primary.roleId, channel: input.channel, suggestions, notice, replies, checkoutQuote }
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const { state: latest, persistence } = await requireRun(input.runId)
        if (alreadyApplied(latest, input.actionId, fingerprint)) return respond(latest, persistence)
        requireScene(latest, sceneId)
        const expectedRevision = latest.revision
        latest.feedback = { kind: 'chat', title: '两位角色来接住这句话', body: primary.text, roleId: primary.roleId }
        latest.conversation = [...latest.conversation.filter((item) => item.id !== turn.id), turn].slice(-10)
        latest.suggestions = suggestions
        latest.generation.notice = notice ?? null
        rememberAction(latest, input.actionId, fingerprint)
        const saved = await updateRun(latest, expectedRevision)
        if (saved) return respond(latest, saved)
      }
      throw new TRPCError({ code: 'CONFLICT', message: '对话更新冲突，请重新读取副本。' })
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const { state: latest, persistence } = await requireRun(input.runId)
      if (alreadyApplied(latest, input.actionId, fingerprint)) return respond(latest, persistence)
      if (input.type === 'buy' || input.type === 'skip') requireScene(latest, sceneId)
      const expectedRevision = latest.revision
      applyIntent(latest, input)
      rememberAction(latest, input.actionId, fingerprint)
      const saved = await updateRun(latest, expectedRevision)
      if (saved) return respond(latest, saved)
    }
    throw new TRPCError({ code: 'CONFLICT', message: '订单更新冲突，请重新读取副本后再确认。' })
  }),

  prefetch: publicQuery.input(z.object({ runId: runIdSchema })).mutation(async ({ input: { runId } }) => {
    const pending = pendingSceneBatches.get(runId)
    if (pending) return pending
    const batch = fillSceneQueue(runId).finally(() => { pendingSceneBatches.delete(runId) })
    pendingSceneBatches.set(runId, batch)
    return batch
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
}

export const fireRunRouter = buildFireRunRouter()
