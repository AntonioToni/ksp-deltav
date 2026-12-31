import { planetPacks } from '../data/planetPacks'
import { getRadioProfile } from '../data/radioProfiles'
import { hasPlanChanges } from '../planning/namedPlans'
import {
  capturePortablePlan, planSections, validatePlanningSnapshot, type PlanSection, type PortablePlanningPlan,
} from '../planning/snapshots'
import type { PlanningState, RadioPlanning } from '../planning/state'
import type { PlanetPack } from '../types/planner'
import { backupLimits, encodeBackup } from './backup'
import { CampaignError } from './errors'
import { campaignLimits, changeCampaign, type Campaign, type CampaignChange } from './model'
import { checkSystem, type InstalledPacks } from './system'

export interface AttachmentRequest {
  campaign: Campaign
  missionId: string
  source: PlanningState
  pack: PlanetPack
  sections: readonly PlanSection[]
  mode: 'update' | 'replace'
  installed: InstalledPacks
}

export interface AttachmentProposal {
  plan: PortablePlanningPlan
  change: Extract<CampaignChange, { type: 'attach-snapshot' | 'replace-snapshot' }>
  actions: Partial<Record<PlanSection, 'Keep' | 'Add' | 'Update' | 'Unchanged' | 'Remove'>>
  unchanged: boolean
  bytes: number
  planBytes: number
}

const settings: Record<keyof RadioPlanning, string> = {
  radioId: 'Radio profile', dsnModifier: 'DSN modifier', extendOpmDsn: 'OPM DSN extension',
  rangeMultiplier: 'Range multiplier', dampingMode: 'Damping mode', customExponent: 'Custom damping exponent',
  antennaSpeed: 'Antenna speed', minimumBitsPerSecond: 'Minimum science rate (bits per second)',
}

function describe(radio: RadioPlanning, key: keyof RadioPlanning) {
  if (key === 'radioId') return getRadioProfile(radio.radioId).name
  if (key === 'extendOpmDsn') return radio.extendOpmDsn ? 'on' : 'off'
  return radio[key]
}

// Compare even dormant settings and the raw spelling of numeric drafts. Never merge individual fields.
function sharedRadio(kept: RadioPlanning, incoming: RadioPlanning) {
  const keys = Object.keys(settings) as (keyof RadioPlanning)[]
  const differences = keys.filter(key => kept[key] !== incoming[key])
    .map(key => `${settings[key]} is “${describe(kept, key)}” in the attached plan and “${describe(incoming, key)}” in the source.`)
  if (differences.length) throw Error(`Network & Deployment and Signals share radio settings. ${differences.join(' ')} `
    + 'Choose a compatible source, match the settings in the planner, supply both sections together or deliberately replace the whole plan.')
}

// Both sides have this section. Use the planner's authored-input comparison, including the radio
// of each consumer. Neutralize the mission when comparing a communications section.
function differs(section: PlanSection, old: PlanningState, incoming: PlanningState, pack: PlanetPack) {
  const isolate = (state: PlanningState): PlanningState => section === 'mission'
    ? { mission: state.mission }
    : { mission: old.mission, radio: state.radio, [section]: state[section] }
  return hasPlanChanges(isolate(incoming), pack, isolate(old))
}

async function capture(source: PlanningState, custom: PlanetPack | undefined, sections: readonly PlanSection[]) {
  const result = await capturePortablePlan(source, custom, sections)
  if (result.status !== 'valid') throw Error('Open the selected sections and check their inputs and system before copying.')
  return result.value
}

async function read(plan: PortablePlanningPlan, custom?: PlanetPack) {
  const result = await validatePlanningSnapshot(plan, custom)
  if (result.status !== 'valid') throw Error('Check the plan and restore its original planetary system before copying.')
  return result.value
}

async function verify(campaign: Campaign, plans: PortablePlanningPlan[], installed: InstalledPacks) {
  try {
    const current = await checkSystem(campaign.system, plans, installed)
    if (current()) return current
  } catch (error) {
    // Avoid exposing internal pack IDs while retaining the recovery path.
    if (error instanceof CampaignError && error.code === 'unavailable') {
      throw Error('Cannot verify the planetary system. Check browser storage access and try again.', { cause: error })
    }
    throw Error('Check that the plan and campaign use the same planetary system and calendar. Restore the original custom pack if needed.', { cause: error })
  }
  throw Error('The installed system changed. Check the original pack and review again.')
}

const bytes = (text: string) => new TextEncoder().encode(text).length

/** Detached review only. The caller must skip unchanged proposals and recheck source and owner before saving. */
export async function proposeAttachment(request: AttachmentRequest): Promise<AttachmentProposal> {
  const { missionId, source, pack, installed, mode } = request
  const campaign = structuredClone(request.campaign)
  const mission = campaign.missions.find(item => item.id === missionId)
  if (!mission) throw Error('Choose a mission in this campaign.')
  if (mode !== 'update' && mode !== 'replace') throw Error('Choose whether to update or replace the attached plan.')
  if (!request.sections.length) throw Error('Choose at least one section to copy.')
  if (source.mission.packId !== pack.id || campaign.system.requirements.identity.packId !== pack.id) {
    throw Error('Choose a plan and campaign that use the same planetary system.')
  }
  const old = mission.snapshot
  if (!old && campaign.missions.filter(m => m.snapshot).length >= campaignLimits.snapshots) {
    throw Error('All eight plan spaces are used. Choose another campaign or back up this one before removing a plan.')
  }

  // Capture projects before its first await. Invalid drafts outside the selection cannot block this review.
  const custom = planetPacks.includes(pack) ? undefined : structuredClone(pack)
  const incoming = await capture(source, custom, request.sections)
  const current = await verify(campaign, old ? [old.plan, incoming] : [incoming], installed)
  const selected = await read(incoming, custom)
  const prior = old && await read(old.plan, custom)
  const actions: AttachmentProposal['actions'] = {}
  for (const section of planSections) {
    const present = old?.plan.sections.includes(section)
    if (incoming.sections.includes(section)) {
      actions[section] = present && prior ? (differs(section, prior, selected, pack) ? 'Update' : 'Unchanged') : 'Add'
    } else if (present) actions[section] = mode === 'update' ? 'Keep' : 'Remove'
  }

  let plan = incoming
  if (prior && Object.values(actions).includes('Keep')) {
    const keepRadio = actions.relay === 'Keep' || actions.signals === 'Keep'
    if (keepRadio && prior.radio && selected.radio) sharedRadio(prior.radio, selected.radio)
    // Recapture to rebuild dependency evidence and the minimum version. The decoder's default
    // mission is only a pack context when the final selection excludes Mission.
    plan = await capture({
      mission: actions.mission === 'Keep' ? prior.mission : selected.mission,
      relay: actions.relay === 'Keep' ? prior.relay : selected.relay,
      signals: actions.signals === 'Keep' ? prior.signals : selected.signals,
      radio: keepRadio ? prior.radio : selected.radio,
    }, custom, planSections.filter(section => actions[section] !== undefined))
  }

  const unchanged = Object.values(actions).every(action => action === 'Keep' || action === 'Unchanged')
  const target = { missionId, missionRevision: mission.revision, plan }
  const change: AttachmentProposal['change'] = old
    ? { type: 'replace-snapshot', ...target, snapshotId: old.id, snapshotRevision: old.revision }
    : { type: 'attach-snapshot', ...target }
  const planBytes = bytes(JSON.stringify(plan))
  if (planBytes > backupLimits.planBytes) {
    throw Error('This plan exceeds 512 KiB. Choose fewer sections or review the required custom pack.')
  }
  const next = changeCampaign(campaign, change)
  let text: string
  try { text = encodeBackup(next) }
  catch (error) {
    throw Error('This campaign would exceed the 2 MiB backup or content limits. Choose fewer sections or another campaign.', { cause: error })
  }
  await verify(next, next.missions.flatMap(item => item.snapshot ? [item.snapshot.plan] : []), installed)
  if (!current()) throw Error('The installed system changed. Check the original pack and review again.')
  return { plan, change, actions, unchanged, bytes: bytes(text), planBytes }
}
