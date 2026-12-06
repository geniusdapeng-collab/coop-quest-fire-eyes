import { createHash } from 'node:crypto'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import type { ReflectionState, ReflectionView } from '../contracts/reflection'
import { shanghaiDay } from '../contracts/reflection-play'
import { applyPlay } from './reflection/play'
import { createRouter, publicQuery } from './middleware'
import { findReflection, findRun, insertReflection, updateReflection } from './queries/runs'
import { advance, budgetFor, createReflection, currentCase, shouldReadModel } from './reflection/engine'
import { privateText, readPlayer } from './reflection/model'
import { migrateWallet } from './reflection/wallet'

const access = {
  sessionId: z.string().uuid(),
  browserKey: z.string().regex(/^[a-f\d]{32}\.[a-f\d]{32}$/i),
}
const hash = (value: string) => createHash('sha256').update(value).digest('hex')

function absent() {
  return new TRPCError({ code: 'NOT_FOUND', message: '找不到本浏览器的这份对话。' })
}

function stale() {
  return new TRPCError({ code: 'CONFLICT', message: '另一个回合已更新这份对话，请核对新的卡片。' })
}

async function readOwned(sessionId: string, browserKey: string) {
  const state = await findReflection(sessionId)
  if (!state || state.ownerHash !== hash(browserKey)) throw absent()
  return state
}

function view(state: ReflectionState): ReflectionView {
  const { ownerHash, seed, salary, history, ...visible } = state
  void ownerHash
  void seed
  void salary
  const sinceFunding = !state.wallet && state.stage !== 'funding'
  const scene = sinceFunding || state.stage === 'funding' || state.stage === 'budget' ? undefined : currentCase(state)
  return { ...visible, scene, playDay: shanghaiDay(Date.now()), recent: history.slice(-24).map(stripFingerprint), pastCount: history.length }
}

function stripFingerprint<T extends { fingerprint?: string }>(row: T) {
  const { fingerprint, ...turn } = row
  void fingerprint
  return turn
}

const messageSchema = z.object({
  ...access, expectedRevision: z.number().int().positive(), messageId: z.string().uuid(),
  text: z.string().trim().min(1).max(500).optional(), optionId: z.string().min(1).max(120).optional(),
  proposalId: z.string().uuid().optional(),
}).refine(input => !!input.text !== !!input.optionId)

export const reflectionRouter = createRouter({
  open: publicQuery.input(z.object({
    ...access, legacyRunId: z.string().uuid().optional(), previousSessionId: z.string().uuid().optional(),
  })).mutation(async ({ input }) => {
    const ownerHash = hash(input.browserKey)
    const prior = await findReflection(input.sessionId)
    if (prior) {
      if (prior.ownerHash !== ownerHash) throw absent()
      return view(prior)
    }
    if (input.legacyRunId) {
      const adopted = await findReflection(input.legacyRunId)
      if (adopted?.ownerHash === ownerHash) return view(adopted)
      const legacy = await findRun(input.legacyRunId)
      if (legacy && legacy.persistence !== 'memory') {
        const upgraded = createReflection(legacy.state.id, ownerHash)
        upgraded.revision = legacy.state.revision
        const now = Date.now()
        migrateWallet(upgraded, legacy.state, now)
        budgetFor(upgraded, now, '旧局的账目与已承诺付款已保留。我们先核对还能分的资金。')
        if (!await updateReflection(upgraded, legacy.state.revision)) {
          const actual = await findReflection(input.legacyRunId)
          if (actual?.ownerHash === ownerHash) return view(actual)
          throw stale()
        }
        return view(upgraded)
      }
    }
    const state = createReflection(input.sessionId, ownerHash)
    state.play = { firstDay: shanghaiDay(Date.now()), preview: 0, findings: {} }
    if (input.previousSessionId) {
      const previous = await findReflection(input.previousSessionId)
      if (previous?.ownerHash === ownerHash) {
        if (previous.memory?.scope === 'profile') state.memory = { ...previous.memory, sourceStart: undefined }
        if (previous.play || previous.visited.length) {
          state.play = {
            firstDay: previous.play?.firstDay ?? shanghaiDay(previous.history[0]?.at ?? Date.now()),
            ...previous.play, preview: 0,
            findings: { ...Object.fromEntries(previous.visited.map(id => [id, 'previous'])), ...previous.play?.findings },
          }
        }
      }
    }
    try {
      await insertReflection(state)
    } catch (error) {
      const actual = await findReflection(input.sessionId).catch(() => null)
      if (!actual || actual.ownerHash !== ownerHash) throw error
      return view(actual)
    }
    return view(state)
  }),

  get: publicQuery.input(z.object(access)).mutation(async ({ input }) =>
    view(await readOwned(input.sessionId, input.browserKey))),

  history: publicQuery.input(z.object({
    ...access, before: z.number().int().positive().optional(),
  })).mutation(async ({ input }) => {
    const state = await readOwned(input.sessionId, input.browserKey)
    const end = Math.min(state.history.length, input.before ?? state.history.length)
    const start = Math.max(0, end - 24)
    return { turns: state.history.slice(start, end).map(stripFingerprint), before: start || undefined }
  }),

  play: publicQuery.input(z.object({
    ...access,
    expectedRevision: z.number().int().positive(),
    action: z.discriminatedUnion('type', [
      z.object({ type: z.literal('compare'), sceneId: z.string().max(64), answer: z.string().max(64),
        source: z.enum(['preview', 'case', 'daily', 'album']) }),
      z.object({ type: z.literal('next-preview') }),
      z.object({ type: z.literal('start-wallet') }),
      z.object({ type: z.literal('equip') }),
      z.object({ type: z.literal('bookmark'), sceneId: z.string().max(64) }),
      z.object({ type: z.literal('finish-album') }),
    ]),
  })).mutation(async ({ input }) => {
    const state = await readOwned(input.sessionId, input.browserKey)
    if (state.revision !== input.expectedRevision) throw stale()
    if (!applyPlay(state, input.action, Date.now())) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: '这张线索现在不能操作，请查看当前价签。' })
    }
    if (!await updateReflection(state, input.expectedRevision)) throw stale()
    return view(state)
  }),

  send: publicQuery.input(messageSchema).mutation(async ({ input }) => {
    const state = await readOwned(input.sessionId, input.browserKey)
    const fingerprint = hash(JSON.stringify([input.text, input.optionId, input.proposalId]))
    const existing = state.history.find(row => row.id === input.messageId)
    if (existing) {
      if (existing.fingerprint !== fingerprint) throw stale()
      return view(state)
    }
    if (state.revision !== input.expectedRevision) throw stale()
    const option = state.reply.options.find(choice => choice.id === input.optionId)
    if (input.optionId && !option) throw stale()
    const text = privateText(input.text ?? option!.label)
    const message = { id: input.messageId, text, optionId: input.optionId, proposalId: input.proposalId }
    const scene = currentCase(state)
    const ai = shouldReadModel(state, message) ? await readPlayer(text, state, scene) : undefined
    const now = Date.now()
    advance(state, message, now, ai)
    state.history.push({
      id: message.id, text, reply: structuredClone(state.reply), at: now, fingerprint,
      receiptId: state.receipts.find(item => item.id === input.messageId)?.id,
    })
    if (!await updateReflection(state, input.expectedRevision)) {
      const current = await readOwned(input.sessionId, input.browserKey)
      if (current.history.some(row => row.id === input.messageId && row.fingerprint === fingerprint)) return view(current)
      throw stale()
    }
    return view(state)
  }),
})
