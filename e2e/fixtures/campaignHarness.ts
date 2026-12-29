import { campaigns, observeCampaigns, type CampaignResult, type LoadedCampaign } from '../../src/campaign'
import { campaignDatabase } from '../../src/campaign/database'
import { stockPack } from '../../src/data/stock'
import { changePlan, listPlans, openPlan } from '../../src/planning/namedPlanDatabase'
import { decodeFragment, readPlanFile } from '../../src/planning/planTransport'
import { relayPlane } from '../../src/utils/orbitalRelay'
import { capturePortablePlan, captureWorkingDraft, validatePlanningSnapshot } from '../../src/planning/snapshots'
import { defaultMission } from '../../src/planning/state'

function ok<T>(result: CampaignResult<T>): T {
  if (result.status !== 'ok') throw new Error(JSON.stringify(result))
  return result.value
}

function target(entry: LoadedCampaign) {
  const mission = entry.campaign.missions[0]!
  return { missionId: mission.id, missionRevision: mission.revision }
}

async function backup(id: string) {
  return ok(await campaigns.export(id))
}

async function seed(crew = true) {
  const initial = ok(await campaigns.create('Expedition', 'stock'))
  let entry = ok(await campaigns.update(initial, {
    type: 'add-mission', title: crew ? 'Crew rotation' : 'Duna',
    ...(crew && { span: { startUT: 0, endUT: 450.25 } }),
  }))
  const mission = defaultMission(stockPack, true)
  mission.startId = 'stock:kerbin:surface'
  mission.endId = crew ? 'stock:mun:surface' : 'stock:duna:surface'
  const source = await capturePortablePlan({ mission })
  if (source.status !== 'valid') throw new Error(JSON.stringify(source.issues))
  entry = ok(await campaigns.update(entry, { type: 'attach-snapshot', ...target(entry), plan: source.value }))
  source.value.sections.length = 0
  entry.campaign.missions[0]!.snapshot!.plan.sections.length = 0
  const event = crew
    ? { title: 'Visit Mun', utS: 0, durationS: 0, intervention: false, notes: '' }
    : { title: 'Duna injection' }
  entry = ok(await campaigns.update(entry, { type: 'add-event', ...target(entry), event }))
  if (crew) {
    entry = ok(await campaigns.update(entry, {
      type: 'add-event', ...target(entry),
      event: { title: 'Visit Mun', utS: 322.25, durationS: 0.125, intervention: true,
        provenance: { kind: 'source', text: 'Rotation notes' } },
    }))
    entry = ok(await campaigns.update(entry, {
      type: 'reorder-events', ...target(entry), ids: entry.campaign.missions[0]!.events.map(e => e.id).reverse(),
    }))
  }
  return backup(entry.campaign.id)
}

async function orbitalDraft(input: unknown) {
  const validated = await validatePlanningSnapshot(input)
  if (validated.status !== 'valid') throw new Error(JSON.stringify(validated.issues))
  const state = validated.value
  state.signals!.relays = [{ kind: 'orbit', id: 8, orbit: {
    systemId: 'stock', parentId: 'stock:kerbol', plane: relayPlane, radiusM: 17e9, phaseRad: Math.PI / 7, epochS: -207.125,
  } }]
  state.signals!.pathMode = 'network'
  const result = await captureWorkingDraft(state)
  if (result.status !== 'valid') throw new Error(JSON.stringify(result.issues))
  return result.value
}

async function copyNamedPlan(input: unknown) {
  const draft = await orbitalDraft(input)
  const source = (await changePlan({ kind: 'create', draft, name: 'Relay' }))!
  const { state } = await openPlan(source)
  const portable = await capturePortablePlan(state!, undefined, ['signals'])
  if (portable.status !== 'valid') throw new Error(JSON.stringify(portable.issues))
  const initial = ok(await campaigns.create('Relay', 'stock'))
  const entry = ok(await campaigns.update(initial, { type: 'add-mission', title: 'Network' }))
  const attached = ok(await campaigns.update(entry, { type: 'attach-snapshot', ...target(entry), plan: portable.value }))
  const changed = (await changePlan({ kind: 'rename', expected: source, name: 'Archive' }))!
  await changePlan({ kind: 'delete', expected: changed })
  const loaded = ok(await campaigns.load(attached.campaign.id))
  return { plans: await listPlans(), expected: portable.value, actual: loaded.campaign.missions[0]!.snapshot!.plan }
}

const fixture = { orbitalDraft, copyNamedPlan, readPlanFile, decodeFragment, campaigns, observeCampaigns, campaignDatabase, ok, target, seed, backup }

declare global {
  interface Window { campaignFixture: typeof fixture }
}

window.campaignFixture = fixture
