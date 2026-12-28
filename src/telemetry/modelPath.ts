import type { Vector3 } from '../types/orbital'
import { pointToSegmentDistance, vectorDistance } from '../utils/orbitalGeometry'
import { boundHopPerformance, boundOrbitalSeparation } from '../utils/hierarchicalSignals'
import { prepareOrbitalPath, type DatedPathSample } from '../utils/orbitalSignals'
import type { PositionedEndpoint } from '../utils/orbitalRelay'
import { sampleDatedPath } from '../utils/signalPathSampling'
import { evaluateInspectedPath, type NetworkRadio } from '../utils/signalPath'
import { scheduleOrbitalSampling } from '../utils/orbitalEnvelope'
import type { SessionModel } from './krpc/model'

export interface PathPlan {
  readonly ids: readonly string[]
  readonly radio: NetworkRadio
  readonly relays?: readonly Extract<PositionedEndpoint, { kind: 'orbit' }>[]
  readonly start: number
  readonly end: number
}

const zero = { x: 0, y: 0, z: 0 }
const size = (v: Vector3) => vectorDistance(v, zero)
const unknown = { source: 'unknown' } as const

/** Additional guard around PR 13's finite-segment blockage and network
 * evaluator. This margin is for numerical sensitivity in the fixed model,
 * never an estimate of actual game error from configuration tolerances. */
export function uncertainLink(a: Vector3, b: Vector3, range: number,
  blockers: readonly { point: Vector3; radius: number }[], endpointErrorM = 0) {
  const scale = Math.max(size(a), size(b), range)
  const margin = (length: number) => .01 + 512 * Number.EPSILON * Math.max(scale, length) + endpointErrorM
  const distance = vectorDistance(a, b)
  if (!(range > 0 && endpointErrorM >= 0 && distance > margin(distance)
    && Math.abs(distance - range) > margin(distance))) return true
  return blockers.some(({ point, radius }) => !(radius > 0
    && Math.abs(pointToSegmentDistance(point, a, b) - radius) > Math.max(radius * 1e-9, margin(size(point)))))
}

/** Explicit, already-authored network. There is no provider or mutable
 * calendar in the dated evaluator. Include even off-screen occluders. */
export function modelPath(model: SessionModel, input: PathPlan) {
  const { ids, radio, start, end, relays = [] } = structuredClone(input)
  if (!model.active || !Number.isFinite(start) || !Number.isFinite(end) || end <= start || !Number.isFinite(end - start)
    || ids.length < 2 || ids.length > 5 || relays.length > 3 || new Set(ids).size !== ids.length
    || ids.some(id => id.startsWith('kcalbeloh:wh3141')) || relays.some(r => r.orbit.systemId !== model.profile.id
      || r.orbit.parentId.startsWith('kcalbeloh:wh3141') || !ids.includes(r.id))) return
  const { edges } = radio.network
  const pairs = edges.map(({ from, to }) => [from, to] as const)
  if (!edges.length || edges.length > 20 || pairs.some(([a,b]) => !ids[a] || !ids[b] || a === b)
    || edges[0]!.from !== 0 || edges[0]!.to !== ids.length - 1) return
  const geometry = prepareOrbitalPath({
    bodies: model.bodies, bodyAId: ids[0]!, bodyBId: ids.at(-1)!, geometry: 'actual', positionMode: 'date',
    phaseDeg: 0, utS: start, powerA: 1, powerB: 1, rangeMultiplier: 1, occlusionFactor: 1,
    dateInterval: { start, end, kind: 'fixed-time', label: 'Model interval' },
  }, ids, undefined, new Map(relays.map(r => [r.id, r])), pairs)
  if (geometry.status !== 'success' || geometry.occluders.length !== model.bodies.length
    || model.bodies.some(b => ids.some(id => !Number.isFinite(geometry.relativeSpeedBound(id, b.id))))) return

  function evaluate(sample: DatedPathSample) {
    if (!model.active || sample.status !== 'success') return unknown
    const points = sample.positions
    for (const [i, link] of sample.links.entries()) {
      if (link.unchecked || link.localVisibilityUnknown || link.unavailable) return unknown
      const { from, to, hop } = edges[i]!
      const a = ids[from]!, b = ids[to]!
      const blockers = model.bodies.filter(body => body.id !== a && body.id !== b)
        .map(body => ({ point: points[body.id]!, radius: body.radiusM }))
      if (uncertainLink(points[a]!, points[b]!, hop.maximumRangeM, blockers)) return unknown
    }
    const result = evaluateInspectedPath(sample, radio, 'network')
    return result.unknown || result.unresolved ? unknown : { source: 'modeled' as const, result, distanceM: sample.direct.distanceM }
  }
  const exact = (utS: number) => model.active && Number.isFinite(utS) ? evaluate(geometry.sample(utS)) : unknown
  function* history() {
    if (geometry.status !== 'success') return
    const stellar = new Set([model.root, 'kcalbeloh:kcalbeloh', 'kcalbeloh:maelg', 'kcalbeloh:sunorc', 'kcalbeloh:aralca', 'kcalbeloh:aralcb'])
    const sweep = sampleDatedPath(geometry, ids, pairs, stellar, 1)
    let step = sweep.next()
    while (!step.done) {
      yield
      if (!model.active) return
      step = sweep.next()
    }
    const points = []
    let unresolved = step.value.unresolved
    for (const { sample, parameter } of step.value.samples) {
      if (!model.active) return
      const reading = evaluate(sample)
      if (reading.source === 'unknown') unresolved = true
      points.push({ utS: parameter, reading })
      yield
    }
    return { points, unresolved, poses: step.value.poses, probes: step.value.probes }
  }
  const bounds = boundOrbitalSeparation(model.bodies, ids[0]!, ids.at(-1)!, false)
  const possible = bounds.status === 'success' ? boundHopPerformance(bounds, radio.direct, radio.kerbalism) : undefined
  return { exact, history, possible }
}

type History = NonNullable<ReturnType<NonNullable<ReturnType<typeof modelPath>>['history']> extends Generator<void, infer R> ? R : never>

/** One immutable window per session. Camera and follow ticks never re-key
 * this job. A new plan/window cancels work, even before the first yield. */
export function createChart(model: SessionModel) {
  let key: string | undefined
  let cancel: (() => void) | undefined
  let completed: History | undefined
  let callback: ((result: History) => void) | undefined
  function clear() {
    cancel?.()
    key = completed = callback = cancel = undefined
  }
  function request(plan: PathPlan, render: (result: History) => void) {
    if (!model.active) return clear()
    const next = JSON.stringify(plan)
    if (key === next) {
      callback = render
      if (completed) render(completed)
      return
    }
    clear()
    const path = modelPath(model, plan)
    if (!path) return
    key = next
    callback = render
    cancel = scheduleOrbitalSampling(path.history(), result => {
      if (!result || !model.active || key !== next) return
      completed = result
      callback?.(result)
    })
    return path.possible
  }
  return { request, clear }
}
