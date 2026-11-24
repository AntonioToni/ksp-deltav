import { calculateKerbalismBitrate, type KerbalismBitrateInput } from './kerbalismBitrate'
import { commNetSignalStrength, kerbalismDampedStrength } from './signalStrength'

export type EnvelopeScienceSettings = Omit<KerbalismBitrateInput, 'rawStrength' | 'linkAvailable'>

export function envelopePerformance(distanceM: number, maximumRangeM: number, exponent?: number, science?: EnvelopeScienceSettings) {
  const signal = commNetSignalStrength(distanceM, maximumRangeM)
  const efficiency = exponent === undefined ? null : kerbalismDampedStrength(signal, exponent)
  const rate = science ? calculateKerbalismBitrate({ ...science, rawStrength: signal, linkAvailable: signal > 0 }) : null
  return { signal, efficiency, science: rate?.status === 'success' ? rate.rateBitsPerSecond : null }
}
