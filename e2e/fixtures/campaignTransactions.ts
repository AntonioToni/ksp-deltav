import { expect, type Locator, type Page } from '@playwright/test'
import { button } from './timeline.ts'

export async function interruptWrite(page: Page, failure: 'quota' | 'denied' | 'abort') {
  await page.evaluate(fault => {
    if (fault === 'denied') {
      const open = indexedDB.open.bind(indexedDB)
      indexedDB.open = (name, version) => {
        if (name === 'ksp-deltav:campaigns') {
          indexedDB.open = open
          throw new DOMException('Denied', 'SecurityError')
        }
        return open(name, version)
      }
      return
    }
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.transaction.db.name !== 'ksp-deltav:campaigns') return put.apply(this, args)
      IDBObjectStore.prototype.put = put
      if (fault === 'quota') throw new DOMException('Full', 'QuotaExceededError')
      // The entire provisional record has been written, but is not yet durable.
      const request = put.apply(this, args)
      request.addEventListener('success', () => this.transaction.abort())
      return request
    }
  }, failure)
}

// Hold one real system digest after the repository's first read. This can
// pause an initial review, or two valid writes just before final staging.
export async function holdDigest(p: Page, trigger: Locator) {
  const gate = await p.evaluateHandle(() => {
    let release!: () => void
    let held = false
    const hold = new Promise<void>(resolve => { release = resolve })
    const digest = crypto.subtle.digest.bind(crypto.subtle)
    crypto.subtle.digest = async (...args) => {
      crypto.subtle.digest = digest
      const value = await digest(...args)
      held = true
      await hold
      return value
    }
    return { release, held: () => held }
  })
  await trigger.click()
  await expect.poll(() => gate.evaluate(value => value.held())).toBe(true)
  return () => gate.evaluate(value => value.release())
}

export async function holdSave(p: Page, submit: Locator) {
  const release = await holdDigest(p, submit)
  await expect(button(p, 'Saving…')).toBeDisabled()
  return release
}

// Queue ordinary reads behind the provisional put to control transaction
// completion independently of input delivery. No fabricated result or timer.
export async function pendingWrite(page: Page, submit: Locator, receipt: Locator) {
  const pending = await page.evaluateHandle(() => {
    const put = IDBObjectStore.prototype.put
    const indices: number[] = []
    const index = () => window.navigation.currentEntry!.index
    const start = index()
    const record = () => indices.push(index())
    window.navigation.addEventListener('currententrychange', record)
    let held = true, puts = 0
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      if (this.transaction.db.name === 'ksp-deltav:campaigns') {
        puts++
        const wait = () => { if (held) this.count().onsuccess = wait }
        wait()
      }
      return request
    }
    return {
      start, indices, puts: () => puts,
      release() {
        held = false
        IDBObjectStore.prototype.put = put
        window.navigation.removeEventListener('currententrychange', record)
      },
    }
  })
  await submit.dblclick()
  await expect.poll(() => pending.evaluate(state => state.puts())).toBe(1)
  await expect(button(page, 'Saving…')).toBeDisabled()
  await expect(button(page, 'Cancel')).toBeDisabled()
  await expect(receipt).toHaveCount(0)
  return pending
}
