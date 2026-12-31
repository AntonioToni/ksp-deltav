// Structural subset implemented by both official clients. Opaque frame
// references, SDK object caches and methods live only in one worker.
export type Frame = object
type Vector = [number, number, number]
interface Located {
  getName(): Promise<string>
  position(frame: Frame): Promise<Vector>
  velocity(frame: Frame): Promise<Vector>
}
interface Orbit {
  getBody(): Promise<Body>
  getSemiMajorAxis(): Promise<number>
  getEccentricity(): Promise<number>
  getInclination(): Promise<number>
  getLongitudeOfAscendingNode(): Promise<number>
  getArgumentOfPeriapsis(): Promise<number>
  getMeanAnomalyAtEpoch(): Promise<number>
  getPeriod(): Promise<number>
  getEpoch(): Promise<number>
}
export interface Body extends Located {
  getRotationalPeriod(): Promise<number>
  getEquatorialRadius(): Promise<number>
  getGravitationalParameter(): Promise<number>
  getOrbit(): Promise<Orbit | null>
  getNonRotatingReferenceFrame(): Promise<Frame>
}
export interface Vessel extends Located {
  getOrbit(): Promise<Orbit>
  getLoaded(): Promise<boolean>
  getPacked(): Promise<boolean>
  getSituation(): Promise<{ name: string }>
}
export interface Connection {
  close(): Promise<void>
  krpc: {
    getStatus(): Promise<{ version: string; protocolVersion: number }>
    getGameStateLoads(): Promise<number>
    getGameScene(): Promise<{ name: string }>
    getPaused(): Promise<boolean>
  }
  spaceCenter: {
    getUT(): Promise<number>
    getBodies(): Promise<Map<string, Body>>
    getVessels(): Promise<Vessel[]>
    Orbit: {
      referencePlaneDirection(frame: Frame): Promise<Vector>
      referencePlaneNormal(frame: Frame): Promise<Vector>
    }
  }
}
export type Connect = (options: { address: string; port: number; name: string; handshakeTimeout: number }) => Promise<Connection>
