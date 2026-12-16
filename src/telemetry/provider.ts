import type { Vector3 } from '../types/orbital'

/** Opaque provider handles scoped to this inventory. Names are display labels only. */
export interface Inventory {
  readonly sessionId: string
  /** Compatibility key confirmed by the provider for the active system. */
  readonly systemId: string
  readonly bodies: readonly { readonly id: string; readonly name: string; readonly parentId: string | null }[]
  readonly vessels: readonly { readonly id: string; readonly name?: string }[]
  readonly capabilities: { readonly vesselPosition: boolean; readonly velocity: boolean }
}

export interface ReferenceFrame {
  readonly originBodyId: string
  readonly orientation: string
  readonly handedness: 'left' | 'right'
  readonly rotating: boolean
}

export interface Position {
  readonly id: string
  readonly positionM: Readonly<Vector3>
  readonly velocityMps?: Readonly<Vector3>
}

/** One UT bracket and one provider frame for the whole batch. No implied planner axes. */
export interface Observation {
  readonly sessionId: string
  readonly systemId: string
  readonly fromUT: number
  readonly utS: number
  readonly positions?: {
    readonly frame: ReferenceFrame
    readonly bodies: readonly Position[]
    readonly vessel?: Position
  }
}

export type ConnectionLoss = 'disconnected' | 'session-changed' | 'provider-error'

/** One owner per provider. Resolve only validated reads, reject failed requests.
 * Disconnect releases resources and callbacks, including during discovery. */
export interface TelemetryProvider {
  readonly id: string
  readonly source: 'synthetic' | 'game'
  connect(onLoss: (reason: ConnectionLoss) => void): Promise<Inventory>
  observe(vesselId: string | null): Promise<Observation>
  disconnect(): void
}
