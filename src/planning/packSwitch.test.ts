import { describe, expect, it } from 'vitest'
import { opmPack } from '../data/opm'
import { rssPack } from '../data/rss'
import { stockPack } from '../data/stock'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { preparePackSwitch } from './packSwitch'
import { defaultMission, defaultRadio, defaultSignals, type PlanningState } from './state'

describe('interactive planetary system switching', () => {
  it('uses the reconciled mission to describe unavailable route inputs', () => {
    const state: PlanningState = { mission: {
      ...defaultMission(stockPack, true), startId: 'stock:kerbin:surface',
      endId: 'stock:mun:surface', waypointIds: ['stock:minmus:surface'], redundancy: 20,
    } }
    const before = structuredClone(state)
    expect(preparePackSwitch(state, stockPack, opmPack)).toEqual({
      mission: { ...state.mission, packId: opmPack.id }, affected: [],
    })
    expect(preparePackSwitch(state, stockPack, rssPack)).toEqual({
      mission: { ...defaultMission(rssPack, true), redundancy: 20 },
      affected: ['Origin · Kerbin surface', 'Destination · Mun surface', 'Stops · Minmus surface'],
    })
    expect(state).toEqual(before)
  })

  it('ignores visited defaults and identifies edited communication drafts', () => {
    const catalog = getSignalOrbitalCatalog(stockPack)
    const state: PlanningState = {
      mission: defaultMission(stockPack, true),
      radio: defaultRadio(stockPack.id),
      signals: defaultSignals(catalog.bodies.filter(body => catalog.selectableBodyIds.includes(body.id)),
        stockPack.transferHubBodyId, stockPack.transferHubBodyId!),
    }
    expect(preparePackSwitch(state, stockPack, rssPack).affected).toEqual([])
    state.radio!.dsnModifier = ''
    state.signals!.calendarDraft = { year: '1', day: '', time: '0' }
    expect(preparePackSwitch(state, stockPack, rssPack).affected).toEqual(['Radio settings', 'Signals inputs'])
  })

  it('distinguishes a default atmospheric assumption from an explicit opt-out', () => {
    const mission = defaultMission(stockPack, true)
    expect(preparePackSwitch({ mission }, stockPack, rssPack).affected).toEqual([])
    mission.atmosphericPlan = [{ bodyId: 'stock:kerbin', landing: false, capture: false, landingDeltaV: 0 }]
    expect(preparePackSwitch({ mission }, stockPack, rssPack).affected).toEqual(['Landing & capture settings · Kerbin'])
  })
})
