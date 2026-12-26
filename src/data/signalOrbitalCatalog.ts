import type { OrbitalBody, OrbitalElements } from '../types/orbital'
import type { BodyKind, DataSource, PlanetPack } from '../types/planner'
import { stockPhysicsSource } from './stockPhysics'
import { opmConfigSource } from './opmReference'
import { rssPhysicsSource } from './rssPhysics'
import { kcalbelohConfigSource } from './kcalbelohReference'
import { kcalbelohGravitySource } from './kcalbelohPhysics'
import { stockOrbitalElements, stockOrbitalElementsSource } from './stockOrbitalElements'
import { opmOrbitalElements, opmOrbitalElementsSource } from './opmOrbitalElements'
import { rssOrbitalElements, rssOrbitalSources } from './rssOrbitalElements'
import {
  kcalbelohOrbitalElements, kcalbelohOrbitalSources,
  kcalbelohOrbitalGravitationalParameters, kcalbelohOrbitalRadiusOverrides,
  kcalbelohOrbitalLimitations,
} from './kcalbelohOrbitalElements'
import { createPlanetaryReferenceResolver, referenceKey } from './planetaryReferences'

export interface SignalOrbitalBody extends OrbitalBody {
  name: string
  color: string
  kind: BodyKind
  sphereOfInfluenceM?: number
  sourceId?: string
  /** A compatibility patch can change parent gravity without changing a/e. */
  periodSourceId?: string
  limitations?: readonly string[]
}

export interface SignalOrbitalCatalog {
  bodies: SignalOrbitalBody[]
  selectableBodyIds: string[]
  sources: DataSource[]
  calendar: 'kerbin' | 'earth'
  /** RSS's Gregorian calendar starts at 1951-01-01 when UT is zero. */
  calendarEpochYear: number
  notes: string[]
}

interface OrbitReference {
  bodyId: string
  parentBodyId: string
  elements: Partial<OrbitalElements>
  sourceId: string
}

/** Reviewed default configurations only. No name-based inference or parameters
 * borrowed from a similarly named imported pack are used for dated positions.
 */
export function getSignalOrbitalCatalog(pack: PlanetPack, resolver = createPlanetaryReferenceResolver(pack)): SignalOrbitalCatalog {
  const { configuration } = resolver
  const trusted = configuration !== undefined
  const rss = configuration?.basePackId === 'rss'
  const opm = configuration?.basePackId === 'opm'
  const kcalbeloh = configuration?.addons.includes('Kcalbeloh')
  const orbits: OrbitReference[] = []
  const sources: DataSource[] = []
  const notes: string[] = []

  if (trusted && !rss) {
    orbits.push(...stockOrbitalElements)
    sources.push(stockPhysicsSource, stockOrbitalElementsSource)
  }
  if (opm) {
    orbits.push(...opmOrbitalElements)
    sources.push(opmConfigSource, opmOrbitalElementsSource)
  }
  if (rss) {
    orbits.push(...rssOrbitalElements)
    sources.push(rssPhysicsSource, ...rssOrbitalSources)
  }
  if (kcalbeloh) {
    orbits.push(...kcalbelohOrbitalElements)
    sources.push(kcalbelohConfigSource, kcalbelohGravitySource, ...kcalbelohOrbitalSources)
  }

  const orbitByKey = new Map(orbits.map(reference => [referenceKey(reference.bodyId, reference.parentBodyId), reference]))
  if (!trusted) notes.push('This custom or imported configuration has no reviewed orbital elements. Enter orbital data in Advanced mode, or use Manual link distance.')

  const bodies: SignalOrbitalBody[] = pack.bodies.filter(body => body.kind !== 'wormhole').map(body => {
    const key = referenceKey(body.id, body.parentId)
    const result = resolver.resolve(body.id)
    const reference = result.status === 'available' ? result.reference : undefined
    const orbitalReference = reference ? orbitByKey.get(key) : undefined
    if (trusted && !reference) notes.push(`No reviewed physical or orbital data matches ${body.name} in this hierarchy.`)
    const radiusOverride = trusted && kcalbeloh && reference ? kcalbelohOrbitalRadiusOverrides[body.id] : undefined
    const muOverride = trusted && kcalbeloh && reference ? kcalbelohOrbitalGravitationalParameters[body.id] : undefined
    return {
      id: body.id, name: body.name, color: body.color, kind: body.kind,
      parentBodyId: body.parentId,
      radiusM: radiusOverride ?? reference?.radiusM ?? NaN,
      sphereOfInfluenceM: reference?.relay?.sphereOfInfluenceM,
      gravitationalParameter: muOverride ?? reference?.gravitationalParameter,
      ...(body.parentId !== null && reference ? {
        orbit: { ...reference.orbit, ...orbitalReference?.elements },
      } : {}),
      ...(reference ? {
        sourceId: radiusOverride !== undefined || muOverride !== undefined
          ? kcalbelohConfigSource.id : orbitalReference?.sourceId ?? reference.source.id,
      } : {}),
      ...(trusted && kcalbeloh && reference && kcalbelohOrbitalLimitations[body.id]
        ? { limitations: [kcalbelohOrbitalLimitations[body.id]!] } : {}),
    }
  })

  if (trusted && kcalbeloh) {
    const parentMu = bodies.find(body => body.id === 'stock:kerbol')?.gravitationalParameter
    for (const body of bodies) {
      const semiMajorAxisM = body.orbit?.semiMajorAxisM
      if (!body.id.startsWith('stock:') || body.parentBodyId !== 'stock:kerbol'
        || !Number.isFinite(parentMu) || !(parentMu! > 0)
        || !Number.isFinite(semiMajorAxisM) || !(semiMajorAxisM! > 0)) continue
      // RealisticStarSize changes Kerbol's gravity. Stock periods were derived
      // from parent GM, so derive them from the effective parent GM here too.
      // Explicit Kcalbeloh binary-period patches are deliberately left intact.
      body.orbit = { ...body.orbit, periodS: 2 * Math.PI * Math.sqrt(semiMajorAxisM! ** 3 / parentMu!) }
      body.periodSourceId = kcalbelohConfigSource.id
    }
  }

  return {
    bodies,
    selectableBodyIds: bodies.filter(body => body.kind === 'planet' || body.kind === 'moon').map(body => body.id),
    sources: [...new Map(sources.map(source => [source.id, { ...source }])).values()],
    calendar: rss && trusted ? 'earth' : 'kerbin',
    calendarEpochYear: rss && trusted ? 1951 : 1,
    notes,
  }
}
