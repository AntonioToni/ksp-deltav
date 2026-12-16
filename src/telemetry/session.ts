import type { Vector3 } from '../types/orbital'
import { isUniversalTime } from '../utils/gameTime'
import type { ConnectionLoss, Inventory, Observation, Position, TelemetryProvider } from './provider'

type Failure = Exclude<ConnectionLoss, 'disconnected'> | 'invalid' | 'incompatible' | 'ut-reversed'
type Inactive = { status: 'disconnected' | 'connecting' } | { status: 'unavailable'; reason: Failure }

interface Session extends Inventory {
  readonly providerId: string
  readonly source: TelemetryProvider['source']
  readonly connectionId: symbol
}

export type TelemetryReading = Inactive
  | { status: 'waiting'; session: Session }
  | { status: 'stale'; session: Session; sequence: number; ageMs: number }
  | { status: 'fresh'; session: Session; sequence: number; ageMs: number; observation: Observation }

function uniqueIds(entries: readonly { id: string }[]) {
  return entries.every(entry => entry.id.trim()) && new Set(entries.map(entry => entry.id)).size === entries.length
}

function finite(vector: Readonly<Vector3>) {
  return [vector.x, vector.y, vector.z].every(Number.isFinite)
}

function validPositions({ positions }: Observation, session: Session, selected: string | null) {
  if (!positions) return true
  const { frame, bodies, vessel } = positions
  const known = (id: string) => session.bodies.some(body => body.id === id)
  const valid = ({ positionM, velocityMps }: Position) => finite(positionM)
    && (velocityMps === undefined || session.capabilities.velocity && finite(velocityMps))
  return known(frame.originBodyId) && frame.orientation.trim() !== '' && typeof frame.rotating === 'boolean'
    && (frame.handedness === 'left' || frame.handedness === 'right')
    && uniqueIds(bodies) && bodies.every(body => known(body.id) && valid(body))
    && (!vessel || vessel.id === selected && valid(vessel))
}

/** Pull one bounded sample at a time. Only read() exposes the current payload. */
export function createTelemetry(provider: TelemetryProvider, systemId: string, staleAfterMs: number, now = () => performance.now()) {
  if (!Number.isFinite(staleAfterMs) || staleAfterMs <= 0) throw new RangeError('Expected a positive freshness interval.')
  let state: Inactive | { status: 'connected'; session: Session } = { status: 'disconnected' }
  let connection: symbol | undefined
  let selected: string | null = null
  let sequence = 0
  let pending = false
  let previousUT: number | undefined
  let latest: { observation: Observation; startedMs: number; sequence: number } | undefined

  function stop(reason: ConnectionLoss | Failure) {
    const active = connection !== undefined
    connection = undefined
    selected = null
    previousUT = undefined
    latest = undefined
    pending = false
    state = reason === 'disconnected' ? { status: reason } : { status: 'unavailable', reason }
    if (active) provider.disconnect()
  }

  async function connect() {
    if (connection) return
    const connectionId = Symbol(provider.id)
    connection = connectionId
    state = { status: 'connecting' }
    try {
      const inventory = await provider.connect(reason => {
        if (connection === connectionId) stop(reason)
      })
      if (connection !== connectionId) return
      if (!systemId.trim() || inventory.systemId !== systemId) return stop('incompatible')
      if (!inventory.sessionId.trim() || !inventory.bodies.length || !uniqueIds(inventory.bodies)
        || !uniqueIds(inventory.vessels)) return stop('invalid')
      state = { status: 'connected', session: { ...inventory, connectionId, providerId: provider.id, source: provider.source } }
    } catch {
      if (connection === connectionId) stop('provider-error')
    }
  }

  function selectVessel(id: string | null) {
    if (state.status !== 'connected') return false
    const { capabilities, vessels } = state.session
    if (id !== null && (!capabilities.vesselPosition || !vessels.some(vessel => vessel.id === id))) return false
    if (selected !== id) {
      selected = id
      sequence++ // Even A → B → A invalidates an in-flight reply for A.
      latest = undefined
    }
    return true
  }

  async function observe() {
    if (state.status !== 'connected' || pending) return
    const { session } = state
    const request = ++sequence
    const startedMs = now()
    pending = true
    try {
      const observation = await provider.observe(selected)
      if (connection !== session.connectionId || request !== sequence) return
      if (observation.sessionId !== session.sessionId) return stop('session-changed')
      if (observation.systemId !== systemId) return stop('incompatible')
      const { fromUT, utS } = observation
      if (!isUniversalTime(fromUT) || !isUniversalTime(utS) || !validPositions(observation, session, selected)) return stop('invalid')
      if (utS < fromUT || previousUT !== undefined && fromUT < previousUT) return stop('ut-reversed')
      previousUT = utS
      latest = { observation, startedMs, sequence: request }
    } catch {
      if (connection === session.connectionId && request === sequence) stop('provider-error')
    } finally {
      if (connection === session.connectionId) pending = false
    }
  }

  function read(): TelemetryReading {
    if (state.status !== 'connected') return state
    const { session } = state
    if (!latest) return { status: 'waiting', session }
    const ageMs = now() - latest.startedMs
    if (!Number.isFinite(ageMs) || ageMs < 0) return { status: 'unavailable', reason: 'invalid' }
    const context = { session, sequence: latest.sequence, ageMs }
    return ageMs >= staleAfterMs ? { status: 'stale', ...context }
      : { status: 'fresh', ...context, observation: latest.observation }
  }

  return {
    connect, selectVessel, observe, read,
    disconnect: () => stop('disconnected'),
    changeSystem(next: string) {
      if (systemId !== next && connection) stop('incompatible')
      systemId = next
    },
  }
}
