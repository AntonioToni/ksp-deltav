import { campaignLimits, type Campaign } from '../campaign/model'
import { checkSystem, type InstalledPacks } from '../campaign/system'
import { planetPacks } from '../data/planetPacks'
import type { MissionPlanning } from '../planning/state'
import type { ManeuverEdge, PlanetPack } from '../types/planner'
import { applyAtmosphericAssistance } from '../utils/atmosphericAssistance'
import { calculateBudget, type DeltaVBudget } from '../utils/budget'
import { buildGraph } from '../utils/buildGraph'
import { applyConnectionAllowances } from '../utils/connectionAllowances'
import { describeManeuverBasis } from '../utils/estimateBasis'
import { findMissionRoute, itineraryDirections, type MissionMode } from '../utils/mission'

export interface RouteTask {
  title: string
  source: string
  intervention: boolean
  direction: 'Outbound' | 'Return'
  /** One-based itinerary leg within this direction. */
  leg: number
  /** One-based use of this directed edge and visit to its destination body across the full trip. */
  occurrence: number
  visit: number
  from: string
  to: string
  edgeId: string
  cost: number
  reference: number
  kind: 'maneuver' | 'capture' | 'landing'
  basis: string
}

export interface RoutePreview {
  /** Exact comparison within a session. Never a durable event or visit identifier. */
  signature: string
  mode: MissionMode
  system: string
  path: string
  tasks: RouteTask[]
  budget: DeltaVBudget
  allowances: number[]
}

const number = new Intl.NumberFormat('en-US')
const cost = (value: number) => number.format(value) + ' m/s'
const verbs: Record<ManeuverEdge['kind'], string> = {
  ascent: 'Launch to', descent: 'Land on', transfer: 'Transfer to',
  capture: 'Enter', escape: 'Climb to', wormhole: 'Traverse to',
}

// Only generated display text is shortened. The stable step prefix and full
// endpoint labels in the review distinguish even identical custom names.
function fit(text: string, limit: number) {
  const clean = text.replace(/[\p{Cc}\p{Cs}]/gu, ' ').trim()
  if (clean.length <= limit) return clean
  let result = ''
  for (const { segment } of new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(clean)) {
    if (result.length + segment.length >= limit) break
    result += segment
  }
  return result.trimEnd() + '…'
}

function increment(counts: Map<string, number>, key: string) {
  const count = (counts.get(key) ?? 0) + 1
  counts.set(key, count)
  return count
}

function derive(mission: MissionPlanning, pack: PlanetPack, system: Campaign['system']): RoutePreview {
  const { startId, endId, waypointIds, missionMode: mode, connectionPlan, atmosphericPlan } = mission
  if (!startId || !endId) throw Error('Choose both endpoints in Mission and update the attached route.')
  const priced = applyConnectionAllowances(buildGraph(pack), pack, connectionPlan)
  const { graph, adjustments } = applyAtmosphericAssistance(priced.graph, pack, atmosphericPlan)
  const route = findMissionRoute(graph, startId, endId, mode, waypointIds)
  if (route.status !== 'success') {
    throw Error(route.message + ' Check the stops and link allowances in Mission, then update the attached route.')
  }
  const { kind, packId, planningFingerprint, referenceFingerprint } = system.requirements.identity
  const options = { customPack: kind === 'custom', allowanceEdgeIds: new Set(priced.edges.map(e => e.id)), atmosphericPlan }
  const tasks: RouteTask[] = []
  const allowances: number[] = []
  const origin = graph.nodes.get(route.nodeIds[0]!)!
  const stops = [origin.label]
  const visits = new Map([[origin.bodyId, 1]])
  const occurrences = new Map<string, number>()
  const evidence: unknown[] = []
  for (const { label: direction, stages } of itineraryDirections(route)) {
    for (const [i, stage] of stages.entries()) {
      const leg = i + 1
      stops.push(graph.nodes.get(stage.nodeIds.at(-1)!)!.label)
      for (const [j, { edge }] of stage.legs.entries()) {
        const from = graph.nodes.get(edge.from)!
        const to = graph.nodes.get(edge.to)!
        if (from.bodyId !== to.bodyId) increment(visits, to.bodyId)
        const visit = visits.get(to.bodyId)!
        const occurrence = increment(occurrences, edge.id)
        const basis = describeManeuverBasis(edge, pack, options)
        const reference = adjustments.get(edge.id)?.originalDeltaV ?? edge.deltaV
        evidence.push([direction, leg, j, edge.id, edge.kind, edge.from, edge.to, edge.deltaV, reference,
          basis.kind, basis.label, edge.label, from.label, to.label, visit, occurrence, basis.source?.title])
        // A whole-link or landing allowance is a budget, not evidence of a burn.
        if (basis.kind === 'user') {
          allowances.push(edge.deltaV)
          continue
        }
        const ideal = basis.kind === 'ideal'
        if (!ideal && edge.deltaV === 0) continue
        const action = ideal ? edge.kind === 'capture' ? 'capture' : 'landing' : 'maneuver'
        const verb = action === 'capture' ? 'Aerobrake to' : action === 'landing' ? 'Use atmospheric landing at' : verbs[edge.kind]
        const title = direction + ' ' + leg + '.' + (j + 1) + ' · ' + verb + ' ' + to.label
        const source = [
          direction, 'Leg ' + leg, 'Step ' + (j + 1), 'Visit ' + visit,
          from.label + ' → ' + to.label, cost(edge.deltaV), basis.label,
          reference !== edge.deltaV && 'Reference ' + cost(reference),
          ideal && 'Safe entry and corrections not calculated',
          edge.directTransfer && 'Combined departure and arrival estimate',
          basis.source?.title,
        ].filter(Boolean).join(' · ')
        tasks.push({
          title: fit(title, campaignLimits.title), source: fit(source, campaignLimits.source),
          intervention: true, direction, leg, occurrence, visit, from: from.label, to: to.label,
          edgeId: edge.id, cost: edge.deltaV, reference, kind: action, basis: basis.label,
        })
      }
    }
  }

  // The key includes unrounded results, even skipped rows. Choice lists are
  // keyed by ID, whereas the order of requested visits is significant. Exclude
  // reserve, unrelated sections and the independently rotating plan revision.
  const signature = JSON.stringify([
    kind, packId, planningFingerprint, referenceFingerprint, system.calendar,
    mode, startId, waypointIds, endId,
    atmosphericPlan.map(a => [a.bodyId, a.capture, a.landing, a.landingDeltaV, a.landingPreset, a.landingMethod]).sort(),
    connectionPlan.map(c => [c.connectionId, c.forward, c.reverse]).sort(),
    evidence, route.totalDeltaV,
  ])
  return { signature, mode, system: pack.name, path: stops.join(' → '), tasks, allowances,
    budget: calculateBudget(route.totalDeltaV, mission.redundancy) }
}

export async function deriveRoute(campaign: Campaign, missionId: string, installed: InstalledPacks): Promise<RoutePreview> {
  const owner = campaign.missions.find(m => m.id === missionId)
  if (!owner) throw Error('Choose a current mission in this campaign.')
  const plan = structuredClone(owner.snapshot?.plan)
  if (!Array.isArray(plan?.sections) || !plan.sections.includes('mission')) {
    throw Error('Attach a Mission route to this mission before creating a checklist.')
  }
  const system = structuredClone(campaign.system)
  // checkSystem decodes the complete portable plan against embedded and
  // installed data. Mission inputs already have the runtime shape (unlike
  // communications maps), so no default section or planner store is needed.
  let pack: PlanetPack | undefined
  try {
    const id = system.requirements.identity.packId
    pack = planetPacks.find(p => p.id === id)
    const current = await checkSystem(system, [plan], () => {
      const packs = installed()
      pack = packs.find(p => p.id === id)
      return packs
    })
    if (!current() || !pack) throw Error()
  } catch {
    throw Error('Check the attached plan and restore its original planetary system, calendar and reference data before reviewing.')
  }
  return derive(plan.inputs.mission!, pack, system)
}
