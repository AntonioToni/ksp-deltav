import { appStorageKey } from '../build/runtime'
import type { WorkingPlanningDraft } from './snapshots'
import { isRecord } from './snapshotInputs'

export const WORKING_PLAN_DATABASE = appStorageKey('ksp-deltav:planning')
export const WORKING_PLAN_DATABASE_VERSION = 1
export const WORKING_RECORD_VERSION = 1
const workingStore = 'working'
const workingKey = 'current'
// v1.3.0 only reads and writes 'current'. Its autosaves and tombstones cannot
// reach this key, and the database version remains openable during rollback.
const orbitalWorkingKey = 'current:orbits-v2'

export interface PlanSource {
  id: string
  revision: string
  name: string
}

export interface WorkingRecord {
  source?: PlanSource
  version: typeof WORKING_RECORD_VERSION
  revision: string
  createdAt: number
  updatedAt: number
  /** A null draft is a revisioned tombstone. */
  draft: WorkingPlanningDraft | null
}

export interface WorkingRead {
  present: boolean
  revision: string | null
  value: unknown
}

export interface WorkingRepository {
  read(): Promise<WorkingRead>
  write(expected: WorkingRead, draft: WorkingPlanningDraft | null, source?: PlanSource): Promise<
    { status: 'saved' | 'conflict'; entry: WorkingRead }
  >
  close(): void
}

export function sameWorkingRevision(a: WorkingRead, b: WorkingRead) {
  return a.present === b.present && a.revision === b.revision
}

export function readWorkingRecord(value: unknown): WorkingRecord | undefined {
  if (!isRecord(value) || value.version !== WORKING_RECORD_VERSION || typeof value.revision !== 'string' || !value.revision
    || typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt) || value.createdAt < 0
    || typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt) || value.updatedAt < value.createdAt
    || (value.draft !== null && (!isRecord(value.draft) || value.draft.kind !== 'ksp-deltav-working'))) return
  if (value.source !== undefined && (!isRecord(value.source) || !value.draft
    || typeof value.source.id !== 'string' || !value.source.id
    || typeof value.source.revision !== 'string' || !value.source.revision
    || typeof value.source.name !== 'string' || !value.source.name.trim())) return
  return value as unknown as WorkingRecord
}

function entry(cursor: IDBCursorWithValue | null): WorkingRead {
  const value: unknown = cursor?.value
  return { present: cursor !== null, revision: isRecord(value) && typeof value.revision === 'string' ? value.revision : null, value }
}

export function planTransaction<T>(db: IDBDatabase, storeName: 'working' | 'named', mode: IDBTransactionMode, work: (store: IDBObjectStore, result: (value: T) => void) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode)
    let result: T
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(tx.error ?? new DOMException('The local save was interrupted.', 'AbortError'))
    work(tx.objectStore(storeName), value => { result = value })
  })
}

export function openPlanDatabase(factory: IDBFactory, name = WORKING_PLAN_DATABASE): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, WORKING_PLAN_DATABASE_VERSION)
    const timeout = setTimeout(() => fail(new DOMException('Opening local planning storage timed out.', 'TimeoutError')), 3000)
    let cancelled = false
    function fail(error: DOMException | null) {
      cancelled = true
      clearTimeout(timeout)
      reject(error)
    }
    request.onblocked = () => fail(new DOMException('Another tab is blocking local planning storage.', 'BlockedError'))
    request.onerror = () => fail(request.error)
    request.onupgradeneeded = () => {
      if (cancelled) {
        request.transaction?.abort()
        return
      }
      request.result.createObjectStore(workingStore)
      request.result.createObjectStore('named', { keyPath: 'id' })
    }
    request.onsuccess = () => {
      clearTimeout(timeout)
      const db = request.result
      if (cancelled) {
        db.close()
        return
      }
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

function currentWorking(store: IDBObjectStore, result: (value: WorkingRead, isolated: boolean) => void) {
  const orbital = store.openCursor(orbitalWorkingKey)
  orbital.onsuccess = () => {
    if (orbital.result) { result(entry(orbital.result), true); return }
    const compatible = store.openCursor(workingKey)
    compatible.onsuccess = () => result(entry(compatible.result), false)
  }
}

export async function openWorkingPlanDatabase(factory: IDBFactory, name?: string): Promise<WorkingRepository> {
  const db = await openPlanDatabase(factory, name)
  return {
    read: () => planTransaction(db, workingStore, 'readonly', currentWorking),
    write: (expected, draft, source) => {
      const revision = crypto.randomUUID()
      return planTransaction(db, workingStore, 'readwrite', (store, result) => {
        currentWorking(store, (current, isolated) => {
          if (!sameWorkingRevision(expected, current)) {
            result({ status: 'conflict', entry: current })
            return
          }
          const previous = readWorkingRecord(current.value)
          const createdAt = previous?.createdAt ?? Date.now()
          const value: WorkingRecord = {
            version: WORKING_RECORD_VERSION, revision, createdAt, ...(source && { source }),
            updatedAt: Math.max(previous?.updatedAt ?? createdAt, Date.now()), draft,
          }
          // Once a working slot is isolated, subsequent body-only edits and
          // resets stay there so they cannot clobber work done during rollback.
          store.put(value, isolated || (draft !== null && draft.version > 1) ? orbitalWorkingKey : workingKey)
          result({ status: 'saved', entry: { present: true, revision, value } })
        })
      })
    },
    close: () => db.close(),
  }
}
