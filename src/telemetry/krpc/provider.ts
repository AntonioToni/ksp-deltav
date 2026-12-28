import { intent, type Intent } from './scope'
import { sharedNow, transit } from './timing'
import type { CompatibilityIssue } from './profiles'
import { BatchCancelled, GroupUnavailable, type Rejection, type MapObservation, type GroupMode, type ObservationLimits, type ConnectionLoss, type ConnectionPhase, type Inventory, type Observation, type TelemetryProvider } from '../provider'
import { fixtureLimits, gameLimits, checkTarget, fixtureSocket, gameSocket } from './policy'

export type Request = { kind: 'open'; fixture: boolean; protocol: 2 | 3; expectedSystemId?: string } | { kind: 'close' | 'cancel' } | { kind: 'observe'; sentAt: number; intent?: Intent; mode?: GroupMode; ids: readonly string[] | null }
export interface MetadataIssue {
  stage: 'envelope' | 'catalog' | 'declarations'
  bytes: number
  fields?: number
  services?: number
  methods?: number
}

export type Reply = { kind: 'progress'; phase: ConnectionPhase } | { kind: 'inventory'; inventory: Inventory }
  | { kind: 'cancelled' } | { kind: 'sample'; sample: Observation | MapObservation; sentAt?: number }
  | { kind: 'rejected'; report: Rejection; sentAt?: number } | { kind: 'failure'; reason: ConnectionLoss; issue?: CompatibilityIssue; metadata?: MetadataIssue } | { kind: 'closed' }

type Pending<T> = { resolve: (value: T) => void; reject: (error: Error) => void }

/** Isolate SDK discovery and protocol processing in a fresh dedicated worker.
 * The local build fixes its target independently. Neither plans nor messages
 * carry URLs, procedure names, server errors or client credentials. */
export function createDirectProvider(fixture = false, overrides: Partial<ObservationLimits> = {}, protocol: 2 | 3 = 2,
  onIssue?: (issue: CompatibilityIssue) => void,
  onMetadata?: (reason: ConnectionLoss, metadata: MetadataIssue) => void): TelemetryProvider & { whenClosed(): Promise<void> } {
  if (protocol !== 2 && protocol !== 3) throw new RangeError('Unsupported protocol')
  const maximum = fixture ? fixtureLimits : gameLimits
  const limits = Object.freeze({ ...maximum, ...overrides })
  for (const mode of ['detailed', 'background', 'analysis'] as const) {
    const n = limits[mode]
    if (!Number.isSafeInteger(n) || n < 1 || n > maximum[mode]) throw new RangeError('Invalid observation limit')
  }
  let closing = Promise.resolve()
  let terminatePrevious: (() => void) | undefined
  let worker: Worker | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let loss: ((reason: ConnectionLoss) => void) | undefined
  let opening: Pending<Inventory> | undefined
  let reading: Pending<Observation | MapObservation> | undefined
  let connected: Inventory | undefined
  let generation = 0
  let known: Set<string> | undefined

  function disconnect() {
    clearTimeout(timer)
    const old = worker
    worker = undefined
    known = undefined
    connected = undefined
    loss = undefined
    opening?.reject(new Error('Stopped'))
    reading?.reject(new Error('Stopped'))
    reading = opening = undefined
    if (!old) return
    let closed: () => void
    closing = new Promise<void>(resolve => { closed = resolve })
    terminatePrevious = finish
    const limit = setTimeout(finish, 1250)
    function finish() {
      if (terminatePrevious !== finish) return
      terminatePrevious = undefined
      clearTimeout(limit)
      old!.onmessage = old!.onerror = null
      old!.terminate()
      closed()
    }
    old.onerror = finish
    old.onmessage = ({ data }: MessageEvent<Reply>) => { if (data.kind === 'closed') finish() }
    old.postMessage({ kind: 'close' } satisfies Request)
  }

  function fail(reason: ConnectionLoss) {
    const notify = loss
    disconnect()
    notify?.(reason)
  }

  function deadline(ms: number) {
    clearTimeout(timer)
    timer = setTimeout(() => fail('timeout'), ms)
  }

  async function request(ids: readonly string[] | null, mode: GroupMode, explicit?: Intent) {
    if (!worker || !known || reading || !Object.hasOwn(limits, mode) || ids !== null && (ids.length > limits[mode]
      || new Set(ids).size !== ids.length || ids.some(id => !known!.has(id)))) throw new Error('Unavailable selection')
    const pending = new Promise<Observation | MapObservation>((resolve, reject) => { reading = { resolve, reject } })
    deadline(6000)
    const read = explicit ?? (connected?.configuration ? intent(connected, ++generation, mode, ids) : undefined)
    if (read) generation = read.generation
    worker.postMessage({ kind: 'observe', ids, mode, ...(read && { intent: read }), sentAt: sharedNow() } satisfies Request)
    return pending
  }

  async function observeGroup(ids: readonly string[] | null) {
    const sample = await request(ids, 'detailed')
    if (sample.kind === 'background') throw new Error('Invalid response')
    return sample
  }

  return {
    whenClosed: () => closing,
    observeIntent: read => request(read.ids, read.mode, read),
    observeBatch: (mode, ids) => request(ids, mode),
    cancelBatch: () => { if (reading) worker?.postMessage({ kind: 'cancel' } satisfies Request) },
    id: protocol === 2 ? 'krpc-0.8.0' : 'krpc-0.9.0', source: fixture ? 'synthetic' : 'game', disconnect, observeGroup,
    observe: id => observeGroup(id === null ? null : [id]),
    async connect(onLoss, progress, expectedSystemId) {
      if (worker) throw new Error('Already connected')
      checkTarget(location.origin, fixture ? fixtureSocket : gameSocket, fixture)
      // The page waits for a clean close. Direct callers may request a new
      // connection immediately after disconnect, before the close reply.
      terminatePrevious?.()
      const current = new Worker(protocol === 2 ? '/direct-worker.js' : '/direct-worker-v3.js', { type: 'module' })
      worker = current
      loss = onLoss
      const pending = new Promise<Inventory>((resolve, reject) => { opening = { resolve, reject } })
      deadline(5000)
      current.onerror = event => {
        event.preventDefault()
        if (worker === current) fail('provider-error')
      }
      current.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (worker !== current) return
        if (data.kind === 'failure') {
          if (opening && data.issue) onIssue?.(data.issue)
          if (opening && data.metadata) onMetadata?.(data.reason, data.metadata)
          return fail(data.reason)
        }
        if (data.kind === 'progress' && opening) {
          deadline(data.phase === 'awaiting-approval' ? 20000 : 30000)
          progress?.(data.phase)
        } else if (data.kind === 'inventory' && opening) {
          clearTimeout(timer)
          connected = data.inventory
          known = new Set(data.inventory.vessels.map(v => v.id))
          opening.resolve({ ...data.inventory, capabilities: {
            ...data.inventory.capabilities, limits, maxVessels: limits.detailed,
          } })
          opening = undefined
        } else if (data.kind === 'cancelled' && reading) {
          clearTimeout(timer)
          reading.reject(new BatchCancelled())
          reading = undefined
        } else if (data.kind === 'rejected' && reading) {
          clearTimeout(timer)
          const timings = data.report.timings
          reading.reject(new GroupUnavailable(timings
            ? { ...data.report, timings: { ...timings, delivery: transit(data.sentAt) } } : data.report))
          reading = undefined
        } else if (data.kind === 'sample' && reading) {
          clearTimeout(timer)
          const { diagnostics } = data.sample
          if (diagnostics?.timings) {
            // The message is already a private structured clone.
            Object.assign(diagnostics.timings, { delivery: transit(data.sentAt) })
          }
          reading.resolve(data.sample)
          reading = undefined
        } else fail('protocol')
      }
      current.postMessage({ kind: 'open', fixture, protocol, expectedSystemId } satisfies Request)
      return pending
    },
  }
}
