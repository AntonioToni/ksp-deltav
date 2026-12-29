import type { BodyKind, CelestialBody, PlanetPack } from '../types/planner'
import { deriveOrbitalPeriod } from '../utils/orbitalGeometry'
import type { PlanetaryReferenceResolver } from './planetaryReferences'
import type { SignalOrbitalCatalog } from './signalOrbitalCatalog'

const bodyKinds: Record<BodyKind, string> = {
  star: 'Star', 'black-hole': 'Black hole', barycenter: 'Barycenter',
  wormhole: 'Wormhole', planet: 'Planet', moon: 'Moon',
}

// The orbital category in the pack does not always describe the body's composition.
const referenceTypes: Record<string, string | undefined> = {
  'stock:moho': 'Terrestrial planet', 'stock:eve': 'Terrestrial planet',
  'stock:kerbin': 'Terrestrial planet', 'stock:duna': 'Terrestrial planet',
  'stock:jool': 'Gas giant', 'opm:sarnus': 'Gas giant',
  'rss:mercury': 'Terrestrial planet', 'rss:venus': 'Terrestrial planet',
  'rss:earth': 'Terrestrial planet', 'rss:mars': 'Terrestrial planet',
  'rss:jupiter': 'Gas giant', 'rss:saturn': 'Gas giant',
  'rss:uranus': 'Ice giant', 'rss:neptune': 'Ice giant',
  'rss:ceres': 'Dwarf planet', 'rss:pluto': 'Dwarf planet', 'rss:vesta': 'Asteroid',
}

export const standardGravity = 9.80665
const scientific = new Intl.NumberFormat('en-US', { notation: 'scientific', maximumSignificantDigits: 6 })
const superscript: Record<string, string> = {
  '-': '⁻', '+': '⁺', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
}

export function scientificValue(value: number) {
  return scientific.format(value).replace(/E([+-]?\d+)/, (_, exponent: string) => ` × 10${[...exponent].map(character => superscript[character]).join('')}`)
}

export const positive = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value > 0

/** Use only the selected pack's reviewed catalog, never relay edits or Signals drafts. */
export function bodyCharacteristics(body: CelestialBody, pack: PlanetPack, catalog: SignalOrbitalCatalog, references: PlanetaryReferenceResolver) {
  const item = catalog.bodies.find(candidate => candidate.id === body.id)
  const result = references.resolve(body.id)
  const reviewed = result.status === 'available' ? result.reference : undefined
  const type = reviewed && Object.hasOwn(referenceTypes, body.id) ? referenceTypes[body.id] : undefined
  const lowOrbitKm = pack.nodes.find(node => node.bodyId === body.id && node.kind === 'orbit' && positive(node.altitudeKm))?.altitudeKm
  const radiusM = item?.radiusM
  const mu = item?.gravitationalParameter
  const gravity = positive(radiusM) && positive(mu) ? mu / radiusM ** 2 : undefined
  const escapeKmS = positive(radiusM) && positive(mu) ? Math.sqrt(2 * mu / radiusM) / 1000 : undefined
  const orbit = item?.orbit
  const parentMu = catalog.bodies.find(candidate => candidate.id === body.parentId)?.gravitationalParameter
  const periodS = positive(orbit?.periodS) ? orbit.periodS : deriveOrbitalPeriod(orbit?.semiMajorAxisM ?? NaN, parentMu ?? NaN)
  return { type: type ?? bodyKinds[body.kind], item, reviewed, lowOrbitKm, radiusM, mu, gravity, escapeKmS, orbit, parentMu, periodS }
}
