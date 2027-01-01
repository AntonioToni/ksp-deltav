import type { CampaignEvent, LoadedCampaign } from '../campaign'
import type { ChecklistChoice, ChecklistReview, ChecklistStage } from '../campaign/checklist'
import type { RouteTask } from './route'

interface Evidence {
  campaign: string
  mission: string
  association: string
  token: string
  signature: string
  entries: (string | null)[]
  generated: Map<string, { title?: string; source?: string; edge: string }>
}

// A token chain through known local writes only. A restore can replay *every*
// portable identifier, even the revisions. Never advance on a reload or read.
let history: Evidence[] = []

export function advanceChecklists(before: LoadedCampaign, after: LoadedCampaign, replaced?: string) {
  history = history.filter(e => {
    if (e.campaign !== before.campaign.id) return true
    const next = after.campaign.missions.find(m => m.id === e.mission)
    if (e.token !== before.token || e.mission === replaced || next?.snapshot?.id !== e.association
      || !next.snapshot.plan.sections.includes('mission')) return false
    e.token = after.token
    return true
  })
}

function prior({ base, mission }: ChecklistReview) {
  return history.find(e => e.token === base.token && e.campaign === base.campaign.id
    && e.mission === mission.id && e.association === mission.snapshot?.id)
}

export function recordChecklist(review: ChecklistReview, choices: readonly ChecklistChoice[],
  stage: ChecklistStage, saved: LoadedCampaign) {
  const { base, mission, route } = review
  const old = prior(review)
  const generated: Evidence['generated'] = new Map()
  stage.eventIds.forEach((id, i) => {
    if (!id) return
    const task = route.tasks[i]!
    const choice = choices[i]!
    const previous = old?.generated.get(id)
    generated.set(id, {
      title: choice.kind === 'add' || (choice.kind === 'use' && choice.title) ? task.title : previous?.title,
      source: choice.kind === 'add' || (choice.kind === 'use' && choice.source) ? task.source : previous?.source,
      edge: task.edgeId,
    })
  })
  advanceChecklists(base, saved, mission.id)
  history = [...history.slice(-7), {
    token: saved.token, campaign: base.campaign.id, mission: mission.id, association: mission.snapshot!.id,
    signature: route.signature, generated, entries: stage.eventIds.slice(),
  }]
}

export function sourceText(row: CampaignEvent) {
  return row.provenance.kind === 'source' ? row.provenance.text : undefined
}

export function comparison(review: ChecklistReview) {
  const { mission, route } = review
  const old = prior(review)
  const exact = old?.signature === route.signature
  const events = new Map(mission.events.map((row, i) => [row.id, { row, position: i + 1 }]))
  const removed = new Set<number>()
  const choices = route.tasks.map((_, i): ChecklistChoice => {
    // An index is meaningful ONLY with identical full route evidence.
    const id = exact && old.entries[i]
    if (id && events.has(id)) return { kind: 'use', eventId: id, title: false, source: false }
    if (id) removed.add(i)
    return { kind: !old && !events.size ? 'add' : 'skip' }
  })
  // Hints only. Never promote a hint (even a unique one) into a pairing.
  const index = new Map<string, Set<string>>()
  function hint(key: string, id: string) {
    if (!index.has(key)) index.set(key, new Set())
    index.get(key)!.add(id)
  }
  for (const { row } of events.values()) {
    const source = sourceText(row)
    const priorStep = old?.generated.get(row.id)
    if (priorStep) hint('edge:' + priorStep.edge, row.id)
    if (source) hint('source:' + source, row.id)
    hint('title:' + row.title, row.id)
  }
  function suggestions(task: RouteTask) {
    return new Set([...(index.get('source:' + task.source) ?? []), ...(index.get('title:' + task.title) ?? []),
      ...(index.get('edge:' + task.edgeId) ?? [])])
  }
  return { choices, events, removed, exact, changed: !!old && !exact, generated: old?.generated, suggestions }
}

export type Comparison = ReturnType<typeof comparison>
