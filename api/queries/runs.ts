import { and, eq } from 'drizzle-orm'
import { fireRuns } from '@db/schema'
import type { RunState } from '../../contracts/generative'
import { getDb } from './connection'

export async function findRun(id: string): Promise<RunState | null> {
  const row = await getDb().query.fireRuns.findFirst({ where: eq(fireRuns.id, id) })
  return row ? { ...(row.state as RunState), revision: row.revision } : null
}

export async function insertRun(state: RunState): Promise<void> {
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
}

export async function updateRun(state: RunState, expectedRevision: number): Promise<boolean> {
  const nextRevision = expectedRevision + 1
  state.revision = nextRevision
  const result = await getDb().update(fireRuns).set({
    revision: nextRevision,
    chapter: state.chapter,
    salary: state.salary,
    state,
    updatedAt: new Date(),
  }).where(and(eq(fireRuns.id, state.id), eq(fireRuns.revision, expectedRevision)))
  return result[0].affectedRows > 0
}
