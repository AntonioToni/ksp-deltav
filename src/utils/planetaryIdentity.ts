import { getKerbalismHomeOrbitRadiusM } from '../data/kerbalism'
import type { PlanetaryReferenceResolver } from '../data/planetaryReferences'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import type { CelestialBody, PlanetPack, RouteNode, UnpricedConnection } from '../types/planner'
import type { RelayBodyData } from '../types/relay'
import type { OrbitalElements } from '../types/orbital'

export const packFingerprintPrefix = 'planet-pack-v1:sha256:'
export const referenceFingerprintPrefix = 'planet-references-v1:sha256:'

export function bodyIdentity(body: CelestialBody) {
  const { id, parentId, kind, hasSurface, hasAtmosphere } = body
  const atmosphericBraking = hasAtmosphere && (kind === 'planet' || kind === 'moon') && body.supportsAtmosphericBraking !== false
  return Object.freeze({ id, parentId, kind, hasSurface, hasAtmosphere, atmosphericBraking })
}

export type BodyIdentity = ReturnType<typeof bodyIdentity>

export function stateIdentity(node: RouteNode, body: BodyIdentity) {
  const { id, kind, altitudeKm } = node
  return Object.freeze({ id, body, kind, altitudeKm: altitudeKm ?? null })
}

export type StateIdentity = ReturnType<typeof stateIdentity>

export function connectionIdentity(connection: UnpricedConnection, from: StateIdentity, to: StateIdentity) {
  const { id, forwardKind, reverseKind, sourceId } = connection
  return Object.freeze({ id, from, to, forwardKind, reverseKind, sourceId })
}

export type ConnectionIdentity = ReturnType<typeof connectionIdentity>

export const bodyFields = ['id', 'parentId', 'kind', 'hasSurface', 'hasAtmosphere', 'atmosphericBraking'] as const
export const physicalFields = ['radiusM', 'gravitationalParameter', 'atmosphereHeightM', 'sphereOfInfluenceM'] as const
export const orbitalFields = ['semiMajorAxisM', 'eccentricity', 'inclinationDeg', 'longitudeAscendingNodeDeg',
  'argumentOfPeriapsisDeg', 'meanAnomalyAtEpochRad', 'epochS', 'periodS'] as const satisfies readonly (keyof OrbitalElements)[]

function physicalValues(body: RelayBodyData) {
  return physicalFields.map(field => body[field] ?? null)
}

/** Fixed projections give JSON a canonical field order. The prefix also domains the hash. */
async function fingerprint(prefix: string, data: unknown, digest: SubtleCrypto): Promise<string> {
  const bytes = new TextEncoder().encode(prefix + JSON.stringify(data))
  const hash = new Uint8Array(await digest.digest('SHA-256', bytes))
  return prefix + Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('')
}

/** The caller supplies an authoritative built-in or a fully validated custom pack. */
export function fingerprintPlanningData(pack: PlanetPack, digest: SubtleCrypto): Promise<string> {
  const sources = pack.sources.map(({ id, budgetType }) => [id, budgetType ?? null] as const)
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
  const bodies = pack.bodies.map(body => {
    const identity = bodyIdentity(body)
    return bodyFields.map(field => identity[field])
  })
  const states = pack.nodes.map(({ id, bodyId, kind, altitudeKm }) => [id, bodyId, kind, altitudeKm ?? null])
  const maneuvers = pack.maneuvers.map(({ id, from, to, kind, deltaV, sourceId, directTransfer }) =>
    [id, from, to, kind, deltaV, sourceId, directTransfer === true])
  const connections = (pack.unpricedConnections ?? []).map(({ id, from, to, forwardKind, reverseKind, sourceId }) =>
    [id, from, to, forwardKind, reverseKind, sourceId])
  return fingerprint(packFingerprintPrefix, [pack.id, pack.transferHubBodyId ?? null, bodies, states, maneuvers, connections, sources], digest)
}

/** Pin the actual reference inputs, including the Signals overlay and calendar. */
export function fingerprintReferenceData(pack: PlanetPack, resolver: PlanetaryReferenceResolver, digest: SubtleCrypto): Promise<string> {
  const catalog = getSignalOrbitalCatalog(pack, resolver)
  const bodies = catalog.bodies.toSorted((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).map(body => {
    const preset = resolver.relayPreset(body.id)
    return [body.id, body.parentBodyId, body.kind, Number.isFinite(body.radiusM) ? body.radiusM : null,
      body.gravitationalParameter ?? null, orbitalFields.map(field => body.orbit?.[field] ?? null),
      preset ? physicalValues(preset) : null]
  })
  return fingerprint(referenceFingerprintPrefix, [pack.id, catalog.calendar, catalog.calendarEpochYear, bodies, catalog.selectableBodyIds.toSorted(),
    getKerbalismHomeOrbitRadiusM(pack, resolver)], digest)
}
