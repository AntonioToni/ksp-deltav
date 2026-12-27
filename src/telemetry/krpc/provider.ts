import { maxSelectedVessels, type ConnectionLoss, type ConnectionPhase, type Inventory, type Observation, type TelemetryProvider } from '../provider'
import { checkTarget, fixtureSocket, gameSocket } from './policy'

export type Request = { kind: 'open'; fixture: boolean } | { kind: 'close' } | { kind: 'observe'; ids: readonly string[] | null }
export type Reply = { kind: 'progress'; phase: ConnectionPhase } | { kind: 'inventory'; inventory: Inventory }
  | { kind: 'sample'; sample: Observation } | { kind: 'failure'; reason: ConnectionLoss } | { kind: 'closed' }

type Pending<T> = { resolve: (value: T) => void; reject: (error: Error) => void }

/** Isolate SDK discovery and protocol processing in a fresh dedicated worker.
 * The local build fixes its target independently. Neither plans nor messages
 * carry URLs, procedure names, server errors or client credentials. */
export function createDirectProvider(fixture = false): TelemetryProvider {
  let worker: Worker | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let loss: ((reason: ConnectionLoss) => void) | undefined
  let opening: Pending<Inventory> | undefined
  let reading: Pending<Observation> | undefined
  let known: Set<string> | undefined

  function disconnect() {
    clearTimeout(timer)
    const old = worker
    worker = undefined
    known = undefined
    loss = undefined
    opening?.reject(new Error('Stopped'))
    reading?.reject(new Error('Stopped'))
    reading = opening = undefined
    if (!old) return
    const limit = setTimeout(finish, 1250)
    function finish() {
      clearTimeout(limit)
      old!.onmessage = old!.onerror = null
      old!.terminate()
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

  async function observeGroup(ids: readonly string[] | null) {
    if (!worker || !known || reading || ids !== null && (ids.length > maxSelectedVessels
      || new Set(ids).size !== ids.length || ids.some(id => !known!.has(id)))) throw new Error('Unavailable selection')
    const pending = new Promise<Observation>((resolve, reject) => { reading = { resolve, reject } })
    deadline(6000)
    worker.postMessage({ kind: 'observe', ids } satisfies Request)
    return pending
  }

  return {
    id: 'krpc-0.8.0', source: fixture ? 'synthetic' : 'game', disconnect, observeGroup,
    observe: id => observeGroup(id === null ? null : [id]),
    async connect(onLoss, progress) {
      if (worker) throw new Error('Already connected')
      checkTarget(location.origin, fixture ? fixtureSocket : gameSocket, fixture)
      const current = new Worker('/direct-worker.js', { type: 'module' })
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
        if (data.kind === 'failure') return fail(data.reason)
        if (data.kind === 'progress' && opening) {
          deadline(data.phase === 'awaiting-approval' ? 20000 : 30000)
          progress?.(data.phase)
        } else if (data.kind === 'inventory' && opening) {
          clearTimeout(timer)
          known = new Set(data.inventory.vessels.map(v => v.id))
          opening.resolve(data.inventory)
          opening = undefined
        } else if (data.kind === 'sample' && reading) {
          clearTimeout(timer)
          reading.resolve(data.sample)
          reading = undefined
        } else fail('protocol')
      }
      current.postMessage({ kind: 'open', fixture } satisfies Request)
      return pending
    },
  }
}
