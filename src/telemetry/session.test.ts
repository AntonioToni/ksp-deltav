import { describe, expect, it, vi } from 'vitest'
import { readCampaignTime, type CampaignClock } from '../utils/campaignTime'
import { createMockProvider } from './fixtures/mockProvider'
import type { Inventory, Observation } from './provider'
import { createTelemetry } from './session'

function fixture(inventory?: Partial<Inventory>) {
  let ms = 100
  const mock = createMockProvider(inventory)
  const telemetry = createTelemetry(mock.provider, 'stock', 500, () => ms)
  const live: CampaignClock = { source: 'live', read: telemetry.read }
  async function deliver(utS: number, patch?: Partial<Observation>) {
    const read = telemetry.observe()
    mock.pending.deliver(utS, patch)
    await read
    return telemetry.read()
  }
  return { ...telemetry, mock, deliver, clock: () => readCampaignTime(live), advance: (elapsed: number) => { ms += elapsed } }
}

describe('transient telemetry', () => {
  it('requires explicit discovery and scopes duplicate names and framed positions to one synthetic session', async () => {
    const t = fixture()
    expect(t.clock()).toEqual({ source: 'live', status: 'disconnected' })
    await t.observe()
    expect(t.mock.onLoss).toBeUndefined()
    const connecting = t.connect()
    expect(t.clock().status).toBe('connecting')
    await connecting
    expect(t.read()).toMatchObject({ status: 'waiting', session: {
      providerId: 'mock-stock', source: 'synthetic', sessionId: 'mock-save-1', systemId: 'stock',
      bodies: [{ name: 'Kerbol' }, { name: 'Kerbin' }, { name: 'Mun', parentId: 'home' }],
      vessels: [{ id: '7', name: 'Synthetic relay' }, { id: '8', name: 'Synthetic relay' }],
    } })
    expect(t.clock()).not.toHaveProperty('utS')
    expect(t.selectVessel('Synthetic relay')).toBe(false)
    expect(t.selectVessel('8')).toBe(true)
    const result = await t.deliver(-0.25)
    expect(result).toMatchObject({ status: 'fresh', ageMs: 0, observation: { utS: -0.25, positions: {
      frame: { originBodyId: 'home', orientation: 'synthetic equatorial', handedness: 'left', rotating: false },
      bodies: [{ id: 'moon', positionM: { x: 12_000_000 } }],
      vessel: { id: '8', positionM: { x: 750_000, z: 100 }, velocityMps: { z: 2000 } },
    } } })
    expect(t.clock()).toMatchObject({ source: 'live', session: { source: 'synthetic' }, utS: -0.25 })
    expect(t.clock()).not.toHaveProperty('observation')
  })

  it('ages from request start, hides stale samples and accepts pause, zero and warp without extrapolation', async () => {
    const t = fixture()
    await t.connect()
    t.selectVessel('7')
    const slow = t.observe()
    t.advance(499)
    t.mock.pending.deliver(0)
    await slow
    expect(t.clock()).toMatchObject({ status: 'fresh', utS: 0, ageMs: 499 })
    t.advance(1)
    expect(t.clock()).toMatchObject({ status: 'stale', ageMs: 500 })
    expect(t.clock()).not.toHaveProperty('utS')
    expect(t.read()).not.toHaveProperty('observation')
    await t.deliver(0)
    t.advance(200)
    expect(t.clock()).toMatchObject({ status: 'fresh', utS: 0, ageMs: 200 })
    await t.deliver(1.125)
    await t.deliver(1e10, { fromUT: 1.125 })
    expect(t.clock()).toMatchObject({ status: 'fresh', utS: 1e10 })
    const delayed = t.observe()
    t.advance(501)
    t.mock.pending.deliver(1e10)
    await delayed
    expect(t.read().status).toBe('stale')
  })

  it.each([
    ['invalid', NaN, {}],
    ['invalid', 12, { fromUT: Infinity }],
    ['ut-reversed', 9, {}],
    ['ut-reversed', 14, { fromUT: 15 }],
    ['ut-reversed', 14, { fromUT: 9 }],
    ['session-changed', 100, { sessionId: 'different-save' }],
    ['incompatible', 100, { systemId: 'rescaled' }],
  ] as const)('ends the session on %s at UT %s with %j', async (reason, utS, patch) => {
    const t = fixture()
    await t.connect()
    await t.deliver(10)
    t.selectVessel('8')
    expect(await t.deliver(utS, patch)).toEqual({ status: 'unavailable', reason })
    expect(t.mock.onLoss).toBeUndefined()
    await t.observe()
    expect(t.clock()).not.toHaveProperty('utS')
    await t.connect()
    expect(t.read().status).toBe('waiting')
    expect(await t.deliver(0)).toMatchObject({ status: 'fresh', observation: { positions: { vessel: undefined } } })
  })

  it.each(['position', 'velocity', 'origin', 'selection', 'body'])('rejects invalid %s without retaining earlier data', async problem => {
    const t = fixture()
    await t.connect()
    t.selectVessel('7')
    const first = await t.deliver(12)
    if (first.status !== 'fresh') throw new Error('Missing fixture')
    const { frame, bodies, vessel } = first.observation.positions!
    const positions = {
      frame: { ...frame, originBodyId: problem === 'origin' ? 'missing' : 'home' },
      bodies: problem === 'body' ? [{ ...bodies[0]!, id: 'unknown' }] : bodies,
      vessel: {
        id: problem === 'selection' ? '8' : '7',
        positionM: { ...vessel!.positionM, x: problem === 'position' ? NaN : 1 },
        velocityMps: { ...vessel!.velocityMps!, z: problem === 'velocity' ? Infinity : 1 },
      },
    }
    expect(await t.deliver(13, { positions })).toEqual({ status: 'unavailable', reason: 'invalid' })
  })

  it('bounds reads and invalidates a superseded selection even when the same handle is reselected', async () => {
    const t = fixture()
    const observe = vi.spyOn(t.mock.provider, 'observe')
    await t.connect()
    t.selectVessel('7')
    const reading = t.observe()
    await t.observe()
    expect(observe).toHaveBeenCalledOnce()
    t.selectVessel('8')
    t.selectVessel('7')
    t.mock.pending.deliver(42)
    await reading
    expect(t.read().status).toBe('waiting')
    expect(await t.deliver(43)).toMatchObject({ status: 'fresh', observation: { positions: { vessel: { id: '7' } } } })
  })

  it('ignores late discovery, loss callbacks and reads across disconnect and reconnect', async () => {
    const t = fixture()
    const opening = t.connect()
    t.disconnect()
    await opening
    expect(t.read()).toEqual({ status: 'disconnected' })
    await t.connect()
    const old = await t.deliver(10)
    if (old.status !== 'fresh') throw new Error('Missing fixture')
    const lost = t.mock.onLoss!
    const reading = t.observe()
    const late = t.mock.pending
    lost('session-changed')
    expect(t.read()).toEqual({ status: 'unavailable', reason: 'session-changed' })
    await t.connect()
    const current = await t.deliver(0)
    if (current.status !== 'fresh') throw new Error('Missing fixture')
    expect(current.session.connectionId).not.toBe(old.session.connectionId)
    late.deliver(999)
    lost('disconnected')
    await reading
    expect(t.read()).toEqual(current)
    t.disconnect()
    expect(t.mock.onLoss).toBeUndefined()
    expect(t.read()).toEqual({ status: 'disconnected' })
  })

  it('allows UT-only observations without inventing unsupported positions or velocity', async () => {
    const t = fixture({ capabilities: { vesselPosition: false, velocity: false } })
    await t.connect()
    expect(t.selectVessel('7')).toBe(false)
    expect(await t.deliver(1, { positions: undefined })).toMatchObject({ status: 'fresh', observation: { utS: 1, positions: undefined } })
  })

  it('rejects an incompatible inventory and handles discovery and observation failures without retrying', async () => {
    const other = fixture({ systemId: 'rss' })
    await other.connect()
    expect(other.read()).toEqual({ status: 'unavailable', reason: 'incompatible' })
    const t = fixture()
    vi.spyOn(t.mock.provider, 'connect').mockRejectedValueOnce(new Error('refused'))
    await t.connect()
    expect(t.read()).toEqual({ status: 'unavailable', reason: 'provider-error' })
    await t.connect()
    await t.deliver(10)
    const reading = t.observe()
    t.mock.pending.fail()
    await reading
    expect(t.read()).toEqual({ status: 'unavailable', reason: 'provider-error' })
    expect(t.mock.onLoss).toBeUndefined()
  })
})
