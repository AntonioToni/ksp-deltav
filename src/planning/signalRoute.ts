import type { OrbitalBody } from '../types/orbital'
import { prepareNetworkRadio, preparePathRadio, type NetworkRadio, type PathRadioResult } from '../utils/signalPath'
import type { deriveRadioConfiguration } from './radioConfiguration'
import { defaultSignalLoadout, type EndpointDraft, type SignalPlanning } from './state'

/** In traversal order, with authored slot identity independent of current body. */
export function routeLoadouts(sender: EndpointDraft, receiver: EndpointDraft,
  relays: SignalPlanning['relays'], loadouts: SignalPlanning['relayLoadouts']) {
  return [sender, ...relays.map(relay => loadouts.get(relay.id) ?? defaultSignalLoadout), receiver]
}

export function projectPathRadio(ids: readonly string[], bodies: readonly OrbitalBody[], placedNames: ReadonlyMap<string, string>,
  loadouts: readonly EndpointDraft[], relays: SignalPlanning['relays'], automatic: boolean, homeId: string | undefined,
  { radioProfile, dsnLevels, rangeMultiplier, dampingExponent, antennaSpeed, minimumBitsPerSecond }: ReturnType<typeof deriveRadioConfiguration>): NetworkRadio | PathRadioResult {
  const nodes = ids.map((bodyId, index) => ({
    bodyId, name: placedNames.get(bodyId) ?? bodies.find(body => body.id === bodyId)?.name ?? bodyId, loadout: loadouts[index]!,
  }))
  const options = { antennas: radioProfile.vesselAntennas, dsnLevels, homeId: homeId ?? '', rangeMultiplier,
    kerbalism: radioProfile.kerbalism ? { exponent: dampingExponent, speed: antennaSpeed, minimumRate: minimumBitsPerSecond } : undefined }
  return automatic ? prepareNetworkRadio(nodes, relays.map(relay => relay.id), options) : preparePathRadio(nodes, options)
}
