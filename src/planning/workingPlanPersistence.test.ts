import { afterEach, describe, expect, it, vi } from 'vitest'
import { planetPacks } from '../data/planetPacks'
import { stockPack } from '../data/stock'
import { createMockProvider } from '../telemetry/fixtures/mockProvider'
import { createTelemetry } from '../telemetry/session'
import { readCampaignTime, type CampaignClock } from '../utils/campaignTime'
import fixtures from './fixtures/v1.3.0.json'
import { inspectPlan, sourceOf } from './namedPlans'
import { selectSignalTime, signalInspectionTime } from './signalTime'
import { captureWorkingDraft, validatePlanningSnapshot, type WorkingPlanningDraft } from './snapshots'
import { defaultMission, defaultRadio } from './state'
import { createPlanningStore } from './store'
import { sameWorkingRevision, type WorkingRead, type WorkingRepository } from './workingPlanDatabase'
import { createWorkingPlanPersistence, type WorkingStatus } from './workingPlanPersistence'

const empty: WorkingRead = { present: false, revision: null, value: undefined }
let revision = 0

function record(draft: WorkingPlanningDraft | null): WorkingRead {
  const token = String(++revision)
  return { present: true, revision: token, value: { version: 1, revision: token, createdAt: 1, updatedAt: 1, draft } }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

async function draft(pack = stockPack, reserve = 0) {
  const result = await captureWorkingDraft({ mission: { ...defaultMission(pack, true), redundancy: reserve } })
  if (result.status !== 'valid') throw new Error(JSON.stringify(result.issues))
  return result.value
}

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const close of cleanups.splice(0)) close()
})

function fixture(initial = empty, overrides: Partial<Parameters<typeof createWorkingPlanPersistence>[0]> = {}) {
  let entry = initial
  let latest: WorkingStatus | undefined
  const repo: WorkingRepository = {
    read: vi.fn(async () => entry),
    write: vi.fn<WorkingRepository['write']>(async (expected, saved) => {
      if (!sameWorkingRevision(expected, entry)) return { status: 'conflict', entry }
      entry = record(saved)
      return { status: 'saved', entry }
    }),
    close: vi.fn(),
  }
  const mission = defaultMission(stockPack, true)
  const store = createPlanningStore({ mission })
  const notified = vi.fn()
  const controller = createWorkingPlanPersistence({
    store, open: async () => repo, activePack: () => undefined, installedPack: () => undefined,
    onStatus: next => { latest = next }, onSaved: notified,
    ...overrides,
  })
  cleanups.push(controller.close)
  return {
    repo, store, controller, notified, status: () => latest,
    edit: (reserve: number) => store.change('mission', previous => ({ ...previous, redundancy: reserve }), mission, 'commit'),
    remote: (next: WorkingRead) => { entry = next },
  }
}

describe('working plan coordination', () => {
  it('can recheck an attachment source without writing or loading another tab’s edits', async () => {
    const { store, repo, controller, remote } = fixture(record(await draft()))
    await controller.start()
    const reviewed = store.getState()
    expect(await controller.verifyWorkingSource()).toBe(true)
    remote(record(await draft(stockPack, 25)))
    expect(await controller.verifyWorkingSource()).toBe(false)
    expect(store.getState()).toBe(reviewed)
    expect(repo.write).not.toHaveBeenCalled()
  })

  it('fails closed if the source cannot be read at confirmation', async () => {
    const { repo, controller } = fixture()
    await controller.start()
    vi.mocked(repo.read).mockRejectedValueOnce(new DOMException('Denied', 'SecurityError'))
    expect(await controller.verifyWorkingSource()).toBe(false)
    expect(repo.write).not.toHaveBeenCalled()
  })

  it.each(planetPacks)('hydrates $id before saving and never initializes missing slices', async pack => {
    const saved = await draft(pack)
    const { store, repo, controller, status } = fixture(record(saved))
    await controller.start()
    expect(status()?.kind).toBe('saved')
    expect(store.getState()).toEqual({ mission: saved.inputs.mission })
    expect(repo.write).not.toHaveBeenCalled()
  })

  it('publishes a first visit once without scheduling autosave or overwriting edits', async () => {
    const { store, repo, controller, notified } = fixture()
    await controller.start()
    const published = vi.fn()
    cleanups.push(store.subscribe(published))
    const defaults = defaultRadio('stock')
    store.visit('radio', defaults)
    store.visit('radio', defaults)
    await controller.settled()
    expect(published).toHaveBeenCalledExactlyOnceWith('visit')
    expect(repo.write).not.toHaveBeenCalled()
    expect(notified).not.toHaveBeenCalled()
    store.change('radio', radio => ({ ...radio, rangeMultiplier: '0' }), defaults)
    store.visit('radio', defaults)
    expect(store.getState().radio?.rangeMultiplier).toBe('0')
    // A real edit still goes through normal validation and persistence.
    store.change('radio', radio => ({ ...radio, rangeMultiplier: '1.2' }), defaults)
    await controller.settled()
    expect(repo.write).toHaveBeenCalledOnce()
  })

  it('closes a repository that finishes opening after its owner unmounts', async () => {
    const pending = deferred<WorkingRepository>()
    const open = vi.fn(() => pending.promise)
    const { controller, repo, status } = fixture(empty, { open })
    const startup = controller.start()
    await vi.waitFor(() => expect(open).toHaveBeenCalledOnce())
    controller.close()
    pending.resolve(repo)
    await startup
    expect(repo.close).toHaveBeenCalledOnce()
    expect(repo.read).not.toHaveBeenCalled()
    expect(status()).toBeUndefined()
  })

  it('cancels a debounced edit and stops observing the store on cleanup', async () => {
    const { controller, store, repo, edit, notified } = fixture()
    await controller.start()
    vi.useFakeTimers()
    try {
      const mission = store.getState().mission
      store.change('mission', previous => ({ ...previous, redundancy: 5 }), mission, 'edit')
      expect(vi.getTimerCount()).toBe(1)
      controller.close()
      expect(vi.getTimerCount()).toBe(0)
      edit(10)
      await vi.runAllTimersAsync()
      expect(repo.write).not.toHaveBeenCalled()
      expect(notified).not.toHaveBeenCalled()
    } finally { vi.useRealTimers() }
  })

  it('holds writes until startup and keeps intervening edits while a saved record is validated', async () => {
    const gate = deferred<boolean>()
    const { controller, repo, store, status, edit } = fixture(record(await draft(stockPack, 25)), {
      validate: async (...args) => { await gate.promise; return validatePlanningSnapshot(...args) },
    })
    const startup = controller.start()
    await vi.waitFor(() => expect(repo.read).toHaveBeenCalledTimes(1))
    edit(10)
    gate.resolve(true)
    await startup
    expect(store.getState().mission.redundancy).toBe(10)
    expect(repo.write).not.toHaveBeenCalled()
    expect(status()?.kind).toBe('conflict')
  })

  it('lets an incoming-plan decision supersede an earlier restore', async () => {
    const pending = deferred<boolean>()
    const checked = vi.fn(async (...args: Parameters<typeof validatePlanningSnapshot>) => {
      await pending.promise
      return validatePlanningSnapshot(...args)
    })
    const { controller, store, repo, status } = fixture(record(await draft(stockPack, 30)), { validate: checked })
    const first = controller.start()
    await vi.waitFor(() => expect(checked).toHaveBeenCalled())
    await controller.start('keep-current')
    pending.resolve(true)
    await first
    expect(status()?.kind).toBe('conflict')
    expect(store.getState().mission.redundancy).toBe(0)
    expect(repo.write).not.toHaveBeenCalled()
  })

  it('keeps the working source outside inputs and waits for transaction completion', async () => {
    const source = { name: 'Landing', id: 'named', revision: 'original' }
    const { controller, repo, notified } = fixture()
    await controller.start()
    const gate = deferred<boolean>()
    const write = repo.write
    vi.spyOn(repo, 'write').mockImplementationOnce(async (...args) => { await gate.promise; return write(...args) })
    controller.associate(source)
    expect(controller.getStatus().kind).toBe('pending')
    await vi.waitFor(() => expect(repo.write).toHaveBeenCalledWith(empty, expect.objectContaining({ kind: 'ksp-deltav-working' }), source))
    expect(notified).not.toHaveBeenCalled()
    gate.resolve(true)
    await vi.waitFor(() => expect(controller.getStatus().kind).toBe('saved'))
    expect(controller.getSource()).toEqual(source)
  })

  it('never grants working write authority by opening or saving a named copy', async () => {
    const { controller, remote, repo, store } = fixture()
    await controller.start()
    remote(record(await draft(stockPack, 25)))
    await controller.check()
    const source = { name: 'Landing', id: 'named', revision: 'original' }
    controller.replace({ mission: defaultMission(stockPack, true) }, undefined, source)
    controller.associate({ ...source, revision: 'updated' })
    controller.flush()
    expect(controller.getStatus().kind).toBe('conflict')
    expect(store.getState().mission.redundancy).toBe(0)
    expect(repo.write).not.toHaveBeenCalled()
    await controller.load()
    expect(controller.getSource()).toBeUndefined()
    expect(store.getState().mission.redundancy).toBe(25)
  })

  it('skips an obsolete detached capture and writes the latest edit', async () => {
    const gate = deferred<boolean>()
    const capture = vi.fn<typeof captureWorkingDraft>()
      .mockImplementationOnce(async (...args) => {
        const detached = captureWorkingDraft(...args)
        await gate.promise
        return detached
      }).mockImplementation(captureWorkingDraft)
    const { controller, repo, edit, notified } = fixture(empty, { capture })
    await controller.start()
    expect(repo.write).not.toHaveBeenCalled()
    edit(5)
    edit(15)
    expect(notified).not.toHaveBeenCalled()
    gate.resolve(true)
    await vi.waitFor(() => expect(notified).toHaveBeenCalledTimes(1))
    expect(repo.write).toHaveBeenCalledExactlyOnceWith(empty, expect.objectContaining({ inputs: expect.objectContaining({
      mission: expect.objectContaining({ redundancy: 15 }),
    }) }))
  })

  it('serializes a pending transaction and acknowledges only a committed write', async () => {
    const gate = deferred<boolean>()
    const { controller, repo, edit, notified } = fixture()
    const write = repo.write
    vi.spyOn(repo, 'write').mockImplementationOnce(async (...args) => { await gate.promise; return write(...args) })
    await controller.start()
    edit(5)
    await vi.waitFor(() => expect(repo.write).toHaveBeenCalledTimes(1))
    edit(10)
    expect(notified).not.toHaveBeenCalled()
    gate.resolve(true)
    await vi.waitFor(() => expect(notified).toHaveBeenCalledTimes(2))
    expect((await repo.read()).value).toMatchObject({ draft: { inputs: { mission: { redundancy: 10 } } } })
  })

  it('protects against a stale capture after the durable record was replaced with a tombstone', async () => {
    const gate = deferred<boolean>()
    const { controller, edit, remote, repo, status, store, notified } = fixture(record(await draft()), {
      capture: async (...args) => { await gate.promise; return captureWorkingDraft(...args) },
    })
    await controller.start()
    edit(20)
    const deleted = record(null)
    remote(deleted)
    gate.resolve(true)
    await vi.waitFor(() => expect(status()).toEqual({ kind: 'conflict', canLoad: false }))
    expect(store.getState().mission.redundancy).toBe(20)
    expect(await repo.read()).toEqual(deleted)
    expect(notified).not.toHaveBeenCalled()
  })

  it.each([
    { target: 'removed', dirty: false },
    { target: 'removed', dirty: true },
    { target: 'tombstoned', dirty: false },
    { target: 'tombstoned', dirty: true },
  ])('keeps the in-memory plan when a load target is $target (dirty=$dirty)', async ({ target, dirty }) => {
    const { controller, edit, remote, repo, status, store, notified } = fixture(record(await draft(stockPack, 10)))
    await controller.start()
    remote(record(await draft(stockPack, 30)))
    await controller.check()
    expect(status()).toEqual({ kind: 'conflict', canLoad: true })
    if (dirty) edit(20)
    const missing = target === 'removed' ? empty : record(null)
    remote(missing)

    await controller.load()
    expect(store.getState().mission.redundancy).toBe(dirty ? 20 : 10)
    if (!dirty) edit(25)
    controller.flush()
    expect(await repo.read()).toEqual(missing)
    expect(repo.write).not.toHaveBeenCalled()
    expect(notified).not.toHaveBeenCalled()
    expect(status()).toEqual({ kind: 'conflict', canLoad: false })

    controller.keep()
    await vi.waitFor(() => expect(notified).toHaveBeenCalledTimes(1))
    expect(repo.write).toHaveBeenCalledExactlyOnceWith(missing, expect.objectContaining({
      inputs: expect.objectContaining({ mission: expect.objectContaining({ redundancy: dirty ? 20 : 25 }) }),
    }))
  })

  it.each(['validation', 'verification read'])('requires a decision after a transient startup %s failure', async step => {
    const baseline = record(await draft(stockPack, 30))
    const error = new DOMException('temporary failure', 'InvalidStateError')
    const validate = vi.fn(validatePlanningSnapshot)
    const { controller, edit, repo, status, store, notified } = fixture(baseline, { validate })
    if (step === 'validation') validate.mockRejectedValueOnce(error)
    else vi.mocked(repo.read).mockResolvedValueOnce(baseline).mockRejectedValueOnce(error)
    await controller.start()
    expect(status()).toEqual({ kind: 'warning', problem: 'unavailable' })
    edit(20)

    await controller.retry()
    expect(store.getState().mission.redundancy).toBe(20)
    expect(await repo.read()).toEqual(baseline)
    expect(repo.write).not.toHaveBeenCalled()
    expect(notified).not.toHaveBeenCalled()
    expect(status()).toEqual({ kind: 'conflict', canLoad: true })

    await controller.load()
    expect(store.getState().mission.redundancy).toBe(30)
    expect(status()).toEqual({ kind: 'saved' })
    expect(repo.write).not.toHaveBeenCalled()
  })

  it('can retry a lost connection against a previously hydrated revision', async () => {
    const baseline = record(await draft(stockPack, 10))
    const { controller, edit, repo, status, notified } = fixture(baseline)
    vi.mocked(repo.write).mockRejectedValueOnce(new DOMException('connection closed', 'InvalidStateError'))
    await controller.start()
    edit(20)
    await vi.waitFor(() => expect(status()).toEqual({ kind: 'warning', problem: 'unavailable' }))
    expect(await repo.read()).toEqual(baseline)
    await controller.retry()
    await vi.waitFor(() => expect(notified).toHaveBeenCalledTimes(1))
    expect((await repo.read()).value).toMatchObject({ draft: { inputs: { mission: { redundancy: 20 } } } })
  })

  it.each(['QuotaExceededError', 'AbortError'])('keeps the previous revision through %s and permits retry', async name => {
    const baseline = record(await draft())
    const { controller, repo, edit, status, notified } = fixture(baseline)
    vi.spyOn(repo, 'write').mockRejectedValueOnce(new DOMException('test', name))
    await controller.start()
    edit(25)
    await vi.waitFor(() => expect(status()?.kind).toBe('warning'))
    expect(await repo.read()).toEqual(baseline)
    expect(notified).not.toHaveBeenCalled()
    controller.retry()
    await vi.waitFor(() => expect(notified).toHaveBeenCalledTimes(1))
    expect((await repo.read()).value).toMatchObject({ draft: { inputs: { mission: { redundancy: 25 } } } })
  })
})

describe('incoming plan gate', () => {
  it('hydrates behind the gate and commits only the accepted unnamed copy', async () => {
    const before = record(await draft(stockPack, 25))
    const { controller, store, repo, edit } = fixture(before)
    controller.preview(true)
    await controller.start()
    expect(store.getState().mission.redundancy).toBe(25)
    edit(30)
    controller.flush()
    expect(repo.write).not.toHaveBeenCalled()
    expect(await controller.verifyPreview()).toBe(true)
    controller.replace({ mission: defaultMission(stockPack, true) })
    controller.preview(false)
    expect(await controller.settled()).toBe(true)
    expect(repo.write).toHaveBeenCalledExactlyOnceWith(before, await draft(stockPack))
  })

  it('rechecks the durable revision and never authorizes a conflict or unreadable record', async () => {
    const { controller, repo, remote, edit } = fixture(record(await draft()))
    await controller.start()
    controller.preview(true)
    edit(20)
    remote(record(null))
    expect(await controller.verifyPreview()).toBe(false)
    controller.preview(false)
    expect(controller.getStatus()).toMatchObject({ kind: 'conflict' })
    expect(repo.write).not.toHaveBeenCalled()
    const bad = fixture({ present: true, revision: null, value: {} })
    bad.controller.preview(true)
    await bad.controller.start()
    expect(await bad.controller.verifyPreview()).toBe(false)
    bad.controller.preview(false)
    expect(bad.repo.write).not.toHaveBeenCalled()
  })

  it('holds a delayed capture and resumes a pending edit on dismissal', async () => {
    const gate = deferred<boolean>()
    const { controller, repo, edit } = fixture(empty, { capture: async state => {
      await gate.promise
      return captureWorkingDraft(state)
    } })
    await controller.start()
    edit(15)
    controller.preview(true)
    gate.resolve(true)
    await controller.verifyPreview()
    expect(repo.write).not.toHaveBeenCalled()
    controller.preview(false)
    expect(await controller.settled()).toBe(true)
    expect(repo.write).toHaveBeenCalledExactlyOnceWith(empty, await draft(stockPack, 15))
  })
})

describe('cross-tab preview recovery', () => {
  it('revalidates a clean baseline but requires fresh acceptance on a last-moment change', async () => {
    const { controller, remote, store, repo } = fixture()
    controller.preview(true)
    await controller.start()
    remote(record(await draft(stockPack, 10)))
    await controller.check()
    expect(store.getState().mission.redundancy).toBe(10)
    const next = record(await draft(stockPack, 20))
    remote(next)
    expect(await controller.verifyPreview()).toBe(false)
    expect(store.getState().mission.redundancy).toBe(20)
    expect(repo.write).not.toHaveBeenCalled()
    expect(await controller.verifyPreview()).toBe(true)
    controller.replace({ mission: defaultMission(stockPack, true) })
    controller.preview(false)
    expect(await controller.settled()).toBe(true)
    expect(repo.write).toHaveBeenCalledExactlyOnceWith(next, await draft())
  })

  it('keeps the transactional check when a writer wins after final verification', async () => {
    const before = record(await draft())
    const { controller, remote, repo, store } = fixture(before)
    await controller.start()
    controller.preview(true)
    expect(await controller.verifyPreview()).toBe(true)
    controller.replace({ mission: { ...defaultMission(stockPack, true), redundancy: 25 } })
    const newer = record(await draft(stockPack, 40))
    remote(newer)
    controller.preview(false)
    expect(await controller.settled()).toBe(false)
    expect(controller.getStatus()).toEqual({ kind: 'conflict', canLoad: true })
    expect(repo.write).toHaveBeenCalledExactlyOnceWith(before, await draft(stockPack, 25))
    expect(await repo.read()).toEqual(newer)
    expect(store.getState().mission.redundancy).toBe(25)
  })

  it('does not replace edits during refresh or implicitly save over a changed revision', async () => {
    const gate = deferred<boolean>()
    const { controller, remote, store, repo, edit } = fixture(empty, {
      validate: async (...args) => { await gate.promise; return validatePlanningSnapshot(...args) },
    })
    await controller.start()
    controller.preview(true)
    const newer = record(await draft(stockPack, 10))
    remote(newer)
    const checking = controller.check()
    await vi.waitFor(() => expect(repo.read).toHaveBeenCalledTimes(3))
    edit(30)
    gate.resolve(true)
    await checking
    expect(store.getState().mission.redundancy).toBe(30)
    expect(await controller.verifyPreview()).toBe(false)
    expect(repo.write).not.toHaveBeenCalled()
    remote(record(await draft(stockPack, 40)))
    controller.keep()
    expect(await controller.settled()).toBe(false)
    expect(controller.getStatus()).toEqual({ kind: 'conflict', canLoad: true })
    expect(repo.write).toHaveBeenCalledExactlyOnceWith(newer, await draft(stockPack, 30))
    await controller.load()
    expect(store.getState().mission.redundancy).toBe(40)
    expect(await controller.verifyPreview()).toBe(true)
  })

  it('does not transfer permission to the incoming plan after a failed explicit replacement', async () => {
    const { controller, remote, repo, edit } = fixture()
    await controller.start()
    controller.preview(true)
    edit(20)
    remote(record(await draft()))
    await controller.check()
    vi.mocked(repo.write).mockRejectedValueOnce(new DOMException('Full', 'QuotaExceededError'))
    controller.keep()
    expect(await controller.settled()).toBe(false)
    expect(await controller.verifyPreview()).toBe(false)
    controller.preview(false)
    expect(repo.write).toHaveBeenCalledTimes(1)
  })

  it('keeps recovery for invalid revisions and never recreates missing records', async () => {
    const { controller, remote, repo } = fixture(record(await draft()))
    await controller.start()
    controller.preview(true)
    remote({ present: true, revision: null, value: {} })
    await controller.check()
    expect(controller.getStatus()).toMatchObject({ kind: 'recovery' })
    expect(await controller.verifyPreview()).toBe(false)
    remote(record(null))
    await controller.check()
    expect(controller.getStatus()).toEqual({ kind: 'conflict', canLoad: false })
    expect(await controller.verifyPreview()).toBe(false)
    controller.preview(false)
    expect(repo.write).not.toHaveBeenCalled()
  })
})

describe('telemetry isolation at the autosave boundary', () => {
  it('leaves unopened slices and revisions alone, including during replacement, edits and loss', async () => {
    const named = await inspectPlan(structuredClone(fixtures.named), () => undefined)
    if (!named.state) throw new Error('Missing fixture')
    const original = record(named.record.draft)
    const { store, controller, repo, notified, edit } = fixture(original)
    await controller.start()
    const initial = store.getState()
    const publication = vi.fn()
    cleanups.push(store.subscribe(publication))

    const mock = createMockProvider()
    const telemetry = createTelemetry(mock.provider, initial.mission.packId, 1000, () => 0)
    const live: CampaignClock = { source: 'live', read: telemetry.read }
    const manual: CampaignClock = { source: 'manual', utS: 0 }
    const deliver = async (utS: number) => {
      const reading = telemetry.observe()
      mock.pending.deliver(utS)
      await reading
    }
    await telemetry.connect()
    telemetry.selectVessel('7')
    for (let i = 0; i < 50; i++) {
      await deliver(i + .125)
      expect(readCampaignTime(live)).toMatchObject({ status: 'fresh', utS: i + .125 })
    }
    expect(store.getState()).toBe(initial)
    expect(initial).toEqual({ mission: named.state.mission })
    expect(publication).not.toHaveBeenCalled()
    expect(await controller.settled()).toBe(true)
    expect(repo.write).not.toHaveBeenCalled()
    expect(notified).not.toHaveBeenCalled()
    expect(await repo.read()).toEqual(original)

    const restored = await validatePlanningSnapshot(fixtures.working.draft)
    if (restored.status !== 'valid') throw new Error('Missing fixture')
    const source = sourceOf(named.record)
    controller.replace(restored.value, undefined, source)
    await deliver(50)
    await controller.settled()
    expect(repo.write).toHaveBeenCalledExactlyOnceWith(original, fixtures.working.draft, source)
    const before = telemetry.read()
    expect(readCampaignTime({ source: 'manual', utS: NaN })).toEqual({ source: 'manual', status: 'invalid' })
    expect(readCampaignTime(manual)).toMatchObject({ utS: 0 })
    manual.utS = -12.125
    expect(readCampaignTime(manual)).toMatchObject({ utS: -12.125 })
    const signals = store.getState().signals!
    store.change('signals', previous => selectSignalTime(previous, '123.456', 'navigate'), signals)
    expect(telemetry.read()).toEqual(before)
    await deliver(1e9)
    expect(await controller.settled()).toBe(true)
    expect(repo.write).toHaveBeenCalledTimes(2)
    const saved = await repo.read()
    const inspected = store.getState()
    expect(signalInspectionTime(inspected.signals!)).toMatchObject({ selectedUT: 123.456, sweepUT: 0 })
    expect(saved.value).toMatchObject({ draft: { inputs: { signals: { ut: '123.456', windowUT: '0' } } } })
    expect(readCampaignTime(manual)).toMatchObject({ utS: -12.125 })
    expect(readCampaignTime(live)).toMatchObject({ utS: 1e9 })
    mock.onLoss!('disconnected')
    expect(readCampaignTime(live)).toEqual({ source: 'live', status: 'disconnected' })
    expect(store.getState()).toBe(inspected)
    expect(await repo.read()).toEqual(saved)
    edit(20)
    expect(await controller.settled()).toBe(true)
    expect(repo.write).toHaveBeenCalledTimes(3)
    expect(notified).toHaveBeenCalledTimes(3)
    expect((await repo.read()).value).toMatchObject({ draft: { inputs: { mission: { redundancy: 20 } } } })
    expect(named.record).toEqual(fixtures.named)
  })

  it('invalidates incompatible data on a pack switch with only the normal planning write', async () => {
    const { store, controller, repo } = fixture()
    await controller.start()
    const mock = createMockProvider()
    const telemetry = createTelemetry(mock.provider, 'stock', 1000, () => 0)
    await telemetry.connect()
    cleanups.push(store.subscribe(() => telemetry.changeSystem(store.getState().mission.packId)))
    const read = telemetry.observe()
    mock.pending.deliver(10)
    await read
    expect(telemetry.read().status).toBe('fresh')
    const late = telemetry.observe()
    const request = mock.pending
    const rss = planetPacks.find(pack => pack.id === 'rss')!
    const mission = { ...defaultMission(rss, true), redundancy: 17 }
    store.switchPack(mission)
    request.deliver(11)
    await late
    await controller.settled()
    expect(telemetry.read()).toEqual({ status: 'unavailable', reason: 'incompatible' })
    expect(store.getState()).toEqual({ mission })
    expect(repo.write).toHaveBeenCalledExactlyOnceWith(empty, await draft(rss, 17))
  })

  it('keeps a future working snapshot behind the recovery gate', async () => {
    const value = { ...fixtures.working, draft: { ...fixtures.working.draft, version: 42 } }
    const future = { present: true, revision: value.revision, value }
    const { controller, repo, edit } = fixture(structuredClone(future))
    await controller.start()
    expect(controller.getStatus()).toMatchObject({ kind: 'recovery', problem: 'unsupported' })
    edit(30)
    await controller.settled()
    expect(repo.write).not.toHaveBeenCalled()
    expect(await repo.read()).toEqual(future)
  })
})
