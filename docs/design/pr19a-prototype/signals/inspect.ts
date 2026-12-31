import { CampaignError } from '../../../../src/campaign/errors'
import { captureSystem, checkSystem, type CampaignSystem } from '../../../../src/campaign/system'
import { bodyNodePositions, type SignalOrbitScene } from '../../../../src/components/signals/signalOrbitScene'
import { planetPacks } from '../../../../src/data/planetPacks'
import { createPlanetarySystem } from '../../../../src/data/planetarySystem'
import { stockPack } from '../../../../src/data/stock'
import { deriveRadioConfiguration, effectiveEndpoint } from '../../../../src/planning/radioConfiguration'
import { signalInspectionTime } from '../../../../src/planning/signalTime'
import { capturePortablePlan, validatePlanningSnapshot, type PortablePlanningPlan } from '../../../../src/planning/snapshots'
import { defaultMission, defaultRadio, defaultSignals, numericDraft, type SignalPlanning } from '../../../../src/planning/state'
import { stamp } from '../../../../src/timeline/clock'
import { utToGameDate } from '../../../../src/utils/gameTime'
import { applyOrbitalOverrides } from '../../../../src/utils/orbitalOverrides'
import { calculateOrbitalSignal } from '../../../../src/utils/orbitalSignals'
import { resolveSignalEndpointPower } from '../../../../src/utils/signalEndpoint'

/** Fixture shared with capture. Keep the saved inspection date at UT 0. */
export function downlink(): SignalPlanning {
  const { signalBodies } = createPlanetarySystem(stockPack)
  const signals = defaultSignals(signalBodies, stockPack.transferHubBodyId, 'stock:duna', 'date')
  signals.receivingEndpoint = 'a'
  signals.savedADraft.selection = 'dsn:dsn3'
  return signals
}

export async function example(signals = downlink()) {
  const copy = await capturePortablePlan({
    mission: defaultMission(stockPack, true), signals, radio: defaultRadio(stockPack.id),
  }, undefined, ['signals'])
  if (copy.status === 'invalid') throw new Error(JSON.stringify(copy.issues))
  return copy.value
}

const blocked = (message: string) => ({ status: 'blocked', message } as const)
const mismatch = 'System, calendar or orbital data differ. Choose a copy made for this campaign.'
const unavailable = 'Dated positions are unavailable. Review the orbital data in Signals before making a new copy.'

/** Only the supplied test data can be used. Never consult installed browser data. */
export async function inspect(ut: number | null, plan: PortablePlanningPlan | undefined, system: CampaignSystem) {
  if (ut === null) return blocked('This event is unscheduled. Set its time in Timeline first.')
  if (!utToGameDate(ut, system.calendar)) return blocked('Invalid event time. Correct the date in Timeline.')
  if (!plan?.sections.includes('signals')) return blocked('No Signals copy. Include Signals when copying a plan to this mission.')
  try {
    const current = await checkSystem(system, [plan], () => [])
    if (!current()) return blocked(mismatch)
  } catch (error) {
    if (error instanceof CampaignError && error.code === 'missing-system') {
      return blocked('The original custom system is unavailable. Restore the pack and verify the copy first.')
    }
    return blocked(mismatch)
  }
  const validated = await validatePlanningSnapshot(plan)
  const pack = planetPacks.find(row => row.id === system.requirements.identity.packId)
  if (validated.status === 'invalid' || !pack) return blocked(mismatch)
  const { signals, radio } = validated.value
  if (!signals || !radio) return blocked('Choose a copy with Signals and radio settings.')
  if (signalInspectionTime(signals).effectivePositionMode !== 'date') {
    return blocked((signals.geometry.startsWith('manual') ? 'Manual distances and radii' : 'Phase angles')
      + ' cannot position bodies at an event. Choose a copy using an in-game date.')
  }
  if (signals.relays.length) return blocked('This study only displays direct links. Review the complete relay route in Signals.')
  const context = createPlanetarySystem(pack)
  const { radioProfile, dsnLevels, rangeMultiplier, dampingExponent, opmDsnActive } = deriveRadioConfiguration(radio, context)
  const { bodies, errors } = applyOrbitalOverrides(context.catalog.bodies, signals.orbitalDrafts)
  if (errors.length) return blocked(unavailable)
  const receivingA = signals.receivingEndpoint === 'a'
  const endpoints = [signals.savedADraft, signals.savedBDraft].map((saved, index) => {
    const draft = effectiveEndpoint(saved, opmDsnActive)
    const receiving = receivingA === (index === 0)
    const id = index === 0 ? signals.aId : signals.bId
    const name = bodies.find(body => body.id === id)?.name
    const antenna = draft.selection === 'array' ? 'Array' : draft.selection === 'custom' ? 'Custom'
      : dsnLevels.find(item => draft.selection === 'dsn:' + item.id)?.name
        ?? radioProfile.vesselAntennas.find(item => item.id === draft.selection)?.name
    const resolved = resolveSignalEndpointPower(draft, receiving ? 'receiver' : 'sender', radioProfile.vesselAntennas, dsnLevels)
    return { id, name, antenna, resolved }
  })
  const a = endpoints[0]!.resolved
  const b = endpoints[1]!.resolved
  if (a.status !== 'success' || b.status !== 'success' || endpoints.some(row => !row.antenna || !row.name)) {
    return blocked('Check the transmitter and receiver loadouts in Signals.')
  }
  const result = calculateOrbitalSignal({
    bodies, bodyAId: signals.aId, bodyBId: signals.bId, powerA: a.power, powerB: b.power,
    positionMode: 'date', utS: ut, geometry: signals.geometry === 'reference' ? 'circular' : 'actual',
    phaseDeg: signals.phase, rangeMultiplier, dampingExponent, occlusionFactor: numericDraft(signals.occlusionFactor),
  })
  if (result.status !== 'success' || !result.pointA || !result.pointB || result.fallbackReasons.length) {
    return blocked(unavailable)
  }
  const ordered = receivingA ? endpoints.toReversed() : endpoints
  const chain: SignalOrbitScene['chain'] = ordered.map(({ id, name }, i) => ({
    id: i ? 'rx' : 'tx', reference: { kind: 'body', bodyId: id }, label: name!, role: i ? 'receiver' : 'transmitter',
  }))
  const positions = { ...result.bodyPositions, [signals.aId]: result.pointA, [signals.bId]: result.pointB }
  const scene: SignalOrbitScene = {
    frame: JSON.stringify([pack.id, ut, result.centerId]), packId: pack.id, centerId: result.centerId,
    bodies, chain, positions, nodePositions: bodyNodePositions(chain, positions), tracks: result.orbitPaths,
    circular: result.geometryUsed === 'circular',
    links: [{
      id: 'direct', from: 'tx', to: 'rx', scope: -1,
      status: result.localVisibilityUnknown && !result.occluded && result.linkStatus !== 'out-of-range'
        ? 'unknown' : result.linkStatus,
      strength: result.signalStrength, distanceM: result.distanceM, blockers: result.blockingBodyIds,
    }],
  }
  return {
    status: 'ready', result, scene, systemName: pack.name, when: stamp(ut, system.calendar),
    direction: ordered.map(row => row.name + ' · ' + row.antenna).join(' → '),
    overrides: signals.orbitalDrafts.size, profile: radioProfile.name,
  } as const
}

export const cases = ['Selected event', 'Unscheduled', 'Invalid date', 'No Signals copy', 'Different system',
  'Changed fingerprint', 'Missing custom pack', 'Phase only', 'Manual distance', 'Unavailable orbits',
  'Relay route', 'Event changed'] as const
export type Scenario = typeof cases[number]

export async function simulate(scenario: Scenario, ut: number | null, plan?: PortablePlanningPlan, system?: CampaignSystem) {
  if (scenario === 'Selected event') return inspect(ut, plan, system ?? await captureSystem('stock', () => []))
  const target = await captureSystem('stock', () => [])
  const signals = downlink()
  const { identity } = target.requirements
  switch (scenario) {
    case 'No Signals copy': return inspect(ut, undefined, target)
    case 'Unscheduled': return inspect(null, plan, target)
    case 'Invalid date': return inspect(-1, plan, target)
    case 'Different system': return inspect(ut, await example(), await captureSystem('rss', () => []))
    case 'Changed fingerprint': {
      const altered = identity.referenceFingerprint.replace(/.$/, digit => digit === '1' ? '0' : '1')
      target.requirements = { ...target.requirements, identity: { ...identity, referenceFingerprint: altered } }
      break
    }
    case 'Missing custom pack':
      target.requirements = { ...target.requirements, identity: { ...identity, kind: 'custom', packId: 'custom-test' } }
      break
    case 'Phase only': signals.positionMode = 'phase'; break
    case 'Manual distance': signals.geometry = 'manual-distance'; signals.manualDistance = '10'; break
    case 'Unavailable orbits': signals.orbitalDrafts = new Map([[signals.bId, { semiMajorAxisM: '10000001' }]]); break
    case 'Relay route': signals.relays = [{ id: 1, bodyId: 'stock:eve' }]; break
    case 'Event changed': return blocked('The event changed elsewhere. Return to Timeline and reopen the latest version.')
  }
  return inspect(ut, await example(signals), target)
}
