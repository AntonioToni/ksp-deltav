import { describe, expect, it } from 'vitest'
import { planetPacks } from '../data/planetPacks'
import { getSignalOrbitalCatalog, type SignalOrbitalBody } from '../data/signalOrbitalCatalog'
import { groupCelestialBodyOptions } from './celestialBodyOptions'

const forPack = (id: string) => groupCelestialBodyOptions(getSignalOrbitalCatalog(planetPacks.find(pack => pack.id === id)!).bodies)

describe('celestial body options', () => {
  it('places Stock Eeloo around Kerbol and OPM Eeloo among the moons of Sarnus', () => {
    const [stock] = forPack('stock')
    const [opm] = forPack('opm')
    expect(stock?.options.find(({ body }) => body.name === 'Eeloo')).toMatchObject({ parent: { id: 'stock:kerbol' }, depth: 0 })
    expect(opm?.options.filter(({ parent }) => parent?.name === 'Sarnus').map(({ body, depth }) => [body.name, depth]))
      .toEqual([['Hale', 1], ['Ovok', 1], ['Eeloo', 1], ['Slate', 1], ['Tekto', 1]])
  })

  it('orders RSS planets by orbital distance and places satellites with their planets', () => {
    const [solar] = forPack('rss')
    expect(solar?.options.filter(({ depth }) => depth === 0).slice(0, 8).map(({ body }) => body.name))
      .toEqual(['Mercury', 'Venus', 'Earth', 'Mars', 'Vesta', 'Ceres', 'Jupiter', 'Saturn'])
    const earth = solar?.options.findIndex(({ body }) => body.name === 'Earth') ?? -1
    expect(earth).toBeGreaterThanOrEqual(0)
    expect(solar?.options[earth + 1]).toMatchObject({ body: { name: 'Moon' }, parent: { name: 'Earth' }, depth: 1 })
  })

  it('groups nested Kcalbeloh systems once each while preserving eligible body identities', () => {
    const pack = planetPacks.find(pack => pack.id.includes('opm') && pack.id.includes('kcalbeloh'))!
    const catalog = getSignalOrbitalCatalog(pack)
    const groups = groupCelestialBodyOptions(catalog.bodies)
    const groupIds = groups.map(group => group.root?.id)
    expect(groupIds).toEqual(expect.arrayContaining(['stock:kerbol', 'kcalbeloh:kcalbeloh', 'kcalbeloh:sunorc', 'kcalbeloh:aralca', 'kcalbeloh:aralcb']))
    expect(new Set(groupIds).size).toBe(groups.length)
    const options = groups.flatMap(group => group.options).filter(({ body }) => catalog.selectableBodyIds.includes(body.id))
    expect(options.map(({ body }) => body.id).sort()).toEqual([...catalog.selectableBodyIds].sort())
  })

  it('adds stellar roots as selectable rows only when requested, preserving their actual parents', () => {
    const pack = planetPacks.find(pack => pack.id === 'opm-kcalbeloh')!
    const catalog = getSignalOrbitalCatalog(pack)
    const groups = groupCelestialBodyOptions(catalog.bodies, true)
    const options = groups.flatMap(group => group.options)
    expect(options.filter(({ body }) => body.kind === 'star').map(({ body }) => body.id).sort())
      .toEqual(catalog.bodies.filter(body => body.kind === 'star').map(body => body.id).sort())
    expect(groups.find(group => group.root?.id === 'kcalbeloh:aralcb')?.options[0])
      .toMatchObject({ body: { id: 'kcalbeloh:aralcb' }, parent: { id: 'kcalbeloh:aralca' }, depth: 0 })
    expect(options.some(({ body }) => body.kind === 'black-hole')).toBe(false)
    expect(forPack('opm-kcalbeloh').flatMap(group => group.options).some(({ body }) => body.kind === 'star')).toBe(false)
  })

  it('uses custom parent relationships and preserves declared sibling order without orbital distances', () => {
    const body = (id: string, kind: SignalOrbitalBody['kind'], parentBodyId: string | null): SignalOrbitalBody =>
      ({ id, name: id, kind, parentBodyId, radiusM: NaN, color: '#ffffff' })
    const [system] = groupCelestialBodyOptions([
      body('outer-name', 'planet', 'star'), body('moon', 'moon', 'outer-name'), body('inner-name', 'planet', 'star'), body('star', 'star', null),
    ])
    expect(system?.root?.id).toBe('star')
    expect(system?.options.map(option => [option.body.id, option.depth])).toEqual([['outer-name', 0], ['moon', 1], ['inner-name', 0]])
  })
})
