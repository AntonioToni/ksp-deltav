import { campaignLimits, type Campaign, type LoadedCampaign, type Mission } from '../campaign'
import { encodeBackup } from '../campaign/backup'
import { changeCampaign } from '../campaign/model'
import { missionModes, signalRadio, signalSummary, systemLabel } from '../components/planPresentation'
import { planetPacks } from '../data/planetPacks'
import { getRadioProfile } from '../data/radioProfiles'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { readInstalledPacks } from '../planning/browserWorkingPlan'
import { openPlan } from '../planning/namedPlanDatabase'
import { sourceOf, type NamedRecord } from '../planning/namedPlans'
import { planSections, validatePlanningSnapshot, type PlanSection, type PortablePlanningPlan } from '../planning/snapshots'
import { usesSignalDate, type EndpointDraft, type PlanningState } from '../planning/state'
import type { PlanningStore } from '../planning/store'
import type { PlanetPack } from '../types/planner'
import { sectionDraftIssue } from './drafts'

export const labels = { mission: 'Mission route', relay: 'Network & Deployment', signals: 'Signals' }
export const installed = () => readInstalledPacks().packs
export const findPack = (id: string) => planetPacks.find(p => p.id === id) ?? installed().find(p => p.id === id)
export const eventCount = (m: Mission) => m.events.length + (m.events.length === 1 ? ' event' : ' events')
export const count = (c: Campaign) => c.missions.filter(m => m.snapshot).length
export const usage = (n: number) => n + ' of ' + campaignLimits.snapshots + ' plans used'
export const bytes = (campaign: Campaign) => new TextEncoder().encode(encodeBackup(campaign)).byteLength
export const size = (n: number) => n.toLocaleString('en-US') + ' B'

export interface Source {
  state: PlanningState
  pack: PlanetPack
  record?: NamedRecord
}

export function system(pack: PlanetPack) {
  return systemLabel(pack) + ' · ' + (getSignalOrbitalCatalog(pack).calendar === 'earth' ? 'Earth' : 'Kerbin') + ' calendar'
}

export function describe({ state, pack }: Source, section: PlanSection) {
  const { mission, signals, relay, radio } = state
  const body = (id?: string) => pack.bodies.find(b => b.id === id)?.name ?? 'Unknown'
  const stop = (id: string | null) => {
    const node = pack.nodes.find(n => n.id === id)
    return node ? node.label : 'Unset'
  }
  if (section === 'mission') {
    const path = [mission.startId, ...mission.waypointIds, mission.endId].map(stop)
    return path.join(' → ') + ' · ' + missionModes[mission.missionMode] + ' · ' + mission.redundancy + '% reserve'
  }
  if (section === 'relay' && relay && radio) {
    return body(relay.bodyId) + ' · ' + relay.satelliteCount + ' satellites · ' + relay.profiles.get(relay.bodyId)?.altitude +
      ' km · ' + relay.deploymentMode + ' carrier · ' + getRadioProfile(radio.radioId).name
  }
  if (section === 'signals' && signals && radio) {
    const summary = signalSummary(signals, pack)
    const time = usesSignalDate(signals.geometry, signals.positionMode) ? 'Authored UT ' + signals.ut + ' s'
      : signals.geometry === 'manual-distance' ? 'Manual distance' : 'Phase ' + signals.phase + '° · reference UT ' + signals.referenceUT + ' s'
    const profile = getRadioProfile(radio.radioId)
    const antenna = ({ selection, customPower }: EndpointDraft) => selection === 'array' ? 'Antenna array'
      : selection === 'custom' ? 'Custom ' + customPower : selection.startsWith('dsn:') ? 'DSN'
        : profile.vesselAntennas.find(a => a.id === selection)?.name ?? 'Unavailable antenna'
    const endpoints = [antenna(signals.savedADraft), antenna(signals.savedBDraft)]
    if (signals.receivingEndpoint === 'a') endpoints.reverse()
    return [summary.chain.map(b => b.name).join(' → '), summary.description, time, endpoints.join(' → '),
      signalRadio(signals, radio, pack)].filter(Boolean).join(' · ')
  }
  return 'Unavailable'
}

export function availability(source: Source, host: PlanSection | 'timeline') {
  const { state, pack } = source
  const issues = {
    mission: sectionDraftIssue(state, 'mission'),
    relay: sectionDraftIssue(state, 'relay'),
    signals: sectionDraftIssue(state, 'signals'),
  }
  const available = planSections.filter(s => !issues[s])
  const defaults = host === 'timeline' ? available.length === 1 ? available : [] : issues[host] ? [] : [host]
  return { issues, defaults, system: system(pack), custom: !planetPacks.includes(pack) }
}

export async function inspectCopy(plan: PortablePlanningPlan): Promise<Source> {
  const pack = findPack(plan.requirements.identity.packId)
  const checked = await validatePlanningSnapshot(plan, plan.customPack ? pack : undefined)
  if (!pack || checked.status === 'invalid') throw Error('Restore the original system before opening this copy.')
  return { pack, state: checked.value }
}

export async function fresh(source: Source, store: PlanningStore) {
  if (source.record) {
    try { await openPlan(sourceOf(source.record)) }
    catch { return false }
  } else if (store.getState() !== source.state) return false
  return findPack(source.pack.id) === source.pack
}

export function removal({ campaign }: LoadedCampaign, mission: Mission) {
  const prior = mission.snapshot!
  const change = {
    type: 'remove-snapshot' as const, missionId: mission.id, missionRevision: mission.revision,
    snapshotId: prior.id, snapshotRevision: prior.revision,
  }
  return { change, bytes: bytes(changeCampaign(campaign, change)) }
}
