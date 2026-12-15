import { describe, expect, it } from 'vitest'
import { opmPack } from '../data/opm'
import { planetPacks } from '../data/planetPacks'
import { createPlanetaryReferenceResolver } from '../data/planetaryReferences'
import { createPlanetarySystem } from '../data/planetarySystem'
import { getEffectiveDsnLevels, opmDsnSource, radioProfileOptions } from '../data/radioProfiles'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { stockPack } from '../data/stock'
import { calibrateKerbalismDamping } from '../utils/signalStrength'
import { deriveRadioConfiguration, effectiveDsnId, effectiveEndpoint } from './radioConfiguration'
import { capturePortablePlan, captureWorkingDraft } from './snapshots'
import { defaultBodyDraft, defaultMission, defaultRadio, defaultSignalLoadout, defaultSignals } from './state'

describe('shared configuration', () => {
  it.each(planetPacks)('uses the reviewed hierarchy, sources and radio catalogs for $id', pack => {
    const system = createPlanetarySystem(pack)
    const expected = createPlanetaryReferenceResolver(pack)
    const home = pack.transferHubBodyId!
    expect(system.references.configuration).toEqual(expected.configuration)
    expect(system.references.relayPreset(home)).toEqual(expected.relayPreset(home))
    expect(system.catalog).toEqual(getSignalOrbitalCatalog(pack, expected))
    expect(system.signalBodies.map(body => body.id)).toEqual(system.catalog.selectableBodyIds)
    const star = system.references.bodies.get(home)!.parentId!
    expect(system.stellarReferences.get(star)).toBe(system.catalog.bodies.find(body => body.id === star))
    expect(system.bodySystems.flatMap(group => group.options).some(option => option.body.id === star)).toBe(false)
    expect(system.bodyDataSystems.flatMap(group => group.options).some(option => option.body.id === star)).toBe(true)

    for (const profile of radioProfileOptions) {
      const radio = deriveRadioConfiguration({
        ...defaultRadio(pack.id), radioId: profile.id, extendOpmDsn: true, dsnModifier: '0.35',
        antennaSpeed: '1.75', minimumBitsPerSecond: '0', rangeMultiplier: '1.25',
      }, system)
      const extended = expected.configuration?.basePackId === 'opm' && !profile.id.startsWith('rss')
      const levels = getEffectiveDsnLevels(profile, .35, extended)
      const homeOrbit = pack.id === 'rss' ? 149_598_261_150.4425 : 13_599_840_256
      const maximum = levels.at(-1)!.power
      expect(radio.radioProfile).toBe(profile)
      expect(radio.radioSources).toEqual(extended ? [...profile.sources, opmDsnSource] : profile.sources)
      expect(radio.dsnLevels).toEqual(levels)
      expect(radio).toMatchObject({
        opmDsnActive: extended, maximumDsnPowerM: maximum, homeOrbitRadiusM: homeOrbit,
        dampingExponent: profile.kerbalism ? calibrateKerbalismDamping(homeOrbit, maximum).exponent : 1,
        antennaSpeed: 1.75, minimumBitsPerSecond: 0, rangeMultiplier: 1.25,
      })
    }
  })

  it('keeps a suggested custom preset separate from manual inputs and reviewed orbital data', () => {
    const system = createPlanetarySystem({ ...stockPack, id: 'my-stock' })
    const home = 'stock:kerbin'
    const { references } = system
    const suggestion = references.matchingRelayPreset(home)!.preset
    expect(system.presetSource(suggestion)?.id).toBe('commnet-stock-bodies')
    expect(defaultBodyDraft(references.bodies.get(home), references.relayPreset(home)).radius).toBe('')
    expect(defaultBodyDraft(references.bodies.get(home), suggestion).radius).toBe('600')
    expect(system.signalBodies.find(body => body.id === home)?.orbit).toBeUndefined()
    expect(system.stellarReferences.size).toBe(0)
    expect(deriveRadioConfiguration({ ...defaultRadio(system.pack.id), radioId: 'kerbalism' }, system))
      .toMatchObject({ homeOrbitRadiusM: null, calibration: { source: 'fallback' } })
  })

  it('falls back only for effective selections and restores DSN 4 when compatible again', () => {
    const system = createPlanetarySystem(opmPack)
    const draft = { ...defaultRadio('opm'), extendOpmDsn: true }
    const saved = { ...defaultSignalLoadout, selection: 'dsn:dsn4', customPower: '123', customRate: '0' }
    const inactive = deriveRadioConfiguration({ ...draft, radioId: 'rss' }, system)
    expect(effectiveDsnId('dsn4', inactive.opmDsnActive)).toBe('dsn3')
    expect(effectiveEndpoint(saved, inactive.opmDsnActive)).toEqual({ ...saved, selection: 'dsn:dsn3' })
    const active = deriveRadioConfiguration(draft, system)
    expect(effectiveDsnId('dsn4', active.opmDsnActive)).toBe('dsn4')
    expect(effectiveEndpoint(saved, active.opmDsnActive)).toBe(saved)
    expect(saved.selection).toBe('dsn:dsn4')
  })

  it('retains incomplete radio text locally and keeps portable validation strict', async () => {
    const system = createPlanetarySystem(stockPack)
    const radio = { ...defaultRadio('stock'), radioId: 'pbc-kerbalism' as const, dsnModifier: '', rangeMultiplier: '1e-', customExponent: '3.25' }
    const state = { mission: defaultMission(stockPack, true), radio, signals: defaultSignals(system.signalBodies, stockPack.transferHubBodyId, null) }
    const automatic = deriveRadioConfiguration(radio, system)
    expect(automatic.dsnSettingsValid).toBe(false)
    expect(automatic.dampingExponent).toBeNaN()
    expect(automatic.rangeMultiplier).toBeNaN()
    expect(deriveRadioConfiguration({ ...radio, dampingMode: 'custom' }, system).dampingExponent).toBe(3.25)
    expect(await captureWorkingDraft(state)).toMatchObject({ status: 'valid', value: { inputs: { radio: { dsnModifier: '', rangeMultiplier: '1e-' } } } })
    expect(await capturePortablePlan(state)).toMatchObject({ status: 'invalid', issues: expect.arrayContaining([
      { code: 'invalid-input', path: 'radio.dsnModifier' }, { code: 'invalid-input', path: 'radio.rangeMultiplier' },
    ]) })
  })
})
