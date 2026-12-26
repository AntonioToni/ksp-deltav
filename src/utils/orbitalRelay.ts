import type { OrbitalBody, OrbitalElements, Vector3 } from '../types/orbital'
import { deriveOrbitalPeriod, orbitalLineage, orbitalPositionAtUT, sharedOrbitalFrame, vectorDistance } from './orbitalGeometry'

export const relayPlane = 'stellar-xy-prograde-v1'

export interface AuthoredRelayOrbit {
  systemId: string
  parentId: string
  plane: typeof relayPlane
  radiusM: number
  phaseRad: number
  epochS: number
}

export type SignalRelay = { id: number; kind?: 'body'; bodyId: string }
  | { id: number; kind: 'orbit'; orbit: AuthoredRelayOrbit }

export type PositionedEndpoint = { kind: 'body'; bodyId: string }
  | { kind: 'orbit'; id: string; orbit: AuthoredRelayOrbit }

/** Map/evaluator identity. The slash prefix cannot be a catalog body ID. */
export const orbitalRelayId = (id: number) => '/relay/' + id
export const relayReferenceId = (relay: SignalRelay) => relay.kind === 'orbit' ? orbitalRelayId(relay.id) : relay.bodyId

type RegionBody = OrbitalBody & { kind: string; sphereOfInfluenceM?: number }
const positive = (value: number | undefined): value is number => Number.isFinite(value) && value! > 0

export function relayRegion(bodies: readonly RegionBody[], bodyIds: readonly string[]) {
  const byId = new Map(bodies.map(body => [body.id, body]))
  let parent: RegionBody | undefined
  try {
    const lines = bodyIds.map(id => orbitalLineage(byId, id))
    const frame = sharedOrbitalFrame(lines)
    // Permit a stellar ancestor shared by every endpoint. A barycenter or
    // black hole does not establish a reviewed stellar XY placement plane.
    const common = frame && orbitalLineage(byId, frame.centerId)
    parent = common?.map(id => byId.get(id)!).find(body => body.kind === 'star')
  } catch { /* The same invalid hierarchy is reported by the path evaluator. */ }
  if (!parent || !positive(parent.radiusM) || !positive(parent.gravitationalParameter)) {
    return { error: 'This route needs a shared stellar frame with a reviewed radius and gravity.' } as const
  }
  const children = bodies.filter(body => body.parentBodyId === parent.id)
  if (children.some(body => body.kind !== 'planet')) {
    return { error: 'This stellar region has companions outside the supported single-star model.' } as const
  }
  const exclusions = children.flatMap(body => {
    const { semiMajorAxisM: axis, eccentricity: eccentricity } = body.orbit ?? {}
    const soi = positive(body.sphereOfInfluenceM) ? body.sphereOfInfluenceM
      : positive(axis) && positive(body.gravitationalParameter)
        ? axis * (body.gravitationalParameter / parent!.gravitationalParameter!) ** .4 : undefined
    return positive(axis) && eccentricity !== undefined && eccentricity >= 0 && eccentricity < 1
      && positive(soi) && positive(body.radiusM) ? [{ id: body.id, name: body.name ?? body.id,
        distance: axis * (1 + eccentricity), radiusM: Math.max(soi, body.radiusM) }] : []
  })
  if (!exclusions.length || exclusions.length !== children.length) {
    return { error: 'Placement needs reviewed orbits, radii and sphere-of-influence data for this star’s planets.' } as const
  }
  // One outer planet SOI beyond apoapsis keeps the limit tied to the
  // reviewed system scale. A nested star additionally needs a reviewed SOI.
  const extent = Math.max(...exclusions.map(body => body.distance + body.radiusM))
  const outerRadiusM = parent.parentBodyId === null ? extent : positive(parent.sphereOfInfluenceM)
    ? Math.min(extent, parent.sphereOfInfluenceM) : NaN
  if (!(outerRadiusM > parent.radiusM) || outerRadiusM > 1e16) {
    return { error: 'This star has no verified outer placement boundary in the shared frame.' } as const
  }
  return { parent, exclusions, outerRadiusM } as const
}

export type StellarRelayRegion = Exclude<ReturnType<typeof relayRegion>, { error: string }>

export function relayElements(orbit: AuthoredRelayOrbit, parent: OrbitalBody): OrbitalElements | null {
  const periodS = deriveOrbitalPeriod(orbit.radiusM, parent.gravitationalParameter ?? NaN)
  if (orbit.parentId !== parent.id || orbit.plane !== relayPlane || !positive(periodS)
    || !(orbit.radiusM > parent.radiusM && orbit.radiusM <= 1e16)
    || !Number.isFinite(orbit.epochS) || !Number.isFinite(orbit.phaseRad) || Math.abs(orbit.phaseRad) > Math.PI) return null
  return { semiMajorAxisM: orbit.radiusM, periodS, epochS: orbit.epochS, meanAnomalyAtEpochRad: orbit.phaseRad,
    eccentricity: 0, inclinationDeg: 0, longitudeAscendingNodeDeg: 0, argumentOfPeriapsisDeg: 0 }
}

export function previewRelayOrbit(region: StellarRelayRegion, systemId: string, radiusM: number, phaseRad: number,
  epochS: number, positions: Readonly<Record<string, Vector3>>) {
  const orbit: AuthoredRelayOrbit = { systemId, parentId: region.parent.id, plane: relayPlane, radiusM, phaseRad, epochS }
  if (radiusM <= region.parent.radiusM) return { error: 'Choose a point outside the central star.' } as const
  if (radiusM > region.outerRadiusM) return { error: 'Choose a point inside the supported stellar region.' } as const
  const elements = relayElements(orbit, region.parent)
  const origin = positions[region.parent.id]
  if (!elements || !origin) return { error: 'Enter a finite radius, orbital angle and inspection date in this stellar frame.' } as const
  const relative = orbitalPositionAtUT(elements, epochS)
  const point = { x: origin.x + relative.x, y: origin.y + relative.y, z: origin.z + relative.z }
  for (const body of region.exclusions) {
    const center = positions[body.id]
    if (!center) return { error: 'Cannot verify clearance from ' + body.name + ' at this date.' } as const
    if (vectorDistance(point, center) <= body.radiusM) return { error: 'Choose a point outside the sphere of influence of ' + body.name + '.' } as const
  }
  return { orbit, point, periodS: elements.periodS } as const
}

/** Preview the complete group before any authored relay or antenna state changes. */
export function previewRelayConstellation(region: StellarRelayRegion, systemId: string, radiusM: number, anchorRad: number,
  epochS: number, count: number, positions: Readonly<Record<string, Vector3>>) {
  if (count !== 1 && count !== 2 && count !== 3) return { error: 'Choose one, two or three relays.' } as const
  const relays: Exclude<ReturnType<typeof previewRelayOrbit>, { error: string }>[] = []
  for (let index = 0; index < count; index++) {
    const target = anchorRad + 2 * Math.PI * index / count
    const phaseRad = index === 0 ? anchorRad : Math.atan2(Math.sin(target), Math.cos(target))
    const preview = previewRelayOrbit(region, systemId, radiusM, phaseRad, epochS, positions)
    if ('error' in preview) return { error: count === 1 ? preview.error : `Relay ${index + 1} · ${preview.error}` } as const
    relays.push(preview)
  }
  return { relays } as const
}

export function formatOrbitalCoordinate(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return ''
  const rounded = Number(value.toFixed(decimals))
  return String(Math.abs(value) < 10 ** -decimals && value !== 0 ? Number(value.toPrecision(3)) : rounded)
}

export function compatibleRelayGroup(relays: readonly SignalRelay[], referenceId: number) {
  const reference = relays.find(row => row.id === referenceId)
  if (reference?.kind !== 'orbit') return []
  const { orbit } = reference
  const rest = relays.filter((row): row is Extract<SignalRelay, { kind: 'orbit' }> =>
    row.id !== referenceId && row.kind === 'orbit' && orbit.systemId === row.orbit.systemId &&
    orbit.parentId === row.orbit.parentId && orbit.plane === row.orbit.plane &&
    // Tolerance covers a numeric input round trip without equating different orbits.
    Math.abs(orbit.radiusM - row.orbit.radiusM) <= 8 * Number.EPSILON * orbit.radiusM)
  return [reference, ...rest.sort((a, b) => a.id - b.id)]
}

export function previewRelaySpacing(group: ReturnType<typeof compatibleRelayGroup>, region: StellarRelayRegion,
  ut: number, positions: Readonly<Record<string, Vector3>>) {
  const reference = group[0]
  if (!reference || group.length < 2 || group.length > 3 || !Number.isFinite(ut)) return { error: 'Select compatible equal-radius orbital relays.' } as const
  const elements = relayElements(reference.orbit, region.parent)
  if (!elements) return { error: 'The reference orbit is unavailable.' } as const
  const point = orbitalPositionAtUT(elements, ut)
  const phase = Math.atan2(point.y, point.x)
  const changes = []
  for (const [index, row] of group.slice(1).entries()) {
    const target = phase + 2 * Math.PI * (index + 1) / group.length
    const next = previewRelayOrbit(region, row.orbit.systemId, row.orbit.radiusM, Math.atan2(Math.sin(target), Math.cos(target)), ut, positions)
    if ('error' in next) return { error: next.error } as const
    changes.push({ ...next, id: row.id })
  }
  return { changes } as const
}
