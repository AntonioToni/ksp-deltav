import type { Inventory } from '../provider'
import { InvalidTelemetry, stockBodyCount } from './policy.ts'

type Base = 'stock' | 'opm'
type Factor = 1 | 0.1
export type ProfileId = Base | `${Base}+kcalbeloh:${Factor}:${'wh' | 'no-wh'}`
export interface Profile {
  readonly id: ProfileId
  readonly base: Base
  readonly distanceFactor?: Factor
  readonly wormholes: boolean
  readonly count: number
  readonly calendar: 'kerbin'
}

// Runtime bodies, including the barycenter and any wormholes. A planner
// context, selected planet pack or server-provided display label is not an ID.
export const profiles: readonly Profile[] = (['stock', 'opm'] as const).flatMap(base => {
  const count = base === 'stock' ? stockBodyCount : stockBodyCount + 15
  const plain: Profile = { id: base, base, count, calendar: 'kerbin', wormholes: false }
  return [plain, ...([1, 0.1] as const).flatMap(distanceFactor =>
    [false, true].map((wormholes): Profile => ({
      ...plain, id: `${base}+kcalbeloh:${distanceFactor}:${wormholes ? 'wh' : 'no-wh'}`,
      distanceFactor, wormholes, count: count + 31 + (wormholes ? 2 : 0),
    })))]
})

export function profileFor(id: string) {
  return profiles.find(p => p.id === id)
}

// Explicit opt-in for the local diagnostic owner. Other callers continue
// to pin a specific expected ID through discovery and every read.
export const recognizeProfile = {
  accepts(inventory: Inventory) {
    const p = profileFor(inventory.systemId)
    return !!p && p.count === inventory.bodies.length && p.calendar === inventory.calendar
      && inventory.coverage?.complete === true
  },
}

export function profileLabel(p: Profile, includeDistance = true) {
  const base = p.base === 'opm' ? 'OPM' : 'Stock'
  return p.distanceFactor ? base + ' + Kcalbeloh · wormholes ' + (p.wormholes ? 'on' : 'off')
    + (includeDistance ? ' · DistanceFactor ' + p.distanceFactor : '') : base
}

export const compatibilityFields = {
  identity: ['Runtime identity', ''],
  count: ['Body count', 'bodies'],
  wormholes: ['Wormhole pair', ''],
  parent: ['Reference body', ''],
  radiusM: ['Equatorial radius', 'm'],
  gravitationalParameter: ['GM', 'm³/s²'],
  rotation: ['Kerbin sidereal day', 's'],
  semiMajorAxisM: ['Semimajor axis', 'm'],
  eccentricity: ['Eccentricity', ''],
  inclinationDeg: ['Inclination', '°'],
  longitudeAscendingNodeDeg: ['Longitude of ascending node', '°'],
  argumentOfPeriapsisDeg: ['Argument of periapsis', '°'],
  epochS: ['Orbit epoch', 's'],
  periodS: ['Orbital period', 's'],
  meanAnomalyAtEpochRad: ['Mean anomaly at epoch', 'rad'],
  position: ['Signed position error', 'm'],
  velocity: ['Signed velocity error', 'm/s'],
  system: ['Expected profile', ''],
} as const

// Closed vocabulary and public reference IDs only. Never pass an Error,
// runtime key, orbit sample or vessel to a compatibility report.
export interface CompatibilityIssue {
  kind: 'mismatch' | 'unavailable'
  stage: 'identities' | 'graph' | 'physics' | 'orbit' | 'calendar' | 'profile'
  field: keyof typeof compatibilityFields
  count: number
  candidate?: ProfileId
  expectedProfile?: ProfileId
  distanceKnown?: boolean
  body?: string
  ordinal?: number
  expectedParent?: string
  observedParent?: string
  expected?: number
  observed?: number
}

export class IncompatibleSystem extends InvalidTelemetry {
  readonly issue: CompatibilityIssue
  constructor(issue: CompatibilityIssue) {
    super('incompatible')
    this.issue = issue
  }
}
