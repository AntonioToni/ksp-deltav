import type { Page } from '@playwright/test'
import type { WorkingPlanningDraft } from '../../src/planning/snapshots'

const database = 'ksp-deltav:planning'

export interface StoredDraft { version: number; revision: string; createdAt: number; updatedAt: number; draft: WorkingPlanningDraft }

export function accessWorkingRecord(page: Page, write?: unknown, name = database): Promise<StoredDraft | undefined> {
  return page.evaluate(({ name, write }) => new Promise<StoredDraft | undefined>((resolve, reject) => {
    const request = indexedDB.open(name)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('working')
      request.result.createObjectStore('named', { keyPath: 'id' })
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('working', write === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('working')
      const record = write === undefined ? store.get('current') : store.put(write, 'current')
      tx.oncomplete = () => { db.close(); resolve(record.result as StoredDraft | undefined) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }), { name, write })
}
