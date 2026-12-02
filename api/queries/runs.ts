import { and, eq } from 'drizzle-orm'
import { fireRuns } from '@db/schema'
import type { RunState } from '../../contracts/generative'
import { getDb } from './connection'

const memoryRuns = new Map<string, RunState>()

export async function findRun(id: string): Promise<RunState | null> {
  const memory = memoryRuns.get(id) ?? null
  try {
    const row = await getDb().query.fireRuns.findFirst({ where: eq(fireRuns.id, id) })
    if (!row) return memory
    const database = { ...(row.state as RunState), revision: row.revision }
    return memory && memory.revision > database.revision ? memory : database
  } catch {
    return memory
  }
}

export async function insertRun(state: RunState): Promise<void> {
  memoryRuns.set(state.id, state)
  try {
    await getDb().insert(fireRuns).values({
      id: state.id,
      seed: state.seed,
      revision: 1,
      chapter: state.chapter,
      salary: state.salary,
      state,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
  } catch {
    // 数据库暂时不可用时，当前副本继续在内存中运行。
  }
}

export async function updateRun(state: RunState, expectedRevision: number): Promise<boolean> {
  const nextRevision = expectedRevision + 1
  const current = memoryRuns.get(state.id)
  if (current && current.revision !== expectedRevision) return false
  state.revision = nextRevision
  memoryRuns.set(state.id, state)
  try {
    const result = await getDb().update(fireRuns).set({
      revision: nextRevision,
      chapter: state.chapter,
      salary: state.salary,
      state,
      updatedAt: new Date(),
    }).where(and(eq(fireRuns.id, state.id), eq(fireRuns.revision, expectedRevision)))
    return result[0].affectedRows > 0
  } catch {
    return true
  }
}
