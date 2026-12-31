import { describe, expect, it } from 'vitest'
import type { CelestialBody } from '../types/planner'
import { stockKcalbelohNoWormholesPack, stockKcalbelohPack } from './kcalbeloh'
import { opmPack } from './opm'
import { createPlanetaryReferenceResolver } from './planetaryReferences'
import { stockPack } from './stock'

describe('planetary reference resolution', () => {
  it('uses the exact reviewed configuration and parent for Eeloo', () => {
    const stock = createPlanetaryReferenceResolver(stockPack)
    const opm = createPlanetaryReferenceResolver(opmPack)
    expect(stock.resolve('stock:eeloo')).toMatchObject({ status: 'available', reference: { source: { id: 'stock-physical-reference' } } })
    expect(opm.resolve('stock:eeloo')).toMatchObject({ status: 'available', reference: { source: { id: 'opm-official-configs' } } })
    expect(stock.relayPreset('stock:eeloo')?.parentBodyId).toBe('stock:kerbol')
    expect(opm.relayPreset('stock:eeloo')?.parentBodyId).toBe('opm:sarnus')
    expect(stock.resolve('opm:sarnus')).toEqual({ status: 'unavailable', reason: 'unknown-body' })
    expect(createPlanetaryReferenceResolver({ ...opmPack, id: 'stock' }).resolve('stock:eeloo'))
      .toEqual({ status: 'unavailable', reason: 'incompatible-body' })
  })

  it('distinguishes existing topology from missing reference facts', () => {
    const resolver = createPlanetaryReferenceResolver(stockKcalbelohPack)
    const portal = stockKcalbelohPack.bodies.find(body => body.kind === 'wormhole')!
    expect(resolver.bodies.get(portal.id)).toBe(portal)
    expect(resolver.resolve(portal.id)).toEqual({ status: 'unavailable', reason: 'missing-reference' })
    const disconnected = createPlanetaryReferenceResolver(stockKcalbelohNoWormholesPack)
    expect(disconnected.configuration).toEqual({ id: 'stock-kcalbeloh-no-wormholes', basePackId: 'stock', addons: ['Kcalbeloh'] })
    expect(disconnected.resolve(portal.id)).toEqual({ status: 'unavailable', reason: 'unknown-body' })
  })

  it('resolves a property-name ID as an authored body only if the pack contains it', () => {
    const body = { ...stockPack.bodies[1]!, id: 'constructor' }
    const resolver = createPlanetaryReferenceResolver({ ...stockPack, id: 'custom-ids', bodies: [...stockPack.bodies, body] })
    expect(resolver.bodies.get('constructor')).toBe(body)
    expect(resolver.resolve('constructor')).toEqual({ status: 'unavailable', reason: 'unreviewed-pack' })
    expect(resolver.resolve('toString')).toEqual({ status: 'unavailable', reason: 'unknown-body' })
    expect(resolver.matchingRelayPreset('constructor')).toBeUndefined()
  })

  it('offers matching relay values for explicit use without reviewing the imported pack', () => {
    const resolver = createPlanetaryReferenceResolver({ ...stockPack, id: 'community-stock' })
    expect(resolver.resolve('stock:kerbin')).toEqual({ status: 'unavailable', reason: 'unreviewed-pack' })
    expect(resolver.relayPreset('stock:kerbin')).toBeUndefined()
    expect(resolver.matchingRelayPreset('stock:kerbin')).toMatchObject({
      pack: { id: 'stock' }, preset: { radiusM: 600_000, sourceId: 'commnet-stock-bodies' },
    })
    expect(resolver.commonCenterOrbit('stock:kerbin')).toBeUndefined()
  })

  it.each<[string, Partial<CelestialBody>]>([
    ['stock:kerbin', { kind: 'moon' }],
    ['stock:kerbin', { parentId: 'community:sun' }],
    ['stock:kerbin', { hasAtmosphere: false }],
    ['stock:kerbin', { hasSurface: false }],
    ['stock:kerbol', { kind: 'black-hole' }],
  ])('does not offer a preset for incompatible imported hierarchy or physical flags on %s: %o', (id, changes) => {
    const bodies = stockPack.bodies.map(body => body.id === id ? { ...body, ...changes } : body)
    const resolver = createPlanetaryReferenceResolver({ ...stockPack, id: 'changed-stock', bodies })
    expect(resolver.matchingRelayPreset('stock:kerbin')).toBeUndefined()
  })
})
