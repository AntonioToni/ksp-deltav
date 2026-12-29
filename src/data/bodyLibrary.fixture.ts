import type { CelestialBody, PlanetPack } from '../types/planner'

/** Extend docs/examples/custom-pack.json to the 100-body import limit for tests. */
export function largeBodyPack(haven: PlanetPack): PlanetPack {
  const others = Array.from({ length: 96 }, (_, index): CelestialBody => {
    const n = index + 1
    return {
      id: `fixture:moon-${n}`,
      name: n <= 2 ? 'Twin' : n === 4 ? 'A'.repeat(80) : `Moon ${n}`,
      parentId: n > 4 && n <= 14 ? `fixture:moon-${n - 1}` : 'example:haven',
      kind: 'moon', hasSurface: true, hasAtmosphere: false, color: '#92d5c6',
    }
  })
  return {
    ...haven, id: 'example-large', name: 'Large example system', shortName: 'Large',
    bodies: [...haven.bodies, ...others,
      { id: 'fixture:star', name: 'Second star', kind: 'star', parentId: null, hasSurface: false, hasAtmosphere: false, color: '#ffd36e' }],
  }
}
