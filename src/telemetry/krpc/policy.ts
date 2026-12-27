import type { ConnectionLoss, ObservationLimits } from '../provider'

/** Never forward a remote exception, payload or diagnostic string to the owner. */
export class InvalidTelemetry extends Error {
  readonly reason: ConnectionLoss

  constructor(reason: ConnectionLoss) {
    super(reason)
    this.reason = reason
  }
}

export function requireTelemetry(ok: unknown, failure: ConnectionLoss = 'invalid'): asserts ok {
  if (!ok) throw new InvalidTelemetry(failure)
}

export const clientName = 'KSP Mission Planner'
export const gameSocket = 'ws://127.0.0.1:50001/'
export const fixtureSocket = 'ws://127.0.0.1:50011/'

export function checkTarget(origin: string, url: string, fixture: boolean) {
  requireTelemetry((origin === 'http://127.0.0.1:4179' || origin === 'https://127.0.0.1:4180')
    && url === (fixture ? fixtureSocket : gameSocket), 'refused')
}

// Exact protocol names and arities, including the receiver on instance procedures.
// No numeric dispatch, callbacks, streams, server functions or mod calls.
export const procedures = {
  KRPC: { GetServices: 0, GetStatus: 0, get_GameScene: 0, get_GameStateLoads: 0, get_Paused: 0 },
  SpaceCenter: {
    get_UT: 0, get_Bodies: 0, get_Vessels: 0,
    CelestialBody_get_Name: 1, CelestialBody_get_EquatorialRadius: 1,
    CelestialBody_get_GravitationalParameter: 1, CelestialBody_get_Orbit: 1,
    CelestialBody_get_NonRotatingReferenceFrame: 1,
    CelestialBody_Position: 2, CelestialBody_Velocity: 2,
    Orbit_get_Body: 1, Orbit_get_SemiMajorAxis: 1, Orbit_get_Eccentricity: 1,
    Orbit_get_Inclination: 1, Orbit_get_LongitudeOfAscendingNode: 1,
    Orbit_get_ArgumentOfPeriapsis: 1, Orbit_get_MeanAnomalyAtEpoch: 1, Orbit_get_Epoch: 1,
    Orbit_static_ReferencePlaneDirection: 1, Orbit_static_ReferencePlaneNormal: 1,
    Vessel_get_Name: 1, Vessel_get_Loaded: 1, Vessel_get_Packed: 1,
    Vessel_get_Situation: 1, Vessel_get_Orbit: 1, Vessel_Position: 2, Vessel_Velocity: 2,
  },
} as const

export function checkRead(service: string, procedure: string, arity: number) {
  requireTelemetry(service === 'SpaceCenter' || service === 'KRPC', 'protocol')
  const allowed: Readonly<Record<string, number>> = procedures[service]
  requireTelemetry(Object.hasOwn(allowed, procedure) && allowed[procedure] === arity, 'protocol')
}

// Only the synthetic build can exercise the larger stress limits.
export const gameLimits: ObservationLimits = Object.freeze({ detailed: 10, analysis: 10, background: 50 })
export const fixtureLimits: ObservationLimits = Object.freeze({ detailed: 50, analysis: 25, background: 200 })
export const inventoryLimits = { complete: true, vesselLimit: 1000, bodyLimit: 256 } as const
export const discoveryBudget = 207 + inventoryLimits.vesselLimit * 6
export const batchBudget = (background: boolean, count: number) => background ? 14 + 4 * count : 46 + 19 * count
export const batchSoftLimitMs = 2500
