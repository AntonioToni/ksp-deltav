import type { Inventory, Observation, MapObservation, Position, ReferenceFrame, Rejection } from '../provider'
import { compareBody, compareVessel, sameAxes, type Motion } from './geometry'
import { batchSoftLimitMs, maxInFlight, requireTelemetry } from './policy'
import { resolveScope, type Intent } from './scope'

export interface Measurement {
  readonly source: 'measured'
  readonly revision: string
  readonly generation: number
  readonly extent: Intent['scope']['kind']
  readonly fromUT: number
  readonly utS: number
  readonly requested: number
  readonly bodyIds: readonly string[]
}

export function evidence(request: Intent, scope: ReturnType<typeof resolveScope>, fromUT: number, utS: number): Measurement {
  return { source: 'measured', revision: request.revision, generation: request.generation, extent: scope.kind,
    requested: scope.calls, bodyIds: scope.measured.map(b => b.id), fromUT, utS }
}

function motion(row: Position): asserts row is Motion {
  const valid = (v: Position['velocityMps']) => v && [v.x, v.y, v.z].every(Number.isFinite)
  requireTelemetry(!('source' in row) && valid(row.positionM) && valid(row.velocityMps), 'frame')
}

/** Called before worker dispatch to the page and again after structured
 * clone. Recompute every residual from the actual two frames and bracket. */
export function checkMeasurement(inventory: Inventory, request: Intent, result: Observation | MapObservation | Rejection,
  envelope: 'sample' | 'rejected' = 'sample') {
  requireTelemetry(('reason' in result) === (envelope === 'rejected') && !('source' in result))
  const scope = resolveScope(inventory, request, inventory.capabilities.limits)
  const { fromUT, utS, measurement: m } = result
  const stats = 'reason' in result ? result : result.diagnostics
  requireTelemetry(stats && result.sessionId === inventory.sessionId && result.systemId === inventory.systemId
    && m && m.source === 'measured' && m.revision === request.revision && m.generation === request.generation
    && m.extent === scope.kind && m.requested === scope.calls && m.fromUT === fromUT && m.utS === utS
    && m.bodyIds.length === scope.measured.length && m.bodyIds.every((id, i) => id === scope.measured[i]!.id)
    && Number.isFinite(fromUT) && Number.isFinite(utS) && utS >= fromUT
    && Number.isInteger(stats.peak) && stats.peak! > 0 && stats.peak! <= maxInFlight
    && Number.isInteger(stats.calls) && stats.calls > 0 && stats.calls <= scope.calls
    && Number.isFinite(stats.durationMs) && stats.durationMs >= 0)
  if ('reason' in result) {
    requireTelemetry(!('kind' in result) && !('positions' in result) && !('markers' in result)
      && !('diagnostics' in result) && !('residuals' in result)
      && (result.reason === 'duration' && stats.durationMs >= batchSoftLimitMs
        || result.reason === 'skew' && (stats.calls === scope.calls || stats.durationMs >= batchSoftLimitMs)))
    return
  }
  const span = utS - fromUT
  requireTelemetry(stats.calls === scope.calls && span <= 1 && stats.durationMs < batchSoftLimitMs
    && typeof result.paused === 'boolean' && result.kind === scope.purpose)
  function checkFrame(frame: ReferenceFrame) {
    requireTelemetry(frame.validation === 'diagnostic' && frame.rotating === false && frame.handedness === 'right'
      && frame.systemId === inventory.systemId && frame.originBodyId === scope.measured[0]!.id
      && frame.orientation === 'D, D × N, N' && frame.basis, 'frame')
    sameAxes(inventory.configuration!.basis, frame.basis)
  }
  const ids = request.ids ?? []
  if (result.kind === 'background') {
    checkFrame(result.frame)
    requireTelemetry(!('positions' in result) && result.markers.length === ids.length && result.markers.every((p, i) =>
      p.id === ids[i] && !('velocityMps' in p) && !('source' in p) && [p.positionM.x, p.positionM.y, p.positionM.z].every(Number.isFinite)))
    return
  }
  const residuals = result.diagnostics!.residuals
  const p = result.positions
  if (result.kind === 'clock') return requireTelemetry(!p && !residuals.length && !('markers' in result))
  requireTelemetry(p && !('source' in p) && !('markers' in result) && p.bodies.length === scope.measured.length && p.vessels?.length === ids.length
    && residuals.length === p.bodies.length - 1 + ids.length && p.vessel === (ids.length === 1 ? p.vessels[0] : undefined))
  checkFrame(p.frame)
  const measured = new Map<string, Motion>()
  for (const [index, row] of p.bodies.entries()) {
    requireTelemetry(row.id === scope.measured[index]!.id && !row.state && !row.parentFrame)
    motion(row)
    measured.set(row.id, row)
  }
  const root = measured.get(p.frame.originBodyId)!
  requireTelemetry(Object.values(root.positionM).every(n => Math.abs(n) < 1)
    && Object.values(root.velocityMps).every(n => Math.abs(n) < .1), 'frame')
  function parent(id: string) {
    const body = scope.measured.find(b => b.id === id)
    requireTelemetry(body && measured.has(id), 'frame')
    return { row: measured.get(id)!, mu: body.gravitationalParameter! }
  }
  const actual = scope.measured.slice(1).map(body => {
    const { row, mu } = parent(body.parentId!)
    return compareBody(measured.get(body.id)!, row, body.orbit!, mu, fromUT, span)
  })
  for (const [index, vessel] of p.vessels.entries()) {
    const { state, parentFrame } = vessel
    requireTelemetry(vessel.id === ids[index] && state && parentFrame && typeof state.loaded === 'boolean'
      && typeof state.packed === 'boolean' && ['preLaunch','orbiting','subOrbital','escaping','flying','landed','splashed','docked'].includes(state.situation)
      && inventory.vessels[scope.indices[index]!]!.parentId === state.parentId)
    motion(vessel)
    const local = { ...parentFrame, id: vessel.id }
    motion(local)
    const { row, mu } = parent(state.parentId)
    actual.push(compareVessel(vessel, row, local, mu, span))
  }
  requireTelemetry(actual.every((r, i) => {
    const report = residuals[i]!
    return r.id === report.id && r.positionM === report.positionM && r.velocityMps === report.velocityMps
      && r.limitM === report.limitM && r.limitMps === report.limitMps
  }), 'frame')
}
