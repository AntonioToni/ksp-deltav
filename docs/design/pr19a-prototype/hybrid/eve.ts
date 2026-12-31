import { checkSystem, type CampaignSystem } from '../../../../src/campaign/system'
import { bodyNodePositions, selectedPathLinks, type SignalOrbitScene } from '../../../../src/components/signals/signalOrbitScene'
import { createPlanetarySystem } from '../../../../src/data/planetarySystem'
import { stockPack } from '../../../../src/data/stock'
import { deriveRadioConfiguration, effectiveEndpoint } from '../../../../src/planning/radioConfiguration'
import { signalInspectionTime } from '../../../../src/planning/signalTime'
import { validatePlanningSnapshot, type PortablePlanningPlan } from '../../../../src/planning/snapshots'
import { defaultMission, defaultRadio, defaultSignalLoadout, defaultSignals, numericDraft } from '../../../../src/planning/state'
import { stamp } from '../../../../src/timeline/clock'
import { utToGameDate } from '../../../../src/utils/gameTime'
import { applyOrbitalOverrides } from '../../../../src/utils/orbitalOverrides'
import { prepareOrbitalPath } from '../../../../src/utils/orbitalSignals'
import { evaluateInspectedPath, preparePathRadio } from '../../../../src/utils/signalPath'
import { inspect } from '../signals/inspect'

/** Independent session. Camera and unfinished text belong to the editor, outside the portable plan. */
export function eveDraft() {
  const signals = defaultSignals(createPlanetarySystem(stockPack).signalBodies, stockPack.transferHubBodyId, 'stock:eve', 'date')
  signals.receivingEndpoint = 'a'
  signals.savedADraft.selection = 'dsn:dsn3'
  signals.ut = '345600'
  signals.windowUT = '345000'
  signals.pathMode = 'forced'
  signals.relays = [{ id: 8, bodyId: 'stock:moho' }, { id: 2, bodyId: 'stock:duna' }]
  signals.relayLoadouts = new Map([
    [2, { ...defaultSignalLoadout, selection: 'ra-15' }],
    [8, { ...defaultSignalLoadout }],
  ])
  signals.orbitalDrafts = new Map([[signals.bId, { meanAnomalyAtEpochRad: '90' }]])
  return {
    title: 'Eve return', selectedHop: 1, camera: { x: 23, y: -8, zoom: 1.8 },
    inspectionUT: Number(signals.ut), windowUT: Number(signals.windowUT), playing: false, draft: '12.',
    plan: { mission: defaultMission(stockPack, true), radio: defaultRadio('stock'), signals },
  }
}

const blocked = (message: string) => ({ status: 'blocked', message } as const)

/** One dated point. Keep the original A/B direct adapter and add ordered Stock body relays. */
export async function inspectEvent(ut: number | null, plan?: PortablePlanningPlan, system?: CampaignSystem) {
  if (!system) return blocked('Open this event in its campaign to verify the system and calendar.')
  if (!plan?.inputs.signals?.relays.length || ut === null || !utToGameDate(ut, system.calendar)) {
    const direct = await inspect(ut, plan, system)
    if (direct.status === 'blocked') return direct
    const { result, scene, direction, overrides, profile, when, systemName } = direct
    return {
      status: 'ready', when, systemName, scene, direction, overrides, profile,
      signal: result.signalStrength, direct: undefined, label: 'Direct', loadouts: undefined,
      unchecked: result.uncheckedBodyIds.length > 0,
    } as const
  }
  try {
    const current = await checkSystem(system, [plan], () => [])
    if (!current()) return blocked('The system changed. Check the original installation.')
  } catch {
    return blocked('Verify the original system, calendar and copy in Timeline.')
  }
  const verified = await validatePlanningSnapshot(plan)
  if (verified.status !== 'valid') return blocked('Choose a compatible Signals copy.')
  const { signals, radio, mission } = verified.value
  if (!signals || !radio || signalInspectionTime(signals).effectivePositionMode !== 'date') {
    return blocked('Choose a Signals copy with dated orbital geometry and radio settings.')
  }
  const relays = signals.relays.filter(row => row.kind !== 'orbit')
  if (mission.packId !== stockPack.id || signals.pathMode === 'network' || relays.length !== signals.relays.length) {
    return blocked('Only ordered Stock body relays are supported here. Review the complete route in Signals.')
  }
  const context = createPlanetarySystem(stockPack)
  const { radioProfile, opmDsnActive, dsnLevels, rangeMultiplier } = deriveRadioConfiguration(radio, context)
  if (radioProfile.id !== 'stock') return blocked('Inspect this relay radio profile in Signals.')
  const { bodies, errors } = applyOrbitalOverrides(context.catalog.bodies, signals.orbitalDrafts)
  if (errors.length) return blocked('Check the orbital overrides in Signals.')
  const receiverA = signals.receivingEndpoint === 'a'
  const a = { bodyId: signals.aId, loadout: effectiveEndpoint(signals.savedADraft, opmDsnActive) }
  const b = { bodyId: signals.bId, loadout: effectiveEndpoint(signals.savedBDraft, opmDsnActive) }
  const nodes = [
    receiverA ? b : a,
    ...relays.map(row => ({ bodyId: row.bodyId, loadout: signals.relayLoadouts.get(row.id) ?? defaultSignalLoadout })),
    receiverA ? a : b,
  ].map(node => ({ ...node, name: bodies.find(body => body.id === node.bodyId)!.name! }))
  const prepared = preparePathRadio(nodes, {
    antennas: radioProfile.vesselAntennas, dsnLevels, homeId: stockPack.transferHubBodyId!, rangeMultiplier,
  })
  if (prepared.status === 'invalid') return blocked(prepared.message)
  const ids = nodes.map(row => row.bodyId)
  const circular = signals.geometry === 'reference'
  const geometry = prepareOrbitalPath({
    bodies, bodyAId: ids[0]!, bodyBId: ids.at(-1)!, positionMode: 'date', utS: ut,
    geometry: circular ? 'circular' : 'actual', occlusionFactor: numericDraft(signals.occlusionFactor),
    phaseDeg: 0, powerA: 1, powerB: 1, rangeMultiplier: 1,
  }, ids)
  const sample = geometry.status === 'success' ? geometry.sample(ut) : undefined
  if (geometry.status !== 'success' || sample?.status !== 'success') {
    return blocked('Dated positions are unavailable. Review the complete route and orbital inputs in Signals.')
  }
  const mode = signals.pathMode
  const result = evaluateInspectedPath(sample, prepared, mode)
  const chain: SignalOrbitScene['chain'] = nodes.map(({ bodyId, name }, index) => ({
    id: 'node-' + index, label: name, reference: { kind: 'body', bodyId },
    role: index === 0 ? 'transmitter' : index === nodes.length - 1 ? 'receiver' : 'relay',
  }))
  const tracks = () => geometry.tracksAt(sample.positions)
  const label = result.choice === 'none' ? 'No modelled link' : mode === 'forced' ? 'Forced chain'
    : result.choice === 'direct' ? 'Direct selected' : 'Relay chain selected'
  // Adapt one real observation to the map’s existing selected-path contract. No sweep is needed.
  const links = selectedPathLinks(chain, {
    ...result, status: 'success', selected: sample, statusText: label, selectedUnknown: result.unknown,
    parameter: ut, mode, radio: prepared, network: undefined, isDate: true, tracks, centerId: geometry.centerId,
    interval: geometry.interval, intervals: 0, samplingUnresolved: undefined,
    chart: [{ parameter: ut, result }], samples: [{ parameter: ut, sample }],
    blockerNames: ids => ids.map(id => bodies.find(item => item.id === id)?.name).join(', '),
  })
  const scene: SignalOrbitScene = {
    frame: JSON.stringify([stockPack.id, ut, ids]), packId: stockPack.id, centerId: geometry.centerId,
    positions: sample.positions, nodePositions: bodyNodePositions(chain, sample.positions),
    bodies, chain, tracks: tracks(), links, circular,
  }
  return {
    status: 'ready', scene, when: stamp(ut, system.calendar), systemName: stockPack.name,
    profile: radioProfile.name, overrides: signals.orbitalDrafts.size, label,
    direction: nodes.map(row => row.name).join(' → '), signal: result.performance.signal,
    loadouts: nodes.map(({ loadout: { selection } }) => selection === 'array' ? 'Array'
      : dsnLevels.find(level => selection === 'dsn:' + level.id)?.name
        ?? radioProfile.vesselAntennas.find(antenna => antenna.id === selection)?.name ?? 'Custom').join(' → '),
    direct: result.direct.signal, unchecked: sample.links.some(link => link.unchecked > 0) || sample.direct.unchecked > 0,
  } as const
}
