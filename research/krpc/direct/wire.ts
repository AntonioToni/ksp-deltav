import { resolveScope, type Intent } from '../../../src/telemetry/krpc/scope.ts'
import { fromBinary } from '@bufbuild/protobuf'
import { BinaryReader, BinaryWriter } from '@bufbuild/protobuf/wire'
// Envelopes and collections have identical field numbers on both protocols.
import { MessageSchema } from '../node_modules/@krpc-org/krpc/src/schema/krpc_pb.js'
import type { MetadataIssue } from '../../../src/telemetry/krpc/provider'
import { MetadataError, argumentClass, expectedResult, objectResult, preflightEnvelope, validateServices } from './services.ts'
import { profiles } from '../../../src/telemetry/krpc/profiles.ts'
import {
  discoveryBudget, discoveryCeiling, discoveryPrefix, fixtureLimits, gameLimits, inventoryLimits, maxInFlight,
  InvalidTelemetry, checkRead, checkTarget, clientName, requireTelemetry, stockBodyCount,
} from '../../../src/telemetry/krpc/policy.ts'
import type { ConnectionLoss, ConnectionPhase, Inventory } from '../../../src/telemetry/provider'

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

// The SDK's generic collection decoder allocates an array before returning
// its length and a Map would erase duplicate keys. Walk bounded slices first.
export function checkInventory(value: Uint8Array, vessels: boolean, register: (item: Uint8Array, key?: string) => bigint) {
  const max = vessels ? inventoryLimits.vesselLimit : inventoryLimits.bodyLimit
  const keys = new Set<string>()
  const objects = new Set<bigint>()
  const reader = new BinaryReader(value)
  while (reader.pos < value.length) {
    requireTelemetry(objects.size < max, 'inventory')
    requireTelemetry(reader.uint32() === 10, 'protocol')
    let item = reader.bytes()
    let name: string | undefined
    if (!vessels) {
      const entry = new BinaryReader(item)
      requireTelemetry(entry.uint32() === 10, 'protocol')
      const key = entry.bytes()
      requireTelemetry(key.length > 0 && key.length <= 257, 'inventory')
      const text = new BinaryReader(key)
      name = text.string()
      requireTelemetry(text.pos === key.length && !!name && !keys.has(name), 'inventory')
      keys.add(name)
      requireTelemetry(entry.uint32() === 18, 'protocol')
      const handle = entry.bytes()
      requireTelemetry(entry.pos === item.length, 'protocol')
      item = handle
    }
    const id = register(item, name)
    requireTelemetry(!objects.has(id), 'inventory')
    objects.add(id)
  }
  return objects.size
}

// The SDK intentionally ignores trailing tuple components from later
// servers. On these pinned releases only exactly three finite doubles are
// approved for vectors. Check this before its generic items array exists.
export function checkValue(name: string, value: Uint8Array, protocol: 2 | 3) {
  switch (expectedResult(name, protocol)) {
    case 'TUPLE<DOUBLE,DOUBLE,DOUBLE>': {
      requireTelemetry(value.length === 30, 'protocol')
      const reader = new BinaryReader(value)
      for (let i = 0; i < 3; i++) {
        requireTelemetry(reader.uint32() === 10 && reader.uint32() === 8 && Number.isFinite(reader.double()), 'protocol')
      }
      requireTelemetry(reader.pos === value.length, 'protocol')
      break
    }
    case 'DOUBLE':
      requireTelemetry(value.length === 8 && Number.isFinite(new BinaryReader(value).double()), 'protocol')
      break
    case 'BOOL':
      requireTelemetry(value.length === 1 && (value[0] === 0 || value[0] === 1), 'protocol')
      break
    case 'STRING':
      requireTelemetry(value.length <= (name === 'Vessel_get_Name' ? 1026 : 257), 'inventory')
      break
  }
}

function decodeEnvelope(bytes: Uint8Array, discovery: boolean) {
  try {
    preflightEnvelope(bytes, discovery)
    return fromBinary(MessageSchema, bytes)
  } catch (error) {
    if (!discovery) throw new InvalidTelemetry('protocol')
    if (error instanceof MetadataError) throw error
    throw new MetadataError('metadata', { stage: 'envelope', bytes: bytes.length })
  }
}

/** Additional validation around the SDK's own protocol checks. The SDK
 * emits named, single-call requests. No numeric service/procedure overrides. */
export function guardProtocol(progress: (phase: ConnectionPhase) => void, protocol: 2 | 3 = 2, limits = gameLimits) {
  let phase: 'new' | 'approval' | 'discovery' | 'reads' = 'new'
  let calls = 0
  let ceiling = discoveryPrefix
  let bodyCount = 0
  let vesselCount: number | undefined
  let verified = false
  // Only the Kerbin handle may supply the day. Each extension orbit
  // supplies one period during body verification, never during sampling.
  let kerbin: bigint | undefined
  let measuredDay = false
  const periods = new Set<bigint>()
  const bodyHandles = new Map<string, bigint>()
  const vesselHandles: bigint[] = []
  let allowance: ReturnType<typeof permittedReads> | undefined
  let batching = false
  let stopped = false
  let peak = 0
  let decodeMs = 0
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
    if (type) {
      if (type === 'CelestialBody') requireTelemetry(inventory.get(handleId(value, protocol)) === type, 'inventory')
      register(value, type)
    }
    if (!type) checkValue(name, value, protocol)
    if (name === 'get_Vessels' || name === 'get_Bodies') {
      const vessel = name === 'get_Vessels'
      const n = checkInventory(value, vessel, (item, key) => {
        const id = register(item, vessel ? 'Vessel' : 'CelestialBody')
        if (vessel) vesselHandles.push(id)
        else bodyHandles.set(key!, id)
        if (key === 'Kerbin') kerbin = id
        return id
      })
      if (!vessel) {
        bodyCount = n
        // Unknown graphs receive no follow-up allowance. Flight reports
        // a sanitized mismatch before requesting any more information.
        if (profiles.some(p => p.count === n)) ceiling = discoveryBudget(n, 0) - 3
      } else {
        vesselCount = n
        ceiling = discoveryBudget(bodyCount, n)
        requireTelemetry(ceiling <= discoveryCeiling, 'inventory')
      }
    }
  }
  function send(bytes: Uint8Array) {
    requireTelemetry(bytes instanceof Uint8Array && bytes.length <= 1024, 'protocol')
    const { content } = fromBinary(MessageSchema, bytes)
    if (content.case === 'disconnect') return
    requireTelemetry(!stopped, 'protocol')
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
      && calls < ceiling && outstanding.size < maxInFlight && call.arguments.every((a, i) => !a.isNull && a.position === i), 'protocol')
    checkRead(call.service, call.procedure, call.arguments.length)
    const discovery = call.service === 'KRPC' && call.procedure === 'GetServices'
    requireTelemetry(discovery ? phase === 'discovery' && calls === 0 : phase === 'reads', 'protocol')
    if (calls < discoveryPrefix) {
      requireTelemetry(call.procedure === ['GetServices', 'GetStatus', 'get_GameStateLoads', 'get_GameScene', 'get_Bodies'][calls], 'protocol')
    } else {
      requireTelemetry(!['GetStatus', 'get_Bodies'].includes(call.procedure), 'protocol')
    }
    if (call.procedure === 'get_Vessels') requireTelemetry(verified && vesselCount === undefined && !batching, 'protocol')
    if (call.procedure === 'get_UT') requireTelemetry(batching, 'protocol')
    call.arguments.forEach((arg, i) => {
      const object = handleId(arg.value, protocol)
      requireTelemetry((handles.get(object) ?? inventory.get(object)) === argumentClass(call.procedure, i), 'protocol')
      if (call.procedure === 'CelestialBody_get_RotationalPeriod') {
        requireTelemetry(!verified && bodyCount > stockBodyCount && !measuredDay && object === kerbin, 'protocol')
        measuredDay = true
      } else if (call.procedure === 'Orbit_get_Period') {
        requireTelemetry(!verified && bodyCount > stockBodyCount && periods.size < bodyCount - 1
          && !periods.has(object), 'protocol')
        periods.add(object)
      }
    })
    if (batching) allowance!.consume(call.procedure, call.arguments.length ? handleId(call.arguments[0]!.value, protocol) : undefined)
    outstanding.set(id, call.procedure)
    peak = Math.max(peak, outstanding.size)
    calls++
  }
  function receive(data: unknown) {
    requireTelemetry(data instanceof ArrayBuffer && (phase === 'discovery' || data.byteLength <= 65536), 'protocol')
    // Time only the guard's protobuf envelope decode. This is nested
    // inside RPC wall time. It excludes the separate official SDK decode.
    const before = performance.now()
    const bytes = new Uint8Array(data)
    const { content } = decodeEnvelope(bytes, phase === 'discovery')
    decodeMs += performance.now() - before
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
      if (result.isNull) throw new MetadataError('metadata', { stage: 'envelope', bytes: bytes.length })
      validateServices(result.value, protocol)
      phase = 'reads'
    } else checkResult(name, result.value, result.isNull)
  }
  function permitInventory(b: number) {
    requireTelemetry(!stopped && !verified && phase === 'reads' && !outstanding.size && b === bodyCount
      && profiles.some(p => p.count === b) && calls === discoveryBudget(b, 0) - 3, 'protocol')
    requireTelemetry(b === stockBodyCount || measuredDay && periods.size === b - 1, 'protocol')
    verified = true
    ceiling = calls + 1
  }
  function beginBatch(catalog: Inventory, request: Intent) {
    requireTelemetry(!stopped && verified && vesselCount !== undefined && (batching || calls === ceiling)
      && !outstanding.size && catalog.vessels.length === vesselCount && catalog.bodies.length === bodyCount, 'protocol')
    const scope = resolveScope(catalog, request, limits)
    allowance = permittedReads(catalog, scope, bodyHandles, vesselHandles)
    batching = true
    handles = new Map() // retain discovery identities, discard transient orbits and frames
    ceiling = calls + scope.calls
    peak = decodeMs = 0
  }
  function complete() {
    requireTelemetry(!outstanding.size && calls === ceiling && allowance?.empty(), 'protocol')
  }
  return { complete, send, receive, decoded: () => decodeMs, count: () => calls, permitInventory, beginBatch, peak: () => peak, stop: () => { stopped = true } }
}

// Dedicated worker only. The official SDK creates its own native WebSocket
// and has no socket factory. Never patch the application's global WebSocket.
export function guardWorkerSocket(fixture: boolean, protocol: 2 | 3, progress: (phase: ConnectionPhase) => void,
  fail: (reason: ConnectionLoss, metadata?: MetadataIssue) => void) {
  let closeSocket: (() => void) | undefined
  const guard = guardProtocol(progress, protocol, fixture ? fixtureLimits : gameLimits)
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
          fail(error instanceof InvalidTelemetry ? error.reason : 'protocol',
            error instanceof MetadataError ? error.issue : undefined)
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
  return { complete: guard.complete, decoded: guard.decoded, count: guard.count, permitInventory: guard.permitInventory, stop: guard.stop, beginBatch: guard.beginBatch, peak: guard.peak, close: () => closeSocket?.() }
}

// A multiset, since independent calls may share a wave. Check each body
// and craft receiver against the original wire inventory before sending.
// Orbit/frame handles are transient and remain subject to class checks.
export function permittedReads(inventory: Inventory, scope: ReturnType<typeof resolveScope>,
  bodies: ReadonlyMap<string, bigint>, vessels: readonly bigint[]) {
  const remaining = new Map<string, number>()
  const add = (name: string, n: number, receiver?: bigint) => {
    if (!n) return
    const key = name + (receiver ?? '')
    remaining.set(key, (remaining.get(key) ?? 0) + n)
  }
  add('get_GameScene', 2)
  add('get_GameStateLoads', 2)
  add('get_Paused', 1)
  add('get_UT', 2)
  const frame = 'CelestialBody_get_NonRotatingReferenceFrame'
  const background = scope.purpose === 'background'
  if (scope.measured.length) {
    for (const body of scope.measured) {
      const id = bodies.get(body.name)
      requireTelemetry(id, 'protocol')
      add('CelestialBody_Position', 1, id)
      add('CelestialBody_Velocity', 1, id)
      if (!body.parentId) add(frame, 1, id)
    }
    const n = scope.indices.length
    add('Orbit_static_ReferencePlaneDirection', 2 + (background ? 0 : n))
    add('Orbit_static_ReferencePlaneNormal', 2 + (background ? 0 : n))
    add('Orbit_get_Body', n * (background ? 1 : 2))
    for (const index of scope.indices) {
      const id = vessels[index]
      requireTelemetry(id, 'protocol')
      add('Vessel_get_Name', background ? 1 : 2, id)
      add('Vessel_get_Orbit', background ? 1 : 2, id)
      add('Vessel_Position', background ? 1 : 2, id)
      if (background) continue
      add('Vessel_Velocity', 2, id)
      for (const field of ['Loaded', 'Packed', 'Situation']) add('Vessel_get_' + field, 2, id)
      const parent = scope.measured.find(b => b.id === inventory.vessels[index]!.parentId)
      requireTelemetry(parent && bodies.has(parent.name), 'protocol')
      add(frame, 1, bodies.get(parent.name))
    }
  }
  requireTelemetry([...remaining.values()].reduce((a,b) => a + b, 0) === scope.calls, 'protocol')
  return {
    empty: () => !remaining.size,
    consume(name: string, receiver?: bigint) {
      const key = /^(Vessel|CelestialBody)_/.test(name) ? name + receiver : name
      const n = remaining.get(key)
      requireTelemetry(n, 'protocol')
      if (n === 1) remaining.delete(key)
      else remaining.set(key, n - 1)
    },
  }
}
