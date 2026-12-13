import { describe, expect, it } from 'vitest'
import { planetPacks } from '../data/planetPacks'
import { stockPack } from '../data/stock'
import { defaultRadio, defaultSignals } from '../planning/state'
import { quantity, signalRadio, signalSummary } from './planPresentation'

function inputs() {
  const signals = defaultSignals([], undefined, null)
  signals.aId = 'stock:kerbin'
  signals.bId = 'stock:duna'
  signals.receivingEndpoint = 'a'
  return signals
}

describe('portable plan summaries', () => {
  it.each(['actual', 'reference'] as const)('uses the transmitting end and ordered relays for %s orbits', geometry => {
    const signals = inputs()
    signals.geometry = geometry
    signals.relays = [{ id: 8, bodyId: 'stock:eve' }, { id: 2, bodyId: 'stock:dres' }]
    expect(signalSummary(signals, stockPack).chain.map(point => point.name)).toEqual(['Duna', 'Eve', 'Dres', 'Kerbin'])
  })

  it('uses the manual geometry, direction and units without modifying draft precision', () => {
    const signals = inputs()
    signals.manual = { initialized: true, a: '2', b: '4', center: '8000' }
    const result = signalSummary(signals, stockPack)
    expect(result.description).toBe('Orbits A 2 Gm · B 4 Gm · Center 8,000 km')
    expect(result.chain).toEqual([{ name: 'Endpoint B' }, { name: 'Endpoint A' }])
    signals.geometry = 'manual-distance'
    signals.receivingEndpoint = 'b'
    signals.manualDistance = '55.213456789012345'
    expect(signalSummary(signals, stockPack).description).toMatch(/^Distance · 55\.213456789.* Gm$/)
    expect(signals.manualDistance).toBe('55.213456789012345')
    expect(quantity('8000', 'km')).toBe('8,000 km')
    expect(quantity('0', 'km')).toBe('0 km')
    expect(quantity('', 'km')).toBe('Unset')
  })

  it('only shows applicable DSN settings and effective extensions', () => {
    const signals = inputs()
    const radio = defaultRadio('stock')
    expect(signalRadio(signals, radio, stockPack)).not.toContain('DSN')
    signals.savedADraft.selection = 'dsn:dsn4'
    expect(signalRadio(signals, radio, stockPack)).toMatch(/0 relays · DSN level 3$/)
    radio.extendOpmDsn = true
    radio.dsnModifier = '2'
    expect(signalRadio(signals, radio, planetPacks.find(pack => pack.id === 'opm')!)).toContain('DSN level 4 ×2 · OPM extension')
    expect(signalRadio(signals, radio, stockPack)).not.toContain('×')
  })
})
