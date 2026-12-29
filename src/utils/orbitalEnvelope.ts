import type { OrbitalBody, OrbitalElements, Vector3 } from '../types/orbital'
import { normalizeDegrees, orbitalPositionAtTrueAnomaly, pointToSegmentDistance, vectorDistance } from './orbitalGeometry'

const radians = Math.PI / 180
const steps = 360
const origin = { x: 0, y: 0, z: 0 }
type Shape = Pick<OrbitalElements, 'semiMajorAxisM' | 'eccentricity' | 'inclinationDeg' | 'longitudeAscendingNodeDeg' | 'argumentOfPeriapsisDeg'>

export interface EnvelopeConfiguration {
  alignmentDeg: number
  longitudeA: number
  distanceM: number
}

export interface EnvelopeSlice {
  closest: EnvelopeConfiguration
  farthest: EnvelopeConfiguration
  minimumClearanceM: number
  maximumClearanceM: number
}

export type OrbitalEnvelope = { status: 'unavailable'; reason: string } | {
  status: 'success'
  geometry: 'actual' | 'circular'
  centerName: string
  centerRadiusM: number | null
  slices: EnvelopeSlice[]
  closest: EnvelopeConfiguration
  farthest: EnvelopeConfiguration
}

/** Invert the projection onto the source XY plane. In node-relative axes a
 * radial direction is (cos u, cos i sin u, sin i sin u), u = ω + ν. */
export function positionAtLongitude(orbit: Shape, longitude: number): Vector3 {
  const inclinationCosine = Math.cos(orbit.inclinationDeg * radians)
  const fromNode = (longitude - orbit.longitudeAscendingNodeDeg) * radians
  const argumentOfLatitude = Math.atan2(Math.sin(fromNode) / inclinationCosine, Math.cos(fromNode)) / radians
  return orbitalPositionAtTrueAnomaly(orbit, argumentOfLatitude - orbit.argumentOfPeriapsisDeg)
}

export function envelopeOrbitShape(body: OrbitalBody, circular: boolean): Shape | null {
  const orbit = body.orbit
  const axis = orbit?.semiMajorAxisM
  if (axis === undefined || !Number.isFinite(axis) || axis <= 0 || axis > 1e16) return null
  if (circular) return { semiMajorAxisM: axis, eccentricity: 0, inclinationDeg: 0, longitudeAscendingNodeDeg: 0, argumentOfPeriapsisDeg: 0 }
  if (!orbit || ![orbit.eccentricity, orbit.inclinationDeg, orbit.longitudeAscendingNodeDeg, orbit.argumentOfPeriapsisDeg].every(Number.isFinite)
    || orbit.eccentricity! < 0 || orbit.eccentricity! >= 1) return null
  return orbit as Shape
}

function refine(fn: (parameter: number) => number, left: number, right: number, direction: 1 | -1) {
  const ratio = (Math.sqrt(5) - 1) / 2
  let a = right - (right - left) * ratio, b = left + (right - left) * ratio
  let va = direction * fn(a), vb = direction * fn(b)
  for (let i = 0; i < 24; i++) {
    if (va < vb) {
      right = b; b = a; vb = va
      a = right - (right - left) * ratio; va = direction * fn(a)
    } else {
      left = a; a = b; va = vb
      b = left + (right - left) * ratio; vb = direction * fn(b)
    }
  }
  return va < vb ? a : b
}

/** Geometry only. For each signed B−A projected longitude, sweep the common
 * orientation. Keep actual configurations as witnesses for distance extrema.
 * This models independent phases on sibling orbits in one shared frame. */
function* buildOrbitalEnvelope(bodies: readonly OrbitalBody[], aId: string, bId: string, circular: boolean): Generator<void, OrbitalEnvelope> {
  const unavailable = (reason: string): OrbitalEnvelope => ({ status: 'unavailable', reason })
  const a = bodies.find(body => body.id === aId)
  const b = bodies.find(body => body.id === bId)
  const center = bodies.find(body => body.id === a?.parentBodyId)
  if (!a || !b || a === b || !center || a.parentBodyId !== b.parentBodyId || center === a || center === b) {
    return unavailable('The envelope needs two bodies with the same orbital parent. Use Advanced simulation for other pairs.')
  }
  if (center.id === 'kcalbeloh:simesystem') return unavailable('The binary uses linked phases. Use Advanced simulation for this pair.')
  const orbitA = envelopeOrbitShape(a, circular), orbitB = envelopeOrbitShape(b, circular)
  if (!orbitA || !orbitB) return unavailable('Orbital shape data is incomplete. Supply the missing elements or choose circular reference orbits in Advanced.')
  if ([orbitA, orbitB].some(orbit => orbit.eccentricity > .95 || Math.abs(Math.cos(orbit.inclinationDeg * radians)) < .1)) {
    return unavailable('Very elongated or nearly polar orbits are outside the supported envelope sampling range. Use Advanced simulation.')
  }
  const centerRadiusM = Number.isFinite(center.radiusM) && center.radiusM > 0 ? center.radiusM : null
  // A coplanar circular slice has one distance and one parent clearance.
  // Evaluating one representative preserves exact same/opposite-side ranges.
  const isFlatCircle = (orbit: Shape) => orbit.eccentricity === 0 && orbit.inclinationDeg % 180 === 0
  if (isFlatCircle(orbitA) && isFlatCircle(orbitB)) {
    const pointA = { x: orbitA.semiMajorAxisM, y: 0, z: 0 }
    const slices = Array.from({ length: steps + 1 }, (_, alignmentDeg): EnvelopeSlice => {
      const pointB = orbitalPositionAtTrueAnomaly({ ...orbitB, inclinationDeg: 0, longitudeAscendingNodeDeg: 0, argumentOfPeriapsisDeg: 0 }, alignmentDeg)
      const configuration = { alignmentDeg, longitudeA: 0, distanceM: vectorDistance(pointA, pointB) }
      const clearance = centerRadiusM === null ? Infinity : pointToSegmentDistance(origin, pointA, pointB)
      return { closest: configuration, farthest: configuration, minimumClearanceM: clearance, maximumClearanceM: clearance }
    })
    return { status: 'success', geometry: circular ? 'circular' : 'actual', centerName: center.name ?? center.id, centerRadiusM,
      slices, closest: slices[0]!.closest, farthest: slices[180]!.farthest }
  }
  const regularA = Array.from({ length: steps }, (_, angle) => positionAtLongitude(orbitA, angle))
  const regularB = Array.from({ length: steps }, (_, angle) => positionAtLongitude(orbitB, angle))
  const exact = (longitude: number, alignment: number) => [
    positionAtLongitude(orbitA, normalizeDegrees(longitude)),
    positionAtLongitude(orbitB, normalizeDegrees(longitude + alignment)),
  ] as const
  const distanceAt = (longitude: number, alignment: number) => vectorDistance(...exact(longitude, alignment))
  const clearanceAt = (longitude: number, alignment: number) => pointToSegmentDistance(origin, ...exact(longitude, alignment))
  const tolerance = 1e-12 * Math.max(orbitA.semiMajorAxisM, orbitB.semiMajorAxisM)
  const distances = new Float64Array(steps), clearances = new Float64Array(steps)
  function bounds(samples: Float64Array, evaluate: (longitude: number) => number) {
    let low = { angle: 0, value: samples[0]! }, high = low
    for (let angle = 0; angle < steps; angle++) {
      const here = samples[angle]!, previous = samples[(angle + steps - 1) % steps]!, next = samples[(angle + 1) % steps]!
      if (here < low.value) low = { angle, value: here }
      if (here > high.value) high = { angle, value: here }
      if (here <= previous && here <= next && (previous - here > tolerance || next - here > tolerance)) {
        const refined = refine(evaluate, angle - 1, angle + 1, 1)
        const value = evaluate(refined)
        if (value < low.value) low = { angle: refined, value }
      }
      if (here >= previous && here >= next && (here - previous > tolerance || here - next > tolerance)) {
        const refined = refine(evaluate, angle - 1, angle + 1, -1)
        const value = evaluate(refined)
        if (value > high.value) high = { angle: refined, value }
      }
    }
    return [low, high] as const
  }
  const slices: EnvelopeSlice[] = []
  for (let alignmentDeg = 0; alignmentDeg < steps; alignmentDeg++) {
    for (let longitude = 0; longitude < steps; longitude++) {
      const pointA = regularA[longitude]!, pointB = regularB[(longitude + alignmentDeg) % steps]!
      distances[longitude] = vectorDistance(pointA, pointB)
      if (centerRadiusM !== null) clearances[longitude] = pointToSegmentDistance(origin, pointA, pointB)
    }
    const [near, far] = bounds(distances, longitude => distanceAt(longitude, alignmentDeg))
    const [clearLow, clearHigh] = centerRadiusM === null ? [{ value: Infinity }, { value: Infinity }]
      : bounds(clearances, longitude => clearanceAt(longitude, alignmentDeg))
    slices.push({
      closest: { alignmentDeg, longitudeA: normalizeDegrees(near.angle), distanceM: near.value },
      farthest: { alignmentDeg, longitudeA: normalizeDegrees(far.angle), distanceM: far.value },
      minimumClearanceM: clearLow.value, maximumClearanceM: clearHigh.value,
    })
    yield
  }
  function* globalExtreme(key: 'closest' | 'farthest', direction: 1 | -1): Generator<void, EnvelopeConfiguration> {
    let best = slices[0]![key]
    for (const slice of slices) if (direction * slice[key].distanceM < direction * best.distanceM) best = slice[key]
    // Refine up to eight promising local extrema between plotted alignments.
    // Alternate the two projected longitudes locally, with a bounded budget.
    const seeds = slices.filter((slice, index) => {
      const value = direction * slice[key].distanceM
      const left = direction * slices[(index + steps - 1) % steps]![key].distanceM
      const right = direction * slices[(index + 1) % steps]![key].distanceM
      return value <= left && value <= right && (left - value > tolerance || right - value > tolerance)
    }).sort((left, right) => direction * (left[key].distanceM - right[key].distanceM)).slice(0, 8)
    for (const seed of seeds) {
      let { longitudeA, alignmentDeg } = seed[key]
      for (let pass = 0; pass < 8; pass++) {
        alignmentDeg = refine(angle => distanceAt(longitudeA, angle), alignmentDeg - 1, alignmentDeg + 1, direction)
        longitudeA = refine(angle => distanceAt(angle, alignmentDeg), longitudeA - 2, longitudeA + 2, direction)
        const distanceM = distanceAt(longitudeA, alignmentDeg)
        if (direction * distanceM < direction * best.distanceM) best = { longitudeA: normalizeDegrees(longitudeA), alignmentDeg: normalizeDegrees(alignmentDeg), distanceM }
        yield
      }
    }
    return best
  }
  const closest = yield* globalExtreme('closest', 1)
  const farthest = yield* globalExtreme('farthest', -1)
  const first = slices[0]!
  slices.push({ ...first, closest: { ...first.closest, alignmentDeg: 360 }, farthest: { ...first.farthest, alignmentDeg: 360 } })
  return { status: 'success', geometry: circular ? 'circular' : 'actual', centerName: center.name ?? center.id, centerRadiusM, slices, closest, farthest }
}

export function sampleOrbitalEnvelope(...parameters: Parameters<typeof buildOrbitalEnvelope>): OrbitalEnvelope {
  const work = buildOrbitalEnvelope(...parameters)
  let step = work.next()
  while (!step.done) step = work.next()
  return step.value
}

/** Yield between alignments so expensive configurations do not block input.
 * The caller cancels pending work when a different geometry is selected. */
export function scheduleOrbitalEnvelope(parameters: Parameters<typeof buildOrbitalEnvelope>, onResult: (result: OrbitalEnvelope) => void): () => void {
  return scheduleOrbitalSampling(buildOrbitalEnvelope(...parameters), onResult)
}

export function scheduleOrbitalSampling<T>(
  work: Generator<void, T>, onResult: (result: T) => void, continuation: 'timer' | 'task' = 'timer',
): () => void {
  let cancelled = false
  let timer = setTimeout(batch, 0)
  function batch() {
    if (cancelled) return
    const until = performance.now() + 8
    do {
      const step = work.next()
      if (step.done) {
        onResult(step.value)
        return
      }
    } while (performance.now() < until)
    // Extrema navigation waits for the full dated proof. Post one slice
    // per task to avoid the nested timer clamp while still yielding to input.
    if (continuation === 'task' && typeof globalThis.scheduler?.postTask === 'function') void scheduler.postTask(batch)
    else timer = setTimeout(batch, 0)
  }
  return () => {
    cancelled = true
    clearTimeout(timer)
  }
}

export function envelopeBlockage(envelope: Extract<OrbitalEnvelope, { status: 'success' }>, slice: EnvelopeSlice, factor: number) {
  if (envelope.centerRadiusM === null) return 'unknown'
  const radius = envelope.centerRadiusM * factor
  const epsilon = Math.min(Math.max(1e-6, radius * 1e-9), radius * 1e-6)
  return slice.maximumClearanceM < radius - epsilon ? 'all-sampled'
    : slice.minimumClearanceM < radius - epsilon ? 'possible' : 'undetected'
}

export function envelopeRange(closestM: number, farthestM: number, maximumRangeM: number) {
  // The existing attenuation is exactly zero at the range boundary.
  return closestM >= maximumRangeM ? 'insufficient' : farthestM >= maximumRangeM ? 'partial' : 'full'
}
