import type { PlanetPack } from '../types/planner'
import { groupCelestialBodyOptions } from '../utils/celestialBodyOptions'
import { commNetSources } from './commnet'
import { createPlanetaryReferenceResolver, type RelayBodyPreset } from './planetaryReferences'
import { getSignalOrbitalCatalog } from './signalOrbitalCatalog'

/** Pack facts and browsing options only. Share one instance for the active pack. */
export function createPlanetarySystem(pack: PlanetPack) {
  const references = createPlanetaryReferenceResolver(pack)
  const catalog = getSignalOrbitalCatalog(pack, references)
  const stellarReferences = new Map(catalog.bodies
    .filter(body => body.kind === 'star' && body.sourceId).map(body => [body.id, body]))
  const relayBodies = pack.bodies.filter(body => body.kind === 'planet' || body.kind === 'moon')
  return {
    pack, references, catalog, stellarReferences, relayBodies,
    browsableBodies: [...relayBodies, ...pack.bodies.filter(body => stellarReferences.has(body.id))],
    signalBodies: catalog.bodies.filter(body => catalog.selectableBodyIds.includes(body.id)),
    bodySystems: groupCelestialBodyOptions(catalog.bodies),
    bodyDataSystems: groupCelestialBodyOptions(catalog.bodies, true),
    presetSource: (preset?: RelayBodyPreset) => commNetSources.find(source => source.id === preset?.sourceId),
  }
}

export type PlanetarySystem = ReturnType<typeof createPlanetarySystem>
