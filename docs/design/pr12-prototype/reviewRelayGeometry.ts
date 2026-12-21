import type { OrbitalBody, OrbitalElements, Vector3 } from '../types/orbital'
import { addVectors, deriveOrbitalPeriod, orbitalPositionAtUT, subtractVectors, vectorDistance } from '../utils/orbitalGeometry'

export interface RelayRegion {
  parent: OrbitalBody
  origin: Vector3
  outerRadiusM: number
}

export function relayRegion(parent: OrbitalBody, origin: Vector3, bodies: readonly OrbitalBody[]): RelayRegion | undefined {
  const apoapses = bodies.flatMap(({ parentBodyId, orbit }) => {
    const axis = orbit?.semiMajorAxisM
    const eccentricity = orbit?.eccentricity
    return parentBodyId === parent.id && axis !== undefined && axis > 0 && eccentricity !== undefined &&
      eccentricity >= 0 && eccentricity < 1 ? [axis * (1 + eccentricity)] : []
  })
  const outerRadiusM = Math.max(0, ...apoapses) * 1.12
  if (![origin.x, origin.y, origin.z, parent.radiusM, parent.gravitationalParameter].every(Number.isFinite) ||
    !(parent.radiusM > 0) || !(parent.gravitationalParameter && parent.gravitationalParameter > 0) ||
    !Number.isFinite(outerRadiusM) || outerRadiusM <= parent.radiusM) return undefined
  return { parent, origin, outerRadiusM }
}

export type Placement = { orbit: OrbitalElements } | { error: string }

export function placeInRelayRegion(point: Vector3, region: RelayRegion, epochS: number,
  excluded: ReadonlyArray<{ name: string; center: Vector3; radiusM: number }>): Placement {
  const relative = subtractVectors(point, region.origin)
  const radiusM = Math.hypot(relative.x, relative.y)
  if (![radiusM, relative.z, epochS].every(Number.isFinite) || relative.z !== 0 || epochS < 0) {
    return { error: 'Select a finite point in the reference plane at a valid UT.' }
  }
  if (radiusM <= region.parent.radiusM) return { error: 'This point is inside the central body.' }
  if (radiusM > region.outerRadiusM) return { error: 'Outside the supported stellar region.' }
  const obstruction = excluded.find(body => vectorDistance(point, body.center) <= body.radiusM)
  if (obstruction) return { error: 'Inside the exclusion region for ' + obstruction.name + '.' }
  const periodS = deriveOrbitalPeriod(radiusM, region.parent.gravitationalParameter!)
  if (!Number.isFinite(periodS) || periodS <= 0) return { error: 'The orbital period is unavailable for this point.' }
  return { orbit: { semiMajorAxisM: radiusM, epochS, periodS, eccentricity: 0, inclinationDeg: 0,
    longitudeAscendingNodeDeg: 0, argumentOfPeriapsisDeg: 0, meanAnomalyAtEpochRad: Math.atan2(relative.y, relative.x) } }
}

export function pointAtInspection(orbit: OrbitalElements, origin: Vector3, utS: number) {
  return addVectors(origin, orbitalPositionAtUT(orbit, utS))
}
