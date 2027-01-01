import { expect, it } from 'vitest'
import { createCampaign, type Campaign, type CampaignEvent } from '../campaign/model'
import { prepareReleases, stageCurrentReleases, stageReleases } from '../campaign/releases'
import { captureSystem } from '../campaign/system'
import { planetPacks } from '../data/planetPacks'
import { createPlanetarySystem } from '../data/planetarySystem'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { stockPack } from '../data/stock'
import { capturePortablePlan } from '../planning/snapshots'
import { defaultMission, defaultRadio, defaultRelay, defaultSignalLoadout, defaultSignals, type RadioPlanning, type SignalPlanning } from '../planning/state'
import { forgetClock, readClock, rememberClock } from '../timeline/campaignClock'
import type { PlanetPack } from '../types/planner'
import { boundedPercent, distance, pathRate } from '../utils/formatPathMetrics'
import { addVectors, orbitalPositionAtUT, vectorDistance } from '../utils/orbitalGeometry'
import { applyOrbitalOverrides } from '../utils/orbitalOverrides'
import { relayElements, relayPlane, type AuthoredRelayOrbit } from '../utils/orbitalRelay'
import { calculateOrbitalSignal } from '../utils/orbitalSignals'
import { evaluateEvent } from './evaluate'
import { changed } from './session'

const first = 9_201_000.5
const dates = [first, 9_205_923.546383055, 9_210_846.592766108]
const antenna = (selection: string) => ({ ...defaultSignalLoadout, selection })
const custom = (power: number, rate?: number) => ({
  ...antenna('custom'), customPower: String(power), customRate: rate === undefined ? '' : String(rate),
})
const identity = () => ({ id: crypto.randomUUID(), revision: crypto.randomUUID() })
const stock = getSignalOrbitalCatalog(stockPack).bodies
const installed = () => [] as PlanetPack[]

async function capture(changes: Partial<SignalPlanning> = {}, radio: Partial<RadioPlanning> = {},
  pack = stockPack, utS = first, deployment = false) {
  const builtIn = planetPacks.includes(pack)
  const model = createPlanetarySystem(pack)
  const draft = { ...defaultRadio(pack.id), ...radio }
  const signals: SignalPlanning = {
    ...defaultSignals(model.signalBodies, pack.transferHubBodyId, null, 'date'),
    receivingEndpoint: 'a', savedADraft: antenna('dsn:dsn3'), ...changes,
  }
  const duna = pack.bodies.find(body => body.id === 'stock:duna')
  const relay = deployment ? defaultRelay(duna, model.references.relayPreset(duna!.id), draft) : undefined
  const plan = await capturePortablePlan({ mission: defaultMission(pack, builtIn), radio: draft, signals, relay },
    builtIn ? undefined : pack, deployment ? ['relay', 'signals'] : ['signals'])
  if (plan.status !== 'valid') throw Error(JSON.stringify(plan.issues))
  const campaign = createCampaign('Red Horizon', await captureSystem(pack.id, () => [pack]))
  const event: CampaignEvent = {
    ...identity(), title: 'Review communications', intervention: false, status: 'cancelled',
    notes: '', provenance: { kind: 'manual' }, utS, durationS: 3600, priority: 'normal',
  }
  campaign.missions.push({ ...identity(), title: 'Duna', snapshot: { ...identity(), plan: plan.value }, events: [event] })
  return campaign
}

function inspect(campaign: Campaign, packs = installed) {
  const owner = campaign.missions[0]!
  return evaluateEvent(campaign, owner.id, owner.events[0]!.id, packs)
}

const ordered: Partial<SignalPlanning> = {
  pathMode: 'forced', bId: 'stock:eve', ut: '345600', windowUT: '345000',
  relays: [{ id: 8, bodyId: 'stock:moho' }, { id: 2, bodyId: 'stock:duna' }],
  relayLoadouts: new Map([[2, antenna('ra-15')], [8, antenna('ra-100')]]),
  orbitalDrafts: new Map([['stock:eve', { meanAnomalyAtEpochRad: '90' }]]),
}

const oppose = (angle: string) => ({
  inclinationDeg: '0', longitudeAscendingNodeDeg: '0', argumentOfPeriapsisDeg: '0',
  meanAnomalyAtEpochRad: angle, epochS: String(first),
})
const eclipse = new Map([['stock:kerbin', oppose('0')], ['stock:duna', oppose('180')]])
const orbiter = (id: number, phaseRad: number, epochS = 0): { id: number; kind: 'orbit'; orbit: AuthoredRelayOrbit } => ({
  id, kind: 'orbit',
  orbit: { systemId: 'stock', parentId: 'stock:kerbol', plane: relayPlane, radiusM: 17e9, phaseRad, epochS },
})
const science: Partial<RadioPlanning> = { radioId: 'kerbalism', dampingMode: 'custom', customExponent: '2' }

/** Independent point oracle, without the attachment projection or path selector. */
function direct(bodyAId: string, bodyBId: string, powerA: number, powerB: number, utS = first, bodies = stock) {
  const result = calculateOrbitalSignal({
    bodies, bodyAId, bodyBId, powerA, powerB, utS, positionMode: 'date', geometry: 'actual',
    phaseDeg: 90, rangeMultiplier: 1, occlusionFactor: 1,
  })
  if (result.status === 'invalid') throw Error(result.errors[0])
  return result
}

it('reproduces the 19A Duna point outside the saved date window without applying or moving the attachment', async () => {
  const campaign = await capture()
  const before = structuredClone(campaign)
  const point = await inspect(campaign)
  const expected = direct('stock:kerbin', 'stock:duna', 250e9, 100e9)
  expect(point).toMatchObject({
    mode: 'direct', choice: 'direct', status: 'Modeled available', utS: first, authoredUT: 0,
    distanceM: expected.distanceM, strength: expected.signalStrength, science: null,
    direct: { name: 'Duna → Kerbin', from: 'b', to: 'a', maximumRangeM: expected.maximumRangeM },
  })
  expect(point.scene.nodePositions).toEqual({ a: expected.pointA, b: expected.pointB })
  expect(point.scene.nodePositions.b!.z).not.toBe(0)
  expect(point.distanceM).toBeCloseTo(10_861_334_999.993963, 4)
  expect(point.strength).toBeCloseTo(.9864920586706849, 14)
  expect([boundedPercent(point.strength!), distance(point.distanceM!)]).toEqual(['98.65%', '10.861 Gm'])
  expect(campaign).toEqual(before)
})

it('uses exact 19D release starts across the year boundary without inventing a relay or shifting partial selections', async ({ onTestFinished }) => {
  const campaign = await capture({}, {}, stockPack, first, true)
  const mission = campaign.missions[0]!
  mission.events = []
  const base = { campaign, token: crypto.randomUUID() }
  const clock = { reference: 86400, prep: 300 }
  rememberClock(base, clock)
  onTestFinished(() => forgetClock(campaign.id))
  const session = await prepareReleases(base, mission.id)
  for (const indices of [[1, 2, 3], [2, 3]]) {
    const stage = stageReleases(session, { indices, firstUT: first, prep: 300 })
    const saved = await stageCurrentReleases(session, base, stage, false)
    const before = structuredClone(saved)
    const events = saved.missions[0]!.events
    expect(events.map(event => event.utS)).toEqual(indices.map(i => dates[i - 1]))
    for (const event of events) {
      const point = await evaluateEvent(saved, mission.id, event.id, installed)
      const oracle = direct('stock:kerbin', 'stock:duna', 250e9, 100e9, event.utS!)
      expect(point.utS).toBe(event.utS)
      expect(point.strength).toBe(oracle.signalStrength)
      expect(point.scene.nodePositions).toEqual({ a: oracle.pointA, b: oracle.pointB })
      expect(point.scene.chain).toHaveLength(2)
    }
    expect(saved).toEqual(before)
    expect(readClock(base)).toEqual(clock)
  }
})

it('separates the forced Eve route from the direct baseline and ordinary best-path choice', async () => {
  const relays = [{ id: 9, bodyId: 'stock:eve' }]
  const forced = await inspect(await capture({ relays, pathMode: 'forced' }))
  const baseline = direct('stock:kerbin', 'stock:duna', 250e9, 100e9)
  const inbound = direct('stock:duna', 'stock:eve', 100e9, 100e9)
  const outbound = direct('stock:eve', 'stock:kerbin', 100e9, 250e9)
  expect(forced.choice).toBe('relay')
  expect(forced.hops.map(link => link.strength)).toEqual([inbound.signalStrength, outbound.signalStrength])
  expect(forced.strength).toBeCloseTo(.8419436079045398, 14)
  expect(forced.direct.strength).toBe(baseline.signalStrength)
  expect(forced.scene.nodePositions['relay:9']).toEqual(inbound.pointB)
  const best = await inspect(await capture({ relays }))
  expect(best.choice).toBe('direct')
  expect(best.hops).toEqual([{ ...forced.direct, alternative: false }])
})

it('keeps the refined hybrid 90° override, sparse slot order and directional hardware, in both directions', async () => {
  const campaign = await capture(ordered)
  expect(campaign.missions[0]!.snapshot!.plan.version).toBe(1)
  const point = await inspect(campaign)
  const { bodies } = applyOrbitalOverrides(stock, ordered.orbitalDrafts!)
  const ids = ['stock:eve', 'stock:moho', 'stock:duna', 'stock:kerbin']
  const powers = [100e9, 100e9, 15e9, 250e9]
  const legs = ids.slice(1).map((id, i) => direct(ids[i]!, id, powers[i]!, powers[i + 1]!, first, bodies))
  expect(point.authoredUT).toBe(345600)
  expect(point.scene.chain.map(node => node.id)).toEqual(['b', 'relay:8', 'relay:2', 'a'])
  expect(point.scene.nodePositions.b).toEqual(legs[0]!.pointA)
  expect(point.hops.map(link => link.distanceM)).toEqual(legs.map(leg => leg.distanceM))
  expect(point.hops.map(link => link.strength)).toEqual(legs.map(leg => leg.signalStrength))
  expect([boundedPercent(point.strength!), boundedPercent(point.direct.strength)]).toEqual(['25.41%', '94.47%'])
  expect(point.weakest).toBe(1)
  const reverse = await inspect(await capture({ ...ordered, receivingEndpoint: 'b', savedADraft: custom(250e9),
    relays: [...ordered.relays!].reverse() }))
  expect(reverse.hops.map(link => link.name)).toEqual(['Kerbin → Duna', 'Duna → Moho', 'Moho → Eve'])
  expect(reverse.strength).toBeCloseTo(point.strength!, 14)
})

it('accounts for receiver-only array eligibility, transmitter, range and occlusion settings at UT zero', async () => {
  const array = { ...antenna('array'), array: [{ antennaId: 'ra-100', count: 1 }, { antennaId: 'communotron-16', count: 2 }] }
  const point = await inspect(await capture({
    receivingEndpoint: 'b', savedADraft: custom(50e9), savedBDraft: array, occlusionFactor: '0.75',
  }, { rangeMultiplier: '0.5' }, stockPack, 0))
  expect(point).toMatchObject({ utS: 0, rangeMultiplier: .5, occlusionFactor: .75, direct: { name: 'Kerbin → Duna' } })
  expect(point.direct.maximumRangeM).toBeCloseTo(Math.sqrt(100e9 * 50e9) / 2, 4)
  expect(point.loadouts[1]).toContain('2 × ')
})

it('propagates a saved placed relay from its original epoch into the same frame used by the point', async () => {
  const row = orbiter(5, 1, -29)
  const campaign = await capture({ pathMode: 'forced', relays: [row] })
  expect(campaign.missions[0]!.snapshot!.plan.version).toBe(2)
  const before = structuredClone(campaign)
  const point = await inspect(campaign)
  const elements = relayElements(row.orbit, stock.find(body => body.id === row.orbit.parentId)!)!
  const position = addVectors(point.scene.positions[row.orbit.parentId]!, orbitalPositionAtUT(elements, first))
  expect(point.scene.nodePositions['relay:5']).toEqual(position)
  expect(position).not.toEqual(orbitalPositionAtUT(elements, row.orbit.epochS))
  expect(point.hops[0]!.distanceM).toBe(vectorDistance(point.scene.nodePositions.b!, position))
  expect(point.hops[1]!.distanceM).toBe(vectorDistance(point.scene.nodePositions.a!, position))
  expect(campaign).toEqual(before)
})

it('selects a nonadjacent network route around a blocked baseline, breaking a tie by sparse identity', async () => {
  for (const relays of [[orbiter(8, 1, first), orbiter(2, 1, first)], [orbiter(2, 1, first), orbiter(8, 1, first)]]) {
    const campaign = await capture({ pathMode: 'network', orbitalDrafts: eclipse, relays })
    expect(campaign.missions[0]!.snapshot!.plan.version).toBe(3)
    const point = await inspect(campaign)
    expect(point).toMatchObject({ mode: 'network', choice: 'relay', weakest: 0,
      direct: { strength: 0, blockerNames: ['Kerbol'], status: 'blocked' } })
    expect(point.hops.map(link => [link.from, link.to])).toEqual([['b', 'relay:2'], ['relay:2', 'a']])
    expect(point.strength).toBeCloseTo(.711889330675844, 14)
  }
})

it('separates weakest signal from science bottleneck and compares Kerbalism alternatives only when rates are known', async () => {
  const via = { relays: [{ id: 7, bodyId: 'stock:eve' }] }
  const forced = await inspect(await capture({
    ...via, pathMode: 'forced', relayLoadouts: new Map([[7, custom(100e9, 8000)]]),
  }, science))
  expect(forced).toMatchObject({ weakest: 0, bottleneck: 1, dampingExponent: 2, science: forced.hops[1]!.science })
  expect(forced.science).toBeCloseTo(10_949.93963854327, 8)
  expect(pathRate(forced.science)).toBe('1.369 kB/s')
  const route = async (rate?: number) => inspect(await capture({
    ...via, pathMode: 'network', relayLoadouts: new Map([[7, custom(1e14, rate)]]),
  }, science))
  const known = await route(8000)
  const unknown = await route()
  expect(known.choice).toBe('direct')
  expect(known.science).toBe((await inspect(await capture({}, science))).science)
  expect(unknown.choice).toBe('relay')
  expect(unknown.strength!).toBeGreaterThan(known.strength!)
  expect(unknown.science).toBeNull()
  expect(pathRate(unknown.science)).toBe('Unknown')
})

it('preserves actual zero through occlusion and distinguishes local uncertainty from range failure', async () => {
  const blocked = await inspect(await capture({ orbitalDrafts: eclipse }, science))
  expect(blocked).toMatchObject({ status: 'Blocked by Kerbol', strength: 0, science: 0, choice: 'none' })
  expect(pathRate(blocked.science)).toBe('0 B/s')
  const local = await inspect(await capture({ bId: 'stock:mun' }))
  expect(local).toMatchObject({ status: 'Local visibility unknown', direct: { status: 'unknown' } })
  const broken = await inspect(await capture({ pathMode: 'network', savedBDraft: custom(1), relays: [orbiter(3, 0)] }))
  expect(broken).toMatchObject({ hops: [], choice: 'none', unresolved: false, strength: 0, distanceM: null })
  expect(broken.status).toMatch(/out of range/i)
})

it('uses OPM DSN4 only when active, and respects RSS, combined systems and negative Earth dates', async () => {
  const opm = planetPacks.find(pack => pack.id === 'opm')!
  const sarnus = { bId: 'opm:sarnus', savedADraft: antenna('dsn:dsn4') }
  const active = await inspect(await capture(sarnus, { extendOpmDsn: true, dsnModifier: '0.75' }, opm))
  const dormant = await inspect(await capture(sarnus, { extendOpmDsn: false }, opm))
  expect(active.strength).toBeCloseTo(.6804485050675655, 14)
  expect(active.direct.maximumRangeM).toBeCloseTo(Math.sqrt(1.5e12 * 1e11), 4)
  expect(dormant.direct.maximumRangeM).toBeCloseTo(Math.sqrt(250e9 * 1e11), 4)
  const earth = await inspect(await capture({}, {}, planetPacks.find(pack => pack.id === 'rss'), -.5))
  expect(earth).toMatchObject({ utS: -.5, direct: { name: 'Mars → Earth' } })
  expect(earth.strength).toBeCloseTo(.5849885823642794, 14)
  const combined = planetPacks.find(pack => pack.id === 'opm-kcalbeloh')!
  const point = await inspect(await capture({}, {}, combined))
  expect(point.scene.packId).toBe(combined.id)
  expect(point.strength).toBeCloseTo(.9864920586706849, 14)
})

const atlas = { ...structuredClone(stockPack), id: 'atlas', name: 'Atlas' }
const customSystem = () => [atlas]
const ephemeris = new Map([
  ['stock:kerbin', { ...oppose('0'), eccentricity: '0', semiMajorAxisM: '13', periodS: '9000000' }],
  ['stock:duna', { ...oppose('60'), eccentricity: '0', semiMajorAxisM: '20', periodS: '12000000' }],
])

it('requires compatible installed custom data and tracks changes without installing or falling back to Stock', async () => {
  const campaign = await capture({ geometry: 'actual', orbitalDrafts: ephemeris }, {}, atlas)
  await expect(inspect(campaign)).rejects.toThrow(/original custom system/)
  const changed = structuredClone(atlas)
  changed.bodies[1]!.hasSurface = !changed.bodies[1]!.hasSurface
  await expect(inspect(campaign, () => [changed])).rejects.toThrow(/changed/)
  let packs = [atlas]
  const point = await inspect(campaign, () => packs)
  expect(point.systemName).toBe('Atlas')
  expect(point.distanceM).toBeCloseTo(Math.sqrt(309) * 1e9, 3)
  expect(point.unchecked.length).toBeGreaterThan(0)
  expect(point.current()).toBe(true)
  packs = []
  expect(point.current()).toBe(false)
})

it('does not silently approximate incomplete actual geometry or turn unknown network edges into zeroes', async () => {
  const incomplete = await capture({ geometry: 'actual' }, {}, atlas)
  await expect(inspect(incomplete, customSystem)).rejects.toThrow(/Dated positions unavailable/)
  const circularData = new Map([...ephemeris].map(([id, { periodS, semiMajorAxisM, meanAnomalyAtEpochRad, epochS }]) =>
    [id, { periodS, semiMajorAxisM, meanAnomalyAtEpochRad, epochS }]))
  const actual = await capture({ geometry: 'actual', orbitalDrafts: circularData }, {}, atlas)
  await expect(inspect(actual, customSystem)).rejects.toThrow(/actual orbit data are incomplete/)
  const circular = await capture({ geometry: 'reference', orbitalDrafts: circularData }, {}, atlas)
  expect((await inspect(circular, customSystem)).scene.circular).toBe(true)

  const unavailable: Partial<SignalPlanning> = {
    geometry: 'actual', orbitalDrafts: ephemeris, pathMode: 'network', relays: [{ id: 9, bodyId: 'stock:eve' }],
  }
  const verified = await inspect(await capture(unavailable, {}, atlas), customSystem)
  expect(verified).toMatchObject({ choice: 'direct', unavailableEdges: 2, unresolved: false })
  const unknown = await inspect(await capture({ ...unavailable, savedBDraft: custom(1) }, {}, atlas), customSystem)
  expect(unknown).toMatchObject({ choice: 'none', unresolved: true, strength: null, science: null, distanceM: null })
})

it('rejects phase and manual plans, wrong ownership, missing attachments, unsupported versions and invalid input', async () => {
  await expect(inspect(await capture({ positionMode: 'phase' }))).rejects.toThrow(/Phase angles/)
  await expect(inspect(await capture({ geometry: 'manual-distance', manualDistance: '10' }))).rejects.toThrow(/Manual distances/)
  const campaign = await capture()
  const owner = campaign.missions[0]!
  const event = owner.events[0]!
  const plan = owner.snapshot!.plan
  await expect(evaluateEvent(campaign, crypto.randomUUID(), event.id, installed)).rejects.toThrow(/no longer/)
  await expect(evaluateEvent(campaign, owner.id, crypto.randomUUID(), installed)).rejects.toThrow(/no longer/)
  delete event.durationS
  const pending = inspect(campaign)
  delete event.utS
  await expect(pending).resolves.toMatchObject({ utS: first })
  await expect(inspect(campaign)).rejects.toThrow(/Save a start time/)
  for (const ut of [Infinity, NaN, Number.MAX_SAFE_INTEGER]) {
    event.utS = ut
    await expect(inspect(campaign)).rejects.toThrow(/Correct the event date/)
  }
  event.utS = first
  const signals = plan.inputs.signals!
  signals.bId = 'stock:removed'
  await expect(inspect(campaign)).rejects.toThrow(/body is missing/)
  signals.bId = 'stock:duna'
  Object.assign(plan, { version: 99 })
  await expect(inspect(campaign)).rejects.toThrow(/Unsupported/)
  Object.assign(plan, { version: 1, inputs: {} })
  await expect(inspect(campaign)).rejects.toThrow(/failed validation/)
  delete owner.snapshot
  await expect(inspect(campaign)).rejects.toThrow(/Attached plans/)
})

it('rejects placed routes on circular models or outside reviewed placement regions', async () => {
  const placed = orbiter(3, 0)
  const circular = await capture({ geometry: 'reference', relays: [placed] })
  await expect(inspect(circular)).rejects.toThrow(/Placed relays require actual orbits/)
  const combined = planetPacks.find(pack => pack.id === 'stock-kcalbeloh')!
  placed.orbit.systemId = combined.id
  await expect(capture({ relays: [placed] }, {}, combined)).rejects.toThrow(/signals.orbit/)
  placed.orbit.systemId = 'stock'
  placed.orbit.radiusM = 120e9
  await expect(capture({ relays: [placed] })).rejects.toThrow(/signals.orbit/)
})

it('preserves a failed forced path with all attempted hops and a separately usable direct comparison', async () => {
  const point = await inspect(await capture({ pathMode: 'forced', relays: [{ id: 8, bodyId: 'stock:eve' }],
    relayLoadouts: new Map([[8, custom(1)]]) }))
  expect(point).toMatchObject({ choice: 'none', strength: 0, direct: { status: 'available' } })
  expect(point.hops.map(link => link.status)).toEqual(['out-of-range', 'out-of-range'])
  expect(point.status).toContain('Out of range · Duna → Eve')
})

it('requires a new review for each attachment or owner change even at the same saved instant', async () => {
  const prior = { campaign: await capture(ordered), token: 'local' }
  const owner = prior.campaign.missions[0]!
  const target = { missionId: owner.id, eventId: owner.events[0]!.id }
  const next = structuredClone(prior)
  const mission = next.campaign.missions[0]!
  const copy = mission.snapshot!
  expect(changed(prior, next, target)).toBeUndefined()
  mission.revision = 'different'
  expect(changed(prior, next, target)).toMatch(/campaign changed/)
  mission.snapshot = { ...copy, revision: 'newer' }
  expect(changed(prior, next, target)).toMatch(/attached plan changed/)
  mission.snapshot = { ...copy, id: 'another' }
  expect(changed(prior, next, target)).toMatch(/attached plan changed/)
  delete mission.snapshot
  expect(changed(prior, next, target)).toMatch(/attached plan changed/)
  expect(changed(prior, structuredClone(prior), target)).toBeUndefined()
})
