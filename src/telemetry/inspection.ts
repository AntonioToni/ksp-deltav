import type { createTelemetry, TelemetryReading } from './session'
import type { SessionModel } from './krpc/model'
import { vectorDistance } from '../utils/orbitalGeometry'

export type Inspection = { kind: 'manual'; utS: number } | { kind: 'follow' }

/** Snapshot only. Call with the owner's current reading, never save a clock
 * in a plan. Timeline countdowns and date inspection share this adapter. */
export function inspect(model: SessionModel, date: Inspection, reading: TelemetryReading) {
  if (!model.active || !('session' in reading) || reading.session.model !== model) return
  const clock = reading.status === 'fresh' ? reading.observation : undefined
  const utS = date.kind === 'manual' ? date.utS : clock?.utS
  if (utS === undefined || !Number.isFinite(utS)) return
  return {
    source: 'calculated' as const, date: date.kind, frame: model.at(utS),
    countdown: (milestoneUT: number) => clock && Number.isFinite(milestoneUT) ? milestoneUT - clock.utS : undefined,
  }
}

/** No marker, cached payload, separate validation, interpolated live orbit or
 * independently clocked participant can enter this boundary. A coherent
 * bracket is necessary but insufficient for a live radio result. */
export function inspectParticipants(owner: Pick<ReturnType<typeof createTelemetry>, 'readAnalysis'>,
  model: SessionModel, ids: readonly string[], support: readonly string[]) {
  const reading = owner.readAnalysis()
  if (!model.active || reading?.session.model !== model) return
  const { observation: o, ageMs } = reading
  const positions = o.positions
  if (o.kind !== 'analysis' || o.measurement?.revision !== model.revision || !positions?.vessels
    || positions.vessels.length !== ids.length || !ids.length || ids.some((id, i) => positions.vessels![i]!.id !== id)
    || support.some(key => !positions.bodies.some(b => model.bodies.some(row => row.runtimeId === b.id && row.id === key)))) return

  const span = o.utS - o.fromUT
  const frame = model.at(o.fromUT + span / 2)
  const residuals = o.diagnostics!.residuals
  const zero = { x: 0, y: 0, z: 0 }
  const margins = positions.vessels.map(v => {
    // Diagnostic screening floor only. Neither gravity nor two asynchronous
    // velocities bound thrust, terrain or an unverified frame transformation.
    const r = residuals.find(e => e.id === v.id)!
    const parent = positions.bodies.find(b => b.id === v.state!.parentId)!
    const key = model.bodies.find(b => b.runtimeId === parent.id)!.id
    const parentError = vectorDistance(parent.positionM, frame.relative(key).positionM)
    const speed = vectorDistance(v.velocityMps!, zero) + r.limitMps
    return parentError + r.positionM + r.limitM + speed * span
  })
  return { source: 'bracket' as const, frame, fromUT: o.fromUT, utS: o.utS, ageMs,
    participants: positions.vessels, screeningMarginsM: margins, liveRadio: 'unavailable' as const }
}
