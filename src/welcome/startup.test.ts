import { afterEach, expect, it, vi } from 'vitest'
import { stockPack } from '../data/stock'
import { defaultMission } from '../planning/state'
import { createPlanningStore } from '../planning/store'
import { createWorkingPlanPersistence } from '../planning/workingPlanPersistence'
import { startWelcome, watchRestoration } from './startup'
import { beginWelcome } from './owner'

vi.mock('./owner', () => ({ beginWelcome: vi.fn(() => new AbortController()) }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('observes pending edits even when React still sees ready and retires a Strict Mode subscription', async () => {
  vi.stubGlobal('location', new URL('https://example.test/'))
  vi.stubGlobal('history', { state: null })
  vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: { getItem: () => null } }))
  startWelcome()
  const attempt = vi.mocked(beginWelcome).mock.results[0]!.value
  const mission = defaultMission(stockPack, true)
  const store = createPlanningStore({ mission })
  const onStatus = vi.fn()
  const persistence = createWorkingPlanPersistence({
    store, activePack: () => undefined, installedPack: () => undefined,
    open: async () => ({
      read: async () => ({ present: false, value: undefined, revision: null }),
      write: vi.fn(), close: vi.fn(),
    }),
    onStatus, onSaved: vi.fn(),
  })
  const release = watchRestoration(persistence, store)
  release?.()
  watchRestoration(persistence, store)
  try {
    await persistence.start()
    expect(attempt.signal.aborted).toBe(false)
    store.change('mission', value => ({ ...value, redundancy: 42 }), mission)
    expect(persistence.getStatus().kind).toBe('pending')
    expect(onStatus).toHaveBeenLastCalledWith({ kind: 'ready' })
    expect(attempt.signal.aborted).toBe(true)
  } finally { persistence.close() }
})
