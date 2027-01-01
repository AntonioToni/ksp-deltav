import { CampaignError } from '../campaign/errors'
import type { Campaign } from '../campaign/model'
import { inspectSystem, installedPacks, type InstalledPacks } from '../campaign/system'
import { directScene, pathScene, type SignalChainNode, type SignalMapLink, type SignalOrbitScene } from '../components/signals/signalOrbitScene'
import { createPlanetarySystem } from '../data/planetarySystem'
import { deriveRadioConfiguration, effectiveEndpoint } from '../planning/radioConfiguration'
import { projectPathRadio, routeLoadouts } from '../planning/signalRoute'
import { signalInspectionTime } from '../planning/signalTime'
import { numericDraft, type EndpointDraft } from '../planning/state'
import type { OrbitalSignalInput } from '../types/orbital'
import { utToGameDate } from '../utils/gameTime'
import { calculateKerbalismBitrate, resolveKerbalismBaseRate } from '../utils/kerbalismBitrate'
import { applyOrbitalOverrides } from '../utils/orbitalOverrides'
import { orbitalRelayId, relayReferenceId, relayRegion } from '../utils/orbitalRelay'
import { calculateOrbitalSignal, prepareOrbitalPath } from '../utils/orbitalSignals'
import { resolveSignalEndpointPower } from '../utils/signalEndpoint'
import { evaluateInspectedPath, type PathChoice, type PathSelectionMode } from '../utils/signalPath'

export interface Hop extends SignalMapLink {
  name: string
  maximumRangeM: number
  blockerNames: string[]
  unavailable: boolean
  science: number | null
}

export interface Inspection {
  scene: SignalOrbitScene
  utS: number
  authoredUT: number
  systemName: string
  profile: string
  mode: 'direct' | PathSelectionMode
  choice: PathChoice
  status: string
  strength: number | null
  science: number | null
  efficiency: number | null
  distanceM: number | null
  rangeMultiplier: number
  occlusionFactor: number
  dampingExponent: number
  kerbalism: boolean
  unresolved: boolean
  unavailableEdges: number
  direct: Hop
  /** In traversal order. A failed forced chain still shows its attempted hops. */
  hops: Hop[]
  weakest: number | null
  bottleneck: number | null
  loadouts: string[]
  overrides: number
  unchecked: string[]
  current: () => boolean
}

type Effective = ReturnType<typeof deriveRadioConfiguration>

function antenna(draft: EndpointDraft, { dsnLevels, radioProfile }: Effective) {
  const part = (id: string) => radioProfile.vesselAntennas.find(row => row.id === id)?.name
  if (draft.selection === 'array') return draft.array!.map(item => item.count + ' × ' + part(item.antennaId)).join(' + ')
  if (draft.selection === 'custom') return 'Custom antenna'
  return dsnLevels.find(level => draft.selection === 'dsn:' + level.id)?.name ?? part(draft.selection) ?? 'Unavailable antenna'
}

function directRate(signal: number, available: boolean, draft: EndpointDraft, effective: Effective) {
  const { radioProfile, dampingExponent, antennaSpeed, minimumBitsPerSecond } = effective
  if (!radioProfile.kerbalism) return null
  const base = resolveKerbalismBaseRate(draft, radioProfile.vesselAntennas, numericDraft(draft.customRate))
  if (base.status !== 'success') return null
  const rate = calculateKerbalismBitrate({
    baseRateBitsPerSecond: base.baseRateBitsPerSecond, rawStrength: signal, linkAvailable: available,
    dampingExponent, antennaSpeed, minimumBitsPerSecond,
  })
  return rate.status === 'success' ? rate.rateBitsPerSecond : null
}

function verdict(hop: Hop) {
  if (hop.status === 'blocked') return 'Blocked by ' + hop.blockerNames.join(', ')
  if (hop.status === 'out-of-range') return 'Out of range'
  if (hop.status === 'unknown') return 'Local visibility unknown'
  if (hop.status === 'marginal') return 'Marginal link'
  return 'Modeled available'
}

const remedy = 'Review the configuration in Signals, then update this mission’s attached plan.'
function geometryIssue(reason: string) {
  // Engine errors may suggest manual or phase-only workarounds in the editor.
  // Neither is a dated solution. Keep the diagnosis and direct players to repair.
  const diagnosis = reason.replace(/ (?:Use Manual link distance|Enter orbital data or use Manual|Enter the missing data in Advanced mode).+$/, '')
  return Error('Dated positions unavailable. ' + diagnosis + ' ' + remedy)
}

/** The owner re-reads the campaign and checks its local revision token. Detach
 * the complete plan before the first await. Only the evaluation UT changes. */
export async function evaluateEvent(campaign: Campaign, missionId: string, eventId: string,
  installed: InstalledPacks = installedPacks): Promise<Inspection> {
  const mission = campaign.missions.find(m => m.id === missionId)
  const event = mission?.events.find(e => e.id === eventId)
  if (!event) throw Error('This event is no longer in this mission. Choose a saved event in Timeline.')
  const { utS } = event
  if (utS === undefined) throw Error('Save a start time in Timeline before inspecting Signals.')
  if (!utToGameDate(utS, campaign.system.calendar)) throw Error('Correct the event date in Timeline and try again.')
  const plan = structuredClone(mission?.snapshot?.plan)
  if (plan && !Array.isArray(plan.sections)) throw Error('The attached plan failed validation. Recover a verified backup.')
  if (!plan?.sections.includes('signals')) throw Error('Open Attached plans and add Signals to this mission.')
  const system = structuredClone(campaign.system)
  const verified = await inspectSystem(system, [plan], installed).catch(reason => {
    if (reason instanceof CampaignError) {
      if (reason.code === 'missing-system') throw Error('Restore the original custom system before inspecting Signals.')
      if (reason.code === 'incompatible-system') throw Error('The system, calendar or reference data changed. Restore the original installation.')
      if (reason.code === 'unavailable') throw reason
      if (reason.code === 'unsupported') throw Error('Unsupported plan version. Open the campaign in a compatible planner.')
    }
    const endpoints = plan.inputs?.signals
    if (endpoints && Array.isArray(system?.requirements?.bodies)
      && [endpoints.aId, endpoints.bId].some(id => typeof id === 'string' && !system.requirements.bodies?.some(body => body?.id === id))) {
      throw geometryIssue('An endpoint body is missing from this system.')
    }
    throw Error('The attached plan failed validation. Recover a verified backup or update the attachment.')
  })
  const { states, pack, current } = verified
  if (!current()) throw Error('The installed system changed. Check the original installation and try again.')
  const { signals, radio } = states[0]!
  if (!signals || !radio) throw Error('Include Signals and its radio settings in the attached plan.')
  const { effectivePositionMode, selectedUT: authoredUT } = signalInspectionTime(signals)
  if (effectivePositionMode !== 'date') {
    throw Error((signals.geometry.startsWith('manual') ? 'Manual distances and radii' : 'Phase angles')
      + ' do not define positions at an event. Attach a Signals plan using an in-game date.')
  }

  const model = createPlanetarySystem(pack)
  const { aId, bId, receivingEndpoint, relays, pathMode, orbitalDrafts } = signals
  const circular = signals.geometry === 'reference'
  const { bodies, errors } = applyOrbitalOverrides(model.catalog.bodies, orbitalDrafts)
  if (errors.length) throw geometryIssue(errors[0]!)
  const placed = new Map(relays.flatMap(row => row.kind === 'orbit'
    ? [[orbitalRelayId(row.id), { kind: 'orbit', id: orbitalRelayId(row.id), orbit: row.orbit }] as const] : []))
  if (placed.size) {
    if (circular) throw geometryIssue('Placed relays require actual orbits.')
    const region = relayRegion(model.catalog.bodies, [aId, bId, ...relays.flatMap(row => row.kind === 'orbit' ? [] : [row.bodyId])])
    if ('error' in region) throw geometryIssue(region.error!)
    for (const { orbit } of placed.values()) {
      if (orbit.parentId !== region.parent.id || orbit.systemId !== pack.id || orbit.radiusM > region.outerRadiusM) {
        throw geometryIssue('An orbital relay lies outside the supported stellar region.')
      }
    }
  }

  const effective = deriveRadioConfiguration(radio, model)
  const { radioProfile, opmDsnActive, dsnLevels, rangeMultiplier, dampingExponent } = effective
  const a = effectiveEndpoint(signals.savedADraft, opmDsnActive)
  const b = effectiveEndpoint(signals.savedBDraft, opmDsnActive)
  const receiveA = receivingEndpoint === 'a'
  const power = (draft: EndpointDraft, receiving: boolean) => {
    const result = resolveSignalEndpointPower(draft, receiving ? 'receiver' : 'sender', radioProfile.vesselAntennas, dsnLevels)
    if (result.status !== 'success') throw Error('Invalid antenna loadout. ' + remedy)
    return result.power
  }
  const occlusionFactor = numericDraft(signals.occlusionFactor)
  const input: OrbitalSignalInput = {
    bodies, bodyAId: aId, bodyBId: bId, utS, positionMode: 'date', phaseDeg: signals.phase,
    geometry: circular ? 'circular' : 'actual', powerA: power(a, receiveA), powerB: power(b, !receiveA),
    rangeMultiplier, dampingExponent, occlusionFactor,
  }
  const ids = [receiveA ? bId : aId, ...relays.map(relayReferenceId), receiveA ? aId : bId]
  const drafts = routeLoadouts(receiveA ? b : a, receiveA ? a : b, relays, signals.relayLoadouts)
  const slots = [receiveA ? 'b' : 'a', ...relays.map(row => 'relay:' + row.id), receivingEndpoint]
  const placedNames = new Map(relays.flatMap((row, i) => row.kind === 'orbit'
    ? [[orbitalRelayId(row.id), 'Orbital relay ' + (i + 1)] as const] : []))
  const name = (id: string) => {
    const label = placedNames.get(id) ?? bodies.find(body => body.id === id)?.name
    if (!label) throw geometryIssue('A body is missing from this system.')
    return label
  }
  const chain = ids.map((bodyId, index): SignalChainNode => ({
    id: slots[index]!, label: name(bodyId),
    reference: placed.has(bodyId) ? { kind: 'orbital-relay', orbitId: bodyId } : { kind: 'body', bodyId },
    role: index === 0 ? 'transmitter' : index === ids.length - 1 ? 'receiver' : 'relay',
  }))
  const common = {
    utS, authoredUT, current, systemName: pack.name, profile: radioProfile.name, overrides: orbitalDrafts.size,
    kerbalism: !!radioProfile.kerbalism, loadouts: drafts.map(draft => antenna(draft, effective)),
    rangeMultiplier, occlusionFactor, dampingExponent,
  }
  if (!relays.length) {
    const point = calculateOrbitalSignal(input)
    if (point.status === 'invalid') throw geometryIssue(point.errors[0]!)
    const scene = directScene(pack.id, bodies, chain, point, aId, bId)
    if (!scene || point.geometryUsed !== input.geometry || point.fallbackReasons.length) {
      throw geometryIssue('The actual orbit data are incomplete. Choose circular reference orbits explicitly if appropriate.')
    }
    const available = point.linkStatus === 'available' || point.linkStatus === 'marginal'
    const science = directRate(point.signalStrength, available, drafts[0]!, effective)
    const direct = { ...scene.links[0]!, name: chain[0]!.label + ' → ' + chain[1]!.label, science,
      maximumRangeM: point.maximumRangeM, unavailable: false, blockerNames: point.blockingBodyIds.map(name) }
    return {
      ...common, scene, mode: 'direct', choice: available ? 'direct' : 'none', direct, hops: [direct],
      status: verdict(direct), strength: point.signalStrength, distanceM: point.distanceM, science,
      efficiency: common.kerbalism ? point.dampedStrength : null,
      weakest: null, bottleneck: null, unresolved: false, unavailableEdges: 0,
      unchecked: point.uncheckedBodyIds.length ? ['Some bodies could not be checked for obstruction.'] : [],
    }
  }

  const hardware = projectPathRadio(ids, bodies, placedNames, drafts, relays, pathMode === 'network', pack.transferHubBodyId, effective)
  if (hardware.status === 'invalid') throw Error(hardware.message + ' ' + remedy)
  const network = 'network' in hardware ? hardware.network : undefined
  const edges = network?.edges.map(({ from, to }) => [from, to] as const)
  const geometry = prepareOrbitalPath(input, ids, signals.pathPhaseAnchor === 'a' ? aId : bId, placed, edges)
  if (geometry.status !== 'success') throw geometryIssue(geometry.errors[0]!)
  const selected = geometry.sample(utS)
  if (selected.status !== 'success') throw geometryIssue(selected.errors[0]!)
  const result = evaluateInspectedPath(selected, hardware, pathMode)
  const { choice, route, performance, unresolved } = result
  const scene = pathScene(pack.id, bodies, chain, {
    ...result, mode: pathMode, radio: hardware, network, selected, centerId: geometry.centerId,
    tracks: () => geometry.tracksAt(selected.positions),
  }, circular)
  const hop = (index: number): Hop => {
    const link = scene.links.find(item => item.scope === index)!
    const spec = index === -1 ? hardware.direct : network?.edges[index]?.hop ?? hardware.hops[index]!
    const point = index === -1 ? result.direct : result.links[index]!
    return { ...link, name: spec.name, maximumRangeM: spec.maximumRangeM, blockerNames: link.blockers.map(name),
      unavailable: result.unavailableEdges.includes(index), science: common.kerbalism ? point.science : null }
  }
  const direct = hop(-1)
  const hops = pathMode === 'forced' ? result.links.map((_, i) => hop(i))
    : choice === 'direct' ? [direct] : result.activeEdges.map(hop)
  const problem = hops.find(h => h.status === 'blocked' || h.status === 'out-of-range')
  const status = unresolved ? 'No verified route · relay geometry unavailable'
    : problem ? verdict(problem) + ' · ' + problem.name
      : choice === 'none' ? 'No usable route · direct ' + verdict(direct).toLowerCase()
        : result.unknown ? 'Local visibility unknown' : 'Modeled available'
  const unchecked = selected.links.some(link => link.unchecked) || selected.direct.unchecked
  const hasRoute = choice === 'relay' || pathMode === 'forced'
  return {
    ...common, scene, mode: pathMode, choice, status, unresolved, direct, hops,
    unavailableEdges: result.unavailableEdges.length,
    strength: unresolved ? null : performance.signal, science: unresolved || !common.kerbalism ? null : performance.science,
    efficiency: unresolved ? null : performance.efficiency,
    distanceM: hops.length && !hops.some(link => link.unavailable)
      ? hops.reduce((total, link) => total + link.distanceM, 0) : null,
    weakest: hasRoute ? route.lowestHop : null, bottleneck: hasRoute && common.kerbalism ? route.scienceHop : null,
    unchecked: unchecked ? ['Some bodies could not be checked for obstruction.'] : [],
  }
}
