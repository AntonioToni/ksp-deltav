import type { CommNetAntenna, CommNetPowerPreset } from '../data/commnet'
import { calculateKerbalismBitrate, resolveKerbalismBaseRate } from './kerbalismBitrate'
import { calculateOrbitalSignal } from './orbitalSignals'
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

export type PathSelectionMode = 'best' | 'forced'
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
