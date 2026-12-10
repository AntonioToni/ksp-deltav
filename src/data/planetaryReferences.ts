import type { OrbitalElements } from '../types/orbital'
import type { CelestialBody, DataSource, PlanetPack } from '../types/planner'
import { kcalbelohBodies, kcalbelohBodyFacts, kcalbelohConfigSource } from './kcalbelohReference'
import { kcalbelohPhysicalReferences } from './kcalbelohPhysics'
import { kcalbelohOrbitalGravitationalParameters } from './kcalbelohOrbitalElements'
import { opmConfigSource, opmReferences } from './opmReference'
import { builtInConfigurations, planetPacks } from './planetPacks'
import { rssCentralMu, rssPhysicalReferences, rssPhysicsSource } from './rssPhysics'
import { stockCentralMu, stockPhysicalReferences, stockPhysicsSource, type StockPhysicalReference } from './stockPhysics'

export interface RelayBodyPreset {
  readonly bodyId: string
  readonly parentBodyId: string
  readonly radiusM: number
  readonly gravitationalParameter: number
  readonly atmosphereHeightM: number
  readonly sphereOfInfluenceM: number
  readonly sourceId: string
}

interface BodyReference {
  readonly radiusM: number
  readonly gravitationalParameter?: number
  readonly orbit?: Readonly<Partial<OrbitalElements>>
  readonly source: DataSource
  readonly relay?: RelayBodyPreset
}

type ReferenceResult =
  | { status: 'available'; reference: BodyReference }
  | { status: 'unavailable'; reason: 'unknown-body' | 'unreviewed-pack' | 'incompatible-body' | 'missing-reference' }

export const referenceKey = (bodyId: string, parentBodyId: string | null) => `${bodyId}|${parentBodyId ?? ''}`

const gravitationalParameters = new Map([
  ['stock:kerbol', stockCentralMu],
  ...[...stockPhysicalReferences, ...opmReferences].map(row => [row.bodyId, row.gravitationalParameter] as const),
])

function fromPhysicalRow(row: StockPhysicalReference & { sphereOfInfluenceM?: number }, source: DataSource, relaySourceId: string) {
  const { bodyId, parentBodyId, radiusM, gravitationalParameter, atmosphereHeightM, semiMajorAxisM,
    eccentricity, inclinationDeg, longitudeOfAscendingNodeDeg } = row
  // Network retains its local clearance policy for the stock body rows in composed packs.
  const sphereOfInfluenceM = row.sphereOfInfluenceM
    ?? semiMajorAxisM * (gravitationalParameter / gravitationalParameters.get(parentBodyId)!) ** (2 / 5)
  return [referenceKey(bodyId, parentBodyId), {
    radiusM, gravitationalParameter, source,
    orbit: { semiMajorAxisM, eccentricity, inclinationDeg, longitudeAscendingNodeDeg: longitudeOfAscendingNodeDeg },
    relay: { bodyId, parentBodyId, radiusM, gravitationalParameter, atmosphereHeightM, sphereOfInfluenceM, sourceId: relaySourceId },
  }] as const
}

const kcalbelohParents = new Map(kcalbelohBodies.filter(body => body.kind !== 'wormhole').map(body => [body.id, body.parentId]))
const kcalbelohRelayRows = new Map(kcalbelohPhysicalReferences.map(row => [row.bodyId, row]))
const stockFacts = new Map<string, BodyReference>([
  [referenceKey('stock:kerbol', null), { radiusM: 261_600_000, gravitationalParameter: stockCentralMu, source: stockPhysicsSource }],
  ...stockPhysicalReferences.map(row => fromPhysicalRow(row, stockPhysicsSource, 'commnet-stock-bodies')),
])
const opmFacts = new Map<string, BodyReference>(opmReferences.map(row => fromPhysicalRow(row, opmConfigSource, 'commnet-opm-bodies')))
const rssFacts = new Map<string, BodyReference>([
  [referenceKey('rss:sun', null), { radiusM: 696_342_000, gravitationalParameter: rssCentralMu, source: rssPhysicsSource }],
  ...rssPhysicalReferences.map(row => fromPhysicalRow(row, rssPhysicsSource, 'commnet-rss-bodies')),
])
const kcalbelohFacts = new Map<string, BodyReference>(kcalbelohBodyFacts.flatMap(({ bodyId, radiusM, semiMajorAxisM, eccentricity, inclinationDeg }) => {
  const parentBodyId = kcalbelohParents.get(bodyId)
  if (parentBodyId === undefined) return []
  const row = kcalbelohRelayRows.get(bodyId)
  return [[referenceKey(bodyId, parentBodyId), {
    radiusM, source: kcalbelohConfigSource,
    gravitationalParameter: row?.gravitationalParameter ?? kcalbelohOrbitalGravitationalParameters[bodyId],
    orbit: { semiMajorAxisM, eccentricity, inclinationDeg },
    ...(row && { relay: {
      bodyId, parentBodyId: row.parentBodyId, radiusM: row.radiusM,
      gravitationalParameter: row.gravitationalParameter, atmosphereHeightM: row.atmosphereHeightM,
      sphereOfInfluenceM: row.sphereOfInfluenceM, sourceId: 'commnet-kcalbeloh-bodies',
    } }),
  }] as const]
}))

export const relayBodyPresets = [stockFacts, opmFacts, rssFacts, kcalbelohFacts].flatMap(facts =>
  [...facts.values()].flatMap(reference => reference.relay ? [reference.relay] : []),
)

const baseFacts = new Map([
  ['stock', stockFacts],
  ['opm', new Map([...stockFacts, ...opmFacts])],
  ['rss', rssFacts],
])
const reviewedPacks = new Map(planetPacks.map(pack => {
  const composition = builtInConfigurations.find(configuration => configuration.pack.id === pack.id)
  const basePackId = composition?.basePackId ?? pack.id
  const addons = composition?.addons ?? []
  const base = baseFacts.get(basePackId)
  const facts = addons.includes('Kcalbeloh') ? new Map([...(base ?? []), ...kcalbelohFacts]) : base
  return [pack.id, { pack, configuration: { id: pack.id, basePackId, addons }, facts, bodies: new Map(pack.bodies.map(body => [body.id, body])) }]
}))

export function createPlanetaryReferenceResolver(pack: PlanetPack) {
  const bodies: ReadonlyMap<string, CelestialBody> = new Map(pack.bodies.map(body => [body.id, body]))
  const reviewed = reviewedPacks.get(pack.id)

  function matches(body: CelestialBody, reviewed: ReadonlyMap<string, CelestialBody>, checkPhysicalFlags: boolean): boolean {
    let candidate: CelestialBody | undefined = body
    let expected = reviewed.get(body.id)
    while (candidate && expected) {
      if (candidate.id !== expected.id || candidate.kind !== expected.kind || candidate.parentId !== expected.parentId
        || checkPhysicalFlags && (candidate.hasSurface !== expected.hasSurface || candidate.hasAtmosphere !== expected.hasAtmosphere)) return false
      if (candidate.parentId === null) return true
      candidate = bodies.get(candidate.parentId)
      expected = reviewed.get(candidate?.id ?? '')
    }
    return false
  }

  function resolve(bodyId: string): ReferenceResult {
    const body = bodies.get(bodyId)
    if (!body) return { status: 'unavailable', reason: 'unknown-body' }
    if (!reviewed) return { status: 'unavailable', reason: 'unreviewed-pack' }
    if (!matches(body, reviewed.bodies, false)) return { status: 'unavailable', reason: 'incompatible-body' }
    const reference = reviewed.facts?.get(referenceKey(bodyId, body.parentId))
    return reference ? { status: 'available', reference } : { status: 'unavailable', reason: 'missing-reference' }
  }

  function relayPreset(bodyId: string) {
    const result = resolve(bodyId)
    return result.status === 'available' ? result.reference.relay : undefined
  }

  /** A structural match can suggest local relay values for explicit use. */
  function matchingRelayPreset(bodyId: string) {
    const body = bodies.get(bodyId)
    if (reviewed || !body) return undefined
    const key = referenceKey(bodyId, body.parentId)
    for (const candidate of reviewedPacks.values()) {
      const preset = candidate.facts?.get(key)?.relay
      if (preset && matches(body, candidate.bodies, true)) return { preset, pack: candidate.pack }
    }
  }

  function commonCenterOrbit(bodyId: string) {
    const body = bodies.get(bodyId)
    if (body?.kind !== 'planet' || body.parentId === null) return undefined
    const parent = bodies.get(body.parentId)
    if (parent?.kind !== 'star' && parent?.kind !== 'black-hole') return undefined
    const orbit = resolve(bodyId)
    const center = resolve(parent.id)
    if (orbit.status !== 'available' || center.status !== 'available') return undefined
    const { semiMajorAxisM, eccentricity } = orbit.reference.orbit ?? {}
    if (semiMajorAxisM === undefined || !Number.isFinite(semiMajorAxisM)
      || semiMajorAxisM <= center.reference.radiusM || eccentricity === undefined) return undefined
    return { body, parent, semiMajorAxisM, eccentricity, source: orbit.reference.source, center: center.reference }
  }

  return { bodies, configuration: reviewed?.configuration, resolve, relayPreset, matchingRelayPreset, commonCenterOrbit }
}

export type PlanetaryReferenceResolver = ReturnType<typeof createPlanetaryReferenceResolver>
