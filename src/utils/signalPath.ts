import type { CommNetAntenna, CommNetPowerPreset } from '../data/commnet'
import { calculateKerbalismBitrate, resolveKerbalismBaseRate } from './kerbalismBitrate'
import { calculateOrbitalSignal, type DatedPathSample } from './orbitalSignals'
import { resolveSignalEndpointPower, type SignalEndpointLoadout } from './signalEndpoint'
import { commNetSignalStrength, kerbalismDampedStrength, MAX_DAMPING_EXPONENT } from './signalStrength'

export const MAX_SIGNAL_RELAYS = 3

export interface SignalPathNode {
  bodyId: string
  name: string
  loadout: SignalEndpointLoadout & { customRate: string }
}

export interface PathRadioOptions {
  antennas: readonly CommNetAntenna[]
  dsnLevels: readonly CommNetPowerPreset[]
  homeId: string
  rangeMultiplier: number
  kerbalism?: { exponent: number; speed: number; minimumRate: number }
}

export interface PathHop {
  name: string
  maximumRangeM: number
  baseRate: number | null
}

export interface PathRadio {
  status: 'success'
  hops: PathHop[]
  direct: PathHop
  kerbalism?: PathRadioOptions['kerbalism']
}

export type PathRadioResult = PathRadio | { status: 'invalid'; message: string }

export function preparePathRadio(nodes: readonly SignalPathNode[], options: PathRadioOptions): PathRadioResult {
  const invalid = (message: string): PathRadioResult => ({ status: 'invalid', message })
  if (nodes.length < 2 || nodes.length > MAX_SIGNAL_RELAYS + 2) return invalid('Choose a sender, a receiver and up to three intermediate relays.')
  const last = nodes.length - 1
  for (const [i, node] of nodes.entries()) {
    if (node.loadout.selection.startsWith('dsn:') && (i !== last || node.bodyId !== options.homeId)) {
      return invalid('The ground station can only be the final receiver at the homeworld.')
    }
  }
  const from = nodes.slice(0, last).map(node => resolveSignalEndpointPower(node.loadout, 'sender', options.antennas, options.dsnLevels))
  const to = nodes.slice(1).map(node => resolveSignalEndpointPower(node.loadout, 'receiver', options.antennas, options.dsnLevels))
  const hops: PathHop[] = []
  let direct: PathHop | undefined
  for (const [i, sender] of from.entries()) {
    const receiver = to[i]!
    const label = `${nodes[i]!.name} → ${nodes[i + 1]!.name}`
    if (receiver.status === 'needs-relay') return invalid(`${nodes[i + 1]!.name} needs a relay-capable antenna to receive this hop.`)
    if (sender.status !== 'success' || receiver.status !== 'success') return invalid(`Check the antenna loadout and radio setup for ${label}.`)
    const checkRange = (power: number) => calculateOrbitalSignal({
      geometry: 'manual-distance', positionMode: 'phase', phaseDeg: 0, bodies: [], bodyAId: '', bodyBId: '',
      powerA: sender.power, powerB: power, rangeMultiplier: options.rangeMultiplier, occlusionFactor: 1, distanceM: 0,
    })
    const range = checkRange(receiver.power)
    if (range.status === 'invalid') return invalid(range.errors[0]!)
    const loadout = nodes[i]!.loadout
    const rate = options.kerbalism ? resolveKerbalismBaseRate(loadout, options.antennas, loadout.customRate.trim() === '' ? undefined : Number(loadout.customRate)) : null
    const baseRate = rate?.status === 'success' ? rate.baseRateBitsPerSecond : null
    hops.push({ name: label, maximumRangeM: range.maximumRangeM, baseRate })
    const final = to.at(-1)!
    if (i === 0 && final.status === 'success') {
      const baseline = checkRange(final.power)
      if (baseline.status === 'invalid') return invalid(baseline.errors[0]!)
      direct = { name: `${nodes[0]!.name} → ${nodes[last]!.name}`, maximumRangeM: baseline.maximumRangeM, baseRate }
    }
  }
  return { status: 'success', hops, direct: direct!, kerbalism: options.kerbalism }
}

export interface HopPerformance {
  signal: number
  efficiency: number | null
  science: number | null
  inRange: boolean
}

export interface PathPerformance extends HopPerformance {
  lowestHop: number
  scienceHop: number | null
}

export function evaluatePathHop(hop: PathHop, distance: number, kerbalism: PathRadio['kerbalism'], blocked = false): HopPerformance {
  const signal = blocked ? 0 : commNetSignalStrength(distance, hop.maximumRangeM)
  const inRange = signal > 0
  if (!kerbalism) return { signal, inRange, efficiency: null, science: null }
  const { exponent, speed, minimumRate } = kerbalism
  const efficiency = exponent > 0 && exponent <= MAX_DAMPING_EXPONENT ? kerbalismDampedStrength(signal, exponent) : null
  const result = inRange && hop.baseRate !== null ? calculateKerbalismBitrate({
    baseRateBitsPerSecond: hop.baseRate, rawStrength: signal, dampingExponent: exponent,
    antennaSpeed: speed, minimumBitsPerSecond: minimumRate, linkAvailable: true,
  }) : null
  return { signal, inRange, efficiency, science: inRange ? result?.status === 'success' ? result.rateBitsPerSecond : null : 0 }
}

export function combineSignalPath(hops: readonly HopPerformance[]): PathPerformance {
  let lowestHop = 0
  let scienceHop = 0
  let product = 1
  let inRange = true
  let ratesKnown = true
  let hasScience = false
  for (let i = 0; i < hops.length; i++) {
    const hop = hops[i]!
    hasScience ||= hop.efficiency !== null || hop.science !== null
    product *= hop.signal
    inRange &&= hop.inRange
    ratesKnown &&= hop.science !== null
    if (hop.signal < hops[lowestHop]!.signal) lowestHop = i
    if (hop.science !== null && hop.science < (hops[scienceHop]!.science ?? Infinity)) scienceHop = i
  }
  return { signal: inRange ? Math.max(Number.MIN_VALUE, product) : 0, inRange, lowestHop,
    // Route efficiency is the weakest hop's damping factor. Throughput uses
    // the slowest hop's own rate, which can belong to a different vessel.
    efficiency: hops[lowestHop]!.efficiency,
    science: !hasScience ? null : inRange ? ratesKnown ? hops[scienceHop]!.science : null : 0,
    scienceHop: hasScience && ratesKnown ? scienceHop : null }
}

export type PathSelectionMode = 'best' | 'forced' | 'network'
export type PathChoice = 'direct' | 'relay' | 'none'

/** Rank the two configured candidates by raw end-to-end CommNet strength.
 * Pass the modeled, obstruction-adjusted results to select a usable path. */
export function chooseBestPath(direct: HopPerformance, relay: HopPerformance): PathChoice {
  if (relay.inRange && (!direct.inRange || relay.signal > direct.signal)) return 'relay'
  return direct.inRange ? 'direct' : 'none'
}

export function applyPathBlockage<T extends HopPerformance>(performance: T, blocked: boolean, kerbalism: boolean): T {
  if (!blocked) return performance
  return { ...performance, inRange: false, signal: 0, efficiency: performance.efficiency === null ? null : 0,
    science: kerbalism ? 0 : null }
}

export interface NetworkEdge {
  from: number
  to: number
  hop: PathHop
}

export interface NetworkRadio extends PathRadio {
  network: {
    edges: NetworkEdge[]
    /** The direct edge is always first. Paths contain indexes into edges. */
    candidates: number[][]
  }
}

/** Resolve every eligible directional edge once, then enumerate simple paths.
 * A bad relay loadout only disqualifies edges using that relay. */
export function prepareNetworkRadio(nodes: readonly SignalPathNode[], relayIds: readonly number[], options: PathRadioOptions): NetworkRadio | Extract<PathRadioResult, { status: 'invalid' }> {
  const last = nodes.length - 1
  const baseline = preparePathRadio([nodes[0]!, nodes[last]!], options)
  if (baseline.status !== 'success') return baseline
  const edges: NetworkEdge[] = [{ from: 0, to: last, hop: baseline.direct }]
  const relays = relayIds.map((id, index) => ({ id, index: index + 1 })).sort((a, b) => a.id - b.id).map(item => item.index)
  const eligible = relays.filter(index => !nodes[index]!.loadout.selection.startsWith('dsn:'))
  const from = [0, ...eligible]
  const to = [...eligible, last]
  const outgoing = new Map<number, number[]>([[0, [0]]])
  for (const source of from) for (const target of to) {
    if (source === target || source === 0 && target === last) continue
    const pair = preparePathRadio([nodes[source]!, nodes[target]!], options)
    if (pair.status !== 'success') continue
    const index = edges.push({ from: source, to: target, hop: pair.direct }) - 1
    outgoing.set(source, [...(outgoing.get(source) ?? []), index])
  }
  const candidates: number[][] = []
  function visit(node: number, path: number[], seen: ReadonlySet<number>) {
    if (node === last) {
      candidates.push(path)
      return
    }
    for (const index of outgoing.get(node) ?? []) {
      const next = edges[index]!.to
      if (!seen.has(next)) visit(next, [...path, index], new Set([...seen, next]))
    }
  }
  visit(0, [], new Set([0]))
  return { ...baseline, network: { edges, candidates } }
}

export function selectNetworkPath(candidates: readonly number[][], edges: readonly HopPerformance[], kerbalism: boolean) {
  const usable = candidates.flatMap(path => {
    const hops = path.map(index => edges[index]!)
    const performance = combineSignalPath(hops)
    return performance.inRange ? [{ path, performance }] : []
  })
  // If any usable alternative has an unknown rate, compare all by signal.
  // This is a transitive ranking and does not penalize unknown rates as zero.
  const comparedScience = kerbalism && usable.every(candidate => candidate.performance.science !== null)
  let best: typeof usable[number] | undefined
  const score = (candidate: typeof usable[number]) => comparedScience ? candidate.performance.science! : candidate.performance.signal
  const compare = (a: number, b: number) => Math.abs(a - b) <= 8 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b)) ? 0 : a - b
  for (const candidate of usable) {
    if (!best) { best = candidate; continue }
    const ranking = compare(score(candidate), score(best))
      || compare(candidate.performance.signal, best.performance.signal)
      || best.path.length - candidate.path.length
    if (ranking > 0) best = candidate
  }
  return best
}

/** Shared by exact inspection and the dated chart. */
export function evaluateInspectedPath(sample: Extract<DatedPathSample, { status: 'success' }>, radio: PathRadio | NetworkRadio, mode: PathSelectionMode) {
  const network = 'network' in radio ? radio.network : undefined
  const hops = network?.edges.map(edge => edge.hop) ?? radio.hops
  const links = sample.links.map((link, index) => link.unavailable
    ? { signal: 0, efficiency: null, science: null, inRange: false }
    : evaluatePathHop(hops[index]!, link.distanceM, radio.kerbalism, link.blockers.length > 0))
  const direct = network ? links[0]! : evaluatePathHop(radio.direct, sample.direct.distanceM, radio.kerbalism, sample.direct.blockers.length > 0)
  const ordered = network ? combineSignalPath([direct]) : combineSignalPath(links)
  const winner = network && selectNetworkPath(network.candidates, links, !!radio.kerbalism)
  const choice = network ? winner ? winner.path.length === 1 ? 'direct' : 'relay' : 'none'
    : mode === 'forced' ? ordered.inRange ? 'relay' : 'none' : chooseBestPath(direct, ordered)
  const activeEdges = network ? winner?.path ?? [] : choice === 'relay' ? links.map((_, index) => index) : choice === 'direct' ? [-1] : []
  const route = winner?.performance ?? ordered
  const performance = mode === 'forced' || choice === 'relay' ? route : direct
  // In network mode missing visibility is an explicit qualifier, not a measured zero.
  const unknown = choice === 'relay' ? activeEdges.some(index => sample.links[index]?.localVisibilityUnknown)
    : choice === 'direct' ? sample.direct.localVisibilityUnknown : false
  const unresolved = choice === 'none' && !!network?.candidates.some(path =>
    path.every(index => links[index]!.inRange || sample.links[index]?.unavailable))
  return { links, route, direct, choice, performance, activeEdges, unknown, unresolved,
    unavailableEdges: sample.links.flatMap((link, index) => link.unavailable ? [index] : []),
    directBlocked: sample.direct.blockers.length > 0, outage: choice === 'none' && !unresolved }
}

/** A missing alternative must not turn a verified direct result into an unknown
 * one. An unverified selected route must not inherit the direct link's zero. */
export function inspectedPathMetrics(result: ReturnType<typeof evaluateInspectedPath> | null, focusedIndex = -1) {
  const active = result?.unresolved ? null : result?.performance
  return {
    signal: active?.signal ?? null,
    efficiency: active?.efficiency ?? null,
    science: active?.science ?? null,
    direct: result?.direct.signal ?? null,
    hop: result?.unavailableEdges.includes(focusedIndex) ? null : result?.links[focusedIndex]?.signal ?? null,
  }
}
