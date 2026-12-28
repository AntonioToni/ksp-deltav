import type { Measurement } from './krpc/measurement'
import type { Intent } from './krpc/scope'
import type { OrbitalElements, Vector3 } from '../types/orbital'

export type GroupMode = 'detailed' | 'analysis' | 'background'
export type ObservationLimits = Readonly<Record<GroupMode, number>>
export type TimingPhase = 'dispatch' | 'flight' | 'opening' | 'axes' | 'identity' | 'bodies' | 'vessels'
  | 'markers' | 'closing' | 'validation' | 'decode' | 'delivery' | 'render' | 'schedule'
export type Timings = Partial<Record<TimingPhase, number>>
export type BatchStats = {
  readonly durationMs: number
  readonly calls: number
  readonly peak?: number
  readonly timings?: Readonly<Timings>
}

// Cancellation before the closing read has no completed bracket. Never
// manufacture a timestamp or treat a partly drained batch as a rejection.
export class BatchCancelled extends Error {
  readonly lastUT?: number
  constructor(lastUT?: number) {
    super('cancelled')
    this.lastUT = lastUT
  }
}
export interface Rejection extends BatchStats {
  readonly measurement?: Measurement
  readonly sessionId?: string
  readonly systemId?: string
  readonly reason: 'cancelled' | 'duration' | 'skew'
  readonly fromUT: number
  readonly utS: number
}

/** A checked bracket can be unusable without losing the connection. */
export class GroupUnavailable extends Error {
  readonly report: Rejection
  constructor(report: Rejection) {
    super(report.reason)
    this.report = report
  }
}

export interface VesselState {
  readonly parentId: string
  readonly loaded: boolean
  readonly packed: boolean
  readonly situation: string
}

/** Handles are meaningful only within one inventory. Names are display labels only. */
export interface Inventory {
  readonly sessionId: string
  /** Compatibility key confirmed by the provider for the active system. */
  readonly systemId: string
  /** Direct adapters bind the independently checked configuration and frame to this connection. */
  readonly configuration?: {
    readonly revision: string
    readonly rotationS?: number
    readonly basis: { readonly direction: readonly number[]; readonly north: readonly number[] }
  }
  readonly calendar?: 'kerbin' | 'earth'
  readonly bodies: readonly {
    readonly id: string
    readonly name: string
    readonly parentId: string | null
    readonly referenceId?: string
    readonly radiusM?: number
    readonly gravitationalParameter?: number
    readonly orbit?: Readonly<OrbitalElements>
  }[]
  readonly vessels: readonly {
    readonly id: string
    readonly name?: string
    readonly parentId?: string
    readonly atDiscovery?: Omit<VesselState, 'situation'> & { readonly situation?: string }
  }[]
  /** Only a fully enumerated inventory may be published. */
  readonly coverage?: { complete: true; vesselLimit: number; bodyLimit: number }
  readonly capabilities: {
    readonly vesselPosition: boolean
    readonly velocity: boolean
    readonly bodyPosition?: boolean
    readonly maxVessels?: number
    readonly limits?: ObservationLimits
  }
  readonly discovery?: BatchStats & { readonly inventoryMs: number; readonly serverVersion?: string; readonly protocol?: 2 | 3 }
}

export interface ReferenceFrame {
  readonly systemId?: string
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
  readonly state?: VesselState
}

export interface Residual {
  readonly id: string
  readonly positionM: number
  readonly velocityMps: number
  readonly limitM: number
  readonly limitMps: number
}

/** One UT bracket and one provider frame for the whole batch. No implied planner axes. */
interface Bracket {
  readonly measurement?: Measurement
  readonly sessionId: string
  readonly systemId: string
  readonly fromUT: number
  readonly utS: number
  readonly paused?: boolean
}

/** Display only. Markers have a bracket, never a shared instant or a trajectory. */
export interface MapObservation extends Bracket {
  readonly kind: 'background'
  readonly frame: ReferenceFrame
  readonly markers: readonly Pick<Position, 'id' | 'positionM'>[]
  readonly diagnostics: BatchStats
}

export interface Observation extends Bracket {
  readonly kind?: 'detailed' | 'analysis' | 'clock' | 'bodies'
  readonly diagnostics?: BatchStats & { readonly residuals: readonly Residual[] }
  readonly positions?: {
    readonly frame: ReferenceFrame
    readonly bodies: readonly Position[]
    readonly vessel?: Position
    readonly vessels?: readonly Position[]
  }
}

export type ConnectionLoss = 'disconnected' | 'session-changed' | 'provider-error' | 'incompatible'
  | 'metadata' | 'metadata-limit' | 'signature'
  | 'timeout' | 'refused' | 'protocol' | 'invalid' | 'ut-reversed' | 'skew' | 'frame' | 'inventory' | 'lost'
export type ConnectionPhase = 'awaiting-approval' | 'verifying'

/** One owner per provider. Resolve only validated reads, reject failed requests.
 * Disconnect releases resources and callbacks, including during discovery. */
export interface TelemetryProvider {
  readonly id: string
  readonly source: 'synthetic' | 'game'
  connect(onLoss: (reason: ConnectionLoss) => void, progress?: (phase: ConnectionPhase) => void, expectedSystemId?: string): Promise<Inventory>
  observe(vesselId: string | null): Promise<Observation>
  /** Empty list requests body positions alone. observe(null) reads the clock. */
  observeGroup?(vesselIds: readonly string[]): Promise<Observation>
  observeBatch?(mode: 'analysis' | 'background', vesselIds: readonly string[]): Promise<Observation | MapObservation>
  observeIntent?(request: Intent): Promise<Observation | MapObservation>
  cancelBatch?(): void
  disconnect(): void
}
