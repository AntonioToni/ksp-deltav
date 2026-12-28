import { describe, expect, it, vi } from 'vitest'
import type { Inventory, MapObservation, Observation, TelemetryProvider } from './provider'
import { createTelemetry } from './session'

const vessels = Array.from({ length: 11 }, (_, i) => ({ id: 'v' + i, parentId: 'root', name: 'Same' }))
const ids = vessels.map(v => v.id)
const inventory: Inventory = {
  vessels, bodies: [{ id: 'root', name: 'Sun', parentId: null }],
  coverage: { complete: true, vesselLimit: 1000, bodyLimit: 256 },
  capabilities: { bodyPosition: true, velocity: true, vesselPosition: true, limits: { background: 11, detailed: 8, analysis: 6 } },
  sessionId: 'session', systemId: 'stock',
}
const vector = { x: 1, y: 0, z: 0 }
const frame = { originBodyId: 'root', orientation: 'D, D × N, N', handedness: 'right', validation: 'diagnostic',
  rotating: false, basis: { direction: [1, 0, 0], north: [0, 1, 0] } } as const
const stats = { calls: 50, durationMs: 180 }
const markers: MapObservation = {
  kind: 'background', systemId: 'stock', sessionId: 'session', frame, fromUT: 1, utS: 1.1,
  diagnostics: stats, markers: ids.map(id => ({ id, positionM: vector })),
}
const selected = ids.slice(0, 6)
const group: Observation = {
  kind: 'analysis', systemId: 'stock', sessionId: 'session', fromUT: 2, utS: 2.25,
  diagnostics: { ...stats, residuals: selected.map(id => ({ id, positionM: .1, velocityMps: 0, limitM: 10, limitMps: 1 })) },
  positions: {
    frame, bodies: [{ id: 'root', positionM: vector, velocityMps: vector }],
    vessels: selected.map(id => ({
      id, positionM: vector, velocityMps: vector, parentFrame: { positionM: vector, velocityMps: vector },
      state: { loaded: true, packed: false, situation: 'orbiting', parentId: 'root' },
    })),
  },
}

async function setup() {
  let ms = 0
  let deliver!: (value: Observation | MapObservation) => void
  const cancel = vi.fn()
  const provider: TelemetryProvider = {
    id: 'test', source: 'game', connect: async () => inventory, disconnect: vi.fn(),
    observe: async () => group, observeGroup: async () => group, cancelBatch: cancel,
    observeBatch: () => new Promise(resolve => { deliver = resolve }),
  }
  const owner = createTelemetry(provider, 'stock', 3000, () => ms)
  await owner.connect()
  return { owner, cancel, advance: (elapsed: number) => { ms += elapsed }, send: (data: Observation | MapObservation) => deliver(data) }
}

describe('telemetry group separation', () => {
  it('keeps independently aged display markers out of coherent inspections', async () => {
    const { owner, send, advance } = await setup()
    expect(owner.trackVessels(ids)).toBe(true)
    expect(owner.selectVessels(ids.slice(0, 9))).toBe(false)
    expect(owner.selectVessels(ids.slice(0, 7), 'analysis')).toBe(false)
    expect(owner.selectVessels(selected, 'analysis')).toBe(true)
    const map = owner.observeBackground()
    send(markers)
    await map
    expect(owner.readBackground()).toMatchObject({ status: 'fresh', observation: markers })
    expect(owner.readAnalysis()).toBeUndefined()
    advance(1000)
    const analysis = owner.observe()
    send(group)
    await analysis
    advance(2000)
    expect(owner.readBackground().status).toBe('stale')
    expect(owner.readBackground()).not.toHaveProperty('observation')
    expect(owner.readAnalysis()?.observation).toBe(group)
    advance(1000)
    expect(owner.readAnalysis()).toBeUndefined()
    advance(-1500)
    expect(owner.readBackground().status).toBe('stale')
    expect(owner.read().status).toBe('stale')
    expect(owner.readAnalysis()).toBeUndefined()
  })

  it('clears superseded A → B → A background reads and cancels for a new foreground request', async () => {
    const { owner, send, cancel } = await setup()
    owner.trackVessels(ids)
    const old = owner.observeBackground()
    owner.trackVessels(selected)
    owner.trackVessels(ids)
    send(markers)
    await old
    expect(owner.readBackground().status).toBe('waiting')
    const second = owner.observeBackground()
    owner.selectVessels(selected, 'analysis')
    expect(cancel).toHaveBeenCalledTimes(2)
    send({ ...markers, fromUT: 1.2, utS: 1.25 })
    await second
    expect(owner.readBackground().status).toBe('waiting')
    const current = owner.observe()
    send(group)
    await current
    expect(owner.readAnalysis()?.observation).toBe(group)
  })

  it.each([markers, { ...group, diagnostics: undefined }, { ...group, utS: 4 },
    { ...group, positions: { ...group.positions!, vessels: [] } }])('refuses mismatched, partial or uncertain analysis batches', async data => {
    const { owner, send } = await setup()
    owner.selectVessels(selected, 'analysis')
    const read = owner.observe()
    send(data)
    await read
    expect(owner.readAnalysis()).toBeUndefined()
    expect(owner.read().status).toBe('unavailable')
  })

  it.each([{ sessionId: 'save2' }, { systemId: 'rescaled' }, { frame: { ...frame, rotating: true } },
    { fromUT: 3 }, { markers: markers.markers.slice(1) }])('invalidates both channels on incompatible map data', async patch => {
    const { owner, send } = await setup()
    owner.trackVessels(ids)
    const read = owner.observeBackground()
    send({ ...markers, ...patch })
    await read
    expect(owner.readBackground().status).toBe('unavailable')
    expect(owner.read().status).toBe('unavailable')
  })
})
