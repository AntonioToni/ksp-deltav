import type { OrbitalElements, Vector3 } from '../../types/orbital'
import { addVectors, deriveOrbitalPeriod, orbitalPositionAtTrueAnomaly, orbitalPositionAtUT, solveKeplerEquation, vectorDistance } from '../../utils/orbitalGeometry'
import type { Position, Residual } from '../provider'
import { requireTelemetry } from './policy'

export type Axes = { direction: readonly number[]; north: readonly number[] }
export type Motion = Position & { velocityMps: Vector3 }
const zero = { x: 0, y: 0, z: 0 }
const length = (v: Vector3) => vectorDistance(v, zero)
const vec = (v: readonly number[]) => {
  requireTelemetry(Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), 'frame')
  return { x: v[0]!, y: v[1]!, z: v[2]! }
}
const dot = (a: Vector3, b: Vector3) => a.x * b.x + a.y * b.y + a.z * b.z

/** Project left-handed kRPC components onto D, D × N, N. Only for
 * NonRotatingReferenceFrame. Velocity must already be relative to that origin. */
export function projection({ direction, north }: Axes) {
  const d = vec(direction)
  const n = vec(north)
  requireTelemetry(Math.abs(length(d) - 1) < 1e-6 && Math.abs(length(n) - 1) < 1e-6
    && Math.abs(dot(d, n)) < 1e-6, 'frame')
  const y = { x: d.y * n.z - d.z * n.y, y: d.z * n.x - d.x * n.z, z: d.x * n.y - d.y * n.x }
  return (value: readonly number[]) => {
    const v = vec(value)
    const result = { x: dot(v, d), y: dot(v, y), z: dot(v, n) }
    requireTelemetry(Number.isFinite(length(result)), 'frame')
    return result
  }
}

export function sameAxes(a: Axes, b: Axes) {
  requireTelemetry(vectorDistance(vec(a.direction), vec(b.direction)) < 1e-7
    && vectorDistance(vec(a.north), vec(b.north)) < 1e-7, 'frame')
}

export function bodyOrbit(values: readonly number[], parentMu: number, periodS?: number,
  invalid?: (key: keyof OrbitalElements, value: number) => never): OrbitalElements {
  requireTelemetry(values.length === 7 && Number.isFinite(parentMu) && parentMu > 0, 'incompatible')
  const [a, e, i, node, arg, mean, epoch] = values as [number, number, number, number, number, number, number]
  const checked = (field: keyof OrbitalElements, value: number, valid = true) => {
    if (!Number.isFinite(value) || !valid) {
      invalid?.(field, value)
      requireTelemetry(false, 'incompatible')
    }
    return value
  }
  const degrees = (field: keyof OrbitalElements, value: number) =>
    checked(field, Number.isFinite(value) ? value * 180 / Math.PI : NaN, Math.abs(value) <= Math.PI * 2)
  const period = periodS === undefined ? deriveOrbitalPeriod(a, parentMu) : periodS
  return {
    semiMajorAxisM: checked('semiMajorAxisM', a, a > 0),
    eccentricity: checked('eccentricity', e, e >= 0 && e < 1),
    inclinationDeg: degrees('inclinationDeg', i),
    longitudeAscendingNodeDeg: degrees('longitudeAscendingNodeDeg', node),
    argumentOfPeriapsisDeg: degrees('argumentOfPeriapsisDeg', arg),
    meanAnomalyAtEpochRad: checked('meanAnomalyAtEpochRad', mean, Math.abs(mean) <= 16 * Math.PI),
    epochS: checked('epochS', epoch),
    periodS: checked('periodS', period, period > 0),
  }
}

// Analytic derivative in the same signed perifocal basis as position.
// A one-second difference of interstellar coordinates loses local precision.
// Use the measured period, including the two explicit Sime binary overrides.
export function orbitalVelocity(orbit: OrbitalElements, ut: number): Vector3 {
  const { periodS, epochS, eccentricity: e, semiMajorAxisM: a, meanAnomalyAtEpochRad: mean } = orbit
  const n = 2 * Math.PI / periodS
  const eccentric = solveKeplerEquation(mean + n * ((ut - epochS) % periodS), e)
  const rate = a * n / (1 - e * Math.cos(eccentric))
  const dx = -Math.sin(eccentric) * rate
  const dy = Math.sqrt((1 - e) * (1 + e)) * Math.cos(eccentric) * rate
  const unit = { ...orbit, semiMajorAxisM: 1, eccentricity: 0 }
  const p = orbitalPositionAtTrueAnomaly(unit, 0)
  const q = orbitalPositionAtTrueAnomaly(unit, 90)
  return { x: dx * p.x + dy * q.x, y: dx * p.y + dy * q.y, z: dx * p.z + dy * q.z }
}

export function checkBracket(start: number, end: number, previous?: number) {
  requireTelemetry(Number.isFinite(start) && Number.isFinite(end))
  requireTelemetry(end >= start && (previous === undefined || start >= previous), 'ut-reversed')
  return end - start
}

function compare(actual: Motion, position: Vector3, velocity: Vector3, span: number,
  speed: number, acceleration: number, base: number): Residual {
  const positionM = vectorDistance(actual.positionM, position)
  const velocityMps = vectorDistance(actual.velocityMps, velocity)
  const limitM = base + speed * span
  const limitMps = 0.1 + acceleration * span
  requireTelemetry(span <= 1 && limitM < 50_000 && limitMps < 100, 'skew')
  requireTelemetry(positionM <= limitM && velocityMps <= limitMps, 'frame')
  return { id: actual.id, positionM, velocityMps, limitM, limitMps }
}

// Component residuals test handedness and motion, not just radial distance.
// Account for asynchronous observation of the moving parent as well.
export function compareBody(actual: Motion, parent: Motion, orbit: OrbitalElements,
  parentMu: number, start: number, span: number) {
  const mid = start + span / 2
  const local = orbitalPositionAtUT(orbit, mid)
  const delta = orbitalVelocity(orbit, mid)
  const peri = orbit.semiMajorAxisM * (1 - orbit.eccentricity)
  requireTelemetry(Number.isFinite(parentMu) && parentMu > 0, 'frame')
  const effectiveMu = (2 * Math.PI / orbit.periodS) ** 2 * orbit.semiMajorAxisM ** 3
  const speed = Math.sqrt(effectiveMu * (1 + orbit.eccentricity) / peri)
  return compare(actual, addVectors(parent.positionM, local), addVectors(parent.velocityMps, delta),
    span, speed + length(parent.velocityMps), effectiveMu / (peri * peri) + 1, 100)
}

// Two independently observed views. Never run the elliptic solver on a vessel.
export function compareVessel(actual: Motion, parent: Motion, local: Motion, parentMu: number, span: number) {
  const radius = length(local.positionM)
  return compare(actual, addVectors(parent.positionM, local.positionM), addVectors(parent.velocityMps, local.velocityMps),
    span, length(local.velocityMps) + length(parent.velocityMps), parentMu / (radius * radius) + 1, 10)
}
