import { inspectPlan, planChange, readNamedRecord, stalePlan, type ChangeResult, type NamedChange } from './namedPlans'
import { openPlanDatabase, planTransaction, type PlanSource } from './workingPlanDatabase'
import { readInstalledPacks } from './browserWorkingPlan'

export const installedPack = (id: string) => readInstalledPacks().packs.find(pack => pack.id === id)

async function namedTransaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, result: (value: T) => void) => void) {
  const db = await openPlanDatabase(window.indexedDB)
  try { return await planTransaction(db, 'named', mode, work) }
  finally { db.close() }
}

export async function listPlans() {
  const records = await namedTransaction<unknown[]>('readonly', (store, result) => {
    const request = store.getAll()
    request.onsuccess = () => result(request.result)
  })
  const rows = await Promise.all(records.map(value => inspectPlan(value, installedPack)))
  return rows.sort((a, b) => (b.record?.updatedAt ?? 0) - (a.record?.updatedAt ?? 0)
    || (a.record?.id ?? '').localeCompare(b.record?.id ?? ''))
}

function readPlan(id: string) {
  return namedTransaction<unknown>('readonly', (store, result) => {
    const request = store.get(id)
    request.onsuccess = () => result(request.result)
  })
}

export async function openPlan(source: PlanSource) {
  const row = await inspectPlan(await readPlan(source.id), installedPack)
  if (row.record?.revision !== source.revision) throw new Error(stalePlan)
  if (!row.state) throw new Error(row.problem)
  // Validation can yield to another tab. Check again immediately before applying.
  const latest = readNamedRecord(await readPlan(source.id))
  if (latest?.revision !== source.revision || installedPack(row.pack.id) !== row.custom) {
    throw new Error(stalePlan)
  }
  return row
}

export async function changePlan(change: NamedChange) {
  if (change.kind === 'update') await openPlan(change.expected)
  const result = await namedTransaction<ChangeResult>('readwrite', (store, done) => {
    const request = store.getAll()
    request.onsuccess = () => {
      const result = planChange(request.result, change)
      if ('deleted' in result) store.delete(result.deleted)
      if ('saved' in result) {
        if (change.kind === 'create' || change.kind === 'duplicate') store.add(result.saved)
        else store.put(result.saved)
      }
      done(result)
    }
  })
  if ('error' in result) throw new Error(result.error)
  return 'saved' in result ? result.saved : undefined
}
