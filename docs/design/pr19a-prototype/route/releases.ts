import { getEffectiveDsnLevels, getRadioProfile } from '../../../../src/data/radioProfiles'
import { numericDraft, relayBodyInput } from '../../../../src/planning/state'
import { addSeconds, bounds, stamp } from '../../../../src/timeline/clock'
import { analyze } from '../../../../src/timeline/schedule'
import type { Item } from '../../../../src/timeline/types'
import type { CalendarKind } from '../../../../src/utils/gameTime'
import { calculateRelayPlan, type RelayNetworkInput } from '../../../../src/utils/relay'
import { anchorUT, dunaRelay } from './fixture'

// Fixed stock loadout only, following RelayPlannerDialog's conversion to SI.
const draft = dunaRelay.profiles.get(dunaRelay.bodyId)!
const radio = getRadioProfile('stock')
export const dunaInput: RelayNetworkInput = {
  body: relayBodyInput(draft), hasSurface: true, altitudeM: numericDraft(draft.altitude) * 1000,
  safetyMarginM: numericDraft(dunaRelay.safetyMargin) * 1000,
  relayPower: radio.relayAntennas.find(row => row.id === dunaRelay.relayId)!.power,
  clientPower: radio.clientAntennas.find(row => row.id === dunaRelay.clientId)!.power,
  dsnPower: getEffectiveDsnLevels(radio).find(row => row.id === dunaRelay.selectedDsnId)!.power,
  rangeMultiplier: 1, occlusionFactor: 1, stationLongitudeDeg: 0, phaseDeg: dunaRelay.phase,
  satelliteCount: dunaRelay.satelliteCount, deploymentMode: dunaRelay.deploymentMode,
}

// Ephemeral Timeline analysis keys, never passed to persistent commands.
export const check: Item = {
  id: 'check', missionId: 'operations', revision: 'example', title: 'Antenna check',
  notes: '', intervention: true, priority: 'normal', status: 'planned', provenance: { kind: 'manual' },
  utS: anchorUT - 120, durationS: 30,
}

export function releases(anchor?: number, calendar: CalendarKind = 'kerbin', prep = 300,
  input = dunaInput, existing: Item[] = [check], selected?: number[]) {
  const result = calculateRelayPlan(input)
  if (result.status !== 'success') throw new Error(result.errors.join(' '))
  const deployment = result.deployment
  if (deployment.status !== 'clear') throw new Error(deployment.issues.join(' '))
  if (!Number.isFinite(prep) || prep < 0) throw new RangeError('Check preparation time.')
  const interval = deployment.carrierPeriodS
  const { first, last } = bounds(calendar)
  const proposal = Array.from({ length: input.satelliteCount }, (_, index) => {
    const offset = index * interval
    const utS = anchor === undefined ? undefined : addSeconds(anchor, offset)
    if (utS !== undefined && (!Number.isFinite(utS) || utS < first || utS > last)) {
      throw new RangeError('Choose a first release that keeps every release within the campaign calendar.')
    }
    if (utS !== undefined && (!selected || selected.includes(index)) && addSeconds(utS, -prep) < first) {
      throw new RangeError('Preparation would start outside the calendar.')
    }
    const label = utS === undefined ? undefined : stamp(utS, calendar)
    return {
      title: 'Release ' + (index + 1), offset, utS,
      date: label ? label.date + ' ' + label.time : 'Unscheduled',
    }
  })
  const items = proposal.map((row, i): Item => ({
    ...check, id: 'release-' + i, missionId: 'duna', title: row.title, durationS: 0, utS: row.utS,
  }))
  const analysis = analyze([...existing, ...items.filter((_, i) => !selected || selected.includes(i))], prep)
  const rows = proposal.map((row, i) => {
    const kind = analysis.summary(items[i]!.id).kind
    const conflict = kind === 'prep' ? 'Preparation overlap' : kind === 'direct' ? 'Direct overlap'
      : kind === 'uncertain' ? 'Duration unknown' : ''
    return { ...row, conflict }
  })
  return { interval, altitudeKm: input.altitudeM / 1000, rows }
}
