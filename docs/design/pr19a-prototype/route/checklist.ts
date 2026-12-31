import type { CampaignEvent } from '../../../../src/campaign/model'
import { stockPack } from '../../../../src/data/stock'
import type { MissionPlanning } from '../../../../src/planning/state'
import { stamp } from '../../../../src/timeline/clock'
import { applyAtmosphericAssistance } from '../../../../src/utils/atmosphericAssistance'
import { calculateBudget } from '../../../../src/utils/budget'
import { buildGraph } from '../../../../src/utils/buildGraph'
import { applyConnectionAllowances } from '../../../../src/utils/connectionAllowances'
import { findMissionRoute } from '../../../../src/utils/mission'
import { dunaMission } from './fixture'

export type Step = {
  id: string
  title: string
  cost: number
  source: string
  lineage?: string
  detached?: boolean
} & Partial<Pick<CampaignEvent, 'status' | 'priority' | 'utS' | 'durationS' | 'notes'>>

// Tokens are authored by the study, never inferred from matching stop names or positions.
// Missing tokens still allow a new checklist, but never an automatic match.
export function derive(mission: MissionPlanning, visits?: string[], pack = stockPack) {
  const { startId, endId, waypointIds, missionMode, redundancy, connectionPlan, atmosphericPlan } = mission
  if (mission.packId !== pack.id || !startId || !endId) throw new Error('Review the system and both endpoints.')
  const priced = applyConnectionAllowances(buildGraph(pack), pack, connectionPlan)
  const { graph, adjustments } = applyAtmosphericAssistance(priced.graph, pack, atmosphericPlan)
  const route = findMissionRoute(graph, startId, endId, missionMode, waypointIds)
  if (route.status !== 'success') throw new Error(route.message)
  const stages = [...route.outboundStages, ...route.returnStages]
  const steps: Step[] = []
  const allowances: number[] = []
  stages.forEach((stage, i) => {
    const visit = visits?.[i]
    const direction = i < route.outboundStages.length ? 'Outbound' : 'Return'
    for (const [j, { edge }] of stage.legs.entries()) {
      if (priced.edges.some(other => other.id === edge.id)) {
        allowances.push(edge.deltaV)
        continue
      }
      const source = pack.sources.find(row => row.id === edge.sourceId)!.title
      const adjustment = adjustments.get(edge.id)
      const basis = adjustment ? ' · ' + adjustment.kind + ' adjusted from ' + adjustment.originalDeltaV + ' m/s' : ''
      const lineage = visit && [pack.id, direction, visit, edge.id].join('|')
      const occurrence = visit?.startsWith('Mun ') ? visit + ' · ' : ''
      steps.push({
        // Local row key only. A second occurrence with the same lineage is ambiguous.
        id: [edge.id, direction, i, j].join(':'),
        lineage, cost: edge.deltaV,
        title: occurrence + edge.label + (adjustment?.kind === 'capture' ? ' · aerobrake' : ''),
        source: direction + ' · ' + source + basis,
      })
    }
  })
  return { steps, allowances, route, budget: calculateBudget(route.totalDeltaV, redundancy) }
}

export const checklist = derive(dunaMission, ['Mun 1', 'Minmus', 'Mun 2', 'Duna']).steps

export const editedChecklist: Step[] = checklist.map(row => {
  if (row.lineage?.includes('|Mun 1|stock:mun:encounter->stock:mun:orbit')) {
    return { ...row, utS: 86_400, durationS: 60, notes: 'Check the fuel margin.', status: 'active', priority: 'high' }
  }
  // Simulate one legacy event with lost lineage, despite a plausible displayed label.
  if (row.lineage?.endsWith('|stock:mun:encounter->stock:kerbin:orbit')) return { ...row, lineage: undefined }
  return row
})

export const revisedMission: MissionPlanning = {
  ...dunaMission, waypointIds: dunaMission.waypointIds.slice(0, 2),
  atmosphericPlan: [...dunaMission.atmosphericPlan, { bodyId: 'stock:duna', capture: true, landing: false, landingDeltaV: 0 }],
}
const revised = derive(revisedMission, ['Mun 1', 'Minmus', 'Duna']).steps

type Change = 'Added' | 'Moved' | 'Removed' | 'Unchanged' | 'Changed' | 'Ambiguous'
type Difference = { id: string; title: string; change: Change; detail: string; manual: boolean }

export function compare(before: Step[], after: Step[]) {
  const review: Difference[] = []
  const next: Step[] = []
  const matches = (list: Step[], row: Step) => list.filter(other => row.lineage && other.lineage === row.lineage)
  const manual = (row: Step) => row.notes !== undefined || row.utS !== undefined || !!row.status || !!row.priority
  const keep = 'Keep separately.'
  for (const [i, row] of after.entries()) {
    const prior = matches(before, row)
    const old = prior[0]
    if (matches(after, row).length !== 1 || prior.length > 1) {
      review.push({ ...row, change: 'Ambiguous', manual: false, detail: 'No unique visit. Skip this proposal.' })
      continue
    }
    if (!old) {
      review.push({ ...row, change: 'Added', manual: false, detail: 'Step ' + (i + 1) + ' · ' + row.cost + ' m/s · unscheduled' })
      next.push(row)
      continue
    }
    const position = before.indexOf(old)
    const changed = old.cost !== row.cost || old.source !== row.source || old.title !== row.title
    const change = changed ? 'Changed' : position === i ? 'Unchanged' : 'Moved'
    const time = old.utS === undefined ? undefined : stamp(old.utS, 'kerbin')
    const detail = manual(old) ? 'Keep ' + [time && time.date + ' ' + time.time, old.status, old.priority, old.notes && '“' + old.notes + '”'].filter(Boolean).join(' · ')
      : changed ? old.cost + ' → ' + row.cost + ' m/s · review assumption'
      : change === 'Moved' ? 'Step ' + (position + 1) + ' → ' + (i + 1) : row.cost + ' m/s'
    review.push({ ...row, change, manual: manual(old), detail })
    next.push(manual(old) ? old : { ...old, ...row, id: old.id })
  }
  for (const old of before) {
    const count = matches(after, old).length
    const ambiguous = matches(before, old).length !== 1 || count > 1
    if (ambiguous || !count) {
      review.push({ ...old, change: ambiguous ? 'Ambiguous' : 'Removed', manual: manual(old),
        detail: (ambiguous ? 'Visit unverified. ' : 'Off route. ') + keep })
      next.push({ ...old, detached: true })
    }
  }
  return { review, next }
}

export const { review: regeneration, next: regeneratedChecklist } = compare(editedChecklist, revised)
