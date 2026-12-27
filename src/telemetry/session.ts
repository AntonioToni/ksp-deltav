import type { Vector3 } from '../types/orbital'
import { isUniversalTime } from '../utils/gameTime'
import { maxSelectedVessels, type ConnectionLoss, type ConnectionPhase, type Inventory, type Observation, type Position, type TelemetryProvider } from './provider'

type Failure = Exclude<ConnectionLoss, 'disconnected'>
type Inactive = { status: 'disconnected' | 'connecting' | ConnectionPhase } | { status: 'unavailable'; reason: Failure }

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

function validPositions({ positions }: Observation, session: Session, selected: readonly string[] | null) {
  if (!positions) return selected === null
  const { frame, bodies, vessel, vessels } = positions
  const known = (id: string) => session.bodies.some(body => body.id === id)
  if (session.source === 'game' && (frame.rotating || frame.handedness !== 'right' || !frame.basis
    || !session.bodies.some(b => b.id === frame.originBodyId && b.parentId === null))) return false
  const valid = ({ positionM, velocityMps, state, parentFrame }: Position) => finite(positionM)
    && (!state || known(state.parentId))
    && (!parentFrame || finite(parentFrame.positionM) && finite(parentFrame.velocityMps))
    && (velocityMps === undefined || session.capabilities.velocity && finite(velocityMps))
  return known(frame.originBodyId) && frame.orientation.trim() !== '' && typeof frame.rotating === 'boolean'
    && (frame.handedness === 'left' || frame.handedness === 'right')
    && uniqueIds(bodies) && bodies.every(body => known(body.id) && valid(body))
    && (!vessel || selected?.length === 1 && vessel.id === selected[0] && valid(vessel))
    && (vessels ? selected !== null && vessels.length === selected.length
      && vessels.every((entry, i) => entry.id === selected[i] && valid(entry))
      : selected === null || selected.length === 1 && !!vessel)
    && (selected === null || !session.capabilities.bodyPosition || bodies.length === session.bodies.length)
}

/** Pull one bounded sample at a time. Only read() exposes the current payload. */
export function createTelemetry(provider: TelemetryProvider, systemId: string, staleAfterMs: number, now = () => performance.now()) {
  if (!Number.isFinite(staleAfterMs) || staleAfterMs <= 0) throw new RangeError('Expected a positive freshness interval.')
  let state: Inactive | { status: 'connected'; session: Session } = { status: 'disconnected' }
  let connection: symbol | undefined
  let selected: readonly string[] | null = null
  let sequence = 0
  let pending = false
  let previousUT: number | undefined
  let latest: { observation: Observation; startedMs: number; sequence: number } | undefined

  function stop(reason: ConnectionLoss) {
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
      }, status => {
        if (connection === connectionId && state.status !== 'connected') state = { status }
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

  function selectVessels(ids: readonly string[] | null) {
    if (state.status !== 'connected') return false
    const { capabilities, vessels } = state.session
    if (ids !== null && (
      ids.length > Math.min(maxSelectedVessels, capabilities.maxVessels ?? 1)
      || (ids.length !== 1 && !provider.observeGroup)
      || (ids.length === 0 ? !capabilities.bodyPosition : !capabilities.vesselPosition)
      || new Set(ids).size !== ids.length
      || ids.some(id => !vessels.some(vessel => vessel.id === id))
    )) return false
    if (selected?.length !== ids?.length || ids?.some((id, i) => id !== selected?.[i])) {
      selected = ids && [...ids]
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
      const observation = selected && provider.observeGroup
        ? await provider.observeGroup(selected)
        : await provider.observe(selected?.[0] ?? null)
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
    connect, selectVessels, observe, read,
    selectVessel: (id: string | null) => selectVessels(id === null ? null : [id]),
    disconnect: () => stop('disconnected'),
    changeSystem(next: string) {
      if (systemId !== next && connection) stop('incompatible')
      systemId = next
    },
  }
}
