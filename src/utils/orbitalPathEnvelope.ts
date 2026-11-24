import type { OrbitalBody } from '../types/orbital'
import { envelopeOrbitShape, positionAtLongitude } from './orbitalEnvelope'
import { normalizeDegrees, pointToSegmentDistance, vectorDistance } from './orbitalGeometry'
import { applyPathBlockage, chooseBestPath, combineSignalPath, evaluatePathHop, MAX_SIGNAL_RELAYS, type HopPerformance, type PathChoice, type PathRadio } from './signalPath'

const origin = { x: 0, y: 0, z: 0 }
const prime = [2, 3, 5, 7]
const sampleCount = 192

function radicalInverse(index: number, base: number) {
  let value = 0
  for (let place = 1 / base; index > 0; place /= base) {
    value += (index % base) * place
    index = Math.floor(index / base)
  }
  return value
}

export type PathMetric = 'signal' | 'efficiency' | 'science'

export interface MetricBound {
  value: number
  hop: number | null
  path?: PathChoice
}

export interface MetricRange {
  min: MetricBound
  max: MetricBound
}

export interface PathBounds {
  signal: MetricRange
  efficiency: MetricRange | null
  science: MetricRange | null
  actualSignal: MetricRange
  actualEfficiency: MetricRange | null
  actualScience: MetricRange | null
  checks: number
  inRange: number
  usable: number
  blocked: number
  distance: { min: number; max: number } | null
}

export interface PathEnvelopeSlice {
  route: PathBounds
  best: PathBounds
  choices: {
    potentialDirect: number
    potentialRelay: number
    strongerRelay: number
    relayBackup: number
    blockageBackup: number
  }
  hops: PathBounds[]
  direct: PathBounds
}

export type PathEnvelope = { status: 'unavailable'; reason: string } | {
  status: 'success'; slices: PathEnvelopeSlice[]; total: PathEnvelopeSlice; centerName: string; centerKnown: boolean
}

export interface PathGeometrySample {
  distances: number[]
  directDistance: number
  blocked: boolean[]
  directBlocked: boolean
}

export function preparePathEnvelope(bodies: readonly OrbitalBody[], ids: readonly string[], circular: boolean) {
  const unavailable = (reason: string) => ({ status: 'unavailable', reason } as const)
  if (ids.length < 3 || ids.length > MAX_SIGNAL_RELAYS + 2) return unavailable('Choose one to three intermediate relays for the route envelope.')
  const selected = ids.map(id => bodies.find(body => body.id === id))
  if (ids.some((id, index) => index > 0 && id === ids[index - 1]) || ids[0] === ids.at(-1)) {
    return unavailable('This envelope needs distinct bodies at the ends of each hop and of the complete route. A body centre cannot describe spacecraft separation near the same body.')
  }
  const center = bodies.find(body => body.id === selected[0]?.parentBodyId)
  if (!center || selected.some(body => body?.parentBodyId !== center.id)) {
    return unavailable('The route envelope needs bodies orbiting the same parent. Use Advanced dated simulation for supported paths across different parents.')
  }
  if (center.id === 'kcalbeloh:simesystem') return unavailable('The linked binary phases cannot be varied independently. Use Advanced dated simulation.')
  const unique = [...new Set(ids)]
  const byId = new Map(selected.flatMap(body => body ? [[body.id, body] as const] : []))
  const shapes = unique.map(id => envelopeOrbitShape(byId.get(id)!, circular))
  if (shapes.some(orbit => orbit === null)) return unavailable('Orbital shape data is incomplete. Supply the missing elements or choose Circular reference orbits in Advanced.')
  if (shapes.some(orbit => orbit!.eccentricity > .95 || Math.abs(Math.cos(orbit!.inclinationDeg * Math.PI / 180)) < .1)) {
    return unavailable('Very elongated or nearly polar orbits are outside the supported envelope sampling range. Use Advanced dated simulation.')
  }
  const positions = new Map(unique.map((id, index) => [id, Array.from({ length: 360 }, (_, angle) => positionAtLongitude(shapes[index]!, angle))]))
  const sender = ids[0]!, receiver = ids.at(-1)!
  const relayIds = unique.filter(id => id !== sender && id !== receiver)
  const planar = shapes.every(orbit => orbit!.eccentricity === 0 && orbit!.inclinationDeg % 180 === 0)
  const dimensions = relayIds.length + (planar ? 0 : 1)
  const slots = ids.map(id => id === sender ? 0 : id === receiver ? 1 : relayIds.indexOf(id) + 2)
  const points = [sender, receiver, ...relayIds].map(id => positions.get(id)!)
  const centerKnown = Number.isFinite(center.radiusM) && center.radiusM > 0

  function sample(alignment: number, angles: readonly number[], occlusion: number): PathGeometrySample {
    const start = planar ? 0 : angles[0]!
    const longitude = [start, normalizeDegrees(start + alignment), ...angles.slice(planar ? 0 : 1).map(offset => normalizeDegrees(start + offset))]
    const coordinates = points.map((row, i) => row[longitude[i]!]!)
    const radius = centerKnown ? center!.radiusM * occlusion : 0
    const threshold = radius - Math.min(Math.max(1e-6, radius * 1e-9), radius * 1e-6)
    const distances: number[] = [], blocked: boolean[] = []
    for (let i = 1; i < slots.length; i++) {
      const a = coordinates[slots[i - 1]!]!, b = coordinates[slots[i]!]!
      distances.push(vectorDistance(a, b))
      blocked.push(centerKnown && pointToSegmentDistance(origin, a, b) < threshold)
    }
    return { distances, blocked, directDistance: vectorDistance(coordinates[0]!, coordinates[1]!),
      directBlocked: centerKnown && pointToSegmentDistance(origin, coordinates[0]!, coordinates[1]!) < threshold }
  }
  const samples = Array.from({ length: sampleCount }, (_, index) => Array.from({ length: dimensions }, (_, axis) =>
    Math.floor(radicalInverse(index + 1, prime[axis]!) * 360)))
  return { status: 'success', sample, samples, planar, dimensions, centerKnown, centerName: center.name ?? center.id } as const
}

function metricRange(): MetricRange {
  return { min: { value: Infinity, hop: null }, max: { value: -Infinity, hop: null } }
}

function newBounds(kerbalism: boolean): PathBounds {
  return { signal: metricRange(), efficiency: kerbalism ? metricRange() : null, science: kerbalism ? metricRange() : null,
    actualSignal: metricRange(), actualEfficiency: kerbalism ? metricRange() : null, actualScience: kerbalism ? metricRange() : null,
    checks: 0, inRange: 0, usable: 0, blocked: 0, distance: null }
}

function include(range: MetricRange | null, value: number | null, hop: number | null, path?: PathChoice) {
  if (!range || value === null) return null
  if (value < range.min.value) range.min = { value, hop, path }
  if (value > range.max.value) range.max = { value, hop, path }
  return range
}

function record(bounds: PathBounds, perf: HopPerformance, actual: HopPerformance, blocked: boolean, distance: number | null,
  lowest: number | null, slowest: number | null, choice?: PathChoice) {
  bounds.checks++
  if (perf.inRange) bounds.inRange++
  if (actual.inRange) bounds.usable++
  if (blocked) bounds.blocked++
  include(bounds.signal, perf.signal, lowest, choice)
  bounds.efficiency = include(bounds.efficiency, perf.efficiency, lowest, choice)
  bounds.science = include(bounds.science, perf.science, slowest, choice)
  include(bounds.actualSignal, actual.signal, null)
  bounds.actualEfficiency = include(bounds.actualEfficiency, actual.efficiency, null)
  bounds.actualScience = include(bounds.actualScience, actual.science, null)
  if (distance !== null) {
    if (bounds.distance) {
      bounds.distance.min = Math.min(bounds.distance.min, distance)
      bounds.distance.max = Math.max(bounds.distance.max, distance)
    } else bounds.distance = { min: distance, max: distance }
  }
}

function mergeBounds(total: PathBounds, slice: PathBounds) {
  total.checks += slice.checks
  total.inRange += slice.inRange
  total.usable += slice.usable
  total.blocked += slice.blocked
  for (const key of ['signal', 'efficiency', 'science', 'actualSignal', 'actualEfficiency', 'actualScience'] as const) {
    const aggregate = total[key]
    const range = slice[key]
    if (aggregate && range) {
      include(aggregate, range.min.value, range.min.hop, range.min.path)
      include(aggregate, range.max.value, range.max.hop, range.max.path)
    } else if (key !== 'signal' && key !== 'actualSignal') total[key] = null
  }
  if (slice.distance) {
    const { min, max } = slice.distance
    total.distance = total.distance ? { min: Math.min(total.distance.min, min), max: Math.max(total.distance.max, max) } : { min, max }
  }
}

export function* buildPathEnvelope(
  geometry: ReturnType<typeof preparePathEnvelope>, radio: PathRadio, occlusion: number,
): Generator<void, PathEnvelope> {
  if (geometry.status !== 'success') return geometry
  const sampleGeometry = geometry.sample
  const kerbalism = !!radio.kerbalism
  const blank = (): PathEnvelopeSlice => ({
    route: newBounds(kerbalism), direct: newBounds(kerbalism), best: newBounds(kerbalism),
    hops: radio.hops.map(() => newBounds(kerbalism)),
    choices: { potentialDirect: 0, potentialRelay: 0, strongerRelay: 0, relayBackup: 0, blockageBackup: 0 },
  })
  const total = blank()
  const slices: PathEnvelopeSlice[] = []
  for (let alignment = 0; alignment < 360; alignment++) {
    const slice = blank()
    const witness: Partial<Record<'best' | 'worst' | 'fastest' | 'slowest', { score: number; angles: readonly number[] }>> = {}
    function evaluate(angles: readonly number[]) {
      const { distances, directDistance, blocked, directBlocked } = sampleGeometry(alignment, angles, occlusion)
      const hops = radio.hops.map((hop, i) => evaluatePathHop(hop, distances[i]!, radio.kerbalism))
      const route = combineSignalPath(hops)
      const direct = evaluatePathHop(radio.direct, directDistance, radio.kerbalism)
      const routeBlocked = blocked.some(Boolean)
      const actualRoute = applyPathBlockage(route, routeBlocked, kerbalism)
      const actualDirect = applyPathBlockage(direct, directBlocked, kerbalism)
      const potentialChoice = chooseBestPath(direct, route)
      const actualChoice = chooseBestPath(actualDirect, actualRoute)
      record(slice.route, route, actualRoute, routeBlocked, null, route.lowestHop, route.scienceHop)
      record(slice.direct, direct, actualDirect, directBlocked, directDistance, null, null)
      record(slice.best, potentialChoice === 'relay' ? route : direct, actualChoice === 'relay' ? actualRoute : actualDirect,
        directBlocked && routeBlocked, null, potentialChoice === 'relay' ? route.lowestHop : null,
        potentialChoice === 'relay' ? route.scienceHop : null, potentialChoice)
      if (potentialChoice === 'direct') slice.choices.potentialDirect++
      if (potentialChoice === 'relay') slice.choices.potentialRelay++
      if (actualChoice === 'relay') {
        if (actualDirect.inRange) slice.choices.strongerRelay++
        else {
          slice.choices.relayBackup++
          if (directBlocked && direct.inRange) slice.choices.blockageBackup++
        }
      }
      hops.forEach((hop, i) => record(slice.hops[i]!, hop, applyPathBlockage(hop, blocked[i]!, kerbalism), blocked[i]!, distances[i]!, i, i))
      for (const [kind, score] of [['best', route.signal], ['worst', -route.signal],
        ['fastest', route.science], ['slowest', route.science === null ? null : -route.science]] as const) {
        if (score !== null && score > (witness[kind]?.score ?? -Infinity)) witness[kind] = { score, angles }
      }
    }

    for (const [i, angles] of geometry.samples.entries()) {
      evaluate(angles)
      if (i % 48 === 47) yield
    }
    // Witnesses on the shared endpoint directions and arc divisions help
    // catch narrow useful regions, especially for a close-to-range path.
    for (const orientation of geometry.planar ? [0] : [0, 90, 180, 270]) {
      for (const arc of [alignment, alignment - 360]) {
        for (const fractions of [[0, 0, 0], [1, 1, 1], [.5, .5, .5], [.25, .5, .75], [.75, .5, .25]]) {
          const count = geometry.dimensions - (geometry.planar ? 0 : 1)
          const offsets = Array.from({ length: count }, (_, index) => normalizeDegrees(Math.round(fractions[index]! * arc)))
          evaluate(geometry.planar ? offsets : [orientation, ...offsets])
        }
      }
    }
    // Refine the best sampled signal and rate witnesses with bounded
    // coordinate steps. Each trial updates every scope from the same geometry.
    for (const kind of Object.keys(witness) as (keyof typeof witness)[]) {
      for (const step of [12, 4, 1]) {
        for (let axis = 0; axis < geometry.dimensions; axis++) {
          const { angles } = witness[kind]!
          for (const direction of [-1, 1]) {
            const next = [...angles]
            next[axis] = normalizeDegrees(next[axis]! + direction * step)
            evaluate(next)
          }
        }
        yield
      }
    }
    mergeBounds(total.route, slice.route)
    mergeBounds(total.direct, slice.direct)
    mergeBounds(total.best, slice.best)
    for (const key of Object.keys(slice.choices) as (keyof PathEnvelopeSlice['choices'])[]) {
      total.choices[key] += slice.choices[key]
    }
    slice.hops.forEach((hop, index) => mergeBounds(total.hops[index]!, hop))
    slices.push(slice)
  }
  return { status: 'success', slices: [...slices, slices[0]!], total, centerName: geometry.centerName, centerKnown: geometry.centerKnown }
}

export function samplePathEnvelope(...parameters: Parameters<typeof buildPathEnvelope>): PathEnvelope {
  const work = buildPathEnvelope(...parameters)
  let step = work.next()
  while (!step.done) step = work.next()
  return step.value
}
