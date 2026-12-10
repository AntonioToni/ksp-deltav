import type { DataSource, PlanetPack } from '../types/planner'
import { kcalbelohConfigSource } from './kcalbelohReference'
import { opmConfigSource } from './opmReference'
import { rssConfigBase, rssPhysicsSource } from './rssPhysics'
import { stockPhysicsSource } from './stockPhysics'
import { createPlanetaryReferenceResolver } from './planetaryReferences'

export interface SignalOrbitPreset {
  id: string
  name: string
  color: string
  parentBodyId: string
  semiMajorAxisM: number
  eccentricity: number
  sourceId: string
}

export interface SignalCenterPreset {
  id: string
  name: string
  color: string
  radiusM: number
  sourceId: string
}

const stockCenterSource: DataSource = {
  id: 'signal-kerbol-radius',
  title: 'KSPTOT Kerbol physical radius · pinned revision, converted from km',
  url: stockPhysicsSource.url,
}
const rssCenterSource: DataSource = {
  id: 'signal-rss-sun-radius',
  title: 'Official RSS Sun physical radius · pinned revision',
  url: `${rssConfigBase}/Sun.cfg`,
}

export const interplanetarySources: readonly DataSource[] = Object.freeze([
  stockPhysicsSource, opmConfigSource, rssPhysicsSource, kcalbelohConfigSource,
  stockCenterSource, rssCenterSource,
  {
    id: 'commnet-signal-strength',
    title: 'Stock CommNet signal-strength curve · pinned calculator reference',
    url: 'https://github.com/IgaguriMK/ksp-commnet-calculator-core/blob/2ee8d9af84f2c0bb9d4287b9d80123dfba2efd80/src/endpoint.rs',
  },
].map(source => Object.freeze({ ...source })))

/** Reviewed default-scale common-center pairs; unfamiliar packs need manual geometry. */
export function getInterplanetaryPresets(pack: PlanetPack): {
  orbits: SignalOrbitPreset[]
  centers: SignalCenterPreset[]
} {
  const resolver = createPlanetaryReferenceResolver(pack)
  if (!resolver.configuration) return { orbits: [], centers: [] }
  const centersById = new Map<string, SignalCenterPreset>()
  const candidates: SignalOrbitPreset[] = pack.bodies.flatMap(body => {
    const orbit = resolver.commonCenterOrbit(body.id)
    if (!orbit) return []
    const { parent, center } = orbit
    const sourceId = parent.id === 'stock:kerbol' ? stockCenterSource.id
      : parent.id === 'rss:sun' ? rssCenterSource.id : center.source.id
    centersById.set(parent.id, { id: parent.id, name: parent.name, color: parent.color, radiusM: center.radiusM, sourceId })
    return [{
      id: body.id, name: body.name, color: body.color, parentBodyId: parent.id,
      semiMajorAxisM: orbit.semiMajorAxisM, eccentricity: orbit.eccentricity, sourceId: orbit.source.id,
    }]
  })
  const eligibleCenters = new Set(candidates.filter(candidate =>
    candidates.filter(other => other.parentBodyId === candidate.parentBodyId).length >= 2,
  ).map(candidate => candidate.parentBodyId))
  const orbits = candidates.filter(candidate => eligibleCenters.has(candidate.parentBodyId))
  return { orbits, centers: [...eligibleCenters].map(id => centersById.get(id)!) }
}
