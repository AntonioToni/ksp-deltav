import { expect, it } from 'vitest'
import exampleJson from '../../docs/examples/custom-pack.json?raw'
import { planetPacks } from '../data/planetPacks'
import { stockPack } from '../data/stock'
import { capturePortablePlan, type PortablePlanningPlan } from '../planning/snapshots'
import { defaultMission } from '../planning/state'
import type { PlanetPack } from '../types/planner'
import { captureSystem, checkSystem, isSystem } from './system'

const example = () => JSON.parse(exampleJson) as PlanetPack
const blocked = () => { throw new Error('Storage disabled') }

async function planFor(pack: PlanetPack, custom = false) {
  const mission = defaultMission(pack, !custom)
  mission.startId = pack.nodes[0]!.id
  mission.endId = pack.nodes[1]!.id
  const result = await capturePortablePlan({ mission }, custom ? pack : undefined)
  if (result.status !== 'valid') throw new Error(JSON.stringify(result.issues))
  return result.value
}

it.each(planetPacks)('pins every $id body and validates the plan without custom storage', async pack => {
  const system = await captureSystem(pack.id, blocked)
  expect(system.calendar).toBe(pack.id === 'rss' ? 'earth' : 'kerbin')
  expect(system.requirements.identity).toMatchObject({ kind: 'built-in', packId: pack.id })
  expect(system.requirements.bodies?.map(body => body.id)).toEqual(pack.bodies.map(body => body.id))
  const copy = JSON.parse(JSON.stringify(system))
  expect(isSystem(copy)).toBe(true)
  const current = await checkSystem(copy, [await planFor(pack)], blocked)
  expect(current()).toBe(true)
})

it('rejects Stock Eeloo in an OPM campaign even when both OPM fingerprints match', async () => {
  const stock = await captureSystem('stock')
  const opm = await captureSystem('opm')
  const eeloo = stock.requirements.bodies!.find(body => body.id === 'stock:eeloo')!
  expect(eeloo.parentId).toBe('stock:kerbol')
  expect(opm.requirements.bodies!.find(body => body.id === eeloo.id)?.parentId).toBe('opm:sarnus')
  const bodies = opm.requirements.bodies!.map(body => body.id === eeloo.id ? eeloo : body)
  await expect(checkSystem({ ...opm, requirements: { ...opm.requirements, bodies } }, []))
    .rejects.toMatchObject({ code: 'incompatible-system' })
  await expect(checkSystem(opm, [await planFor(stockPack)])).rejects.toMatchObject({ code: 'incompatible-system' })
})

it.each(['stock-kcalbeloh', 'opm-kcalbeloh'])('checks both %s fingerprints and wormhole settings', async id => {
  const on = await captureSystem(id)
  const off = await captureSystem(id + '-no-wormholes')
  expect(on.requirements.bodies?.some(body => body.kind === 'wormhole')).toBe(true)
  expect(off.requirements.bodies?.some(body => body.kind === 'wormhole')).toBe(false)
  for (const field of ['planningFingerprint', 'referenceFingerprint'] as const) {
    const identity = { ...off.requirements.identity, [field]: on.requirements.identity[field] }
    await expect(checkSystem({ ...off, requirements: { ...off.requirements, identity } }, []))
      .rejects.toMatchObject({ code: 'incompatible-system' })
  }
})

it('requires a valid envelope, complete unique evidence and the actual calendar', async () => {
  const system = await captureSystem('rss')
  const { requirements } = system
  const bodies = requirements.bodies!
  for (const malformed of [
    { ...system, extra: true }, { ...system, calendar: 'rss' },
    { requirements: { ...requirements, states: [] } }, { requirements: { ...requirements, version: 2 } },
    { requirements: { ...requirements, bodies: [] } }, { requirements: { ...requirements, bodies: Array(101).fill(bodies[0]) } },
    { requirements: { ...requirements, bodies: [bodies[0], bodies[0]] } },
    { requirements: { ...requirements, bodies: [{ ...bodies[0], hasSurface: 1 }] } },
    { requirements: { ...requirements, identity: { ...requirements.identity, referenceFingerprint: '' } } },
  ]) expect(isSystem({ ...system, ...malformed })).toBe(false)
  await expect(checkSystem({ ...system, requirements: { ...requirements, bodies: bodies.slice(1) } }, []))
    .rejects.toMatchObject({ code: 'incompatible-system' })
  await expect(checkSystem({ ...system, calendar: 'kerbin' }, [])).rejects.toMatchObject({ code: 'incompatible-system' })
})

it('requires the installed custom pack even with an attachment and detects a reused ID before commit', async () => {
  const pack = example()
  const installed = () => [pack]
  const system = await captureSystem(pack.id, installed)
  const plan = await planFor(pack, true)
  expect(system.requirements.identity.kind).toBe('custom')
  await expect(checkSystem(system, [plan], () => [])).rejects.toMatchObject({ code: 'missing-system' })
  await expect(checkSystem(system, [plan], blocked)).rejects.toMatchObject({ code: 'unavailable' })
  const current = await checkSystem(system, [plan], installed)
  expect(current()).toBe(true)
  pack.name = 'Edited display title'
  expect(current()).toBe(false)
  const refreshed = await checkSystem(system, [plan], installed)
  expect(refreshed()).toBe(true)
  pack.maneuvers[0]!.deltaV += 1
  expect(refreshed()).toBe(false)
  await expect(checkSystem(system, [], installed)).rejects.toMatchObject({ code: 'incompatible-system' })
  expect(plan.customPack).toEqual(example())
})

it('checks attached data, planning inputs and state coverage with the existing portable validator', async () => {
  const pack = example()
  const installed = () => [pack]
  const system = await captureSystem(pack.id, installed)
  const plan = await planFor(pack, true)
  const changed = structuredClone(plan)
  changed.customPack!.maneuvers[0]!.deltaV += 1
  const broken = structuredClone(plan)
  broken.inputs.mission!.endId = 'unknown'
  for (const invalid of [
    changed, broken, { ...plan, kind: 'ksp-deltav-working' }, { ...plan, requirements: { ...plan.requirements, states: [] } },
  ]) {
    await expect(checkSystem(system, [plan, invalid as PortablePlanningPlan], installed)).rejects.toMatchObject({ code: 'invalid' })
  }
  await expect(checkSystem(system, [{ ...plan, version: 99 } as unknown as PortablePlanningPlan], installed))
    .rejects.toMatchObject({ code: 'unsupported' })
})
