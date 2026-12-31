import { refineDatedTimes } from './signalPathSampling'
import type {
  OrbitalBody, OrbitalElements, OrbitalSignalInput, OrbitalSignalResult,
  OrbitalSignalSample, OrbitalSignalSuccess, OrbitalSweepInterval,
  OrbitalSignalSweepResult, OrbitalTrack, Vector3,
} from '../types/orbital'
import { commNetSignalStrength, kerbalismDampedStrength, MAX_DAMPING_EXPONENT } from './signalStrength'
import {
  addVectors, deriveOrbitalPeriod, MAX_ORBIT_AXIS_M, normalizeDegrees, orbitalLineage, sharedOrbitalFrame,
  orbitalPositionAtTrueAnomaly, orbitalPositionAtUT, pointToSegmentDistance,
  subtractVectors, trueAnomalyAtUT, vectorDistance,
} from './orbitalGeometry'

import { relayElements, type PositionedEndpoint } from './orbitalRelay'

const degreesPerRadian = 180 / Math.PI
const zero: Vector3 = { x: 0, y: 0, z: 0 }
const finitePositive = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value > 0
const tolerance = (...values: number[]) => Math.max(1e-6, ...values.map(value => Math.abs(value) * 1e-9))
const nameOf = (body: OrbitalBody) => body.name ?? body.id
// A real Stock synodic interval can include hundreds of moon transits. Keep
// enough headroom to certify them while bounding pathological custom orbits.
const MAX_OCCULTATION_REFINEMENTS = 100_000
class OrbitalSamplingError extends Error {}
class OrbitalSamplingBudgetError extends OrbitalSamplingError {}

/** Signal tables are indexed by pack-defined body IDs. */
function bodyIdTable<Value>(): Record<string, Value> {
  return Object.create(null) as Record<string, Value>
}

const usesLinkedTiming = (body: OrbitalBody) => body.parentBodyId === 'kcalbeloh:simesystem'

function spatialMissing(body: OrbitalBody) {
  const orbit = body.orbit ?? {}
  const missing: string[] = []
  if (!finitePositive(orbit.semiMajorAxisM) || orbit.semiMajorAxisM > MAX_ORBIT_AXIS_M) missing.push('semi-major axis (up to 10,000,000 Gm)')
  if (!Number.isFinite(orbit.eccentricity) || orbit.eccentricity! < 0 || orbit.eccentricity! >= 1) missing.push('eccentricity')
  if (!Number.isFinite(orbit.inclinationDeg)) missing.push('inclination')
  if (!Number.isFinite(orbit.longitudeAscendingNodeDeg)) missing.push('ascending node')
  if (!Number.isFinite(orbit.argumentOfPeriapsisDeg)) missing.push('argument of periapsis')
  return missing
}

export function supportsIndependentOrbitalPositions(first?: OrbitalBody, second?: OrbitalBody) {
  return !!first?.parentBodyId && !!second && first.id !== second.id && first.parentBodyId === second.parentBodyId
    && !usesLinkedTiming(first) && spatialMissing(first).length === 0 && spatialMissing(second).length === 0
}

function periodFor(body: OrbitalBody, byId: ReadonlyMap<string, OrbitalBody>) {
  return finitePositive(body.orbit?.periodS) ? body.orbit.periodS
    : deriveOrbitalPeriod(body.orbit?.semiMajorAxisM ?? NaN, byId.get(body.parentBodyId ?? '')?.gravitationalParameter ?? NaN)
}

export function signalPathPeriods(bodies: readonly OrbitalBody[], ids: readonly string[],
  placed: ReadonlyMap<string, Extract<PositionedEndpoint, { kind: 'orbit' }>> = new Map(), relayNames?: ReadonlyMap<string, string>) {
  const byId = new Map(bodies.map(body => [body.id, body]))
  try {
    const frame = sharedOrbitalFrame(ids.map(id => orbitalLineage(byId, placed.get(id)?.orbit.parentId ?? id)))
    const orbits = [...new Set(frame?.edges.flat())].flatMap(id => {
      const body = byId.get(id)!
      const period = periodFor(body, byId)
      return finitePositive(period) ? [{ period, name: body.name ?? id }] : []
    })
    for (const [id, { orbit }] of placed) {
      const parent = byId.get(orbit.parentId)
      const elements = parent && relayElements(orbit, parent)
      if (elements) orbits.push({ period: elements.periodS, name: relayNames?.get(id) ?? 'Orbital relay' })
    }
    orbits.sort((a, b) => b.period - a.period)
    const outer = orbits[0]
    return outer ? { shortest: orbits.at(-1)!.period, longest: outer.period, outerBody: outer.name } : null
  } catch {
    return null // The evaluator reports the invalid hierarchy to the user.
  }
}

type ProofPose = Pick<OrbitalSignalSample, 'parameter' | 'bodyPositions' | 'pointA' | 'pointB' | 'distanceM' | 'occluderClearancesM'>

interface Evaluator {
  centerId: string | null
  tracksAt: (positions: Record<string, Vector3>) => OrbitalTrack[]
  evaluate: (parameter: number, detailed?: boolean, includePositions?: boolean) => OrbitalSignalResult
  proofAt?: (parameter: number, occluderId?: string) => ProofPose
  interval: OrbitalSweepInterval
  relativeSpeedBound?: (bodyId: string, referenceId: string) => number
  evaluatePath?: (parameter: number) => DatedPathSample
  positionsAt?: (parameter: number) => Record<string, Vector3>
  pathOccluders?: readonly OrbitalBody[]
}

function validateRadio(input: OrbitalSignalInput): string[] {
  const errors: string[] = []
  for (const [value, label, maximum] of [[input.powerA, 'Endpoint A power', 1e18], [input.powerB, 'Endpoint B power', 1e18],
    [input.rangeMultiplier, 'Range multiplier', 100], [input.dampingExponent ?? 1, 'Damping exponent', MAX_DAMPING_EXPONENT]] as const) {
    if (!Number.isFinite(value) || value <= 0 || value > maximum) errors.push(`${label}: enter a number greater than 0 and no more than ${maximum.toLocaleString('en-US')}.`)
  }
  return errors
}

function radioResult(input: OrbitalSignalInput, distanceM: number,
  blockingBodyIds: string[], onLimb = false): Pick<OrbitalSignalSuccess, 'distanceM' | 'maximumRangeM' | 'rangeStrength' | 'signalStrength' | 'dampedStrength' | 'dampedRangeStrength' | 'linkStatus' | 'occluded'> {
  const product = input.powerA * input.powerB
  const pairRange = product > 0 ? Math.sqrt(product) : Math.sqrt(input.powerA) * Math.sqrt(input.powerB)
  const maximumRangeM = pairRange * input.rangeMultiplier
  const rangeStrength = commNetSignalStrength(distanceM, maximumRangeM)
  const occluded = blockingBodyIds.length > 0
  const signalStrength = occluded ? 0 : rangeStrength
  const rangeTolerance = tolerance(distanceM, maximumRangeM)
  return {
    distanceM, maximumRangeM, rangeStrength, signalStrength, occluded,
    dampedStrength: kerbalismDampedStrength(signalStrength, input.dampingExponent ?? 1),
    dampedRangeStrength: kerbalismDampedStrength(rangeStrength, input.dampingExponent ?? 1),
    linkStatus: occluded ? 'blocked' : distanceM > maximumRangeM + rangeTolerance ? 'out-of-range'
      : distanceM >= maximumRangeM - rangeTolerance || onLimb ? 'marginal' : 'available',
  }
}

function createEvaluator(input: OrbitalSignalInput, path?: readonly string[],
  placed: ReadonlyMap<string, Extract<PositionedEndpoint, { kind: 'orbit' }>> = new Map(), pairs?: readonly (readonly [number, number])[]): Evaluator | { status: 'invalid'; errors: string[] } {
  if (typeof input !== 'object' || input === null || !['actual', 'circular', 'manual-distance'].includes(input.geometry)
    || !['phase', 'date'].includes(input.positionMode)) return { status: 'invalid', errors: ['Choose a supported geometry and planetary-position mode.'] }
  const errors = validateRadio(input)
  if (errors.length) return { status: 'invalid', errors }
  const product = input.powerA * input.powerB
  const maximumRange = (product > 0 ? Math.sqrt(product) : Math.sqrt(input.powerA) * Math.sqrt(input.powerB)) * input.rangeMultiplier
  if (!finitePositive(maximumRange)) return { status: 'invalid', errors: ['These antenna powers and range multiplier are too small or too large for a finite signal range.'] }
  if (input.geometry === 'manual-distance') {
    if (!Number.isFinite(input.distanceM) || input.distanceM! < 0 || input.distanceM! > 1e16) return { status: 'invalid', errors: ['Enter a link distance from 0 to 10,000,000 Gm.'] }
    return {
      centerId: null, tracksAt: () => [],
      interval: { start: 0, end: 0, kind: 'phase', label: 'Manual link distance; positions and blocking are unknown.' },
      evaluate: () => ({ status: 'success', geometryUsed: 'manual-distance', positionMode: input.positionMode,
        phaseDeg: input.phaseDeg, utS: input.utS ?? 0, ...radioResult(input, input.distanceM!, []),
        pointA: null, pointB: null, centerId: null, bodyPositions: bodyIdTable<Vector3>(), orbitPaths: [], minimumClearanceM: null,
        blockingBodyIds: [], fallbackReasons: [], uncheckedBodyIds: [] }),
    }
  }
  if (!Number.isFinite(input.phaseDeg) || !Number.isFinite(input.referenceTrueAnomalyDeg ?? 0)
    || !Number.isFinite(input.utS ?? 0)) return { status: 'invalid', errors: ['Enter finite orbital positions and universal time.'] }
  if (!Number.isFinite(input.occlusionFactor) || input.occlusionFactor <= 0 || input.occlusionFactor > 1) return { status: 'invalid', errors: ['Occlusion factor must be greater than 0 and no more than 1.'] }
  if (!Array.isArray(input.bodies) || input.bodies.some(body => typeof body !== 'object' || body === null || typeof body.id !== 'string'
    || (body.parentBodyId !== null && typeof body.parentBodyId !== 'string'))) return { status: 'invalid', errors: ['Choose bodies with valid parent identities.'] }
  const byId = new Map(input.bodies.map(body => [body.id, body]))
  if (byId.size !== input.bodies.length || !byId.has(input.bodyAId) || !byId.has(input.bodyBId)) return { status: 'invalid', errors: ['Choose two bodies with known orbital identities.'] }
  if (input.bodyAId === input.bodyBId) return { status: 'invalid', errors: ['Choose two different bodies, or enter a manual link distance for craft near the same body.'] }
  const lineages = new Map<string, string[]>()
  const lineage = (id: string) => {
    const existing = lineages.get(id)
    if (existing) return existing
    const result = orbitalLineage(byId, id)
    lineages.set(id, result)
    return result
  }
  const relayOrbits = new Map<string, { parentId: string; elements: OrbitalElements }>()
  for (const [id, { orbit }] of placed) {
    const parent = byId.get(orbit.parentId)
    const elements = parent && relayElements(orbit, parent)
    if (!elements || byId.has(id) || input.positionMode !== 'date' || input.geometry !== 'actual') {
      return { status: 'invalid', errors: ['Orbital relays need valid placements and Actual orbits at an in-game date.'] }
    }
    relayOrbits.set(id, { parentId: orbit.parentId, elements })
  }
  let lines: string[][]
  try { lines = (path ?? [input.bodyAId, input.bodyBId]).map(id => relayOrbits.has(id) ? lineage(relayOrbits.get(id)!.parentId) : lineage(id)) }
  catch (error) { return { status: 'invalid', errors: [(error as Error).message] } }
  const bodyFrame = sharedOrbitalFrame((path ?? [input.bodyAId, input.bodyBId]).filter(id => !placed.has(id)).map(lineage))
  const directFrame = sharedOrbitalFrame([lines[0]!, lines.at(-1)!])
  const frame = (placed.size && bodyFrame ? bodyFrame : sharedOrbitalFrame(lines)) ?? (pairs ? directFrame : null)
  if (!frame) return { status: 'invalid', errors: [path ? 'These bodies have no verified shared orbital reference frame for the route.' : 'These bodies have no verified shared orbital reference frame. Use Manual link distance for this link.'] }
  const { centerId, edges } = frame
  const required = new Set(edges.flat())
  const requiredForValidity = pairs ? new Set(directFrame?.edges.flat()) : required
  for (const { parentId } of relayOrbits.values()) {
    const originLine = lineage(parentId)
    const frameLine = lineage(centerId)
    const common = originLine.find(id => frameLine.includes(id))
    if (!common) {
      if (pairs) continue
      return { status: 'invalid', errors: ['An orbital relay is outside the selected shared frame.'] }
    }
    for (const id of [...originLine.slice(0, originLine.indexOf(common)), ...frameLine.slice(0, frameLine.indexOf(common))]) required.add(id)
  }
  const aLine = lines[0]!, bLine = lines.at(-1)!
  const phased = input.positionMode === 'phase'
  const explicitSweep = phased ? input.sweepBodyId : undefined
  const sweepId = explicitSweep ?? (input.bodyBId === centerId ? input.bodyAId : input.bodyBId)
  const fixed = explicitSweep ? input.fixedTrueAnomaliesDeg ?? {} : {}
  const manualPhase = (id: string) => phased && (id === sweepId
    || (explicitSweep ? Object.hasOwn(fixed, id) : id === input.bodyAId))
  if (phased && !required.has(sweepId)) return { status: 'invalid', errors: ['Choose an orbit that contributes to these positions.'] }
  if ([...requiredForValidity].some(id => manualPhase(id) && usesLinkedTiming(byId.get(id)!))) {
    return { status: 'invalid', errors: ['The linked Simetra and Simeht orbits need In-game date to preserve their shared timing.'] }
  }
  if (Object.values(fixed).some(value => !Number.isFinite(value))) return { status: 'invalid', errors: ['Enter finite fixed orbital angles or leave them blank to use the reference UT.'] }
  const layered = (path ?? [input.bodyAId, input.bodyBId]).some(id => byId.get(id)?.parentBodyId !== centerId)
  const periodOf = (body: OrbitalBody) => periodFor(body, byId)
  const timingMissing = (body: OrbitalBody) => [
    ...(!Number.isFinite(body.orbit?.meanAnomalyAtEpochRad) ? ['mean anomaly at epoch'] : []),
    ...(!Number.isFinite(body.orbit?.epochS) ? ['reference epoch'] : []),
    ...(!finitePositive(periodOf(body)) ? ['orbital period or parent gravity'] : []),
  ]
  const fallbackReasons: string[] = []
  for (const id of requiredForValidity) {
    const body = byId.get(id)!
    if (!finitePositive(body.orbit?.semiMajorAxisM) || body.orbit.semiMajorAxisM > MAX_ORBIT_AXIS_M) errors.push(`${nameOf(body)} needs a semi-major axis greater than 0 and no more than 10,000,000 Gm. Enter orbital data or use Manual link distance.`)
    const needsTimedPosition = !manualPhase(id)
    const timing = needsTimedPosition ? timingMissing(body) : []
    if (input.positionMode === 'date' && timing.length) errors.push(`${nameOf(body)} is missing ${timing.join(', ')}. Enter the missing data in Advanced mode or choose an orbital sweep with fixed angles.`)
    if (input.geometry === 'actual') {
      const missing = [...spatialMissing(body), ...timing]
      if (missing.length) fallbackReasons.push(`${nameOf(body)}: missing ${[...new Set(missing)].join(', ')}; using circular reference geometry.`)
    }
  }
  if (errors.length) return { status: 'invalid', errors }
  if (path && fallbackReasons.length) return { status: 'invalid', errors: ['The route needs complete orbital data. ' + fallbackReasons[0]!.split(';')[0] + '. Try Circular reference orbits or fill in the missing data.'] }
  if ((path || explicitSweep) && phased) {
    for (const id of requiredForValidity) {
      if (manualPhase(id)) continue
      const missing = timingMissing(byId.get(id)!)
      if (missing.length) return { status: 'invalid', errors: [`${nameOf(byId.get(id)!)} needs ${missing.join(', ')} to hold its position at the reference UT.`] }
    }
  }
  const actual = input.geometry === 'actual' && fallbackReasons.length === 0
  const resolved = new Map<string, OrbitalElements | null>()
  const orbitFor = (body: OrbitalBody): OrbitalElements | null => {
    if (resolved.has(body.id)) return resolved.get(body.id)!
    const orbit = body.orbit ?? {}
    const timed = !manualPhase(body.id)
    if (!finitePositive(orbit.semiMajorAxisM) || orbit.semiMajorAxisM > MAX_ORBIT_AXIS_M || actual && spatialMissing(body).length
      || timed && input.positionMode === 'date' && timingMissing(body).length
      || actual && timed && timingMissing(body).length) { resolved.set(body.id, null); return null }
    const value: OrbitalElements = {
      semiMajorAxisM: orbit.semiMajorAxisM,
      eccentricity: actual ? orbit.eccentricity! : 0,
      inclinationDeg: actual ? orbit.inclinationDeg! : 0,
      longitudeAscendingNodeDeg: actual ? orbit.longitudeAscendingNodeDeg! : 0,
      argumentOfPeriapsisDeg: actual ? orbit.argumentOfPeriapsisDeg! : 0,
      meanAnomalyAtEpochRad: orbit.meanAnomalyAtEpochRad ?? 0,
      epochS: orbit.epochS ?? 0,
      periodS: periodOf(body),
    }
    resolved.set(body.id, value)
    return value
  }
  const children = new Map<string, OrbitalBody[]>()
  for (const body of input.bodies) if (body.parentBodyId !== null) children.set(body.parentBodyId, [...(children.get(body.parentBodyId) ?? []), body])
  const reference = normalizeDegrees(input.referenceTrueAnomalyDeg ?? 0)
  const utS = input.utS ?? 0
  const localPosition = (body: OrbitalBody, parameter: number) => {
    const orbit = orbitFor(body)
    if (!orbit) return null
    if (manualPhase(body.id)) {
      const angle = body.id === sweepId ? parameter + (explicitSweep ? 0 : reference)
        : explicitSweep ? fixed[body.id]! : reference
      return orbitalPositionAtTrueAnomaly(orbit, angle)
    }
    if (!finitePositive(orbit.periodS)) return orbitalPositionAtTrueAnomaly(orbit, orbit.meanAnomalyAtEpochRad * degreesPerRadian)
    return orbitalPositionAtUT(orbit, input.positionMode === 'date' ? parameter : utS)
  }
  const interval = displayInterval(input, centerId, byId, required, periodOf, !!path, layered)
  const relativeSpeedBound = (bodyId: string, referenceId: string): number => {
    let first: string[]
    let second: string[]
    const firstRelay = relayOrbits.get(bodyId)
    const secondRelay = relayOrbits.get(referenceId)
    try { first = lineage(firstRelay?.parentId ?? bodyId); second = lineage(secondRelay?.parentId ?? referenceId) }
    catch { return Infinity }
    const common = first.find(id => second.includes(id))
    if (!common) return Infinity
    const edges = [...first.slice(0, first.indexOf(common)), ...second.slice(0, second.indexOf(common))]
    const relaySpeed = (relay?: typeof firstRelay) => relay ? 2 * Math.PI * relay.elements.semiMajorAxisM / relay.elements.periodS : 0
    return edges.reduce((sum, id) => {
      const body = byId.get(id)!
      const orbit = orbitFor(body)
      if (!orbit) return Infinity
      if (input.positionMode === 'phase') {
        // Only the selected local true anomaly changes during a phase sweep.
        return sum + (id === sweepId ? orbit.semiMajorAxisM * (1 + orbit.eccentricity) / (1 - orbit.eccentricity) * Math.PI / 180 : 0)
      }
      if (!finitePositive(orbit.periodS)) return Infinity
      return sum + 2 * Math.PI / orbit.periodS * orbit.semiMajorAxisM * Math.sqrt((1 + orbit.eccentricity) / (1 - orbit.eccentricity))
    }, relaySpeed(firstRelay) + relaySpeed(secondRelay))
  }
  const occluderPaths = new Map<string, Set<string>>()
  const pathForOccluder = (id: string) => {
    let path = occluderPaths.get(id)
    if (!path) {
      path = new Set([...aLine, ...bLine, ...lineage(id)])
      occluderPaths.set(id, path)
    }
    return path
  }
  const frameId: string = centerId
  function positionsAt(parameter: number, requiredPath?: Set<string>) {
    const positions = bodyIdTable<Vector3>()
    positions[frameId] = zero
    const queue = [frameId]
    for (let index = 0; index < queue.length; index++) {
      const id = queue[index]!
      const body = byId.get(id)!
      const position = positions[id]!
      if (body.parentBodyId !== null && byId.has(body.parentBodyId) && !positions[body.parentBodyId]
        && (!requiredPath || requiredPath.has(body.parentBodyId))) {
        const local = localPosition(body, parameter)
        if (local) { positions[body.parentBodyId] = subtractVectors(position, local); queue.push(body.parentBodyId) }
      }
      for (const child of children.get(id) ?? []) if (!positions[child.id] && (!requiredPath || requiredPath.has(child.id))) {
        const local = localPosition(child, parameter)
        if (local) { positions[child.id] = addVectors(position, local); queue.push(child.id) }
      }
    }
    for (const [id, { parentId, elements }] of relayOrbits) {
      const origin = positions[parentId]
      if (origin) positions[id] = addVectors(origin, orbitalPositionAtUT(elements, parameter))
    }
    return positions
  }
  function checkBlockers(aId: string, bId: string, positions: Record<string, Vector3>, occluderId?: string) {
    const pointA = positions[aId]
    const pointB = positions[bId]
    if (!pointA || !pointB || !Object.values(pointA).every(Number.isFinite) || !Object.values(pointB).every(Number.isFinite)) {
    return { status: 'invalid', errors: ['The selected orbit data cannot produce finite positions in a shared reference frame.'] as string[] } as const
    }
    // A centre endpoint gives no craft altitude or local horizon for a
    // parent/descendant link. Other bodies can still block the modelled segment.
    const localVisibilityUnknown = lineage(aId).includes(bId) || lineage(bId).includes(aId)
    let minimumClearanceM: number | null = null
    const blockingBodyIds: string[] = []
    let onLimb = false
    const occluderClearancesM = bodyIdTable<number>()
    const uncheckedBodyIds: string[] = []
    for (const body of occluderId ? [byId.get(occluderId)!] : input.bodies) {
      if (body.id === aId || body.id === bId) continue
      // Circular reference intentionally preserves the original common-center
      // approximation; flattened unrelated orbits are not dated occultors.
      if (!actual && body.id !== centerId) { uncheckedBodyIds.push(body.id); continue }
      if (!finitePositive(body.radiusM)) { uncheckedBodyIds.push(body.id); continue }
      const position = positions[body.id]
      if (!position) { uncheckedBodyIds.push(body.id); continue }
      const radius = body.radiusM * input.occlusionFactor
      if (!finitePositive(radius)) return { status: 'invalid', errors: ['These body radii and occlusion settings are too small or too large for the blocking calculation.'] as string[] } as const
      const clearance = pointToSegmentDistance(position, pointA, pointB) - radius
      occluderClearancesM[body.id] = clearance
      if (minimumClearanceM === null || clearance < minimumClearanceM) minimumClearanceM = clearance
      const epsilon = Math.min(tolerance(radius), radius * 1e-6)
      if (Math.abs(clearance) <= epsilon) onLimb = true
      if (clearance < -epsilon) blockingBodyIds.push(body.id)
    }
    return { status: 'success', pointA, pointB, minimumClearanceM, blockingBodyIds, onLimb, occluderClearancesM, uncheckedBodyIds, localVisibilityUnknown } as const
  }
  // The adaptive proof needs geometry only, not phase labels or radio metrics.
  function geometryAt(parameter: number, occluderId?: string) {
    const bodyPositions = positionsAt(parameter, occluderId ? pathForOccluder(occluderId) : undefined)
    const link = checkBlockers(input.bodyAId, input.bodyBId, bodyPositions, occluderId)
    if (link.status === 'invalid') return link
    const distanceM = vectorDistance(link.pointA, link.pointB)
    if (!Number.isFinite(distanceM)) return { status: 'invalid' as const, errors: ['The orbit coordinates exceed the supported finite-distance range.'] }
    return { ...link, parameter, bodyPositions, distanceM }
  }
  const getPathSegment = (aId: string, bId: string, positions: Record<string, Vector3>) => {
    const link = checkBlockers(aId, bId, positions)
    if (link.status === 'invalid') {
      if (pairs && (!positions[aId] || !positions[bId])) return { status: 'success', distanceM: NaN,
        blockers: [], unchecked: 1, localVisibilityUnknown: true, unavailable: true } as const
      return link
    }
    return { status: 'success', distanceM: vectorDistance(link.pointA, link.pointB), blockers: link.blockingBodyIds, unchecked: link.uncheckedBodyIds.length, localVisibilityUnknown: link.localVisibilityUnknown || (placed.size > 0 || !!pairs) && link.uncheckedBodyIds.length > 0 } as const
  }
  function tracksAt(positions: Record<string, Vector3>) {
    const orbitPaths: OrbitalTrack[] = []
    for (const id of required) {
      const body = byId.get(id)!
      const orbit = orbitFor(body)
      const center = body.parentBodyId === null ? undefined : positions[body.parentBodyId]
      if (orbit && center && body.parentBodyId !== null) orbitPaths.push({ bodyId: id, parentBodyId: body.parentBodyId, center,
        points: Array.from({ length: 129 }, (_, step) => addVectors(center, orbitalPositionAtTrueAnomaly(orbit, step / 128 * 360))) })
    }
    for (const [id, { parentId, elements }] of relayOrbits) {
      const center = positions[parentId]
      if (center) orbitPaths.push({ bodyId: id, parentBodyId: parentId, center,
        points: Array.from({ length: 129 }, (_, step) => addVectors(center, orbitalPositionAtTrueAnomaly(elements, step / 128 * 360))) })
    }
    return orbitPaths
  }
  return {
    interval, relativeSpeedBound, tracksAt, centerId, positionsAt,
    proofAt: (parameter, occluderId) => {
      const link = geometryAt(parameter, occluderId)
      if (link.status !== 'success') throw new OrbitalSamplingError(link.errors[0])
      return link
    },
    pathOccluders: input.bodies.filter(body => finitePositive(body.radiusM) && (actual || body.id === centerId)),
    evaluatePath: path ? (parameter): DatedPathSample => {
      const positions = positionsAt(parameter)
      const cached = new Map<string, ReturnType<typeof getPathSegment>>()
      function segment(a: string, b: string) {
        const key = JSON.stringify(a < b ? [a, b] : [b, a])
        const result = cached.get(key) ?? getPathSegment(a, b, positions)
        cached.set(key, result)
        return result
      }
      const links = pairs ? pairs.map(([from, to]) => segment(path[from]!, path[to]!))
        : path.slice(1).map((id, index) => segment(path[index]!, id))
      const direct = segment(path[0]!, path.at(-1)!)
      if (direct.status === 'success' && 'unavailable' in direct) return {
        status: 'invalid', errors: ['The transmitter and receiver need complete positions in the same frame.'],
      }
      const invalid = [...links, direct].find(link => link.status === 'invalid')
      if (invalid) return invalid
      return { status: 'success', links: links.filter(link => link.status === 'success'), direct: direct as PathSegment, positions }
    } : undefined,
    evaluate: (parameter, detailed = false, includePositions = false) => {
      const link = geometryAt(parameter)
      if (link.status === 'invalid') return link
      const { pointA, pointB, minimumClearanceM, blockingBodyIds, onLimb, occluderClearancesM, uncheckedBodyIds,
        localVisibilityUnknown, distanceM, bodyPositions: positions } = link
      const orbitPaths = detailed ? tracksAt(positions) : []
      const anomalyAtDate = (id: string) => {
        const orbit = orbitFor(byId.get(id)!)
        return orbit && finitePositive(orbit.periodS) ? trueAnomalyAtUT(orbit, parameter) : 0
      }
      return {
        status: 'success', geometryUsed: actual ? 'actual' : 'circular', positionMode: input.positionMode,
        phaseDeg: normalizeDegrees(input.positionMode === 'date' ? anomalyAtDate(input.bodyBId) - anomalyAtDate(input.bodyAId) : parameter), utS: input.positionMode === 'date' ? parameter : utS,
        ...radioResult(input, distanceM, blockingBodyIds, onLimb),
        pointA, pointB, centerId, bodyPositions: detailed || includePositions ? positions : bodyIdTable<Vector3>(), orbitPaths, minimumClearanceM,
        blockingBodyIds, occluderClearancesM, fallbackReasons, uncheckedBodyIds, localVisibilityUnknown,
      }
    },
  }
}

function displayInterval(input: OrbitalSignalInput, centerId: string, bodies: Map<string, OrbitalBody>, required: Set<string>, periodFor: (body: OrbitalBody) => number, path = false, layered = false): OrbitalSweepInterval {
  if (input.positionMode === 'phase') return { start: 0, end: 360, kind: 'phase', label: input.sweepBodyId ? 'One revolution of the selected orbit; other local orbital angles are held fixed.'
    : 'Selected orbital sweep: 0°–360° relative phase.' }
  if (input.dateInterval) return input.dateInterval
  const a = bodies.get(input.bodyAId)!
  const b = bodies.get(input.bodyBId)!
  const periods = [...required].map(id => periodFor(bodies.get(id)!)).filter(finitePositive)
  const shortest = periods.length ? Math.min(...periods) : NaN
  const longest = periods.length ? Math.max(...periods) : NaN
  if (layered) {
    const duration = finitePositive(longest) ? longest : 426 * 21_600
    const selected = input.utS ?? 0
    const start = selected >= 0 ? Math.max(0, selected - duration / 2) : selected - duration / 2
    return { start, end: start + duration, kind: 'fixed-time', overview: true,
      label: 'Hierarchy overview · one longest relevant orbit; short-period motion and eclipses may fall between samples' }
  }
  if (path) {
    const duration = Math.min(longest, shortest * 8, 365 * 86_400)
    const selected = input.utS ?? 0
    const start = selected >= 0 ? Math.max(0, selected - duration / 2) : selected - duration / 2
    return { start, end: start + duration, kind: 'fixed-time', label: 'Bounded window · up to the longest relevant orbit, eight shortest orbits, or 365 Earth days' }
  }
  const first = periodFor(a)
  const second = periodFor(b)
  const frequencyDifference = Math.abs(1 / first - 1 / second)
  const synodic = a.parentBodyId === b.parentBodyId && a.id !== centerId && b.id !== centerId
    && finitePositive(first) && finitePositive(second) && frequencyDifference > Math.max(1 / first, 1 / second) * 1e-9 ? 1 / frequencyDifference : NaN
  let duration = finitePositive(synodic) ? synodic : finitePositive(longest) ? longest : 426 * 21_600
  let kind: OrbitalSweepInterval['kind'] = finitePositive(synodic) ? 'synodic' : finitePositive(longest) ? 'orbital-period' : 'fixed-time'
  let label = kind === 'synodic' ? 'One synodic period around the selected date' : kind === 'orbital-period' ? 'One longest relevant orbital period; this pair has no shared-parent synodic period' : 'Fixed 426-day Kerbal-year interval; no orbital period is available'
  // Very long beat periods would alias many complete revolutions on a compact
  // graph. Use an explicitly bounded interval instead of pretending to sample it.
  if (finitePositive(shortest) && duration > shortest * 16) {
    duration = shortest * 16
    kind = 'orbital-period'
    label = '16 shortest relevant orbital periods; the full beat/outer period is too long for this graph'
  }
  const selected = input.utS ?? 0
  const start = selected >= 0 ? Math.max(0, selected - duration / 2) : selected - duration / 2
  return { start, end: start + duration, kind, label }
}

export function calculateOrbitalSignal(input: OrbitalSignalInput): OrbitalSignalResult {
  try {
    const evaluator = createEvaluator(input)
    if ('status' in evaluator) return evaluator
    return evaluator.evaluate(input.positionMode === 'date' ? input.utS ?? 0 : input.phaseDeg, true)
  } catch (error) {
    if (error instanceof RangeError) return { status: 'invalid', errors: [error.message] }
    throw error
  }
}

/** Golden-section search only locates geometry extrema; radio math is unchanged. */
function minimumInInterval(fn: (value: number) => number, start: number, end: number, iterations = 40): number {
  const ratio = (Math.sqrt(5) - 1) / 2
  let left = end - ratio * (end - start)
  let right = start + ratio * (end - start)
  let leftValue = fn(left)
  let rightValue = fn(right)
  for (let step = 0; step < iterations; step++) {
    if (leftValue < rightValue) {
      end = right; right = left; rightValue = leftValue
      left = end - ratio * (end - start); leftValue = fn(left)
    } else {
      start = left; left = right; leftValue = rightValue
      right = start + ratio * (end - start); rightValue = fn(right)
    }
  }
  return (start + end) / 2
}

/** Dedicated dated analysis uses the same bounded refinement as relay routes. */
export function* sampleDatedDirect(input: OrbitalSignalInput, stellarIds: ReadonlySet<string>): Generator<void, OrbitalSignalSweepResult> {
  const evaluator = createEvaluator(input)
  if ('status' in evaluator) return evaluator
  const current = evaluator.evaluate(input.utS ?? 0, true)
  if (current.status === 'invalid') return current
  const { interval } = evaluator
  const refined = yield* refineDatedTimes({ interval, positionsAt: evaluator.positionsAt!,
    occluders: evaluator.pathOccluders!, relativeSpeedBound: evaluator.relativeSpeedBound!,
  }, [input.bodyAId, input.bodyBId], [], stellarIds, input.occlusionFactor)
  const samples: OrbitalSignalSample[] = []
  for (const parameter of refined.times) {
    const sample = evaluator.evaluate(parameter)
    if (sample.status === 'invalid') return sample
    samples.push({ ...sample, parameter })
    yield
  }
  const closest = samples.reduce((best, sample) => sample.distanceM < best.distanceM ? sample : best)
  const farthest = samples.reduce((best, sample) => sample.distanceM > best.distanceM ? sample : best)
  return { status: 'success', current, samples, closest, farthest, interval, samplingUnresolved: refined.unresolved,
    scopeLabel: 'Sampled over the selected time window.' }
}

// Yield between bounded batches, including inside the adaptive proof. A newer
// date can abandon this iterator without publishing any partial geometry.
function* calculateSweep(input: OrbitalSignalInput): Generator<void, OrbitalSignalSweepResult> {
  const evaluator = createEvaluator(input)
  if ('status' in evaluator) return evaluator
  const selected = input.positionMode === 'date' ? input.utS ?? 0 : input.phaseDeg === 360 ? 360 : normalizeDegrees(input.phaseDeg)
  const current = evaluator.evaluate(selected, true)
  if (current.status !== 'success') return current
  const interval = evaluator.interval
  // Coarse points are evaluated first with positions. Adaptive proof poses
  // never enter this cache or escape as a displayed sample.
  const cache = new Map<number, OrbitalSignalSample>()
  const at = (parameter: number, includePositions = false): OrbitalSignalSample => {
    const cached = cache.get(parameter)
    if (cached) return cached
    const result = evaluator.evaluate(parameter, false, includePositions)
    if (result.status !== 'success') throw new OrbitalSamplingError(result.errors[0])
    const sample = { ...result, parameter }
    cache.set(parameter, sample)
    return sample
  }
  if (input.geometry === 'manual-distance') {
    const sample = { ...current, parameter: 0 }
    return { status: 'success', current, samples: [], closest: sample, farthest: sample, interval, scopeLabel: 'Manual distance only; no positional sweep or blockage estimate.' }
  }
  if (interval.overview) {
    const samples = Array.from({ length: 241 }, (_, index) => at(interval.start + index / 240 * (interval.end - interval.start)))
    const closest = samples.reduce((best, sample) => sample.distanceM < best.distanceM ? sample : best)
    const farthest = samples.reduce((best, sample) => sample.distanceM > best.distanceM ? sample : best)
    return { status: 'success', current, samples, closest, farthest, interval,
      scopeLabel: 'Closest/farthest among the displayed samples. The selected date is evaluated separately. Short-period extrema and eclipses may be missed.' }
  }
  const steps = input.positionMode === 'phase' ? 180 : 512
  const coarse: OrbitalSignalSample[] = []
  for (let index = 0; index <= steps; index++) {
    coarse.push(at(interval.start + index / steps * (interval.end - interval.start), true))
    if (index % 16 === 0) yield
  }
  const retained = new Set<number>(coarse.map(sample => sample.parameter))
  retained.add(selected)
  let closest = coarse.reduce((best, sample) => sample.distanceM < best.distanceM ? sample : best)
  let farthest = coarse.reduce((best, sample) => sample.distanceM > best.distanceM ? sample : best)
  for (let index = 1; index < coarse.length - 1; index++) {
    const before = coarse[index - 1]!
    const sample = coarse[index]!
    const after = coarse[index + 1]!
    const distanceEpsilon = Math.max(1e-6, sample.distanceM * 1e-12)
    if (sample.distanceM <= before.distanceM && sample.distanceM <= after.distanceM
      && (sample.distanceM < before.distanceM - distanceEpsilon || sample.distanceM < after.distanceM - distanceEpsilon)) {
      const refined = at(minimumInInterval(value => at(value).distanceM, before.parameter, after.parameter))
      retained.add(refined.parameter)
      if (refined.distanceM < closest.distanceM) closest = refined
    }
    if (sample.distanceM >= before.distanceM && sample.distanceM >= after.distanceM
      && (sample.distanceM > before.distanceM + distanceEpsilon || sample.distanceM > after.distanceM + distanceEpsilon)) {
      const refined = at(minimumInInterval(value => -at(value).distanceM, before.parameter, after.parameter))
      retained.add(refined.parameter)
      if (refined.distanceM > farthest.distanceM) farthest = refined
    }
  }
  const linkSpeedBound = evaluator.relativeSpeedBound!(input.bodyBId, input.bodyAId)
  const bodySpeedBounds = new Map(input.bodies.map(body => [body.id, evaluator.relativeSpeedBound!(body.id, input.bodyAId)]))
  const otherBodySpeedBounds = new Map(input.bodies.map(body => [body.id, evaluator.relativeSpeedBound!(body.id, input.bodyBId)]))
  const blocked = new Set<number>()
  const proofAt = evaluator.proofAt!
  let refinements = 0
  const parameterPrecision = Number.EPSILON * Math.max(Math.abs(interval.start), Math.abs(interval.end), 1) * 4
  function* refineBodyGap(body: OrbitalBody, left: ProofPose, right: ProofPose, depth = 0, midpoint?: ProofPose): Generator<void> {
    const parameter = (left.parameter + right.parameter) / 2
    const middle = midpoint ?? proofAt(parameter, body.id)
    const width = right.parameter - left.parameter
    const minimumLinkDistance = Math.min(left.distanceM, middle.distanceM, right.distanceM) - linkSpeedBound * width / 4
    const clearances = [left, middle, right].map(sample => sample.occluderClearancesM?.[body.id])
    if (clearances.some(value => value === undefined)) return
    // Distance-to-segment is Lipschitz under endpoint motion. For a nearby
    // occluder the tighter ray-direction bound avoids treating the full
    // interplanetary endpoint displacement as local occultation uncertainty.
    const boundFromEndpoint = (endpoint: 'pointA' | 'pointB', relativeSpeed: number) => {
      const maximumBodyDistance = Math.max(...[left, middle, right].map(sample =>
        vectorDistance(sample.bodyPositions[body.id]!, sample[endpoint]!))) + relativeSpeed * width / 4
      return minimumLinkDistance > 0
        ? relativeSpeed + linkSpeedBound * (maximumBodyDistance / minimumLinkDistance + (maximumBodyDistance >= minimumLinkDistance ? 1 : 0))
        : Infinity
    }
    // Either endpoint can anchor the same ray. In particular, a moon carried
    // by B is nearly static relative to B even though both move rapidly in
    // the A frame; use the tighter of the two independently valid bounds.
    const clearanceSpeed = Math.min(boundFromEndpoint('pointA', bodySpeedBounds.get(body.id) ?? Infinity),
      boundFromEndpoint('pointB', otherBodySpeedBounds.get(body.id) ?? Infinity))
    const radius = body.radiusM * input.occlusionFactor
    const epsilon = Math.min(tolerance(radius), radius * 1e-6)
    const uncertainty = clearanceSpeed * width / 4
    if (Math.min(...clearances as number[]) - uncertainty >= -epsilon) return
    if (Math.max(...clearances as number[]) + uncertainty < -epsilon) {
      retained.add(left.parameter); retained.add(right.parameter)
      blocked.add(left.parameter); blocked.add(right.parameter)
      return
    }
    if (++refinements > MAX_OCCULTATION_REFINEMENTS) throw new OrbitalSamplingBudgetError('This interval contains too many short-period or grazing occultations for a reliable compact graph. The selected-position link still works. Use an orbital sweep to explore other positions.')
    if (width <= parameterPrecision || depth >= 48 || parameter === left.parameter || parameter === right.parameter) {
      retained.add(left.parameter); retained.add(middle.parameter); retained.add(right.parameter)
      return
    }
    // The bound is not proof of a clear or blocked interval. Subdivide both
    // halves; this resolves multiple wells from one moving body as well as
    // multiple different occluders inside the original sampling gap.
    if (refinements % 32 === 0) yield
    yield* refineBodyGap(body, left, middle, depth + 1)
    yield* refineBodyGap(body, middle, right, depth + 1)
  }
  for (let index = 1; index < coarse.length; index++) {
    const left = coarse[index - 1]!
    const right = coarse[index]!
    const occluders = input.bodies.filter(body =>
      left.occluderClearancesM?.[body.id] !== undefined && right.occluderClearancesM?.[body.id] !== undefined)
    // Share only the first midpoint for this gap. Descendants still resolve
    // just the path of the occluder needing further subdivision.
    const midpoint = occluders.length > 1 ? proofAt((left.parameter + right.parameter) / 2) : undefined
    for (const body of occluders) yield* refineBodyGap(body, left, right, 0, midpoint)
    yield
  }
  retained.add(closest.parameter); retained.add(farthest.parameter)
  // Proof refinement produces many samples approaching each limb. For plotting,
  // retain the regular curve, the extrema/current point, and both sides of every
  // blocking transition. Interior adaptive points add no extra event information.
  const anchors = new Set([...coarse.map(sample => sample.parameter), selected, closest.parameter, farthest.parameter])
  // One certified blocker proves occlusion, but cannot supply the full list of
  // blockers. Resolve every displayed point in full, including both limb edges.
  const parameters = [...retained].sort((a, b) => a - b)
  const occluded = (parameter: number | undefined) => parameter === undefined
    ? undefined : blocked.has(parameter) || at(parameter).occluded
  const samples: OrbitalSignalSample[] = []
  for (const [index, parameter] of parameters.entries()) {
    const state = occluded(parameter)
    if (anchors.has(parameter) || state !== occluded(parameters[index - 1]) || state !== occluded(parameters[index + 1])) {
      samples.push(at(parameter))
    }
    if ((index + 1) % 16 === 0) yield
  }
  return { status: 'success', current, samples, closest, farthest, interval,
    scopeLabel: input.positionMode === 'phase' ? 'Closest/farthest within this selected orbital sweep; not all possible planetary configurations.' : 'Closest/farthest within the displayed time interval; not absolute long-term extrema.' }
}

/** Invalid user-supplied geometry reports an error instead of crashing React. */
export function* sampleOrbitalSignalsWork(input: OrbitalSignalInput): Generator<void, OrbitalSignalSweepResult> {
  try { return yield* calculateSweep(input) }
  catch (error) {
    if (error instanceof OrbitalSamplingBudgetError && input.dateInterval && !input.dateInterval.overview) {
      return yield* sampleOrbitalSignalsWork({ ...input, dateInterval: { ...input.dateInterval, overview: true,
        label: 'Coarse overview · Brief interruptions may be missed' } })
    }
    if (error instanceof OrbitalSamplingError || error instanceof RangeError) return { status: 'invalid', errors: [error.message] }
    throw error
  }
}

/** Synchronous callers consume exactly the same samples and fallback. */
export function sampleOrbitalSignals(input: OrbitalSignalInput): OrbitalSignalSweepResult {
  const work = sampleOrbitalSignalsWork(input)
  let step = work.next()
  while (!step.done) step = work.next()
  return step.value
}

interface PathSegment {
  unavailable?: true
  status: 'success'
  distanceM: number
  blockers: readonly string[]
  unchecked: number
  localVisibilityUnknown: boolean
}

export type DatedPathSample = { status: 'success'; links: PathSegment[]; direct: PathSegment; positions: Record<string, Vector3> }
  | { status: 'invalid'; errors: string[] }

/** A single common frame and position table serve every segment and the
 * direct baseline at each chosen UT or fixed-reference phase. */
export function prepareOrbitalPath(input: OrbitalSignalInput, ids: readonly string[], phaseReferenceBodyId?: string,
  placed: ReadonlyMap<string, Extract<PositionedEndpoint, { kind: 'orbit' }>> = new Map(),
  pairs?: readonly (readonly [number, number])[]) {
  if (input.geometry === 'manual-distance' || ids.length < 2 || ids[0] === ids.at(-1)
    || ids.some((id, index) => (!placed.has(id) && !input.bodies.some(body => body.id === id)) || !pairs && index > 0 && id === ids[index - 1])) {
    return { status: 'invalid', errors: ['Choose bodies with known orbits and distinct bodies at both ends of each hop and the complete route.'] } as const
  }
  // Keep the relative phase tied to the same endpoints when the radio path reverses.
  const reversePhaseFrame = input.positionMode === 'phase' && phaseReferenceBodyId === ids.at(-1)
  const [bodyAId, bodyBId] = reversePhaseFrame ? [ids.at(-1)!, ids[0]!] : [ids[0]!, ids.at(-1)!]
  const evaluator = createEvaluator({ ...input, bodyAId, bodyBId, powerA: 1, powerB: 1 }, ids, placed, pairs)
  if ('status' in evaluator) return evaluator
  return { status: 'success', interval: evaluator.interval, centerId: evaluator.centerId, tracksAt: evaluator.tracksAt,
    occluders: evaluator.pathOccluders!, positionsAt: evaluator.positionsAt!, relativeSpeedBound: evaluator.relativeSpeedBound!,
    sample: (parameter: number) => {
    try { return evaluator.evaluatePath!(parameter) }
    catch (error) {
      if (error instanceof RangeError) return { status: 'invalid', errors: [error.message] as string[] } as const
      throw error
    }
  } } as const
}
