import type { RelayNetworkInput } from '../types/relay'
import { calculateAntennaArray } from '../utils/antennaArray'
import { effectiveDsnId, type deriveRadioConfiguration } from './radioConfiguration'
import { numericDraft as numeric, relayBodyInput, type BodyDraft, type RelayPlanning } from './state'

/** One conversion for the live Network fields and an already decoded attachment.
 * Keep dormant selections in the draft. Only the active loadouts affect power. */
export function buildRelayInput(relay: RelayPlanning, current: BodyDraft, hasSurface: boolean,
  effective: ReturnType<typeof deriveRadioConfiguration>) {
  const { relayId, clientId, relayArray, clientArray, relayCustomPower, clientCustomPower } = relay
  const { radioProfile, opmDsnActive, dsnLevels, dampingExponent, rangeMultiplier } = effective
  const { relayAntennas, clientAntennas, vesselAntennas, normalOcclusion } = radioProfile
  const dsnId = effectiveDsnId(relay.selectedDsnId, opmDsnActive)
  const relayArrayResult = relayArray ? calculateAntennaArray(relayArray, 'relay', vesselAntennas) : null
  const clientArrayResult = clientArray ? calculateAntennaArray(clientArray, 'client', vesselAntennas) : null
  const normalOcclusionFactor = numeric(current.atmosphere) > 0 ? normalOcclusion.atmospheric : normalOcclusion.vacuum
  const input: RelayNetworkInput = {
    body: relayBodyInput(current),
    hasSurface,
    satelliteCount: relay.satelliteCount,
    altitudeM: numeric(current.altitude) * 1000,
    relayPower: relayId === 'array' ? relayArrayResult?.status === 'success' ? relayArrayResult.effectivePower : NaN
      : relayId === 'custom' ? numeric(relayCustomPower) : relayAntennas.find(antenna => antenna.id === relayId)?.power ?? NaN,
    clientPower: clientId === 'array' ? clientArrayResult?.status === 'success' ? clientArrayResult.effectivePower : NaN
      : clientId === 'custom' ? numeric(clientCustomPower) : clientAntennas.find(antenna => antenna.id === clientId)?.power ?? NaN,
    dsnPower: dsnId === 'custom' ? numeric(relay.dsnCustomPower) : dsnLevels.find(level => level.id === dsnId)?.power ?? NaN,
    rangeMultiplier,
    occlusionFactor: relay.occlusion === 'full' ? 1 : normalOcclusionFactor,
    phaseDeg: relay.phase,
    stationLongitudeDeg: 0,
    safetyMarginM: numeric(relay.safetyMargin) * 1000,
    deploymentMode: relay.deploymentMode,
    dampingExponent,
  }
  return { input, dsnId, relayArrayResult, clientArrayResult, normalOcclusionFactor }
}
