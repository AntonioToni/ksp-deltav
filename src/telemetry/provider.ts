import type { OrbitalElements, Vector3 } from '../types/orbital'

export const maxSelectedVessels = 5

/** Handles are meaningful only within one inventory. Names are display labels only. */
export interface Inventory {
  readonly sessionId: string
  /** Compatibility key confirmed by the provider for the active system. */
  readonly systemId: string
  readonly bodies: readonly {
    readonly id: string
    readonly name: string
    readonly parentId: string | null
    readonly referenceId?: string
    readonly radiusM?: number
    readonly gravitationalParameter?: number
    readonly orbit?: Readonly<OrbitalElements>
  }[]
  readonly vessels: readonly { readonly id: string; readonly name?: string; readonly parentId?: string }[]
  readonly capabilities: {
    readonly vesselPosition: boolean
    readonly velocity: boolean
    readonly bodyPosition?: boolean
    readonly maxVessels?: number
  }
  readonly discovery?: { readonly durationMs: number; readonly inventoryMs: number; readonly calls: number }
}

export interface ReferenceFrame {
  readonly originBodyId: string
  readonly orientation: string
  readonly handedness: 'left' | 'right'
  readonly rotating: boolean
  readonly basis?: { readonly direction: readonly number[]; readonly north: readonly number[] }
  readonly validation?: 'diagnostic'
}

export interface Position {
  readonly id: string
  readonly positionM: Readonly<Vector3>
  readonly velocityMps?: Readonly<Vector3>
  /** Independently measured in the non-rotating parent frame, converted to the same basis. */
  readonly parentFrame?: { readonly positionM: Readonly<Vector3>; readonly velocityMps: Readonly<Vector3> }
  readonly state?: { readonly parentId: string; readonly loaded: boolean; readonly packed: boolean; readonly situation: string }
}

export interface Residual {
  readonly id: string
  readonly positionM: number
  readonly velocityMps: number
  readonly limitM: number
  readonly limitMps: number
}

/** One UT bracket and one provider frame for the whole batch. No implied planner axes. */
export interface Observation {
  readonly sessionId: string
  readonly systemId: string
  readonly fromUT: number
  readonly utS: number
  readonly paused?: boolean
  readonly diagnostics?: { readonly durationMs: number; readonly calls: number; readonly residuals: readonly Residual[] }
  readonly positions?: {
    readonly frame: ReferenceFrame
    readonly bodies: readonly Position[]
    readonly vessel?: Position
    readonly vessels?: readonly Position[]
  }
}

export type ConnectionLoss = 'disconnected' | 'session-changed' | 'provider-error' | 'incompatible'
  | 'timeout' | 'refused' | 'protocol' | 'invalid' | 'ut-reversed' | 'skew' | 'frame' | 'inventory' | 'lost'
export type ConnectionPhase = 'awaiting-approval' | 'verifying'

/** One owner per provider. Resolve only validated reads, reject failed requests.
 * Disconnect releases resources and callbacks, including during discovery. */
export interface TelemetryProvider {
  readonly id: string
  readonly source: 'synthetic' | 'game'
  connect(onLoss: (reason: ConnectionLoss) => void, progress?: (phase: ConnectionPhase) => void): Promise<Inventory>
  observe(vesselId: string | null): Promise<Observation>
  /** Empty list requests body positions alone. observe(null) reads the clock. */
  observeGroup?(vesselIds: readonly string[]): Promise<Observation>
  disconnect(): void
}
