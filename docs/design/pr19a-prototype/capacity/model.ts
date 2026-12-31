import { backupLimits, encodeBackup } from '../../../../src/campaign/backup'
import { campaignLimits, changeCampaign, type Campaign } from '../../../../src/campaign/model'
import { captureSystem, checkSystem } from '../../../../src/campaign/system'
import { opmPack } from '../../../../src/data/opm'
import { createPlanetaryReferenceResolver } from '../../../../src/data/planetaryReferences'
import { createPlanetarySystem } from '../../../../src/data/planetarySystem'
import { capturePortablePlan, planSections, type PortablePlanningPlan } from '../../../../src/planning/snapshots'
import { defaultMission, defaultRadio, defaultRelay, defaultSignals } from '../../../../src/planning/state'
import { append, byteLength, custom, destination, fixture, prepareCopy } from '../plans'
import { anchorUT, applyChecklist, releases } from '../route'

export const profiles = ['Combined', 'Split', 'OPM', 'Atlas', 'Mixed', 'Dense', 'AtlasLogs', 'Shape'] as const
export type Profile = typeof profiles[number]

function outerPlan() {
  const pack = opmPack
  const body = pack.bodies.find(row => row.id === 'opm:sarnus')!
  const radio = defaultRadio(pack.id)
  const mission = { ...defaultMission(pack, true), startId: 'stock:kerbin:orbit', endId: 'opm:sarnus:orbit' }
  const relay = defaultRelay(body, createPlanetaryReferenceResolver(pack).relayPreset(body.id), radio)
  const signals = defaultSignals(createPlanetarySystem(pack).signalBodies, pack.transferHubBodyId, body.id, 'date')
  return prepareCopy('working', planSections, { mission, relay, signals, radio })
}

// One authored trip, actual route and deployment evidence. Add synthetic logs for the two dense profiles.
function withEvents(c: Campaign, notes: number) {
  let base = applyChecklist(c, c.missions[0]!.id).campaign
  if (base.system.requirements.identity.kind === 'built-in') base = append(base, 0, releases(anchorUT).rows.map(row => ({
    title: row.title, utS: row.utS, durationS: 0, intervention: true,
    provenance: { kind: 'source', text: 'Duna · first release UT ' + anchorUT + ' + ' + row.offset + ' s' },
  })))
  if (!notes) return base
  const entry = 'Δv log · check fuel margin, correct antenna alignment and confirm camera power. '
  for (const owner of base.missions.slice(0, 4)) {
    while (owner.events.length < campaignLimits.eventsPerMission) {
      owner.events.push({
        id: crypto.randomUUID(), revision: crypto.randomUUID(), title: 'Review ' + (owner.events.length + 1),
        status: 'planned', priority: 'normal', intervention: true, provenance: { kind: 'manual' },
        notes: entry.repeat(10).slice(0, notes),
      })
    }
  }
  return base
}

export async function scenario(profile: Profile) {
  const pack = structuredClone(custom)
  let plans: PortablePlanningPlan[]
  if (profile === 'Shape') {
    // Stress document shape using permitted short assumption strings on a detached custom import.
    for (const edge of pack.maneuvers) edge.assumptions = Array(30).fill('x')
    const result = await capturePortablePlan(fixture(true), pack, ['mission'])
    if (result.status !== 'valid') throw Error('Shape fixture did not validate.')
    plans = [result.value]
  } else if (profile === 'Atlas' || profile === 'AtlasLogs') {
    plans = [await prepareCopy('working', ['mission'], fixture(true))]
  } else if (profile === 'OPM') {
    plans = [await outerPlan()]
  } else {
    plans = profile === 'Split' ? [] : [await prepareCopy('working', planSections)]
    if (profile !== 'Combined') {
      for (const section of planSections) plans.push(await prepareCopy('working', [section]))
    }
  }

  const missions = profile === 'Combined' ? 24 : profile === 'Split' ? 72 : 100
  const packId = plans[0]!.requirements.identity.packId
  let base = await destination('Odyssey Δ', Array.from({ length: missions }, (_, i) => 'Trip ' + (i + 1)), packId)
  const installed = () => [pack]
  if (profile === 'Shape') base.system = await captureSystem(packId, installed)
  if (profile === 'Mixed' || profile === 'Dense') base = withEvents(base, profile === 'Mixed' ? 0 : 700)
  if (profile === 'AtlasLogs') base = withEvents(base, 160)
  if (!(await checkSystem(base.system, plans, installed))()) throw Error('Fixture system changed.')
  return { base, plans, installed }
}

export function attach(c: Campaign, i: number, plan: PortablePlanningPlan) {
  const { id, revision } = c.missions[i]!
  return changeCampaign(c, { type: 'attach-snapshot', missionId: id, missionRevision: revision, plan })
}

// JSON.parse's reviver visits each value including arrays, objects and the root. Keys are not values.
export function size(c: Campaign) {
  const text = encodeBackup(c)
  let nodes = 0
  JSON.parse(text, (_, value) => { nodes++; return value })
  return { bytes: byteLength(text), nodes }
}

// Extrapolate only additive costs measured on accepted v1 documents. Never change the codec or its limits.
export function project(base: Campaign, plans: PortablePlanningPlan[]) {
  const initial = size(base)
  const increments = plans.map(plan => {
    const single = size(attach(base, 0, plan))
    return { bytes: single.bytes - initial.bytes, nodes: single.nodes - initial.nodes }
  })
  const results = []
  for (const cap of [8, 16, 32, 64]) {
    const requested = base.missions.length
    let bytes = initial.bytes
    let nodes = initial.nodes
    let feasible = 0
    let reason = 'demand'
    while (feasible < requested) {
      if (feasible === cap) { reason = 'count'; break }
      const step = increments[feasible % plans.length]!
      if (bytes + step.bytes > backupLimits.bytes) { reason = 'bytes'; break }
      if (nodes + step.nodes > backupLimits.nodes) { reason = 'values'; break }
      bytes += step.bytes
      nodes += step.nodes
      feasible++
    }
    results.push({ cap, requested, feasible, bytes, remaining: backupLimits.bytes - bytes, nodes, reason })
  }
  return results
}
