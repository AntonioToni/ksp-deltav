import { fromBinary } from '@bufbuild/protobuf'
import { BinaryReader, BinaryWriter } from '@bufbuild/protobuf/wire'
// Envelopes and collections have identical field numbers on both protocols.
import { MessageSchema, DictionarySchema, ListSchema } from '../node_modules/@krpc-org/krpc/src/schema/krpc_pb.js'
import { argumentClass, objectResult, validateServices } from './services.ts'
import { discoveryBudget, inventoryLimits, InvalidTelemetry, checkRead, checkTarget, clientName, requireTelemetry } from '../../../src/telemetry/krpc/policy.ts'
import type { ConnectionLoss, ConnectionPhase } from '../../../src/telemetry/provider'

// Protocol 2 carries a bare uint64. Protocol 3 sends Object { id }
// for exact declared classes. None of our reads accepts derived objects.
// Require canonical bytes, excluding class overrides, extra fields and aliases.
export function handleId(value: Uint8Array, protocol: 2 | 3) {
  const reader = new BinaryReader(value)
  if (protocol === 3) requireTelemetry(reader.uint32() === 8, 'protocol')
  const id = BigInt(reader.uint64())
  const canonical = new BinaryWriter().uint64(id).finish()
  const offset = protocol === 3 ? 1 : 0
  requireTelemetry(id > 0n && value.length === canonical.length + offset
    && canonical.every((b, i) => value[i + offset] === b), 'protocol')
  return id
}

/** Additional validation around the SDK's own protocol checks. The SDK
 * emits named, single-call requests. No numeric service/procedure overrides. */
export function guardProtocol(progress: (phase: ConnectionPhase) => void, protocol: 2 | 3 = 2) {
  let phase: 'new' | 'approval' | 'discovery' | 'reads' = 'new'
  let calls = 0
  let ceiling = discoveryBudget
  let peak = 0
  const outstanding = new Map<bigint, string>()
  const inventory = new Map<bigint, string>()
  let handles = inventory
  function register(value: Uint8Array, name: string) {
    const id = handleId(value, protocol)
    const previous = handles.get(id) ?? inventory.get(id)
    requireTelemetry(!previous || previous === name, 'protocol')
    handles.set(id, name)
    return id
  }
  function checkResult(name: string, value: Uint8Array, isNull: boolean) {
    if (isNull) return requireTelemetry(name === 'CelestialBody_get_Orbit' && !value.length, 'protocol')
    const type = objectResult(name)
    if (type) register(value, type)
    if (name === 'get_Vessels' || name === 'get_Bodies') {
      const vessel = name === 'get_Vessels'
      const items = vessel ? fromBinary(ListSchema, value).items : fromBinary(DictionarySchema, value).entries.map(e => e.value)
      requireTelemetry(items.length <= (vessel ? inventoryLimits.vesselLimit : inventoryLimits.bodyLimit), 'inventory')
      requireTelemetry(new Set(items.map(item => register(item, vessel ? 'Vessel' : 'CelestialBody'))).size === items.length, 'inventory')
    }
  }
  function send(bytes: Uint8Array) {
    requireTelemetry(bytes instanceof Uint8Array && bytes.length <= 1024, 'protocol')
    const { content } = fromBinary(MessageSchema, bytes)
    if (content.case === 'disconnect') return
    if (content.case === 'connectionRequest') {
      requireTelemetry(phase === 'new' && content.value.protocolVersion === protocol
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
    call.arguments.forEach((arg, i) => {
      const object = handleId(arg.value, protocol)
      requireTelemetry((handles.get(object) ?? inventory.get(object)) === argumentClass(call.procedure, i), 'protocol')
    })
    outstanding.set(id, call.procedure)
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
      requireTelemetry(content.value.status === 0 && content.value.protocolVersion === protocol
        && content.value.clientIdentifier.length === 16, 'protocol')
      phase = 'discovery'
      progress('verifying')
      return
    }
    requireTelemetry(content.case === 'response', 'protocol')
    const name = outstanding.get(content.value.id)
    const result = content.value.results[0]
    requireTelemetry(name && outstanding.delete(content.value.id) && result && !result.error
      && !content.value.error && content.value.results.length === 1, 'protocol')
    if (phase === 'discovery') {
      requireTelemetry(!result.isNull, 'protocol')
      validateServices(result.value, protocol)
      phase = 'reads'
    } else checkResult(name, result.value, result.isNull)
  }
  function beginBatch(limit: number) {
    requireTelemetry(phase === 'reads' && !outstanding.size && Number.isSafeInteger(limit) && limit > 0, 'protocol')
    handles = new Map() // retain discovery identities, discard transient orbits and frames
    ceiling = calls + limit
    peak = 0
  }
  return { send, receive, count: () => calls, beginBatch, peak: () => peak }
}

// Dedicated worker only. The official SDK creates its own native WebSocket
// and has no socket factory. Never patch the application's global WebSocket.
export function guardWorkerSocket(fixture: boolean, protocol: 2 | 3, progress: (phase: ConnectionPhase) => void,
  fail: (reason: ConnectionLoss) => void) {
  let closeSocket: (() => void) | undefined
  const guard = guardProtocol(progress, protocol)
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
