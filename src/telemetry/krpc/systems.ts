import type { Inventory } from '../provider'
import { orbitalPositionAtUT, validateOrbitalElements, vectorDistance } from '../../utils/orbitalGeometry'
import { orbitalVelocity } from './geometry'
import { IncompatibleSystem, profileFor, type CompatibilityIssue } from './profiles'
import { inventoryLimits, requireTelemetry } from './policy'
import { efil, interstellar, kerbinRotationS, references } from './reference'

type Body = Inventory['bodies'][number]
type Candidate = (typeof references)[number]
type Details = Omit<CompatibilityIssue, 'count' | 'candidate' | 'distanceKnown' | 'kind'> & { kind?: CompatibilityIssue['kind'] }

function problem(count: number, ref: Candidate | undefined, details: Details, distanceKnown = false): never {
  throw new IncompatibleSystem({ kind: 'mismatch', count, candidate: ref?.profile.id, distanceKnown, ...details })
}

/** Only an exact set may proceed to handle reads. Similarity is used solely
 * to explain a missing or anonymous object after an unsuccessful match. */
export function matchIdentities(names: readonly string[]) {
  const count = names.length
  requireTelemetry(count <= inventoryLimits.bodyLimit, 'inventory')
  if (!count) problem(count, undefined, { kind: 'unavailable', stage: 'identities', field: 'count' })
  const seen = new Set(names)
  const families = references.filter(r => r.profile.distanceFactor !== 0.1)
  const exact = families.filter(r => count === r.names.size && seen.size === count && names.every(k => r.names.has(k)))
  if (exact.length === 1) return exact[0]!
  const ranked = families.map(ref => {
    const known = [...ref.names.keys()].filter(k => seen.has(k)).length
    return { ref, known, difference: count + ref.names.size - 2 * known }
  }).sort((a, b) => a.difference - b.difference)
  const best = ranked[0]!
  // A single wormhole is equally close to the two reviewed counts.
  // Describe that specific omission. Never call the first known body
  // anonymous simply because the closest family is ambiguous.
  const partialPair = seen.has('WH3141A') !== seen.has('WH3141B') && ranked.find(({ ref, known, difference }) =>
    ref.profile.wormholes && known === ref.names.size - 1 && difference === best.difference)
  const ref = partialPair ? partialPair.ref
    : best.known && best.difference < ranked[1]!.difference ? best.ref : undefined
  const known = (key: string) => ref ? ref.names.has(key) : families.some(r => r.names.has(key))
  const unknown = names.findIndex((key, index) => !known(key) || names.indexOf(key) !== index)
  const missing = ref && [...ref.names.values()].find(r => !seen.has(r.name))
  return problem(count, ref, {
    stage: 'identities', field: partialPair ? 'wormholes' : unknown >= 0 ? 'identity' : 'count',
    kind: ref ? 'mismatch' : 'unavailable', body: missing?.id,
    ordinal: unknown >= 0 ? unknown + 1 : undefined, expected: ref?.names.size, observed: count,
  })
}

const near = (a: number, b: number, tolerance: number) => Math.abs(a / b - 1) < tolerance

/** Confirm a complete physical graph before any vessel or observation read.
 * Runtime handles are local to this inventory. Only reviewed IDs leave a
 * failed comparison. Distinct signed conventions must yield the same state. */
export function verifySystem(rows: readonly Body[], rotationS?: number, expectedId?: string) {
  requireTelemetry(rows.length <= inventoryLimits.bodyLimit, 'inventory')
  const count = rows.length
  const family = matchIdentities(rows.map(b => b.name))
  const ids = new Map<string, string>()
  const byReference = new Map<string, Body>()
  for (const body of rows) {
    const id = family.names.get(body.name)!.id
    if (!body.id.trim() || ids.has(body.id)) problem(count, family, { stage: 'identities', field: 'identity', body: id })
    ids.set(body.id, id)
    byReference.set(id, body)
  }
  let ref = family
  if (family.profile.distanceFactor) {
    const actual = byReference.get(interstellar)?.orbit?.semiMajorAxisM
    const possible = references.filter(r => r.profile.base === family.profile.base && r.profile.distanceFactor
      && r.profile.wormholes === family.profile.wormholes && actual !== undefined
      && near(actual, r.bodies.get(interstellar)!.orbit!.semiMajorAxisM, 1e-6))
    if (possible.length !== 1) problem(count, family, { stage: 'orbit', field: 'semiMajorAxisM', body: interstellar,
      observed: actual, expected: family.bodies.get(interstellar)!.orbit!.semiMajorAxisM })
    ref = possible[0]!
  }
  const fail = (details: Details): never => problem(count, ref, details, true)
  const { profile } = ref
  if (profile.count !== count || expectedId !== undefined && profile.id !== expectedId) {
    fail({ stage: 'profile', field: 'system', expectedProfile: expectedId ? profileFor(expectedId)?.id : undefined })
  }
  // Stock retains its original read surface. For extensions, also require
  // measured Kerbin spin and orbital period. Dates use the Kerbin convention.
  if (profile.id !== 'stock' && (rotationS === undefined || !near(rotationS, kerbinRotationS, 1e-6))) {
    fail({ stage: 'calendar', field: 'rotation', body: 'stock:kerbin', expected: kerbinRotationS, observed: rotationS })
  }

  const bodies = [...ref.bodies.values()].map(reference => {
    const { id, parentId, orbit: expected } = reference
    const body = byReference.get(id)!
    const parent = body.parentId === null ? null : ids.get(body.parentId)
    if (parentId !== parent || Boolean(expected) !== Boolean(body.orbit)) {
      fail({ stage: 'graph', field: 'parent', body: id, expectedParent: parentId ?? 'root',
        observedParent: parent === null ? 'root' : parent })
    }
    for (const field of ['radiusM', 'gravitationalParameter'] as const) {
      const observed = body[field]
      if (observed === undefined || !near(observed, reference[field], field === 'radiusM' ? 1e-6 : 1e-5)) {
        fail({ stage: 'physics', field, body: id, expected: reference[field], observed })
      }
    }
    if (expected) {
      const o = body.orbit!
      if (validateOrbitalElements(expected).length) fail({ kind: 'unavailable', stage: 'orbit', field: 'identity', body: id })
      const orbit = (field: CompatibilityIssue['field'], value: number, observed: number, unavailable = false) =>
        fail({ stage: 'orbit', body: id, field, expected: value, observed, kind: unavailable ? 'unavailable' : 'mismatch' })
      if (!near(o.semiMajorAxisM, expected.semiMajorAxisM, 1e-6)) orbit('semiMajorAxisM', expected.semiMajorAxisM, o.semiMajorAxisM)
      if (!(o.eccentricity >= 0 && Math.abs(o.eccentricity - expected.eccentricity) < 1e-6)) {
        orbit('eccentricity', expected.eccentricity, o.eccentricity)
      }
      const angle = (v: number) => Math.abs(((v + 540) % 360) - 180)
      if (!(Math.abs(o.inclinationDeg) <= 360 && Math.abs(angle(o.inclinationDeg) - angle(expected.inclinationDeg)) < .0001)) {
        orbit('inclinationDeg', expected.inclinationDeg, o.inclinationDeg)
      }
      for (const key of ['longitudeAscendingNodeDeg', 'argumentOfPeriapsisDeg'] as const) {
        if (!(Math.abs(o[key]) <= 360)) orbit(key, expected[key], o[key])
      }
      if (!(Math.abs(o.epochS - expected.epochS) < 1e-5)) orbit('epochS', expected.epochS, o.epochS, id === interstellar)
      if (!near(o.periodS, expected.periodS, 1e-5)) orbit('periodS', expected.periodS, o.periodS)
      const phase = o.meanAnomalyAtEpochRad - expected.meanAnomalyAtEpochRad
      if (!(Math.abs(o.meanAnomalyAtEpochRad) <= 16 * Math.PI) || (id === efil || id === interstellar)
        && Math.abs(Math.atan2(Math.sin(phase), Math.cos(phase))) >= 1e-5) {
        orbit('meanAnomalyAtEpochRad', expected.meanAnomalyAtEpochRad, o.meanAnomalyAtEpochRad, id === efil)
      }
      // Apsidal and node angles can be singular. Compare full signed vectors
      // at two independent phases, including speed and direction of motion.
      for (const time of [0, expected.periodS / 4]) {
        const error = vectorDistance(orbitalPositionAtUT(expected, time), orbitalPositionAtUT(o, time))
        const max = expected.semiMajorAxisM * 1e-4
        if (!(error < max)) orbit('position', max, error)
        const velocity = vectorDistance(orbitalVelocity(expected, time), orbitalVelocity(o, time))
        const speed = 2 * Math.PI * max / expected.periodS
        if (!(velocity < speed)) orbit('velocity', speed, velocity)
      }
    }
    return { ...body, referenceId: id }
  })
  return { profile, bodies }
}

export function verifyStock(bodies: readonly Body[]) {
  return verifySystem(bodies, undefined, 'stock').bodies
}
