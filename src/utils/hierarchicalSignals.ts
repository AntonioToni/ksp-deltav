import type { OrbitalBody } from '../types/orbital'
import { orbitalLineage, sharedOrbitalFrame } from './orbitalGeometry'
import { evaluatePathHop, type PathHop, type PathRadio } from './signalPath'

export type SeparationBounds = { status: 'success'; min: number; max: number }
  | { status: 'unavailable'; reason: string }

export function boundOrbitalSeparation(bodies: readonly OrbitalBody[], a: string, b: string, circular: boolean): SeparationBounds {
  const unavailable = (reason: string): SeparationBounds => ({ status: 'unavailable', reason })
  if (a === b) return unavailable('A shared body centre cannot determine spacecraft separation. Same-body relay hops are not supported; Manual link distance in Advanced supports single links only.')
  const byId = new Map(bodies.map(body => [body.id, body]))
  try {
    const frame = sharedOrbitalFrame([orbitalLineage(byId, a), orbitalLineage(byId, b)])
    if (!frame) return unavailable('The bodies have no known common orbital frame. Check their parent data or use Manual link distance in Advanced.')
    const intervals: { min: number; max: number }[] = []
    for (const id of frame.edges.flat()) {
      const body = byId.get(id)!
      const axis = body.orbit?.semiMajorAxisM
      const eccentricity = circular ? 0 : body.orbit?.eccentricity
      if (axis === undefined || !Number.isFinite(axis) || axis <= 0 || axis > 1e16) {
        return unavailable(`${body.name ?? id} needs a valid semi-major axis. Enter orbital data or use Manual link distance in Advanced.`)
      }
      if (eccentricity === undefined || !Number.isFinite(eccentricity) || eccentricity < 0 || eccentricity >= 1) {
        return unavailable(`${body.name ?? id} needs an elliptic eccentricity. Enter orbital data, use Circular reference orbits, or supply a manual distance in Advanced.`)
      }
      intervals.push({ min: axis * (1 - eccentricity), max: axis * (1 + eccentricity) })
    }
    // Each uncancelled edge is a vector with radius between periapsis and
    // apoapsis. The longest possible contribution bounds the sum from above;
    // each minimum radius minus all other maxima bounds it from below.
    const max = intervals.reduce((sum, interval) => sum + interval.max, 0)
    const slack = max * Number.EPSILON * (intervals.length + 2)
    const min = Math.max(0, ...intervals.map((interval, i) =>
      interval.min - intervals.reduce((sum, other, j) => i === j ? sum : sum + other.max, 0) - slack))
    return { status: 'success', min, max: max + slack }
  } catch (error) {
    return unavailable((error as Error).message)
  }
}

export function boundHopPerformance(separation: Extract<SeparationBounds, { status: 'success' }>, hop: PathHop, kerbalism: PathRadio['kerbalism']) {
  return {
    lower: evaluatePathHop(hop, separation.max, kerbalism),
    upper: evaluatePathHop(hop, separation.min, kerbalism),
  }
}

/** Orbits that contribute to the common frame, in receiver-to-ancestor order. */
export function hierarchySweepOrbits(bodies: readonly OrbitalBody[], ids: readonly string[]) {
  const byId = new Map(bodies.map(body => [body.id, body]))
  try {
    const lines = ids.map(id => orbitalLineage(byId, id))
    const frame = sharedOrbitalFrame(lines)
    if (!frame || ids.every(id => byId.get(id)?.parentBodyId === frame.centerId)) return []
    return [...new Set([...frame.edges].reverse().flat())].flatMap(id => {
      const body = byId.get(id)!
      const parent = byId.get(body.parentBodyId ?? '')
      // The linked binary's two phases follow their common clock.
      return parent && parent.id !== 'kcalbeloh:simesystem' ? [{ id, label: `${body.name ?? id} around ${parent.name ?? parent.id}` }] : []
    })
  } catch {
    return []
  }
}
