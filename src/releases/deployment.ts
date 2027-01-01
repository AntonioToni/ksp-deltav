import { CampaignError } from '../campaign/errors'
import type { Campaign } from '../campaign/model'
import { inspectSystem, type InstalledPacks } from '../campaign/system'
import { createPlanetarySystem } from '../data/planetarySystem'
import { deriveRadioConfiguration } from '../planning/radioConfiguration'
import { buildRelayInput } from '../planning/relayInput'
import { addSeconds, bounds } from '../timeline/clock'
import type { CalendarKind } from '../utils/gameTime'
import { calculateRelayPlan, relayTolerance, type RelayNetworkInput, type SuccessfulRelayPlan } from '../utils/relay'

export interface DeploymentPreview {
  body: string
  system: string
  radio: string
  calendar: CalendarKind
  input: RelayNetworkInput
  result: SuccessfulRelayPlan
  /** Exact, review-local engine evidence. Never saved in event text. */
  signature: string
}

export interface ReleaseTime {
  /** Original, one-based separation number, independent of selection. */
  index: number
  offsetS: number
  utS?: number
}

const remedy = 'Check Network & Deployment, then update the attached plan.'

function checkTiming(count: number, { deployment }: SuccessfulRelayPlan) {
  const { carrierPeriodS, deploymentDurationS } = deployment
  const last = (count - 1) * carrierPeriodS
  if (deployment.status !== 'clear' || !Number.isInteger(count) || count < 2 || count > 12
    || !Number.isFinite(last) || carrierPeriodS <= 0 || !Number.isFinite(deploymentDurationS) || deploymentDurationS <= 0
    || Math.abs(last - deploymentDurationS) > relayTolerance(last, deploymentDurationS)) {
    throw Error('Cannot verify the carrier interval and total deployment time. ' + remedy)
  }
}

export async function deriveDeployment(campaign: Campaign, missionId: string, installed: InstalledPacks): Promise<DeploymentPreview> {
  const owner = campaign.missions.find(m => m.id === missionId)
  if (!owner) throw Error('Choose a current mission in this campaign.')
  const plan = structuredClone(owner.snapshot?.plan)
  if (!Array.isArray(plan?.sections) || !plan.sections.includes('relay')) {
    throw Error('Attach Network & Deployment to this mission before scheduling releases.')
  }
  const system = structuredClone(campaign.system)
  const checked = await inspectSystem(system, [plan], installed).catch(error => {
    if (error instanceof CampaignError) {
      if (error.code === 'unsupported') throw Error('This plan version is unsupported. Open it in a compatible planner.')
      if (error.code === 'unavailable') throw error
    }
    throw Error('Restore the original system, calendar and reference data, then verify the attached plan and its radio settings.')
  })
  if (!checked.current()) throw Error('The system changed. Restore the original system and review again.')
  const { relay, radio } = checked.states[0]!
  const model = createPlanetarySystem(checked.pack)
  const body = model.relayBodies.find(b => b.id === relay?.bodyId)
  const profile = relay?.profiles.get(relay.bodyId)
  if (!body || !profile || !radio || !relay) throw Error('Missing relay body or radio data. ' + remedy)
  const effective = deriveRadioConfiguration(radio, model)
  const { input } = buildRelayInput(relay, profile, body.hasSurface, effective)
  const result = calculateRelayPlan(input)
  const target = body.name + ' · ' + input.satelliteCount + ' satellites · ' + input.deploymentMode + ' carrier'
  if (result.status === 'invalid') throw Error([target + '.', ...result.errors, remedy].join(' '))
  const deployment = result.deployment
  if (deployment.status !== 'clear') {
    const km = (metres: number) => (metres / 1000).toLocaleString('en-US', { maximumSignificantDigits: 7 }) + ' km'
    const clearance = 'Target ' + km(input.altitudeM) + ' · Margin ' + km(input.safetyMarginM) + '.'
    throw Error([target + ' ' + deployment.status + '.', clearance, ...deployment.issues, remedy].join(' '))
  }
  checkTiming(input.satelliteCount, result)
  const signature = JSON.stringify([system.requirements.identity, system.calendar, relay.bodyId, radio.radioId,
    body.name, input, result.orbitalPeriodS, deployment, result.ringLinkStatus])
  return { body: body.name, system: checked.pack.name, radio: effective.radioProfile.name,
    calendar: system.calendar, input, result, signature }
}

/** Evaluate the whole sequence first. Unchecking a row cannot move a date or
 * conceal an overflow. Offsets always start at the first separation. */
export function releaseSequence({ input, result, calendar }: DeploymentPreview, firstUT?: number): ReleaseTime[] {
  checkTiming(input.satelliteCount, result)
  if (firstUT !== undefined && !Number.isFinite(firstUT)) throw Error('Enter a valid calendar date for the first separation.')
  const { first, last } = bounds(calendar)
  const rows: ReleaseTime[] = []
  for (let i = 0; i < input.satelliteCount; i++) {
    const row: ReleaseTime = { index: i + 1, offsetS: i * result.deployment.carrierPeriodS }
    if (firstUT !== undefined) {
      row.utS = addSeconds(firstUT, row.offsetS)
      if (!Number.isFinite(row.utS) || row.utS < first || row.utS > last) {
        throw Error('Choose a first separation that keeps every release within the campaign calendar.')
      }
      if (i && row.utS <= rows[i - 1]!.utS!) {
        throw Error('These releases are too close to have distinct times at this date. Choose a different date.')
      }
    }
    rows.push(row)
  }
  return rows
}
