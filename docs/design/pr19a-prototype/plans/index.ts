import { changeCampaign, createCampaign, type Campaign, type EventDetails } from '../../../../src/campaign/model'
import { CampaignError } from '../../../../src/campaign/errors'
import { encodeBackup } from '../../../../src/campaign/backup'
import { captureSystem, checkSystem } from '../../../../src/campaign/system'
import { stockPack } from '../../../../src/data/stock'
import { inspectPlan, planChange } from '../../../../src/planning/namedPlans'
import { capturePortablePlan, captureWorkingDraft, type PlanSection, type PortablePlanningPlan } from '../../../../src/planning/snapshots'
import { defaultMission, defaultRadio, type PlanningState } from '../../../../src/planning/state'
import { parsePlanetPackJson } from '../../../../src/utils/planetPackImport'
import { dunaMission, dunaRelay } from '../route/fixture'
import { downlink } from '../signals/inspect'

export type { Campaign, Mission, CampaignEvent, EventDetails } from '../../../../src/campaign/model'
export type { PlanSection, PortablePlanningPlan } from '../../../../src/planning/snapshots'

// Synthetic Stock derivative. No implicit orbital references for a custom import.
function atlas() {
  const result = parsePlanetPackJson(JSON.stringify({ ...stockPack, id: 'duna-atlas', name: 'Duna Atlas' }))
  if (result.status === 'error') throw new Error(result.errors.join(', '))
  return result.pack
}

export const custom = atlas()
const installed = () => [custom]
export const byteLength = (text: string) => new TextEncoder().encode(text).length

export function fixture(modded = false): PlanningState {
  const mission = structuredClone(dunaMission)
  if (modded) return { mission: { ...mission, packId: custom.id, atmosphericPlan: defaultMission(custom, false).atmosphericPlan } }
  return { mission, relay: structuredClone(dunaRelay), radio: defaultRadio('stock'), signals: downlink() }
}

// Stage named data in memory only. Re-open a detached saved record without replacing the working store.
export async function savedSource(state: PlanningState) {
  const pack = state.mission.packId === custom.id ? custom : undefined
  const draft = await captureWorkingDraft(state, pack)
  if (draft.status !== 'valid') throw new CampaignError('invalid', 'Check the source plan.')
  const record = planChange([], { kind: 'create', name: pack ? 'Atlas survey' : 'Duna survey', draft: draft.value })
  if (!('saved' in record)) throw new CampaignError('invalid', 'Check the saved plan.')
  return record.saved
}

export async function prepareCopy(source: 'working' | 'named', sections: readonly PlanSection[], state = fixture()) {
  const pack = state.mission.packId === custom.id ? custom : undefined
  if (source === 'named') {
    const row = await inspectPlan(await savedSource(state), id => installed().find(item => item.id === id))
    if (!row.state) throw new CampaignError('invalid', row.problem)
    state = row.state
  }
  const plan = await capturePortablePlan(state, pack, sections)
  if (plan.status !== 'valid') throw new CampaignError('invalid', 'Check the selected sections and their system.')
  return plan.value
}

export async function destination(name: string, titles: string[], packId = 'stock') {
  const campaign = createCampaign(name, await captureSystem(packId, installed))
  return titles.reduce((base, title) => changeCampaign(base, { type: 'add-mission', title }), campaign)
}

function target(base: Campaign, index: number) {
  const mission = base.missions[index]
  if (!mission) throw new CampaignError('conflict', 'Choose an existing mission.')
  return { missionId: mission.id, missionRevision: mission.revision }
}

// Pure staging. No public batch API exists. The caller publishes one returned value or none.
export function append(base: Campaign, index: number, events: readonly EventDetails[]) {
  const next = events.reduce((c, event) => changeCampaign(c, { ...target(c, index), type: 'add-event', event }), base)
  encodeBackup(next)
  return next
}

export async function review(base: Campaign, index: number, action: 'attach' | 'replace' | 'remove', plan?: PortablePlanningPlan) {
  const prior = encodeBackup(base)
  const mission = target(base, index)
  const snapshot = base.missions[index]!.snapshot
  if (action !== 'attach' && !snapshot) throw new CampaignError('conflict', 'The copy no longer exists.')
  if (action !== 'remove' && !plan) throw new CampaignError('invalid', 'Choose a plan to copy.')
  const copy = snapshot && { snapshotId: snapshot.id, snapshotRevision: snapshot.revision }
  const next = changeCampaign(base, action === 'attach'
    ? { ...mission, type: 'attach-snapshot', plan: plan! }
    : action === 'replace'
      ? { ...mission, ...copy!, type: 'replace-snapshot', plan: plan! }
      : { ...mission, ...copy!, type: 'remove-snapshot' })
  const bytes = byteLength(encodeBackup(next))
  const current = await checkSystem(next.system, next.missions.flatMap(m => m.snapshot ? [m.snapshot.plan] : []), installed)
  let open = true
  return {
    campaign: structuredClone(next), bytes,
    commit(latest: Campaign, failure?: 'quota' | 'unavailable') {
      if (!open) throw new CampaignError('closed', 'Start a new review.')
      open = false
      if (encodeBackup(latest) !== prior) throw new CampaignError('conflict', 'Review the latest campaign first.')
      if (!current()) throw new CampaignError('incompatible-system', 'Restore the reviewed system.')
      if (failure) throw new CampaignError(failure, failure === 'quota' ? 'Free space safely and try again.' : 'Restore browser storage access.')
      return next
    },
  }
}
