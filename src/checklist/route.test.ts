import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { changeCampaign, createCampaign, type Campaign } from '../campaign/model'
import { captureSystem } from '../campaign/system'
import { planetPacks } from '../data/planetPacks'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { stockPack } from '../data/stock'
import { capturePortablePlan } from '../planning/snapshots'
import { defaultMission, defaultRadio, defaultSignals, type MissionPlanning } from '../planning/state'
import { applyAtmosphericAssistance, getEnabledAerobraking } from '../utils/atmosphericAssistance'
import { calculateBudget } from '../utils/budget'
import { buildGraph } from '../utils/buildGraph'
import { describeManeuverBasis } from '../utils/estimateBasis'
import { findMissionRoute } from '../utils/mission'
import MissionItinerary from '../workspaces/MissionItinerary'
import { deriveRoute, type RoutePreview } from './route'

// Only the body navigation button requires a live browser history. Render the
// actual Mission ledger, including arrival labels and atmospheric references.
vi.mock('../components/BodyInfoButton', () => ({ default: () => null }))

const kerbin = 'stock:kerbin:orbit'
const mun = 'stock:mun:orbit'
const minmus = 'stock:minmus:orbit'
const duna: MissionPlanning = {
  ...defaultMission(stockPack, true), startId: kerbin, endId: 'stock:duna:orbit',
  waypointIds: [mun, minmus, mun], redundancy: 10,
}
const revised: MissionPlanning = {
  ...duna, waypointIds: [mun, minmus],
  atmosphericPlan: [...duna.atmosphericPlan, { bodyId: 'stock:duna', capture: true, landing: false, landingDeltaV: 0 }],
}

async function fixture(mission = duna, pack = stockPack) {
  const builtIn = planetPacks.includes(pack)
  const installed = () => builtIn ? [] : [pack]
  const plan = await capturePortablePlan({ mission }, builtIn ? undefined : pack)
  if (plan.status !== 'valid') throw Error(JSON.stringify(plan.issues))
  const initial = createCampaign('Red Horizon', await captureSystem(pack.id, installed))
  const empty = changeCampaign(initial, { type: 'add-mission', title: 'Expedition' })
  const { id, revision } = empty.missions[0]!
  const campaign = changeCampaign(empty, { type: 'attach-snapshot', missionId: id, missionRevision: revision, plan: plan.value })
  return { campaign, installed, id, preview: (data: Campaign = campaign) => deriveRoute(data, id, installed) }
}

function compareItinerary(mission: MissionPlanning, preview: RoutePreview) {
  const pack = stockPack
  const { atmosphericPlan, startId, endId, waypointIds, missionMode, redundancy } = mission
  const { graph, adjustments } = applyAtmosphericAssistance(buildGraph(pack), pack, atmosphericPlan)
  const route = findMissionRoute(graph, startId!, endId!, missionMode, waypointIds)
  if (route.status !== 'success') throw Error(route.message)
  expect(preview.tasks.map(t => [t.edgeId, t.cost])).toEqual(route.legs.map(({ edge }) => [edge.id, edge.deltaV]))
  const basisByEdge = new Map(route.legs.map(({ edge }) => [edge.id, describeManeuverBasis(edge, pack, { atmosphericPlan })]))
  const rendered = renderToStaticMarkup(createElement(MissionItinerary, {
    route, packId: pack.id, nodes: graph.nodes, bodies: graph.bodies!, basisByEdge, adjustments,
    budget: calculateBudget(route.totalDeltaV, redundancy), referenceText: null,
    appliedAerobraking: getEnabledAerobraking(pack, atmosphericPlan),
  }))
  const rows = [...rendered.matchAll(/<li [^>]*data-maneuver=""[\s\S]*?<\/li>/g)].map(match => match[0])
  expect(rows).toHaveLength(preview.tasks.length)
  for (const [i, task] of preview.tasks.entries()) {
    const row = rows[i]!
    const { edge } = route.legs[i]!
    const basis = basisByEdge.get(edge.id)!
    expect(row).toContain(edge.label)
    expect(row).toContain('data-budget-basis="' + basis.kind + '"')
    expect(row).toContain('>' + task.cost + ' m/s</span>')
    expect(task.basis).toBe(basis.label)
    expect(task.source).toContain(task.from + ' → ' + task.to)
    expect(task.intervention).toBe(true)
    if (task.reference !== task.cost) expect(row).toContain('Reference: ' + task.reference + ' m/s')
    expect(task).not.toHaveProperty('utS')
    expect(task).not.toHaveProperty('durationS')
  }
}

it.each([
  ['one-way', 10, 4_610, 5_071], ['round-trip', 20, 9_220, 10_142], ['return-only', 10, 4_610, 5_071],
] as const)('compares the real %s itinerary with engine order and the original Mun visits', async (missionMode, count, base, total) => {
  const mission = { ...duna, missionMode }
  const { campaign, preview } = await fixture(mission)
  const before = structuredClone(campaign)
  const result = await preview()
  compareItinerary(mission, result)
  expect(campaign).toEqual(before)
  expect(await preview()).toEqual(result)
  expect(result.budget).toMatchObject({ baseDeltaV: base, totalDeltaV: total, redundancyPercent: 10 })
  const steps = result.tasks
  expect(steps).toHaveLength(count)
  expect(steps[0]!.from).toBe((missionMode === 'return-only' ? 'Duna' : 'Kerbin') + ' low orbit')
  expect(steps.map(t => t.direction)).toEqual(steps.map((_, i) => missionMode === 'return-only' || i >= 10 ? 'Return' : 'Outbound'))
  if (missionMode === 'one-way') {
    expect(steps.map(t => t.cost)).toEqual([860, 280, 330, 330, 280, 860, 930, 130, 250, 360])
    expect(steps.map(t => t.leg)).toEqual([1, 1, 2, 3, 4, 4, 4, 4, 4, 4])
    expect(steps[2]).toMatchObject({ from: 'Mun low orbit', to: 'Minmus low orbit', visit: 1 })
    expect(steps[3]).toMatchObject({ from: 'Minmus low orbit', to: 'Mun low orbit', visit: 2 })
  }
  expect(new Set(steps.map(t => t.title)).size).toBe(count)
})

it('preserves both reference burns behind the two modeled Duna captures', async () => {
  const result = await (await fixture(revised)).preview()
  compareItinerary(revised, result)
  expect(result.budget).toMatchObject({ baseDeltaV: 3_610, totalDeltaV: 3_971 })
  expect(result.tasks).toHaveLength(9)
  expect(result.tasks.slice(-2)).toMatchObject([
    { kind: 'capture', cost: 0, reference: 250 }, { kind: 'capture', cost: 0, reference: 360 },
  ])
  expect(result.tasks.at(-1)!.source).toContain('Safe entry and corrections not calculated')
})

it('keeps encounter transfers without inventing flyby work, counting repeated edges even across empty legs', async () => {
  const result = await (await fixture({ ...duna, waypointIds: ['stock:mun:encounter'] })).preview()
  expect(result.tasks.slice(0, 2)).toMatchObject([
    { from: 'Kerbin low orbit', to: 'Mun encounter' }, { from: 'Mun encounter', to: 'Kerbin low orbit' },
  ])
  expect(result.budget.baseDeltaV).toBe(3390)
  const repeated = await (await fixture({ ...duna, waypointIds: [mun, mun, kerbin], endId: mun })).preview()
  const arrivals = repeated.tasks.filter(t => t.edgeId === 'stock:mun:encounter->stock:mun:orbit')
  expect(arrivals).toMatchObject([{ leg: 1, visit: 1, occurrence: 1 }, { leg: 4, visit: 2, occurrence: 2 }])
})

it('keeps landing allowances out of the checklist while preserving modeled atmospheric tasks', async () => {
  const landing = { ...duna, waypointIds: [], endId: 'stock:kerbin:surface' }
  const result = await (await fixture(landing)).preview()
  expect(result.tasks).toMatchObject([{ kind: 'landing', cost: 0, basis: 'Atmospheric reentry' }])
  const user = await (await fixture({ ...landing, atmosphericPlan: [{
    bodyId: 'stock:kerbin', landing: true, capture: false, landingMethod: 'custom', landingDeltaV: 99,
  }] })).preview()
  expect(user).toMatchObject({ allowances: [99], tasks: [], budget: { baseDeltaV: 99 } })
  const reference = await (await fixture({ ...landing, atmosphericPlan: [] })).preview()
  expect(reference.tasks).toMatchObject([{ kind: 'maneuver', basis: 'Landing placeholder' }])
})

it('distinguishes unavailable Kcalbeloh from successful allowance-only and zero-distance routes', async () => {
  const pack = planetPacks.find(row => row.id === 'stock-kcalbeloh')!
  const link = pack.unpricedConnections!.find(c => c.id === 'kcalbeloh:connect-black-hole')!
  const route = { ...defaultMission(pack, true), startId: link.from, endId: link.to }
  await expect((await fixture(route, pack)).preview()).rejects.toThrow(/link allowances/)
  const priced = await fixture({ ...route, connectionPlan: [{ connectionId: link.id, forward: 123, reverse: null }] }, pack)
  expect(await priced.preview()).toMatchObject({ allowances: [123], budget: { baseDeltaV: 123 }, tasks: [] })
  const zero = await fixture({ ...duna, endId: kerbin, waypointIds: [] })
  expect((await zero.preview()).tasks).toEqual([])
})

it.each([
  ['opm', 'stock:kerbin:surface', 'opm:tekto:surface', 11927],
  ['rss', 'rss:earth:surface', 'rss:moon:surface', 14660],
] as const)('uses the %s engine graph and reference budget', async (id, startId, endId, expected) => {
  const pack = planetPacks.find(p => p.id === id)!
  const result = await (await fixture({
    ...defaultMission(pack, true), startId, endId, missionMode: 'return-only', atmosphericPlan: [],
  }, pack)).preview()
  expect(result.budget.baseDeltaV).toBe(expected)
  expect(result.tasks.every(t => t.direction === 'Return')).toBe(true)
})

it('compares exact inputs across plan rotations, Signals updates and reserve changes', async () => {
  const { campaign, preview } = await fixture()
  const original = await preview()
  const owner = campaign.missions[0]!
  const plan = await capturePortablePlan({
    mission: { ...duna, redundancy: 17 }, radio: defaultRadio('stock'),
    signals: defaultSignals(getSignalOrbitalCatalog(stockPack).bodies, stockPack.transferHubBodyId, 'stock:duna', 'date'),
  })
  if (plan.status !== 'valid') throw Error(JSON.stringify(plan.issues))
  const rotated = changeCampaign(campaign, {
    type: 'replace-snapshot', missionId: owner.id, missionRevision: owner.revision,
    snapshotId: owner.snapshot!.id, snapshotRevision: owner.snapshot!.revision, plan: plan.value,
  })
  const result = await preview(rotated)
  expect(result.signature).toBe(original.signature)
  expect(result.budget.totalDeltaV).not.toBe(original.budget.totalDeltaV)
  expect(result.tasks).toEqual(original.tasks)
  expect((await (await fixture(revised)).preview()).signature).not.toBe(original.signature)
})

it('rejects a missing mission or route, invalid input and incompatible campaign evidence', async () => {
  const { campaign, preview } = await fixture()
  await expect(deriveRoute(campaign, 'missing', () => [])).rejects.toThrow(/current mission/)
  const missing = structuredClone(campaign)
  delete missing.missions[0]!.snapshot
  await expect(preview(missing)).rejects.toThrow(/Attach a Mission route/)
  const bad = structuredClone(campaign)
  bad.missions[0]!.snapshot!.plan.inputs.mission!.endId = 'nonexistent'
  await expect(preview(bad)).rejects.toThrow(/attached plan/)
  await expect(preview({ ...campaign, system: { ...campaign.system, calendar: 'earth' } })).rejects.toThrow(/calendar/)
  await expect((await fixture({ ...duna, startId: null })).preview()).rejects.toThrow(/both endpoints/)
})

it('uses custom asymmetric precision, ignores zero links and bounds repeated Unicode labels by grapheme', async () => {
  const pack = { ...structuredClone(stockPack), id: 'atlas', name: 'Atlas' }
  const label = 'Lune\t' + '👩‍🚀'.repeat(22)
  for (const node of pack.nodes) node.label = label
  for (const edge of pack.maneuvers) edge.label = 'Same title'
  pack.maneuvers.find(e => e.to === mun && e.kind === 'capture')!.deltaV = 280.123456
  pack.maneuvers.find(e => e.from === mun && e.kind === 'escape')!.deltaV = 287.654321
  pack.maneuvers.find(e => e.from === kerbin && e.to === 'stock:mun:encounter')!.deltaV = 0
  const { campaign, preview, id } = await fixture({
    ...defaultMission(pack, false), startId: kerbin, endId: mun, missionMode: 'round-trip',
  }, pack)
  const { tasks } = await preview()
  expect(tasks.map(t => t.cost)).toEqual([280.123456, 287.654321, 860])
  expect(new Set(tasks.map(t => t.title)).size).toBe(3)
  for (const task of tasks) {
    expect(task.title).toMatch(/👩‍🚀…$/)
    expect(task.title.length).toBeLessThanOrEqual(120)
    expect(task.source.length).toBeLessThanOrEqual(512)
    expect(task.source).not.toMatch(/[\p{Cc}\p{Cs}]/u)
    expect(task.to).toBe(label)
    expect(task.basis).toBe('Imported budget')
  }
  await expect(deriveRoute(campaign, id, () => [])).rejects.toThrow(/restore/)
  const missing = structuredClone(campaign)
  delete missing.missions[0]!.snapshot!.plan.customPack
  await expect(preview(missing)).rejects.toThrow(/restore/)
  const edited = structuredClone(pack)
  edited.maneuvers[0]!.deltaV++
  await expect(deriveRoute(campaign, id, () => [edited])).rejects.toThrow(/restore/)
  let reads = 0
  await expect(deriveRoute(campaign, id, () => ++reads === 1 ? [pack] : [])).rejects.toThrow(/restore/)
})
