import type { PlanetPack } from '../types/planner'
import { createPlanetaryReferenceResolver } from './planetaryReferences'
import type { RadioProfileId } from './radioProfiles'

/** Reviewed home-system reference only; custom packs need an explicit exponent. */
export function getKerbalismHomeOrbitRadiusM(pack: PlanetPack, resolver = createPlanetaryReferenceResolver(pack)): number | null {
  return pack.transferHubBodyId ? resolver.commonCenterOrbit(pack.transferHubBodyId)?.semiMajorAxisM ?? null : null
}

/** Retain the selected power baseline when restoring Kerbalism. */
export function getKerbalismRadioProfileId(id: RadioProfileId): RadioProfileId {
  if (id === 'pbc' || id === 'pbc-kerbalism') return 'pbc-kerbalism'
  if (id === 'rss' || id === 'rss-kerbalism') return 'rss-kerbalism'
  if (id === 'rss-cbk' || id === 'rss-cbk-kerbalism') return 'rss-cbk-kerbalism'
  return 'kerbalism'
}
