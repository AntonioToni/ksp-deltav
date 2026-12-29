import { appStorageKey } from '../build/runtime'
import { isRecord } from '../planning/snapshotInputs'
import { decodeBackup } from './backup'
import { CampaignError } from './errors'
import { campaignIds, type Campaign } from './model'

export const campaignDatabase = appStorageKey('ksp-deltav:campaigns')
const schema = 1
const storeName = 'campaigns'
const indexName = 'ownership'

// A deleted campaign keeps only a fresh local token and releases all index keys.
interface Row {
  version: 1
  token: string
  ids: string[]
  json: string | null
}

export type Slot = { token: string | null; json: null } | { token: string; json: string; campaign: Campaign }

function corrupt(): never {
  throw new CampaignError('corrupt', 'Damaged campaign record. Preserve the original and recover its JSON if available.')
}

function readSlot(id: string, cursor: IDBCursorWithValue | null): Slot {
  if (!cursor) return { token: null, json: null }
  const row: unknown = cursor.value
  if (!isRecord(row)) corrupt()
  if (Number.isSafeInteger(row.version) && row.version !== 1) {
    throw new CampaignError('unsupported', 'This campaign record requires a different client.')
  }
  if (row.version !== 1 || Object.keys(row).length !== 4 || typeof row.token !== 'string' || !row.token
    || !Array.isArray(row.ids)) corrupt()
  const { token, json, ids } = row
  if (json === null && ids.length === 0) return { token, json }
  if (typeof json !== 'string') corrupt()
  try {
    const campaign = decodeBackup(json)
    const expected = campaignIds(campaign)
    if (campaign.id !== id || expected.length !== ids.length || expected.some((key, i) => ids[i] !== key)) corrupt()
    return { token, json, campaign }
  } catch (error) {
    if (error instanceof CampaignError && error.code === 'unsupported') throw error
    corrupt()
  }
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(campaignDatabase, schema)
    let cancelled = false
    const blocked = () => {
      cancelled = true
      clearTimeout(timer)
      reject(new CampaignError('blocked', 'Close other tabs using campaign storage and try again.'))
    }
    const timer = setTimeout(blocked, 3000)
    request.onblocked = blocked
    request.onupgradeneeded = () => {
      if (cancelled) return request.transaction?.abort()
      const store = request.result.createObjectStore(storeName)
      store.createIndex(indexName, 'ids', { unique: true, multiEntry: true })
    }
    request.onerror = () => { clearTimeout(timer); reject(request.error) }
    request.onsuccess = () => {
      clearTimeout(timer)
      const db = request.result
      if (cancelled) return db.close()
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

// No asynchronous work in the transaction apart from IndexedDB requests.
// Request success (including put) is provisional until the transaction completes.
async function transaction<T>(mode: IDBTransactionMode | 'recovery', work: (store: IDBObjectStore,
  done: (value: T) => void, fail: (error: unknown) => void) => void): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode === 'recovery' ? 'readonly' : mode)
      let result: T
      let failure: unknown
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(failure ?? tx.error ?? new CampaignError('aborted', 'Campaign transaction interrupted. Reload before retrying.'))
      const fail = (error: unknown) => { failure = error; tx.abort() }
      try {
        const store = tx.objectStore(storeName)
        if (mode !== 'recovery') {
          const index = store.index(indexName)
          if (!index.unique || !index.multiEntry || index.keyPath !== 'ids' || store.keyPath !== null) corrupt()
        }
        work(store, value => { result = value }, fail)
      } catch (error) { fail(error) }
    })
  } finally { db.close() }
}

export function keys(): Promise<IDBValidKey[]> {
  return transaction('readonly', (store, done) => {
    const request = store.getAllKeys()
    request.onsuccess = () => done(request.result)
  })
}

export function recoverText(id: string): Promise<string> {
  return transaction('recovery', (store, done, fail) => {
    const request = store.get(id)
    request.onsuccess = () => {
      const row: unknown = request.result
      if (isRecord(row) && typeof row.json === 'string') done(row.json)
      else fail(new CampaignError('not-found', 'No recoverable campaign JSON at this key.'))
    }
  })
}

export function read(id: string, importing?: Campaign): Promise<Slot> {
  return transaction('readonly', (store, done, fail) => {
    const request = store.openCursor(id)
    request.onsuccess = () => {
      try {
        const slot = readSlot(id, request.result)
        if (importing) {
          const index = store.index(indexName)
          const ids = campaignIds(importing)
          for (const key of ids) {
            const owner = index.getKey(key)
            owner.onsuccess = () => {
              if (owner.result !== undefined) fail(new CampaignError('collision', 'A campaign or owned ID is already in use.'))
            }
          }
        }
        done(slot)
      } catch (error) { fail(error) }
    }
  })
}

export function conflict(): never {
  throw new CampaignError('conflict', 'Campaign changed. Keep your draft and reload before deciding how to apply it.')
}

export function commit(id: string, prior: Slot, next: { campaign: Campaign; json: string } | null,
  stillInstalled: () => boolean): Promise<string> {
  return transaction('readwrite', (store, done, fail) => {
    const request = store.openCursor(id)
    request.onsuccess = () => {
      try {
        // Compare the entire validated document (including nested revisions and ownership)
        // and the local token. An identical restore still has a different token.
        const current = readSlot(id, request.result)
        if (current.token !== prior.token || current.json !== prior.json) conflict()
        if (!stillInstalled()) throw new CampaignError('incompatible-system', 'Installed system changed. Check the original pack.')
        const token = crypto.randomUUID()
        const row: Row = { version: 1, token, ids: next ? campaignIds(next.campaign) : [], json: next?.json ?? null }
        store.put(row, id)
        done(token)
      } catch (error) { fail(error) }
    }
  })
}
