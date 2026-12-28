import { stockCentralMu, stockPhysicalReferences } from '../../data/stockPhysics'
import { stockOrbitalElements } from '../../data/stockOrbitalElements'
import { opmReferences } from '../../data/opmReference'
import { opmOrbitalElements } from '../../data/opmOrbitalElements'
import { kcalbelohBodies, kcalbelohBodyFacts } from '../../data/kcalbelohReference'
import {
  kcalbelohOrbitalElements, kcalbelohOrbitalGravitationalParameters, kcalbelohOrbitalRadiusOverrides,
} from '../../data/kcalbelohOrbitalElements'
import type { OrbitalElements } from '../../types/orbital'
import { deriveOrbitalPeriod } from '../../utils/orbitalGeometry'
import { profiles, type Profile } from './profiles'

export interface Reference {
  id: string
  name: string
  parentId: string | null
  radiusM: number
  gravitationalParameter: number
  orbit?: OrbitalElements
}

const sun = 'stock:kerbol'
export const interstellar = 'kcalbeloh:kcalbeloh'
export const efil = 'kcalbeloh:efil'
export const kerbinRotationS = 21549.425183090
const runtimeNames = new Map([
  [sun, 'Sun'], ['kcalbeloh:simesystem', 'SimeSystem'], ['kcalbeloh:aralca', 'AralcA'],
  ['kcalbeloh:aralcb', 'AralcB'], ['kcalbeloh:wh3141a', 'WH3141A'], ['kcalbeloh:wh3141b', 'WH3141B'],
])

// Compose copies of the pinned numerical facts. No pack selection, planner
// overrides, estimates, radio edges or session data enter this catalog.
function reference(p: Profile) {
  const bodies = new Map<string, Reference>()
  const orbitRows = p.base === 'opm' ? [...stockOrbitalElements, ...opmOrbitalElements] : stockOrbitalElements
  const physics = p.base === 'opm' ? [...stockPhysicalReferences, ...opmReferences] : stockPhysicalReferences
  const mu = kcalbelohOrbitalGravitationalParameters
  bodies.set(sun, {
    id: sun, name: runtimeNames.get(sun)!, parentId: null,
    radiusM: p.distanceFactor ? kcalbelohOrbitalRadiusOverrides[sun]! : 261600000,
    gravitationalParameter: p.distanceFactor ? mu[sun]! : stockCentralMu,
  })
  for (const { bodyId: id, parentBodyId: parentId, elements } of orbitRows) {
    const { radiusM, gravitationalParameter } = physics.findLast(r => r.bodyId === id)!
    const key = id.split(':')[1]!
    // OPM replaces Eeloo in place. Stock and OPM internal names use title case.
    bodies.set(id, { id, name: key[0]!.toUpperCase() + key.slice(1), radiusM, gravitationalParameter,
      parentId, orbit: { ...elements } })
  }
  if (!p.distanceFactor) return bodies
  for (const { id, parentId, name, kind } of kcalbelohBodies) {
    if (kind === 'wormhole') continue
    const { radiusM } = kcalbelohBodyFacts.find(r => r.bodyId === id)!
    const { elements } = kcalbelohOrbitalElements.find(r => r.bodyId === id)!
    const orbit = { ...elements }
    if (id === interstellar) {
      // Conditional release signature only. Require the measured epoch to
      // match the zero-epoch Sun template + unshifted Kopernicus system.
      orbit.epochS = 0
      orbit.semiMajorAxisM! *= p.distanceFactor
      orbit.periodS = deriveOrbitalPeriod(orbit.semiMajorAxisM!, mu[sun]!)
    }
    // release-247 metadata order (0x170001e4, then 0x170001e5). Reflection
    // order is not a contract. Require independent readback of the degree
    // setter outcome. Never replace a missing observation or accept both.
    if (id === efil) orbit.meanAnomalyAtEpochRad = 184 * Math.PI / 180
    bodies.set(id, { id, name: runtimeNames.get(id) ?? name, parentId: parentId!, radiusM,
      gravitationalParameter: mu[id]!, orbit: orbit as OrbitalElements })
  }
  if (p.wormholes) {
    // Both templates clone Minmus and leave its anomaly untouched. A moves
    // to Sarnus AFTER[OPM]. Neither object creates a link in the planner.
    const minmus = bodies.get('stock:minmus')!.orbit!
    for (const [id, parentId, node, arg] of [
      ['kcalbeloh:wh3141a', p.base === 'opm' ? 'opm:sarnus' : 'stock:jool', 78, 38],
      ['kcalbeloh:wh3141b', 'kcalbeloh:sera', 303.40875864028902, 0],
    ] as const) {
      const { radiusM, semiMajorAxisM, inclinationDeg, eccentricity } = kcalbelohBodyFacts.find(r => r.bodyId === id)!
      bodies.set(id, { id, name: runtimeNames.get(id)!, parentId, radiusM, gravitationalParameter: 8 * 9.80665 * radiusM ** 2,
        orbit: { semiMajorAxisM, inclinationDeg, eccentricity, longitudeAscendingNodeDeg: node,
          argumentOfPeriapsisDeg: arg, meanAnomalyAtEpochRad: minmus.meanAnomalyAtEpochRad,
          epochS: 0, periodS: deriveOrbitalPeriod(semiMajorAxisM, bodies.get(parentId)!.gravitationalParameter) } })
    }
  }
  return bodies
}

export const references = profiles.map(profile => {
  const bodies = reference(profile)
  return { profile, bodies, names: new Map([...bodies.values()].map(b => [b.name, b])) }
})
export const stockBodyCount = references[0]!.bodies.size
