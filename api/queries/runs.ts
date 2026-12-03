import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { and, eq } from 'drizzle-orm'
import { fireRuns } from '@db/schema'
import type { RunPersistence, RunState } from '../../contracts/generative'
import { env } from '../lib/env'
import { getDb } from './connection'

interface StoredRun {
  state: RunState
  persistence: RunPersistence
  databaseRevision?: number
}

const runs = new Map<string, StoredRun>()
const pendingWrites = new Map<string, Promise<void>>()
const safeId = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

function localPath(id: string): string {
  if (!safeId.test(id)) throw new Error('Invalid run ID')
  return resolve(process.env.FIRE_LOCAL_RUN_DIR || '.fire-runs', `${id}.json`)
}

function errorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined
  if ('code' in error && typeof error.code === 'string') return error.code
  return 'cause' in error && error.cause !== error ? errorCode(error.cause) : undefined
}

async function readLocal(id: string): Promise<RunState | null> {
  try {
    const state = JSON.parse(await readFile(localPath(id), 'utf8')) as RunState
    if (state?.id !== id || !Number.isSafeInteger(state.revision) || state.revision < 1) throw new Error('Invalid local run file')
    return state
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return null
    throw error
  }
}

async function writeLocal(state: RunState): Promise<void> {
  const path = localPath(state.id)
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  const tempPath = `${path}.${randomUUID()}.tmp`
  const file = await open(tempPath, 'wx', 0o600)
  try {
    try {
      await file.writeFile(JSON.stringify(state))
      await file.sync()
    } finally {
      await file.close()
    }
    await rename(tempPath, path)
  } finally {
    await rm(tempPath, { force: true })
  }
}

async function readDurable(id: string): Promise<StoredRun | null> {
  if (!env.databaseUrl) {
    const state = await readLocal(id)
    return state ? { state, persistence: 'local' } : null
  }
  const row = await getDb().query.fireRuns.findFirst({ where: eq(fireRuns.id, id) })
  return row ? {
    state: { ...(row.state as RunState), revision: row.revision },
    persistence: 'database',
    databaseRevision: row.revision,
  } : null
}

export async function findRun(id: string): Promise<StoredRun | null> {
  if (!safeId.test(id)) throw new Error('Invalid run ID')
  try {
    const durable = await readDurable(id)
    const cached = runs.get(id)
    const cachedIsAhead = cached && cached.state.revision > (durable?.state.revision ?? 0)
    if (cachedIsAhead && (!env.databaseUrl
      || cached.databaseRevision === durable?.databaseRevision
      || (cached.persistence === 'database' && durable && cached.databaseRevision! > durable.state.revision))) {
      return structuredClone(cached)
    }
    if (!durable) return null
    runs.set(id, durable)
    return structuredClone(durable)
  } catch (error) {
    const cached = runs.get(id)
    if (cached) return structuredClone({ ...cached, persistence: 'memory' })
    throw error
  }
}

function serializeWrite<T>(id: string, operation: () => Promise<T>): Promise<T> {
  const pending = pendingWrites.get(id) ?? Promise.resolve()
  const result = pending.then(operation)
  const next = result.then(() => undefined, () => undefined)
  pendingWrites.set(id, next)
  return result.finally(() => {
    if (pendingWrites.get(id) === next) pendingWrites.delete(id)
  })
}

async function saveNewDatabaseRun(state: RunState): Promise<void> {
  await getDb().insert(fireRuns).values({
    id: state.id,
    seed: state.seed,
    revision: state.revision,
    chapter: state.chapter,
    salary: state.salary,
    state,
    createdAt: new Date(),
    updatedAt: new Date(),
  })
}

async function saveRun(state: RunState, databaseRevision?: number): Promise<StoredRun | null> {
  try {
    if (!env.databaseUrl) {
      await writeLocal(state)
      return { state, persistence: 'local' }
    }
    if (databaseRevision === undefined) {
      await saveNewDatabaseRun(state)
    } else {
      const [result] = await getDb().update(fireRuns).set({
        revision: state.revision, chapter: state.chapter, salary: state.salary, state, updatedAt: new Date(),
      }).where(and(eq(fireRuns.id, state.id), eq(fireRuns.revision, databaseRevision)))
      if (result.affectedRows === 0) return null
    }
    return { state, persistence: 'database', databaseRevision: state.revision }
  } catch (error) {
    if (errorCode(error) === 'ER_DUP_ENTRY') return null
    return { state, persistence: 'memory', databaseRevision }
  }
}

export async function insertRun(state: RunState): Promise<RunPersistence> {
  if (!safeId.test(state.id)) throw new Error('Invalid run ID')
  return serializeWrite(state.id, async () => {
    if (runs.has(state.id)) throw new Error('Run ID already exists')
    const next = await saveRun(structuredClone(state))
    if (!next) throw new Error('Run ID already exists')
    runs.set(state.id, next)
    return next.persistence
  })
}

export async function updateRun(state: RunState, expectedRevision: number): Promise<RunPersistence | null> {
  return serializeWrite(state.id, async () => {
    const current = await findRun(state.id)
    if (!current || current.state.revision !== expectedRevision) return null
    const next = await saveRun(structuredClone({ ...state, revision: expectedRevision + 1 }), current.databaseRevision)
    if (!next) return null
    runs.set(state.id, next)
    state.revision = next.state.revision
    return next.persistence
  })
}
