import { getSignalOrbitalCatalog } from '../../data/signalOrbitalCatalog'
import { stockPack } from '../../data/stock'
import type { OrbitalElements, Vector3 } from '../../types/orbital'
import { addVectors, deriveOrbitalPeriod, orbitalPositionAtUT, subtractVectors, vectorDistance } from '../../utils/orbitalGeometry'
import type { Inventory, Position, Residual } from '../provider'
import { requireTelemetry } from './policy'

type Body = Inventory['bodies'][number]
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

export function bodyOrbit(values: readonly number[], parentMu: number): OrbitalElements {
  const [a, e, i, node, arg, mean, epoch] = values as [number, number, number, number, number, number, number]
  requireTelemetry(values.length === 7 && values.every(Number.isFinite) && a > 0 && e >= 0 && e < 1
    && i >= 0 && i <= Math.PI && Number.isFinite(parentMu) && parentMu > 0, 'incompatible')
  return {
    semiMajorAxisM: a, eccentricity: e, inclinationDeg: i * 180 / Math.PI,
    longitudeAscendingNodeDeg: node * 180 / Math.PI, argumentOfPeriapsisDeg: arg * 180 / Math.PI,
    meanAnomalyAtEpochRad: mean, epochS: epoch, periodS: deriveOrbitalPeriod(a, parentMu),
  }
}

const stock = getSignalOrbitalCatalog(stockPack).bodies
export const stockBodyCount = stock.length

/** Exact reviewed set and parent graph. Compare orbital shape and vectors at
 * the reference epoch, avoiding singular node/apsis angles for circular orbits. */
export function verifyStock(bodies: readonly Body[]) {
  requireTelemetry(bodies.length === stock.length, 'incompatible')
  const matches = new Map<string, Body>()
  for (const body of bodies) {
    const expected = stock.find(ref => ref.name === (body.name === 'Sun' ? 'Kerbol' : body.name))
    requireTelemetry(expected && !matches.has(expected.id) && body.radiusM && body.gravitationalParameter
      && Math.abs(body.radiusM / expected.radiusM - 1) < 1e-6
      && Math.abs(body.gravitationalParameter / expected.gravitationalParameter! - 1) < 1e-5, 'incompatible')
    matches.set(expected.id, body)
  }
  return stock.map(ref => {
    const body = matches.get(ref.id)!
    const orbit = body.orbit
    if (ref.parentBodyId === null) {
      requireTelemetry(body.parentId === null && !orbit, 'incompatible')
    } else {
      const expected = ref.orbit as OrbitalElements
      requireTelemetry(matches.get(ref.parentBodyId)?.id === body.parentId && orbit
        && Math.abs(orbit.semiMajorAxisM / expected.semiMajorAxisM - 1) < 1e-6
        && Math.abs(orbit.eccentricity - expected.eccentricity) < 1e-6
        && Math.abs(orbit.inclinationDeg - expected.inclinationDeg) < 0.0001, 'incompatible')
      for (const ut of [0, expected.periodS / 4]) {
        requireTelemetry(vectorDistance(orbitalPositionAtUT(expected, ut), orbitalPositionAtUT(orbit, ut))
          < expected.semiMajorAxisM * 1e-4, 'incompatible')
      }
    }
    return { ...body, referenceId: ref.id }
  })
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
  const delta = subtractVectors(orbitalPositionAtUT(orbit, mid + .5), orbitalPositionAtUT(orbit, mid - .5))
  const peri = orbit.semiMajorAxisM * (1 - orbit.eccentricity)
  const speed = Math.sqrt(parentMu * (1 + orbit.eccentricity) / peri)
  return compare(actual, addVectors(parent.positionM, local), addVectors(parent.velocityMps, delta),
    span, speed + length(parent.velocityMps), parentMu / (peri * peri) + 1, 100)
}

// Two independently observed views. Never run the elliptic solver on a vessel.
export function compareVessel(actual: Motion, parent: Motion, local: Motion, parentMu: number, span: number) {
  const radius = length(local.positionM)
  return compare(actual, addVectors(parent.positionM, local.positionM), addVectors(parent.velocityMps, local.velocityMps),
    span, length(local.velocityMps) + length(parent.velocityMps), parentMu / (radius * radius) + 1, 10)
}
