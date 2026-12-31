import { expect, test } from 'vitest'
import { stockPack } from '../data/stock'
import { createPlanningStore } from '../planning/store'
import { defaultMission, type MissionPlanning } from '../planning/state'
import { buildGraph } from '../utils/buildGraph'
import { follow } from '../components/contextActions/model'
import { missionActions } from './missionActions'

const mun = 'stock:mun:orbit'
const minmus = 'stock:minmus:orbit'
const duna = 'stock:duna:orbit'

function setup(changes: Partial<MissionPlanning> = {}) {
  const store = createPlanningStore({ mission: { ...defaultMission(stockPack, true), startId: 'stock:kerbin:surface',
    endId: 'stock:duna:surface', waypointIds: [mun, minmus, mun], ...changes } })
  let publications = 0
  store.subscribe(() => publications++)
  const { mission } = store.getState()
  const update = (patch: Partial<MissionPlanning>) => store.change('mission', previous => ({ ...previous, ...patch }), mission)
  const owner = missionActions({ mission, store, graph: buildGraph(stockPack), nodes: new Map(stockPack.nodes.map(n => [n.id, n])) })
  const host = { ...owner, resolve: (id: string) => owner.resolve(id, {
    endpoint: (side, id) => update(side === 'start' ? { startId: id } : { endId: id }),
    stops: ids => update({ waypointIds: ids }), body: () => ({ key: 'info', label: 'Body' }) }) }
  return { host, store, mission, publications: () => publications }
}

test('repeated visits are revision-bound and changing visit three publishes only the new order', () => {
  const { host, store, publications, mission } = setup()
  const visits = host.resolve(mun)
  const third = ['visits', '2:' + mun]
  const removal = follow(visits, [...third, 'remove'])
  expect(removal?.title).toContain('Stop 3')
  expect(follow(visits, ['visits', '0:' + mun])?.commands[0]?.disabled).toBeTruthy()
  expect(follow(visits, third)?.commands[1]?.disabled).toBeTruthy()
  const move = follow(visits, [...third, 'Move earlier'])
  expect(move?.description).toContain('Mun low orbit → Mun low orbit')
  expect(publications()).toBe(0)
  move!.commands[0]!.run!({} as HTMLButtonElement)
  expect(store.getState()).toEqual({ mission: { ...mission, waypointIds: [mun, mun, minmus] } })
  expect(publications()).toBe(1)
  removal!.commands[0]!.run!({} as HTMLButtonElement)
  expect(publications()).toBe(1)
  expect(host.valid()).toBe(false)
})

test('insertion preserves exact endpoints, reserve and return order, including a zero-length leg', () => {
  const { host, store, mission } = setup({ missionMode: 'return-only', redundancy: 10 })
  const review = follow(host.resolve(duna), ['insert', '2:' + mun])!
  expect(review.detail).toContain('Return only · 10%')
  expect(review.description).toContain('Duna surface → Mun low orbit → Duna low orbit → Minmus low orbit')
  expect(review.commands[0]?.disabled).toBeUndefined()
  review.commands[0]!.run!({} as HTMLButtonElement)
  expect(store.getState().mission).toEqual({ ...mission, waypointIds: [mun, minmus, duna, mun] })
})

test('four-stop cap and a same-value replacement cannot be bypassed by stale Apply', () => {
  const { host, store, publications } = setup({ waypointIds: [mun, minmus, mun, duna] })
  for (const key of ['add', 'insert']) expect(follow(host.resolve(mun), [key])).toBeUndefined()
  const apply = follow(host.resolve(duna), ['destination'])!.commands[0]!
  store.replace(store.getState())
  apply.run!({} as HTMLButtonElement)
  expect(publications()).toBe(1)
})
