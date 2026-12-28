import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTelemetry } from '../session'
import type { Inventory, Observation } from '../provider'
import { recognizeProfile } from './profiles'
import { checkTarget, gameSocket } from './policy'
import { createDirectProvider, type Reply, type Request } from './provider'

const origin = 'http://127.0.0.1:4179'
const inventory: Inventory = {
  systemId: 'stock', sessionId: 'test',
  bodies: [{ id: 'sun', name: 'Sun', parentId: null }],
  vessels: Array.from({ length: 6 }, (_, index) => ({ id: 'test/' + index, name: 'Twin' })),
  capabilities: { bodyPosition: true, velocity: true, vesselPosition: true, maxVessels: 5 },
}
const ids = inventory.vessels.slice(0, 5).map(v => v.id)
const point = (id: string) => ({ id, positionM: { x: 1, y: 2, z: 3 } })
function sample(selected: string[]): Observation {
  return { systemId: 'stock', sessionId: 'test', fromUT: -.125, utS: -.125, positions: {
    bodies: [point('sun')], vessels: selected.map(point),
    frame: { originBodyId: 'sun', handedness: 'right', rotating: false, orientation: 'D, D × N, N',
      basis: { direction: [1, 0, 0], north: [0, 1, 0] } },
  } }
}

const workers: FakeWorker[] = []
class FakeWorker {
  readonly url: string
  constructor(url: string) { this.url = url; workers.push(this) }
  onmessage?: (message: { data: Reply }) => void
  terminate = vi.fn()
  postMessage = vi.fn<(request: Request) => void>()
  send(data: Reply) { this.onmessage?.({ data }) }
}

async function opened(detailed = 5) {
  const owner = createTelemetry(createDirectProvider(false, { detailed }), 'stock', 3000)
  expect(workers).toHaveLength(0)
  const pending = owner.connect()
  const worker = workers[0]!
  expect(worker.postMessage).toHaveBeenCalledWith({ kind: 'open', fixture: false, protocol: 2, expectedSystemId: 'stock' })
  for (const phase of ['awaiting-approval', 'verifying'] as const) {
    worker.send({ kind: 'progress', phase })
    expect(owner.read().status).toBe(phase)
  }
  worker.send({ kind: 'inventory', inventory })
  await pending
  return { owner, worker }
}

describe('direct kRPC owner', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('Worker', FakeWorker)
    vi.stubGlobal('location', { origin })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    workers.length = 0
  })

  it('binds auto-recognition to one reviewed system, calendar and frame until invalidated', async () => {
    const target = 'opm+kcalbeloh:0.1:wh'
    const changed = 'opm+kcalbeloh:1:wh'
    const verified: Inventory = {
      ...inventory, systemId: target, calendar: 'kerbin', vessels: [],
      coverage: { complete: true, vesselLimit: 1000, bodyLimit: 256 },
      bodies: [...inventory.bodies, ...Array.from({ length: 64 }, (_, i) =>
        ({ id: 'b' + i, parentId: 'sun', name: 'b' + i }))],
    }
    const owner = createTelemetry(createDirectProvider(false, {}, 3), recognizeProfile, 3000)
    async function open(data = verified) {
      const connected = owner.connect()
      const worker = workers.at(-1)!
      worker.send({ kind: 'inventory', inventory: data })
      await connected
      return worker
    }
    for (const bad of [{ systemId: 'unknown' }, { calendar: 'earth' as const }, { bodies: inventory.bodies }]) {
      await open({ ...verified, ...bad })
      expect(owner.read()).toEqual({ status: 'unavailable', reason: 'incompatible' })
    }
    const worker = await open()
    expect(owner.read()).toMatchObject({ status: 'waiting', session: { systemId: target } })
    const clock = { sessionId: 'test', systemId: target, utS: 1, fromUT: 1, kind: 'clock' as const }
    const observation = owner.observe()
    worker.send({ kind: 'sample', sample: clock })
    await observation
    expect(owner.read().status).toBe('fresh')
    const second = owner.observe()
    worker.send({ kind: 'sample', sample: { ...clock, systemId: changed } })
    await second
    expect(owner.read()).toEqual({ status: 'unavailable', reason: 'incompatible' })
    const next = await open()
    expect(owner.selectVessels([])).toBe(true)
    const third = owner.observe()
    const { frame } = sample([]).positions!
    next.send({ kind: 'sample', sample: { ...clock, kind: 'bodies',
      positions: { frame: { ...frame, systemId: changed }, bodies: verified.bodies.map(({ id }) => point(id)) } } })
    await third
    expect(owner.read()).toEqual({ status: 'unavailable', reason: 'invalid' })
    for (const bad of [{ utS: 2.001 }, { kind: 'analysis' as const }, { positions: sample([]).positions }]) {
      const current = await open()
      const read = owner.observe()
      current.send({ kind: 'sample', sample: { ...clock, ...bad } })
      await read
      expect(owner.read()).toEqual({ status: 'unavailable', reason: 'invalid' })
    }
    await open()
    owner.changeSystem(changed)
    expect(owner.read()).toEqual({ status: 'unavailable', reason: 'incompatible' })
  })

  it('drains explicit cancellation without publishing a bracket or dispatching a replacement', async () => {
    const { owner, worker } = await opened()
    const old = owner.observe()
    owner.clearSamples()
    owner.clearSamples()
    expect(worker.postMessage).toHaveBeenLastCalledWith({ kind: 'cancel' })
    expect(worker.postMessage).toHaveBeenCalledTimes(3)
    worker.send({ kind: 'cancelled' })
    await old
    expect(owner.read().status).toBe('waiting')
    vi.advanceTimersByTime(6000)
    expect(worker.postMessage).toHaveBeenCalledTimes(3)
    const next = owner.observe()
    worker.send({ kind: 'sample', sentAt: performance.timeOrigin + performance.now() - 3,
      sample: { sessionId: 'test', systemId: 'stock', fromUT: 0, utS: 0,
        diagnostics: { residuals: [], durationMs: 2, calls: 7, timings: { dispatch: 2 } } } })
    await next
    expect(owner.read()).toMatchObject({ status: 'fresh', observation: {
      diagnostics: { timings: { dispatch: 2, delivery: 3 } },
    } })
    owner.disconnect()
  })

  it('limits the game to its exact HTTP origin and reserves the HTTPS probe for fixtures', () => {
    checkTarget(origin, gameSocket, false)
    checkTarget('https://127.0.0.1:4180', 'ws://127.0.0.1:50011/', true)
    expect(() => checkTarget('https://127.0.0.1:4180', gameSocket, false)).toThrow('refused')
    for (const url of ['ws://localhost:50001/', 'ws://127.0.0.1:50011/', 'ws://user@127.0.0.1:50001/',
      'ws://192.168.1.1:50001/', 'wss://example.org/', gameSocket + '?key=', gameSocket + 'rpc']) {
      expect(() => checkTarget(origin, url, false)).toThrow('refused')
    }
    expect(() => checkTarget('https://ksp.antoniotoni.com', gameSocket, false)).toThrow('refused')
  })

  it('bounds the selected set, drops superseded batches, ages from request start and cancels in-flight work', async () => {
    const { owner, worker } = await opened()
    expect(owner.selectVessels([...ids, 'test/5'])).toBe(false)
    expect(owner.selectVessels(['test/0', 'test/0'])).toBe(false)
    expect(owner.selectVessels(['Twin'])).toBe(false)
    const selection = [...ids]
    expect(owner.selectVessels(selection)).toBe(true)
    selection.reverse()
    const old = owner.observe()
    await owner.observe()
    expect(worker.postMessage).toHaveBeenCalledTimes(2)
    expect(worker.postMessage).toHaveBeenLastCalledWith({ kind: 'observe', ids, mode: 'detailed', sentAt: expect.any(Number) })
    owner.selectVessel(null)
    owner.selectVessels(ids)
    worker.send({ kind: 'sample', sample: sample(ids) })
    await old
    expect(owner.read().status).toBe('waiting')
    const fresh = owner.observe()
    vi.advanceTimersByTime(2999)
    worker.send({ kind: 'sample', sample: sample(ids) })
    await fresh
    expect(owner.read()).toMatchObject({ status: 'fresh', ageMs: 2999, observation: sample(ids) })
    vi.advanceTimersByTime(1)
    expect(owner.read().status).toBe('stale')
    expect(owner.read()).not.toHaveProperty('observation')
    const late = owner.observe()
    owner.disconnect()
    worker.send({ kind: 'sample', sample: sample(ids) })
    await late
    expect(owner.read().status).toBe('disconnected')
    worker.send({ kind: 'closed' })
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['rotating', 'origin', 'missing', 'wrong-order', 'left-handed'] as const)('rejects %s batches', async problem => {
    const { owner, worker } = await opened()
    owner.selectVessels(ids)
    const read = owner.observe()
    const data = sample(ids)
    const positions = data.positions!
    const frame = positions.frame
    worker.send({ kind: 'sample', sample: { ...data, positions: { ...positions,
      frame: { ...frame, rotating: problem === 'rotating', originBodyId: problem === 'origin' ? 'missing' : 'sun',
        handedness: problem === 'left-handed' ? 'left' : 'right' },
      vessels: problem === 'missing' ? [] : problem === 'wrong-order' ? positions.vessels!.toReversed() : positions.vessels,
    } } })
    await read
    expect(owner.read()).toEqual({ status: 'unavailable', reason: 'invalid' })
  })

  it.each(['connecting', 'awaiting-approval', 'verifying', 'observation'] as const)('bounds %s and terminates an unresponsive worker', async step => {
    const owner = createTelemetry(createDirectProvider(), 'stock', 3000)
    const connect = owner.connect()
    const worker = workers[0]!
    if (step === 'awaiting-approval' || step === 'verifying') worker.send({ kind: 'progress', phase: step })
    if (step === 'observation') {
      worker.send({ kind: 'inventory', inventory })
      await connect
    }
    const pending = step === 'observation' ? owner.observe() : connect
    vi.advanceTimersByTime(31000)
    await pending
    expect(owner.read()).toEqual({ status: 'unavailable', reason: 'timeout' })
    expect(worker.postMessage).toHaveBeenLastCalledWith({ kind: 'close' })
    vi.advanceTimersByTime(1250)
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(workers).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('supports more than five, allows lower operational caps and bounds a stalled background batch', async () => {
    expect(() => createDirectProvider(false, { background: 51 })).toThrow(RangeError)
    expect(() => createDirectProvider(false, { analysis: 11 })).toThrow(RangeError)
    for (const n of [0, -1, 1.5, 11, 1001, NaN, Infinity]) {
      expect(() => createDirectProvider(false, { detailed: n })).toThrow(RangeError)
    }
    const { owner, worker } = await opened(6)
    const six = inventory.vessels.map(v => v.id)
    expect(owner.selectVessels(six)).toBe(true)
    const read = owner.observe()
    worker.send({ kind: 'sample', sample: sample(six) })
    await read
    expect(owner.read().status).toBe('fresh')
    expect(owner.readAnalysis()).toBeUndefined()
    expect(owner.trackVessels(six)).toBe(true)
    const pending = owner.observeBackground()
    await owner.observe()
    expect(worker.postMessage).toHaveBeenLastCalledWith({ kind: 'observe', ids: six, mode: 'background', sentAt: expect.any(Number) })
    vi.advanceTimersByTime(6000)
    await pending
    expect(owner.readBackground()).toEqual({ status: 'unavailable', reason: 'timeout' })
    expect(owner.read()).not.toHaveProperty('observation')
    vi.advanceTimersByTime(1250)
    expect(worker.terminate).toHaveBeenCalledOnce()
  })

  it('rejects just the group after a verified but excessively wide bracket, then accepts a smaller read', async () => {
    const { owner, worker } = await opened()
    owner.selectVessels(ids)
    const bad = owner.observe()
    worker.send({ kind: 'rejected', report: { fromUT: -2, utS: -1, calls: 141, durationMs: 2600, reason: 'duration' } })
    await bad
    expect(owner.read()).toMatchObject({ status: 'rejected', report: { reason: 'duration' } })
    expect(owner.read()).not.toHaveProperty('observation')
    expect(owner.selectVessel(ids[0]!)).toBe(true)
    const good = owner.observe()
    worker.send({ kind: 'sample', sample: sample([ids[0]!]) })
    await good
    expect(owner.read().status).toBe('fresh')
    expect(workers).toHaveLength(1)
    owner.disconnect()
  })

  it.each([2, 3] as const)('closes the old worker before protocol %i reconnect and never retries on loss', async protocol => {
    const provider = createDirectProvider(false, {}, protocol)
    const owner = createTelemetry(provider, 'stock', 3000)
    const first = owner.connect()
    expect(workers[0]!.url).toBe(protocol === 2 ? '/direct-worker.js' : '/direct-worker-v3.js')
    expect(workers[0]!.postMessage).toHaveBeenCalledWith({ kind: 'open', fixture: false, protocol, expectedSystemId: 'stock' })
    const old = workers[0]!.onmessage!
    owner.disconnect()
    await first
    const closed = provider.whenClosed()
    const next = owner.connect()
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
    expect(workers[0]!.terminate).toHaveBeenCalledBefore(workers[1]!.postMessage)
    await closed
    old({ data: { kind: 'inventory', inventory } })
    expect(owner.read().status).toBe('connecting')
    workers[1]!.send({ kind: 'failure', reason: 'lost' })
    await next
    vi.advanceTimersByTime(60000)
    expect(owner.read()).toEqual({ status: 'unavailable', reason: 'lost' })
    expect(workers).toHaveLength(2)
  })
})
