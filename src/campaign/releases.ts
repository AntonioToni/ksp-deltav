import { isRecord } from '../planning/snapshotInputs'
import { deriveDeployment, releaseSequence, type DeploymentPreview, type ReleaseTime } from '../releases/deployment'
import { readClock, validPreparation } from '../timeline/campaignClock'
import { analyze } from '../timeline/schedule'
import type { Analysis } from '../timeline/types'
import { encodeBackup } from './backup'
import { allocateBatch, capacity, fit, freeze, type Revisions } from './batch'
import { CampaignError } from './errors'
import { campaignLimits, type Campaign, type CampaignEvent, type Mission } from './model'
import type { LoadedCampaign } from './repository'
import { installedPacks, type InstalledPacks } from './system'

export interface ReleaseReview {
  readonly base: LoadedCampaign
  readonly mission: Mission
  readonly deployment: DeploymentPreview
}

export interface ReleaseChoices {
  /** Original one-based release numbers, independent of click order. */
  indices: readonly number[]
  firstUT?: number
  prep: number
}

export interface ReleaseRow extends ReleaseTime {
  event: CampaignEvent
  selected: boolean
  prior: CampaignEvent[]
  partners: ReturnType<Analysis['partners']>
}

export interface ReleaseStage {
  rows: ReleaseRow[]
  addedIds: string[]
  otherPrior: CampaignEvent[]
  repeat: boolean
  count: number
  total: number
  bytes: number
  issue?: string
}

// Separate identities for the immutable deployment and each reviewed set of
// choices. A caller cannot supply event payloads, engine outputs or warnings.
const prepared = new WeakMap<ReleaseReview, Revisions>()
const proposals = new WeakMap<ReleaseStage, { review: ReleaseReview; choices: ReleaseChoices }>()

function requireValid(value: unknown, message = 'Check your release selection.'): asserts value {
  if (!value) throw new CampaignError('invalid', message)
}

export async function prepareReleases(loaded: LoadedCampaign, missionId: string,
  installed: InstalledPacks = installedPacks): Promise<ReleaseReview> {
  const base = structuredClone(loaded)
  encodeBackup(base.campaign)
  const mission = base.campaign.missions.find(m => m.id === missionId)
  requireValid(mission, 'Choose a mission in this campaign.')
  const deployment = await deriveDeployment(base.campaign, mission.id, installed)
  const review = { base, mission, deployment: structuredClone(deployment) }
  freeze(review)
  prepared.set(review, allocateBatch(base.campaign, deployment.input.satelliteCount))
  return review
}

function validate(choices: ReleaseChoices, count: number) {
  requireValid(isRecord(choices) && Object.keys(choices).every(key => ['indices', 'prep', 'firstUT'].includes(key)))
  const { indices, prep, firstUT } = choices
  requireValid(Array.isArray(indices) && indices.length <= count && Object.keys(indices).length === indices.length)
  requireValid(new Set(indices).size === indices.length)
  for (const index of indices) requireValid(Number.isInteger(index) && index >= 1 && index <= count)
  requireValid(Number.isFinite(prep) && prep >= 0, 'Check session preparation in Timeline.')
  requireValid(firstUT === undefined || Number.isFinite(firstUT), 'Enter a valid first separation time.')
}

// Matching either field is a hint only, including after a rename, new date or
// count change. Never rely on editable text to identify or update a saved row.
function resembles(event: CampaignEvent, prefix: string) {
  return event.title.startsWith(prefix)
    || event.provenance.kind === 'source' && event.provenance.text.startsWith(prefix)
}

function project(campaign: Campaign, mission: Mission, preview: DeploymentPreview,
  revisions: Revisions, choices: ReleaseChoices) {
  const { input, result: { deployment } } = preview
  validate(choices, input.satelliteCount)
  const { indices, prep, firstUT } = choices
  const body = fit(preview.body, campaignLimits.title - ' · Release 12 of 12'.length)
  const prefix = body + ' · Release '
  const possible = mission.events.filter(e => resembles(e, prefix))
  const rows: ReleaseRow[] = releaseSequence(preview, firstUT).map(time => {
    const start = prefix + time.index + ' of '
    const title = start + input.satelliteCount
    const text = [
      title, deployment.mode + ' carrier estimate', 'Target altitude ' + input.altitudeM + ' m',
      'Carrier period ' + deployment.carrierPeriodS + ' s', 'Offset ' + time.offsetS + ' s',
      firstUT === undefined ? 'First separation unscheduled' : 'First separation UT ' + firstUT + ' s',
    ].join(' · ')
    const event: CampaignEvent = {
      ...revisions.tasks[time.index - 1]!, title, provenance: { kind: 'source', text },
      intervention: true, priority: 'normal', status: 'planned', notes: '', durationS: 0,
      ...(time.utS !== undefined && { utS: time.utS }),
    }
    return {
      ...time, event, selected: indices.includes(time.index), partners: [],
      prior: possible.filter(e => resembles(e, start)),
    }
  })
  const otherPrior = possible.filter(e => !rows.some(row => row.prior.includes(e)))
  const added = rows.filter(row => row.selected)
  const events = [...mission.events, ...added.map(row => row.event)]
  const next = added.length ? {
    ...campaign, revision: revisions.campaign, updatedAt: Math.max(campaign.updatedAt, revisions.updatedAt),
    missions: campaign.missions.map(m => m.id === mission.id ? { ...mission, events, revision: revisions.mission } : m),
  } : campaign
  const total = next.missions.reduce((n, m) => n + m.events.length, 0)
  const stage: ReleaseStage = {
    rows, otherPrior, addedIds: added.map(row => row.event.id), count: events.length, total,
    repeat: added.length > 0 && (otherPrior.length > 0 || added.some(row => row.prior.length)),
    ...capacity(next, events.length, total),
  }
  if (firstUT !== undefined && added.length) {
    // Match Timeline's stored order even when ties span different missions.
    const items = next.missions.flatMap(m => m.events.map(e => ({ ...e, missionId: m.id })))
    if (!validPreparation(items, campaign.system.calendar, prep)) {
      stage.issue = 'Preparation would start outside the calendar. Choose a later time or reduce preparation in Timeline.'
    } else {
      const analysis = analyze(items, prep)
      for (const row of added) row.partners = analysis.partners(row.event.id)
    }
  }
  return { stage, next }
}

export function stageReleases(review: ReleaseReview, selection: ReleaseChoices): ReleaseStage {
  const revisions = prepared.get(review)
  requireValid(revisions, 'Open the deployment review again.')
  const choices = structuredClone(selection)
  const { stage } = project(review.base.campaign, review.mission, review.deployment, revisions, choices)
  freeze(stage)
  proposals.set(stage, { review, choices })
  return stage
}

// The complete campaign is compared separately. Reference partners by ID here
// to avoid repeating potentially large notes for every conflicting release.
function outcome(stage: ReleaseStage) {
  return JSON.stringify(stage.rows.map(row => [
    row.event, row.selected, row.prior.map(e => e.id), row.partners.map(p => [p.other.id, p.contact]),
  ]))
}

export async function stageCurrentReleases(review: ReleaseReview, loaded: LoadedCampaign,
  expected: ReleaseStage, acknowledged: boolean): Promise<Campaign> {
  const proposal = proposals.get(expected)
  const revisions = prepared.get(review)
  requireValid(revisions && proposal?.review === review, 'Review this deployment and selection again.')
  requireValid(expected.addedIds.length, 'Select at least one release.')
  requireValid(!expected.issue, expected.issue)
  requireValid(!expected.repeat || acknowledged === true, 'Check the possible duplicates before adding releases.')
  const { campaign } = loaded
  const mission = campaign.missions.find(m => m.id === review.mission.id)
  if (!mission || review.base.token !== loaded.token || JSON.stringify(campaign) !== JSON.stringify(review.base.campaign)) {
    throw new CampaignError('conflict', 'Campaign changed. Review the current mission and deployment again.')
  }
  let deployment
  try { deployment = await deriveDeployment(campaign, mission.id, installedPacks) }
  catch { throw new CampaignError('incompatible-system', 'Restore the original system and review the deployment again.') }
  if (deployment.signature !== review.deployment.signature || readClock(loaded).prep !== proposal.choices.prep) {
    throw new CampaignError('conflict', 'Deployment or preparation changed. Review releases again.')
  }
  // Keep the accepted IDs, but stamp the actual edit like other campaign writes.
  const { next, stage } = project(campaign, mission, deployment, { ...revisions, updatedAt: Date.now() }, proposal.choices)
  requireValid(!stage.issue, stage.issue)
  if (stage.bytes !== expected.bytes || outcome(stage) !== outcome(expected)) {
    throw new CampaignError('conflict', 'Release timing or warnings changed. Review releases again.')
  }
  return next
}
