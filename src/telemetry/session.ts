import type { Vector3 } from '../types/orbital'
import { isUniversalTime } from '../utils/gameTime'
import { BatchCancelled, GroupUnavailable, type GroupMode, type MapObservation, type Rejection, type ConnectionLoss, type ConnectionPhase, type Inventory, type Observation, type Position, type TelemetryProvider } from './provider'

type Failure = Exclude<ConnectionLoss, 'disconnected'>
type Inactive = { status: 'disconnected' | 'connecting' | ConnectionPhase } | { status: 'unavailable'; reason: Failure }

interface Session extends Inventory {
  readonly providerId: string
  readonly source: TelemetryProvider['source']
  readonly connectionId: symbol
}

export type TelemetryReading = Reading<Observation>
type Reading<T> = Inactive
  | { status: 'rejected'; session: Session; sequence: number; report: Rejection }
  | { status: 'waiting'; session: Session }
  | { status: 'stale'; session: Session; sequence: number; ageMs: number }
  | { status: 'fresh'; session: Session; sequence: number; ageMs: number; observation: T }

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
  if ((session.calendar || frame.systemId !== undefined) && frame.systemId !== session.systemId) return false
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

type Slot<T> = {
  latest?: { observation: T; startedMs: number; sequence: number }
  rejected?: { report: Rejection; sequence: number }
}

function validMarkers(sample: MapObservation, session: Session, ids: readonly string[]) {
  const { frame, markers } = sample
  if ((session.calendar || frame.systemId !== undefined) && frame.systemId !== session.systemId) return false
  return frame.rotating === false && frame.handedness === 'right' && frame.basis
    && frame.orientation.trim() && frame.validation === 'diagnostic'
    && session.bodies.some(b => b.id === frame.originBodyId && b.parentId === null)
    && sample.utS - sample.fromUT <= 1 && markers.length === ids.length
    && markers.every((point, i) => point.id === ids[i] && finite(point.positionM))
}

// A single, fresh, independently checked group. This never assembles positions
// from display markers, different requests or different observation times.
function validAnalysis(sample: Observation, session: Session) {
  const p = sample.positions
  if (sample.kind !== 'analysis' || !p?.vessels?.length || sample.utS - sample.fromUT > 1
    || p.bodies.length !== session.bodies.length || p.frame.rotating || p.frame.handedness !== 'right'
    || !p.frame.basis || p.frame.validation !== 'diagnostic'
    || !session.bodies.some(b => b.id === p.frame.originBodyId && b.parentId === null)) return false
  return p.vessels.every(v => v.parentFrame && v.state && session.vessels.some(item =>
    item.id === v.id && item.parentId === v.state!.parentId))
    && [...p.bodies, ...p.vessels].every(v => v.velocityMps && (v.id === p.frame.originBodyId
      || sample.diagnostics?.residuals.some(r => r.id === v.id && r.positionM >= 0 && r.positionM <= r.limitM
        && r.limitM < 50000 && r.velocityMps >= 0 && r.velocityMps <= r.limitMps && r.limitMps < 100)))
}

/** Pull one bounded sample at a time. Only read() exposes the current payload. */
export function createTelemetry(provider: TelemetryProvider, systemId: string | { accepts(inventory: Inventory): boolean }, staleAfterMs: number, now = () => performance.now()) {
  if (!Number.isFinite(staleAfterMs) || staleAfterMs <= 0) throw new RangeError('Expected a positive freshness interval.')
  let state: Inactive | { status: 'connected'; session: Session } = { status: 'disconnected' }
  let connection: symbol | undefined
  let selected: readonly string[] | null = null
  let sequence = 0
  let purpose: 'detailed' | 'analysis' = 'detailed'
  let tracked: readonly string[] = []
  let pending: { background: boolean; cancelled: boolean } | undefined
  let previousUT: number | undefined
  let primary: Slot<Observation> = {}
  let background: Slot<MapObservation> = {}

  function stop(reason: ConnectionLoss) {
    const active = connection !== undefined
    connection = undefined
    selected = null
    previousUT = undefined
    primary = {}
    background = {}
    tracked = []
    purpose = 'detailed'
    pending = undefined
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
      }, typeof systemId === 'string' ? systemId : undefined)
      if (connection !== connectionId) return
      if (typeof systemId === 'string' ? !systemId.trim() || inventory.systemId !== systemId
        : !systemId.accepts(inventory)) return stop('incompatible')
      if (!inventory.sessionId.trim() || !inventory.bodies.length || !uniqueIds(inventory.bodies)
        || !uniqueIds(inventory.vessels) || inventory.coverage && (!inventory.coverage.complete
          || inventory.vessels.length > inventory.coverage.vesselLimit || inventory.bodies.length > inventory.coverage.bodyLimit
          || inventory.vessels.some(v => !inventory.bodies.some(b => b.id === v.parentId)))) return stop('invalid')
      state = { status: 'connected', session: { ...inventory, connectionId, providerId: provider.id, source: provider.source } }
    } catch {
      if (connection === connectionId) stop('provider-error')
    }
  }

  function cancelPending() {
    if (!pending || pending.cancelled) return
    pending.cancelled = true
    provider.cancelBatch?.()
  }

  function allowed(ids: readonly string[], mode: GroupMode) {
    if (state.status !== 'connected') return false
    const { capabilities, vessels } = state.session
    const limit = capabilities.limits?.[mode] ?? (mode === 'detailed' ? capabilities.maxVessels ?? 1 : 0)
    return Number.isSafeInteger(limit) && ids.length <= limit && capabilities.vesselPosition
      && new Set(ids).size === ids.length && ids.every(id => vessels.some(v => v.id === id))
  }

  function selectVessels(ids: readonly string[] | null, mode: 'detailed' | 'analysis' = 'detailed') {
    if (state.status !== 'connected') return false
    if (mode === 'analysis' && (!ids?.length || !provider.observeBatch)) return false
    if (ids && (ids.length ? !allowed(ids, mode) : !state.session.capabilities.bodyPosition)
      || ids && mode === 'detailed' && ids.length !== 1 && !provider.observeGroup) return false
    if (purpose !== mode || selected?.length !== ids?.length || ids?.some((id, i) => id !== selected?.[i])) {
      cancelPending()
      selected = ids && [...ids]
      purpose = mode
      primary = {}
    }
    return true
  }

  function trackVessels(ids: readonly string[]) {
    if (state.status !== 'connected' || !provider.observeBatch || !allowed(ids, 'background')) return false
    if (ids.length !== tracked.length || ids.some((id, i) => id !== tracked[i])) {
      if (pending?.background) cancelPending()
      tracked = [...ids]
      background = {}
    }
    return true
  }

  function acceptTime(from: number, to: number) {
    if (!isUniversalTime(from) || !isUniversalTime(to)) return stop('invalid')
    if (to < from || previousUT !== undefined && from < previousUT) return stop('ut-reversed')
    previousUT = to
    return true
  }

  async function observe(map = false) {
    if (state.status !== 'connected' || pending || map && !tracked.length) return
    const { session } = state
    const request = ++sequence
    const startedMs = now()
    const active = { background: map, cancelled: false }
    pending = active
    try {
      const observation = map ? await provider.observeBatch!('background', tracked)
        : purpose === 'analysis' ? await provider.observeBatch!('analysis', selected!)
        : selected && provider.observeGroup ? await provider.observeGroup(selected)
        : await provider.observe(selected?.[0] ?? null)
      if (connection !== session.connectionId) return
      if (observation.sessionId !== session.sessionId) return stop('session-changed')
      if (observation.systemId !== session.systemId) return stop('incompatible')
      if (!acceptTime(observation.fromUT, observation.utS) || active.cancelled) return
      // Recheck the worker boundary. A verified clock or detailed reading
      // must use the requested mode and the same narrow bracket as analysis.
      if (session.calendar) {
        const kind = map ? 'background' : selected === null ? 'clock' : selected.length ? purpose : 'bodies'
        if (observation.kind !== kind || observation.utS - observation.fromUT > 1
          || observation.kind === 'clock' && observation.positions) return stop('invalid')
      }
      if (observation.kind === 'background') {
        if (!map || !validMarkers(observation, session, tracked)) return stop('invalid')
        background = { latest: { observation, startedMs, sequence: request } }
      } else {
        if (map || !validPositions(observation, session, selected)
          || purpose === 'analysis' && !validAnalysis(observation, session)) return stop('invalid')
        primary = { latest: { observation, startedMs, sequence: request } }
      }
    } catch (error) {
      if (connection !== session.connectionId) return
      if (active.cancelled && error instanceof BatchCancelled) return
      if (!(error instanceof GroupUnavailable)) return stop('provider-error')
      const { report } = error
      if (session.calendar && report.systemId !== session.systemId) return stop('incompatible')
      if (session.calendar && report.sessionId !== session.sessionId) return stop('session-changed')
      if (!acceptTime(report.fromUT, report.utS) || active.cancelled) return
      const rejected = { report, sequence: request }
      if (map) background = { rejected }
      else primary = { rejected }
    } finally {
      if (active === pending) pending = undefined
    }
  }

  function current<T>({ latest, rejected }: Slot<T>): Reading<T> {
    if (state.status !== 'connected') return state
    const { session } = state
    if (rejected) return { status: 'rejected', session, ...rejected }
    if (!latest) return { status: 'waiting', session }
    const ageMs = now() - latest.startedMs
    if (!Number.isFinite(ageMs) || ageMs < 0) return { status: 'unavailable', reason: 'invalid' }
    const context = { session, sequence: latest.sequence, ageMs }
    return ageMs >= staleAfterMs ? { status: 'stale', ...context }
      : { status: 'fresh', ...context, observation: latest.observation }
  }

  return {
    connect, selectVessels, trackVessels, cancelPending,
    clearSamples() {
      cancelPending()
      primary = {}
      background = {}
    },
    observe: () => observe(), observeBackground: () => observe(true),
    read: () => current(primary),
    readBackground: () => current(background),
    readAnalysis() {
      const reading = current(primary)
      return purpose === 'analysis' && reading.status === 'fresh' ? reading : undefined
    },
    selectVessel: (id: string | null) => selectVessels(id === null ? null : [id]),
    disconnect: () => stop('disconnected'),
    changeSystem(next: string) {
      if (systemId !== next && connection) stop('incompatible')
      systemId = next
    },
  }
}
