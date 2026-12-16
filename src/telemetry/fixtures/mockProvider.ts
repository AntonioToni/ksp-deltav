import type { ConnectionLoss, Inventory, Observation, TelemetryProvider } from '../provider'

/** Synthetic Stock subset. Vectors are arbitrary fixtures, unrelated to flight measurements. */
const stock: Inventory = {
  systemId: 'stock', sessionId: 'mock-save-1',
  bodies: [
    { id: 'sun', name: 'Kerbol', parentId: null },
    { id: 'home', name: 'Kerbin', parentId: 'sun' },
    { id: 'moon', name: 'Mun', parentId: 'home' },
  ],
  vessels: [{ id: '7', name: 'Synthetic relay' }, { id: '8', name: 'Synthetic relay' }],
  capabilities: { vesselPosition: true, velocity: true },
}

interface PendingRead {
  deliver(utS: number, patch?: Partial<Observation>): void
  fail(): void
}

export function createMockProvider(overrides: Partial<Inventory> = {}) {
  const inventory = structuredClone({ ...stock, ...overrides })
  let loss: ((reason: ConnectionLoss) => void) | undefined
  let pending: PendingRead | undefined
  const provider: TelemetryProvider = {
    id: 'mock-stock', source: 'synthetic',
    async connect(onLoss) {
      loss = onLoss
      return inventory
    },
    disconnect() {
      loss = undefined
      pending = undefined
    },
    observe(vesselId) {
      return new Promise((resolve, reject) => {
        if (!loss || pending) throw new Error('No available mock connection')
        const request: PendingRead = {
          deliver(utS, patch) {
            if (pending === request) pending = undefined
            resolve({
              sessionId: inventory.sessionId, systemId: inventory.systemId, fromUT: utS, utS,
              positions: {
                frame: { originBodyId: 'home', orientation: 'synthetic equatorial', handedness: 'left', rotating: false },
                bodies: [{ id: 'moon', positionM: { x: 12_000_000, y: 0, z: 0 } }],
                vessel: vesselId === null ? undefined : {
                  id: vesselId, positionM: { x: 750_000, y: 0, z: vesselId === '7' ? 0 : 100 },
                  velocityMps: inventory.capabilities.velocity ? { x: 0, y: 0, z: 2_000 } : undefined,
                },
              },
              ...patch,
            })
          },
          fail() {
            if (pending === request) pending = undefined
            reject(new Error('Synthetic read failure'))
          },
        }
        pending = request
      })
    },
  }
  return {
    provider,
    get pending() {
      if (!pending) throw new Error('Start an observation first')
      return pending
    },
    get onLoss() { return loss },
  }
}
