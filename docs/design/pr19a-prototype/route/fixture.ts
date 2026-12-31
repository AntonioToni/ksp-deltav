import { stockPack } from '../../../../src/data/stock'
import { createPlanetaryReferenceResolver } from '../../../../src/data/planetaryReferences'
import { defaultMission, defaultRadio, defaultRelay, type MissionPlanning } from '../../../../src/planning/state'

export const dunaMission: MissionPlanning = {
  ...defaultMission(stockPack, true),
  startId: 'stock:kerbin:orbit',
  endId: 'stock:duna:orbit',
  waypointIds: ['stock:mun:orbit', 'stock:minmus:orbit', 'stock:mun:orbit'],
  redundancy: 10,
}

const duna = stockPack.bodies.find(body => body.id === 'stock:duna')!
const preset = createPlanetaryReferenceResolver(stockPack).relayPreset(duna.id)
export const dunaRelay = defaultRelay(duna, preset, defaultRadio(stockPack.id))
export const anchorUT = 9_201_000.5
