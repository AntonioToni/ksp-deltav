import { describe, expect, it } from 'vitest'
import { resolveDeploymentContext } from '../build/deployment'
import { decodeFragment, encodePlan, readPlanFile } from './planTransport'
import { planSections } from './snapshots'
import exampleJson from '../../docs/examples/custom-pack.json?raw'
import { stockPack } from '../data/stock'
import { planetPacks } from '../data/planetPacks'
import { createPlanetaryReferenceResolver } from '../data/planetaryReferences'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { getKerbalismHomeOrbitRadiusM } from '../data/kerbalism'
import type { PlanetPack } from '../types/planner'
import { buildGraph } from '../utils/buildGraph'
import { applyConnectionAllowances } from '../utils/connectionAllowances'
import { applyAtmosphericAssistance } from '../utils/atmosphericAssistance'
import { findMissionRoute } from '../utils/mission'
import { calculateRelayPlan } from '../utils/relay'
import { calculateOrbitalSignal } from '../utils/orbitalSignals'
import { calculateKerbalismBitrate } from '../utils/kerbalismBitrate'
import { calibrateKerbalismDamping } from '../utils/signalStrength'
import { applyOrbitalOverrides } from '../utils/orbitalOverrides'
import { parseCalendarDateDraft } from '../utils/gameTime'
import { defaultMission, defaultRadio, defaultRelay, defaultSignals, relayBodyInput, type PlanningState } from './state'
import { createPlanningStore } from './store'
import { capturePortablePlan, captureWorkingDraft, createNamedSnapshot, validatePlanningSnapshot } from './snapshots'

const example = () => JSON.parse(exampleJson) as PlanetPack
const roundTrip = <T>(value: T) => JSON.parse(JSON.stringify(value)) as T
function valid<T>(result: { status: 'valid'; value: T } | { status: 'invalid'; issues: readonly unknown[] }): T {
  expect(result.status).toBe('valid')
  if (result.status === 'invalid') throw new Error(JSON.stringify(result.issues))
  return result.value
}

function complete(pack: PlanetPack = stockPack, builtIn = true): PlanningState {
  const references = createPlanetaryReferenceResolver(pack)
  const catalog = getSignalOrbitalCatalog(pack, references)
  const candidates = catalog.bodies.filter(body => catalog.selectableBodyIds.includes(body.id))
  const home = references.bodies.get(pack.transferHubBodyId!)!
  const mission = defaultMission(pack, builtIn)
  const aOrbit = pack.nodes.find(node => node.bodyId === home.id && node.kind === 'orbit' && node.altitudeKm !== undefined)
    ?? pack.nodes.find(node => node.bodyId === home.id && node.kind === 'orbit')!
  const aSurface = pack.nodes.find(node => node.bodyId === home.id && node.kind === 'surface')!
  mission.startId = aSurface.id
  mission.endId = aOrbit.id
  mission.waypointIds = [aOrbit.id]
  mission.missionMode = 'round-trip'
  mission.redundancy = 15
  const radio = { ...defaultRadio(pack.id), radioId: pack.id === 'rss' ? 'rss-kerbalism' as const : 'kerbalism' as const }
  const relay = defaultRelay(home, references.relayPreset(home.id), radio)
  if (builtIn) relay.profiles = new Map(relay.profiles).set(home.id, { ...relay.profiles.get(home.id)!, altitude: pack.id === 'rss' ? '500' : '820.12345678901', altitudeAutomatic: false })
  const signals = defaultSignals(candidates, pack.transferHubBodyId, null)
  return { mission, relay, radio, signals }
}

function results(state: PlanningState, pack: PlanetPack) {
  const { mission, relay, signals, radio } = state
  const allowanceGraph = applyConnectionAllowances(buildGraph(pack), pack, mission.connectionPlan).graph
  const graph = applyAtmosphericAssistance(allowanceGraph, pack, mission.atmosphericPlan).graph
  const route = findMissionRoute(graph, mission.startId!, mission.endId!, mission.missionMode, mission.waypointIds)
  const home = getKerbalismHomeOrbitRadiusM(pack)
  const damping = calibrateKerbalismDamping(home, 250e9)
  const draft = relay!.profiles.get(relay!.bodyId)!
  const relayResult = calculateRelayPlan({
    body: relayBodyInput(draft), hasSurface: true, satelliteCount: relay!.satelliteCount, altitudeM: Number(draft.altitude) * 1000,
    relayPower: 5e6, clientPower: 5e5, dsnPower: 250e9, rangeMultiplier: Number(radio!.rangeMultiplier), occlusionFactor: 1,
    phaseDeg: relay!.phase, stationLongitudeDeg: 0, safetyMarginM: Number(relay!.safetyMargin) * 1000,
    deploymentMode: relay!.deploymentMode, dampingExponent: damping.exponent,
  })
  const orbital = calculateOrbitalSignal({
    bodies: applyOrbitalOverrides(getSignalOrbitalCatalog(pack).bodies, signals!.orbitalDrafts).bodies,
    bodyAId: signals!.aId, bodyBId: signals!.bId, positionMode: signals!.positionMode,
    geometry: 'actual', powerA: 100e9, powerB: 250e9, phaseDeg: signals!.phase,
    utS: Number(signals!.positionMode === 'date' ? signals!.ut : signals!.referenceUT),
    rangeMultiplier: Number(radio!.rangeMultiplier), occlusionFactor: Number(signals!.occlusionFactor), dampingExponent: damping.exponent,
  })
  const bitrate = orbital.status === 'success' ? calculateKerbalismBitrate({
    baseRateBitsPerSecond: 128, rawStrength: orbital.signalStrength, dampingExponent: damping.exponent,
    antennaSpeed: Number(radio!.antennaSpeed), minimumBitsPerSecond: Number(radio!.minimumBitsPerSecond),
    linkAvailable: orbital.signalStrength > 0,
  }) : null
  return { route, relay: relayResult, orbital, bitrate }
}

describe('planning snapshot contract', () => {
  it.each(planetPacks)('preserves numerical results and exact configuration in $id', async pack => {
    const original = complete(pack)
    const snapshot = valid(await capturePortablePlan(original))
    const encoded = await encodePlan(snapshot, resolveDeploymentContext({}), 'https://ignored.invalid')
    const decoded = await decodeFragment(new URL(encoded.url!).hash)
    expect(decoded).toEqual(await readPlanFile(new Blob([encoded.json])))
    const restored = valid(await validatePlanningSnapshot(decoded))
    expect(snapshot.requirements.identity.packId).toBe(pack.id)
    expect(restored).toEqual(original)
    const before = results(original, pack)
    // Pin the release values too. A before/after comparison alone can miss
    // a calculation change affecting both sides of the round trip.
    const rss = pack.id === 'rss'
    expect(before).toMatchObject({
      route: { status: 'success', totalDeltaV: rss ? 18000 : 3400 },
      relay: {
        status: 'success', deployment: { status: rss ? 'blocked' : 'clear' },
        orbitalPeriodS: expect.closeTo(rss ? 5668.144414 : 5658.264769, 5),
      },
      orbital: {
        status: 'success', distanceM: expect.closeTo(rss ? 142044252526.598 : 31723862095.726, 2),
        signalStrength: expect.closeTo(rss ? 0.028888357591 : 0.895385516839, 10),
      },
      bitrate: { status: 'success', rateBitsPerSecond: expect.closeTo(rss ? 164.99752322 : 98.83732286, 7) },
    })
    expect(results(restored, pack)).toEqual(before)
  })

  it('atomically replaces all slices and keeps the original and the named snapshot independent', async () => {
    const original = complete()
    const draft = valid(await captureWorkingDraft(original))
    const named = createNamedSnapshot('named-1', 'Mun practice', draft)
    const store = createPlanningStore({ mission: defaultMission(stockPack, true) })
    const seen: PlanningState[] = []
    const unsubscribe = store.subscribe(() => seen.push(store.getState()))
    const validated = valid(await validatePlanningSnapshot(draft))
    store.replace(validated)
    expect(seen).toHaveLength(1)
    expect(seen[0]).toEqual(original)
    expect(store.getReplacement()).toBe(1)
    validated.mission.waypointIds.reverse()
    validated.relay!.profiles.get('stock:kerbin')!.altitude = '1'
    store.change('mission', previous => ({ ...previous, redundancy: 0 }), validated.mission)
    expect(seen[0]!.relay!.profiles.get('stock:kerbin')!.altitude).toBe('820.12345678901')
    expect(named.draft.inputs.mission.redundancy).toBe(15)
    draft.inputs.mission.redundancy = 100
    expect(named.draft.inputs.mission.redundancy).toBe(15)
    unsubscribe()
  })

  it('keeps unvisited slices absent and retains incomplete, blank and invalid input drafts', async () => {
    const cold = { mission: defaultMission(stockPack, true) }
    const restored = valid(await validatePlanningSnapshot(roundTrip(valid(await captureWorkingDraft(cold)))))
    expect(restored).toEqual(cold)
    expect(restored).not.toHaveProperty('signals')
    const state = complete()
    state.mission.endId = null
    state.relay!.profiles.get('stock:kerbin')!.mu = '1e-'
    state.relay!.profiles.get('stock:kerbin')!.radius = ''
    state.signals!.orbitalDrafts = new Map([['stock:duna', { inclinationDeg: '-', eccentricity: '0' }]])
    const draft = valid(await captureWorkingDraft(state))
    expect(valid(await validatePlanningSnapshot(roundTrip(draft)))).toEqual(state)
    expect(draft.requirements.orbital?.find(row => row.body.id === 'stock:duna')?.overrides).toEqual({ eccentricity: 0 })
    expect(await capturePortablePlan(state)).toMatchObject({ status: 'invalid' })
  })

  it('stores the automatic altitude policy without authorizing a cached calculation result', async () => {
    const state = complete()
    const relay = state.relay!
    const profile = relay.profiles.get('stock:kerbin')!
    relay.profiles = new Map(relay.profiles).set('stock:kerbin', { ...profile, altitudeAutomatic: true, altitude: '9' })
    relay.safetyMargin = '25'
    const draft = valid(await captureWorkingDraft(state))
    expect(draft.inputs.relay!.profiles[0]![1]).toMatchObject({ altitudeAutomatic: true })
    expect(draft.inputs.relay!.profiles[0]![1]).not.toHaveProperty('altitude')
    expect(valid(await validatePlanningSnapshot(draft)).relay?.profiles.get('stock:kerbin')?.altitude).toBe('800')
    expect(await validatePlanningSnapshot({
      ...draft, inputs: { ...draft.inputs, relay: { ...draft.inputs.relay, profiles: [['stock:kerbin', { ...profile, altitudeAutomatic: true }]] } },
    })).toMatchObject({ status: 'invalid', issues: [{ path: 'inputs' }] })
  })

  it('keeps edited effective custom inputs and the distinct adopted baseline in a portable plan', async () => {
    const custom = { ...structuredClone(stockPack), id: 'my-stock', name: 'My stock copy' }
    const state = complete(custom, false)
    const adoption = createPlanetaryReferenceResolver(custom).matchingRelayPreset('stock:kerbin')!.preset
    state.relay!.profiles = new Map([['stock:kerbin', {
      ...state.relay!.profiles.get('stock:kerbin')!, adoptedPreset: adoption,
      radius: '612.3456789012345', mu: '3531600000000.123', atmosphere: '0', soi: '', altitude: '845.123456789', altitudeAutomatic: false, edited: true,
    }]])
    const original = JSON.stringify(custom)
    const captured = valid(await capturePortablePlan(state, custom))
    expect(captured.requirements.physical?.[0]).toMatchObject({ mode: 'effective', values: {
      radiusM: 612.3456789012345 * 1000, gravitationalParameter: 3531600000000.123, atmosphereHeightM: 0,
    } })
    expect(captured.requirements.physical?.[0]?.values).not.toHaveProperty('sphereOfInfluenceM')
    expect(valid(await validatePlanningSnapshot(roundTrip(captured)))).toEqual(state)
    const conflicting = structuredClone(custom)
    conflicting.maneuvers[0]!.deltaV++
    expect(await validatePlanningSnapshot(captured, conflicting)).toMatchObject({ status: 'invalid', issues: expect.arrayContaining([
      expect.objectContaining({ code: 'planetary-compatibility', issue: expect.objectContaining({ code: 'changed-custom-pack' }) }),
    ]) })
    expect(JSON.stringify(custom)).toBe(original)
  })

  it('retains the legacy teaching pack and accepts valid inherited-property IDs as Map keys', async () => {
    const original = example()
    const custom = structuredClone(original)
    const old = custom.transferHubBodyId!
    custom.transferHubBodyId = 'constructor'
    for (const body of custom.bodies) {
      if (body.id === old) body.id = 'constructor'
      if (body.parentId === old) body.parentId = 'constructor'
    }
    for (const node of custom.nodes) if (node.bodyId === old) node.bodyId = 'constructor'
    const state = complete(custom, false)
    state.signals!.orbitalDrafts = new Map([['constructor', { eccentricity: '0', inclinationDeg: '0' }]])
    state.signals!.fixedAngles = new Map([['constructor', '0']])
    const plan = valid(await capturePortablePlan(state, custom))
    expect(plan.inputs.relay!.profiles[0]![0]).toBe('constructor')
    expect(valid(await validatePlanningSnapshot(roundTrip(plan))).signals!.fixedAngles.get('constructor')).toBe('0')
    const draft = valid(await captureWorkingDraft(complete(original, false), original))
    expect(await validatePlanningSnapshot(draft)).toMatchObject({ status: 'invalid', issues: [{ issue: { code: 'missing-pack' } }] })
    expect(valid(await validatePlanningSnapshot(draft, original)).mission.packId).toBe(original.id)
  })

  it('preserves directional zero allowances, ordered relay instances and dormant radio loadouts', async () => {
    const pack = planetPacks.find(pack => pack.id === 'opm-kcalbeloh')!
    const state = complete(pack)
    const connection = pack.unpricedConnections![0]!
    state.mission.connectionPlan = [{ connectionId: connection.id, forward: null, reverse: 0 }]
    state.relay!.selectedDsnId = 'dsn4'
    state.relay!.relayArray = [{ antennaId: 'ra-100', count: 2 }, { antennaId: 'ra-2', count: 1 }]
    state.signals!.relays = [{ id: 8, bodyId: 'stock:dres' }, { id: 2, bodyId: 'stock:eve' }, { id: 7, bodyId: 'stock:dres' }]
    state.signals!.relayLoadouts = new Map([[8, { selection: 'custom', customRate: '0', customPower: '25000000000', array: null }],
      [7, { selection: 'ra-100', customRate: '', customPower: '', array: [{ antennaId: 'ra-15', count: 3 }] }]])
    const snapshot = valid(await capturePortablePlan(state))
    expect(snapshot.requirements.connections?.[0]).toMatchObject({ forward: null, reverse: 0 })
    expect(valid(await validatePlanningSnapshot(roundTrip(snapshot)))).toEqual(state)
  })

  it('checks evidence coverage even when both fingerprints match', async () => {
    const pack = planetPacks.find(pack => pack.id === 'stock-kcalbeloh')!
    const state = complete(pack)
    state.mission.connectionPlan = [{ connectionId: pack.unpricedConnections![0]!.id, forward: 0, reverse: null }]
    state.signals!.orbitalDrafts = new Map([['stock:dres', { semiMajorAxisM: '40.83934820391874', meanAnomalyAtEpochRad: '0.0123456789012345' }]])
    state.signals!.fixedAngles = new Map([['stock:dres', '0']])
    const pristine = valid(await capturePortablePlan(state))
    for (const field of ['bodies', 'states', 'connections', 'physical', 'orbital'] as const) {
      const requirements = Object.fromEntries(Object.entries(pristine.requirements).filter(([key]) => key !== field))
      const altered = { ...pristine, requirements }
      expect(await validatePlanningSnapshot(altered)).toMatchObject({ status: 'invalid', issues: expect.arrayContaining([
        expect.objectContaining({ code: 'missing-requirement', path: field }),
      ]) })
    }
    const [body] = pristine.requirements.bodies!
    const duplicate = { ...pristine, requirements: { ...pristine.requirements, bodies: [...pristine.requirements.bodies!, body!] } }
    expect(await validatePlanningSnapshot(duplicate)).toMatchObject({ status: 'invalid', issues: [{ code: 'duplicate-requirement', path: 'bodies' }] })
    const orbital = pristine.requirements.orbital!.map(row => row.body.id === 'stock:dres' ? { ...row, fixedTrueAnomalyDeg: 1 } : row)
    expect(await validatePlanningSnapshot({ ...pristine, requirements: { ...pristine.requirements, orbital } }))
      .toMatchObject({ status: 'invalid', issues: [{ code: 'contradictory-requirement', id: 'stock:dres' }] })
    const orphan = complete(pack)
    orphan.signals!.fixedAngles = new Map([['stock:eve', '0']])
    const extra = valid(await captureWorkingDraft(orphan)).requirements.orbital!.find(row => row.body.id === 'stock:eve')!
    expect(await validatePlanningSnapshot({ ...pristine, requirements: { ...pristine.requirements, orbital: [...pristine.requirements.orbital!, extra] } }))
      .toMatchObject({ status: 'invalid', issues: [{ code: 'orphan-requirement', id: 'stock:eve' }] })
    expect(valid(await validatePlanningSnapshot(roundTrip(pristine))).signals?.orbitalDrafts.get('stock:dres')).toEqual(state.signals!.orbitalDrafts.get('stock:dres'))
  })

  it('rejects unsupported versions, duplicate map keys and invalid consumer references', async () => {
    const source = valid(await captureWorkingDraft(complete()))
    expect(await validatePlanningSnapshot({ ...source, version: 42 })).toMatchObject({ status: 'invalid', issues: [{ code: 'unsupported-version' }] })
    const duplicate = roundTrip(source)
    duplicate.inputs.relay!.profiles.push(duplicate.inputs.relay!.profiles[0]!)
    expect(await validatePlanningSnapshot(duplicate)).toMatchObject({ status: 'invalid', issues: [{ path: 'inputs' }] })
    const unknown = roundTrip(source)
    unknown.inputs.relay!.relayId = 'toString'
    expect(await validatePlanningSnapshot(unknown)).toMatchObject({ status: 'invalid', issues: [{ path: 'relay.relayLoadout' }] })
    unknown.inputs.relay!.relayId = 'communotron-16'
    const portable = { ...unknown, sections: ['mission', 'relay', 'signals'], kind: 'ksp-deltav-plan' as const }
    expect(await validatePlanningSnapshot(portable)).toMatchObject({ status: 'invalid', issues: [{ path: 'relay.relayLoadout' }] })
  })
})

describe('Signals time inputs in snapshots', () => {
  const invalidAt = (path: string) => ({ status: 'invalid', issues: [{ code: 'invalid-input', path }] })

  it('round-trips an unfinished calendar in working and independent named drafts', async () => {
    const state = complete()
    const unfinished = { year: '8', day: '', time: '01:02:03.123456' }
    Object.assign(state.signals!, { positionMode: 'date', ut: '', calendarDraft: { ...unfinished } })
    const working = valid(await captureWorkingDraft(state))
    const named = createNamedSnapshot('date', 'Unfinished date', working)
    working.inputs.signals!.calendarDraft!.day = '214'
    const restored = valid(await validatePlanningSnapshot(roundTrip(named.draft)))
    expect(restored.signals).toMatchObject({ ut: '', windowUT: '0' })
    expect(restored.signals?.calendarDraft).toEqual(unfinished)
    expect(await capturePortablePlan(restored)).toEqual(invalidAt('signals.calendarDraft'))
    restored.signals!.positionMode = 'phase'
    expect(await capturePortablePlan(restored)).toEqual(invalidAt('signals.calendarDraft'))
    expect(await validatePlanningSnapshot({ ...named.draft, sections: ['mission', 'relay', 'signals'], kind: 'ksp-deltav-plan' })).toEqual(invalidAt('signals.calendarDraft'))
    expect(await validatePlanningSnapshot(working)).toEqual(invalidAt('signals.calendarDraft'))
    expect(await validatePlanningSnapshot({
      ...named.draft, inputs: { ...named.draft.inputs, signals: { ...named.draft.inputs.signals, ut: '0' } },
    })).toEqual(invalidAt('signals.calendarDraft'))
  })

  it.each([
    { pack: stockPack, calendar: 'kerbin', date: { year: '8', day: '214', time: '01:02:03.123456' }, ut: 69015723.123456 },
    { pack: planetPacks.find(pack => pack.id === 'rss')!, calendar: 'earth', date: { year: '1950', day: '365', time: '23:59:58.123456' }, ut: -1.8765439999988303 },
  ] as const)('retains the full authoritative $calendar date UT', async ({ pack, calendar, date, ut }) => {
    const state = complete(pack)
    const result = parseCalendarDateDraft(date, calendar)
    expect(result).toEqual({ status: 'success', utS: ut })
    Object.assign(state.signals!, { positionMode: 'date', ut: String(ut), windowUT: '-20.125', referenceUT: '' })
    const snapshot = valid(await capturePortablePlan(state))
    const restored = valid(await validatePlanningSnapshot(roundTrip(snapshot)))
    expect(restored.signals).toEqual(state.signals)
    expect(restored.signals).not.toHaveProperty('calendarDraft')
  })

  it('round-trips a negative Stock reference UT with the same relative-phase results', async () => {
    const state = complete()
    Object.assign(state.signals!, { referenceUT: '-12.125', ut: '-5.25', windowUT: '' })
    const before = results(state, stockPack)
    expect(before.orbital).toMatchObject({ status: 'success', utS: -12.125 })
    const snapshot = valid(await capturePortablePlan(state))
    const restored = valid(await validatePlanningSnapshot(roundTrip(snapshot)))
    expect(restored.signals).toEqual(state.signals)
    expect(results(restored, stockPack)).toEqual(before)
  })

  it('checks active calendar and numeric requirements while retaining dormant times', async () => {
    const state = complete()
    const signals = state.signals!
    signals.positionMode = 'date'
    signals.ut = '-1'
    expect(await capturePortablePlan(state)).toEqual(invalidAt('signals.ut'))
    signals.ut = '0'
    signals.windowUT = ''
    expect(await capturePortablePlan(state)).toEqual(invalidAt('signals.windowUT'))
    signals.windowUT = '-1'
    signals.referenceUT = '-1'
    expect((await capturePortablePlan(state)).status).toBe('valid')
    signals.positionMode = 'phase'
    signals.referenceUT = ''
    expect(await capturePortablePlan(state)).toEqual(invalidAt('signals.referenceUT'))
    signals.positionMode = 'date'
    signals.geometry = 'manual-distance'
    signals.ut = ''
    signals.windowUT = ''
    expect((await capturePortablePlan(state)).status).toBe('valid')
    signals.referenceUT = '1e309'
    expect(await capturePortablePlan(state)).toEqual(invalidAt('signals.referenceUT'))
    expect((await captureWorkingDraft(state)).status).toBe('valid')
  })
})

describe('portable projection', () => {
  it.each([1, 2, 3, 4, 5, 6, 7])('keeps only selected inputs and evidence for mask %i', async mask => {
    const pack = planetPacks.find(pack => pack.id === 'stock-kcalbeloh')!
    const state = complete(pack)
    state.mission.connectionPlan = [{ connectionId: pack.unpricedConnections![0]!.id, forward: 0, reverse: null }]
    state.signals!.referenceUT = '-12.012345678901234'
    state.signals!.relays = [{ id: 8, bodyId: 'stock:eve' }, { id: 3, bodyId: 'stock:dres' }]
    const original = structuredClone(state)
    const selection = planSections.filter((_, i) => mask & (1 << i))
    const plan = valid(await capturePortablePlan(state, undefined, selection))
    const transport = await encodePlan(plan, resolveDeploymentContext({}), '')
    const restored = valid(await validatePlanningSnapshot(await decodeFragment(new URL(transport.url!).hash)))
    expect(Object.keys(plan.inputs).sort()).toEqual([...selection, ...(mask & 6 ? ['radio'] : [])].sort())
    expect(plan.sections).toEqual(selection)
    expect(plan.requirements.states?.length).toBe(mask & 1 ? 2 : 0)
    expect(plan.requirements.connections?.length).toBe(mask & 1 ? 1 : 0)
    expect(plan.requirements.physical?.length).toBe(mask & 2 ? 1 : 0)
    expect(plan.requirements.orbital?.length).toBe(mask & 4 ? 4 : 0)
    expect(restored).toEqual({
      mission: mask & 1 ? original.mission : defaultMission(pack, true),
      radio: mask & 6 ? original.radio : undefined,
      relay: mask & 2 ? original.relay : undefined,
      signals: mask & 4 ? original.signals : undefined,
    })
    expect(state).toEqual(original)
    restored.mission.redundancy = 99
    expect(state).toEqual(original)
  })

  it('excludes unfinished, unvisited and unrelated drafts before portable validation', async () => {
    const state = complete()
    Object.assign(state.signals!, { calendarDraft: { year: '', day: '1', time: '' }, ut: '' })
    state.relay!.safetyMargin = '-'
    expect((await capturePortablePlan(state)).status).toBe('invalid')
    const only = valid(await capturePortablePlan(state, undefined, ['mission']))
    expect(only.inputs).toEqual({ mission: state.mission })
    expect((await capturePortablePlan({ mission: state.mission }, undefined, ['relay'])).status).toBe('invalid')
    for (const sections of [[], ['relay'], ['mission', 'mission'], ['unknown'], undefined]) {
      expect((await validatePlanningSnapshot({ ...only, sections })).status).toBe('invalid')
    }
    for (const extra of [{ radio: state.radio }, { signals: state.signals }]) {
      expect((await validatePlanningSnapshot({ ...only, inputs: { ...only.inputs, ...extra } })).status).toBe('invalid')
    }
    expect((await validatePlanningSnapshot({ ...only, source: {} })).status).toBe('invalid')
  })
})
