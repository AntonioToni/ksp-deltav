import { fromBinary } from '@bufbuild/protobuf'
// The pinned client's own generated schema. Its public schema export is type-only.
import { MessageSchema, ServicesSchema, Type_TypeCode as Code, type Type } from '../node_modules/@krpc-org/krpc/src/schema/krpc_pb.js'
import { discoveryBudget, InvalidTelemetry, checkRead, checkTarget, clientName, procedures, requireTelemetry } from '../../../src/telemetry/krpc/policy.ts'
import type { ConnectionLoss, ConnectionPhase } from '../../../src/telemetry/provider'

function isHandle(type: Type | undefined, name: string) {
  return type?.code === Code.CLASS && type.service === 'SpaceCenter' && type.name === name
}

function resultType(name: string, type: Type) {
  switch (name) {
    case 'GetServices': return type.code === Code.SERVICES
    case 'GetStatus': return type.code === Code.STRUCT && type.service === 'KRPC' && type.name === 'ServerStatus'
    case 'get_GameStateLoads': return type.code === Code.UINT32
    case 'get_GameScene': return type.code === Code.ENUMERATION && type.service === 'KRPC' && type.name === 'GameScene'
    case 'Vessel_get_Situation': return type.code === Code.ENUMERATION && type.service === 'SpaceCenter' && type.name === 'VesselSituation'
    case 'get_Paused': case 'Vessel_get_Packed': case 'Vessel_get_Loaded': return type.code === Code.BOOL
    case 'CelestialBody_get_Name': case 'Vessel_get_Name': return type.code === Code.STRING
    case 'get_Bodies': return type.code === Code.DICTIONARY && type.types.length === 2
      && type.types[0]?.code === Code.STRING && isHandle(type.types[1], 'CelestialBody')
    case 'get_Vessels': return type.code === Code.LIST && type.types.length === 1 && isHandle(type.types[0], 'Vessel')
    case 'Orbit_get_Body': return isHandle(type, 'CelestialBody')
    case 'Vessel_get_Orbit': case 'CelestialBody_get_Orbit': return isHandle(type, 'Orbit')
    case 'CelestialBody_get_NonRotatingReferenceFrame': return isHandle(type, 'ReferenceFrame')
    case 'Orbit_static_ReferencePlaneDirection': case 'Orbit_static_ReferencePlaneNormal':
    case 'CelestialBody_Position': case 'CelestialBody_Velocity': case 'Vessel_Position': case 'Vessel_Velocity':
      return type.code === Code.TUPLE && type.types.length === 3 && type.types.every(member => member.code === Code.DOUBLE)
    default: return type.code === Code.DOUBLE
  }
}

export function validateServices(bytes: Uint8Array) {
  const { services } = fromBinary(ServicesSchema, bytes)
  requireTelemetry(services.length <= 64 && new Set(services.map(s => s.name)).size === services.length
    && services.reduce((n, s) => n + s.procedures.length, 0) <= 8192, 'protocol')
  for (const [service, reads] of Object.entries(procedures)) {
    const found = services.find(item => item.name === service)
    requireTelemetry(found, 'protocol')
    for (const [name, arity] of Object.entries(reads)) {
      const matches = found.procedures.filter(p => p.name === name)
      const method = matches[0]
      requireTelemetry(matches.length === 1 && method?.returnType && resultType(name, method.returnType)
        && method.parameters.length === arity && method.parameters.every((p, index) =>
          isHandle(p.type, index === 1 || name.includes('_static_') ? 'ReferenceFrame' : name.split('_')[0]!)), 'protocol')
    }
  }
}

/** Additional validation around the SDK's own protocol checks. The SDK
 * emits named, single-call requests. No numeric service/procedure overrides. */
export function guardProtocol(progress: (phase: ConnectionPhase) => void) {
  let phase: 'new' | 'approval' | 'discovery' | 'reads' = 'new'
  let calls = 0
  let ceiling = discoveryBudget
  let peak = 0
  const outstanding = new Set<bigint>()
  function send(bytes: Uint8Array) {
    requireTelemetry(bytes instanceof Uint8Array && bytes.length <= 1024, 'protocol')
    const { content } = fromBinary(MessageSchema, bytes)
    if (content.case === 'disconnect') return
    if (content.case === 'connectionRequest') {
      requireTelemetry(phase === 'new' && content.value.protocolVersion === 2
        && content.value.clientName === clientName, 'protocol')
      phase = 'approval'
      progress('awaiting-approval')
      return
    }
    requireTelemetry(content.case === 'request' && content.value.calls.length === 1, 'protocol')
    const call = content.value.calls[0]!
    const id = content.value.id
    requireTelemetry(!call.serviceId && !call.procedureId && id > 0n && !outstanding.has(id)
      && calls < ceiling && outstanding.size < 16 && call.arguments.every((a, i) => !a.isNull && a.position === i), 'protocol')
    checkRead(call.service, call.procedure, call.arguments.length)
    const discovery = call.service === 'KRPC' && call.procedure === 'GetServices'
    requireTelemetry(discovery ? phase === 'discovery' && calls === 0 : phase === 'reads', 'protocol')
    outstanding.add(id)
    peak = Math.max(peak, outstanding.size)
    calls++
  }
  function receive(data: unknown) {
    requireTelemetry(data instanceof ArrayBuffer && data.byteLength <= (phase === 'discovery' ? 8 * 1024 * 1024 : 65536), 'protocol')
    const { content } = fromBinary(MessageSchema, new Uint8Array(data))
    if (content.case === 'disconnect') return
    if (content.case === 'connectionResponse') {
      requireTelemetry(phase === 'approval', 'protocol')
      if (content.value.status === 5) requireTelemetry(false, 'refused')
      requireTelemetry(content.value.status === 0 && content.value.protocolVersion === 2
        && content.value.clientIdentifier.length === 16, 'protocol')
      phase = 'discovery'
      progress('verifying')
      return
    }
    requireTelemetry(content.case === 'response' && outstanding.delete(content.value.id), 'protocol')
    if (phase === 'discovery') {
      const result = content.value.results[0]
      requireTelemetry(result && !result.error && !content.value.error && content.value.results.length === 1, 'protocol')
      validateServices(result.value)
      phase = 'reads'
    }
  }
  function beginBatch(limit: number) {
    requireTelemetry(phase === 'reads' && !outstanding.size && Number.isSafeInteger(limit) && limit > 0, 'protocol')
    ceiling = calls + limit
    peak = 0
  }
  return { send, receive, count: () => calls, beginBatch, peak: () => peak }
}

// Dedicated worker only. The official SDK creates its own native WebSocket
// and has no socket factory. Never patch the application's global WebSocket.
export function guardWorkerSocket(fixture: boolean, progress: (phase: ConnectionPhase) => void,
  fail: (reason: ConnectionLoss) => void) {
  let closeSocket: (() => void) | undefined
  const guard = guardProtocol(progress)
  self.WebSocket = class extends WebSocket {
    constructor(url: string | URL) {
      requireTelemetry(!closeSocket && typeof url === 'string', 'protocol')
      checkTarget(location.origin, url, fixture)
      super(url)
      closeSocket = () => this.close()
      this.addEventListener('message', event => {
        try {
          guard.receive(event.data)
        } catch (error) {
          event.stopImmediatePropagation()
          fail(error instanceof InvalidTelemetry ? error.reason : 'protocol')
        }
      })
      this.addEventListener('close', () => fail('lost'))
    }
    override send(data: string | BufferSource | Blob) {
      requireTelemetry(data instanceof Uint8Array, 'protocol')
      guard.send(data)
      super.send(data)
    }
  }
  return { count: guard.count, beginBatch: guard.beginBatch, peak: guard.peak, close: () => closeSocket?.() }
}
