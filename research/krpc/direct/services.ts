import { fromBinary, ScalarType, type DescMessage } from '@bufbuild/protobuf'
import { BinaryReader } from '@bufbuild/protobuf/wire'
// The SDK exports these generated schemas as types only. Common Type codes
// are unchanged. SERVICES (204) exists only in protocol 2.
import * as v2 from '../node_modules/@krpc-org/krpc/src/schema/krpc_pb.js'
import * as v3 from '../node_modules/krpc-v3/src/schema/krpc_pb.js'
import type { MetadataIssue } from '../../../src/telemetry/krpc/provider'
import { InvalidTelemetry, procedures, requireTelemetry } from '../../../src/telemetry/krpc/policy.ts'

const Code = v2.Type_TypeCode
type Type = v2.Type | v3.Type
type Service = v2.Service | v3.Service
type Member = {
  id: number
  internal?: boolean
  wire: string
  expected: string
  owner?: string
  kind?: 'getter' | 'setter' | 'method' | 'static'
  receiver?: string
  parameters: (v2.Parameter | v3.Parameter)[]
  result?: Type
}

function check(ok: unknown): asserts ok {
  requireTelemetry(ok, 'protocol')
}

// In v3 the SDK derives JS member keys from name, but dispatches the
// independent procedure string. Bind BOTH to their owner and member kind.
function members(service: Service): Member[] {
  if (!('properties' in service)) {
    return service.procedures.map(p => ({ id: p.id, internal: p.internal, wire: p.name, expected: p.name, parameters: p.parameters, result: p.returnType }))
  }
  // The v3 bootstrap call is internal and hard-coded by connect(). The
  // public Services property (get_Services) is a different, forbidden RPC.
  const all: Member[] = []
  function collect(methods: v3.Procedure[], properties: v3.Property[], owner?: string, statics = false) {
    const prefix = owner ? owner + (statics ? '_static_' : '_') : ''
    const receiver = statics ? undefined : owner
    for (const p of methods) {
      all.push({ id: p.id, internal: p.internal, wire: p.procedure, expected: prefix + p.name, owner, kind: statics ? 'static' : 'method', receiver, parameters: p.parameters, result: p.returnType })
    }
    for (const p of properties) {
      if (p.getter) all.push({ id: p.getter.id, wire: p.getter.procedure, owner, kind: 'getter', expected: prefix + 'get_' + p.name, receiver,
        parameters: [], result: p.type })
      // A setter must never be an alias of a reviewed read.
      if (p.setter) all.push({ id: p.setter.id, wire: p.setter.procedure, owner, kind: 'setter', expected: prefix + 'set_' + p.name, receiver, parameters: [] })
    }
  }
  collect(service.procedures, service.properties)
  for (const cls of service.classes) {
    if (service.name === 'SpaceCenter' && ['CelestialBody', 'Vessel', 'Orbit', 'ReferenceFrame'].includes(cls.name)) {
      check(!cls.base)
    }
    collect(cls.methods, cls.properties, cls.name)
    collect(cls.staticMethods, [], cls.name, true)
  }
  return all
}

export function argumentClass(name: string, index: number) {
  return index === 1 || name.includes('_static_') ? 'ReferenceFrame' : name.split('_')[0]!
}

export function objectResult(name: string) {
  switch (name) {
    case 'Orbit_get_Body': return 'CelestialBody'
    case 'Vessel_get_Orbit': case 'CelestialBody_get_Orbit': return 'Orbit'
    case 'CelestialBody_get_NonRotatingReferenceFrame': return 'ReferenceFrame'
  }
}

export function expectedResult(name: string, protocol: 2 | 3) {
  switch (name) {
    case 'GetServices': return protocol === 2 ? 'SERVICES' : 'BYTES'
    case 'GetStatus': return 'KRPC.ServerStatus'
    case 'get_GameStateLoads': return 'UINT32'
    case 'get_GameScene': return 'KRPC.GameScene'
    case 'Vessel_get_Situation': return 'SpaceCenter.VesselSituation'
    case 'get_Paused': case 'Vessel_get_Packed': case 'Vessel_get_Loaded': return 'BOOL'
    case 'CelestialBody_get_Name': case 'Vessel_get_Name': return 'STRING'
    case 'get_Bodies': return 'DICTIONARY<STRING,SpaceCenter.CelestialBody>'
    case 'get_Vessels': return 'LIST<SpaceCenter.Vessel>'
    case 'Orbit_static_ReferencePlaneDirection': case 'Orbit_static_ReferencePlaneNormal':
    case 'CelestialBody_Position': case 'CelestialBody_Velocity': case 'Vessel_Position': case 'Vessel_Velocity':
      return 'TUPLE<DOUBLE,DOUBLE,DOUBLE>'
    case 'Orbit_get_Period': case 'CelestialBody_get_RotationalPeriod':
    case 'get_UT': case 'CelestialBody_get_EquatorialRadius': case 'CelestialBody_get_GravitationalParameter':
    case 'Orbit_get_SemiMajorAxis': case 'Orbit_get_Eccentricity': case 'Orbit_get_Inclination':
    case 'Orbit_get_LongitudeOfAscendingNode': case 'Orbit_get_ArgumentOfPeriapsis':
    case 'Orbit_get_MeanAnomalyAtEpoch': case 'Orbit_get_Epoch': return 'DOUBLE'
    default:
      check(objectResult(name))
      return 'SpaceCenter.' + objectResult(name) + (name === 'CelestialBody_get_Orbit' ? '?' : '')
  }
}

function unique(rows: readonly { name: string; id: number }[]) {
  check(rows.every(r => r.id > 0) && new Set(rows.map(r => r.name.toLowerCase())).size === rows.length
    && new Set(rows.map(r => r.id)).size === rows.length)
}

export const maxDiscoveryBytes = 8 * 1024 * 1024

export class MetadataError extends InvalidTelemetry {
  readonly issue: MetadataIssue

  constructor(reason: 'metadata' | 'metadata-limit' | 'signature', issue: MetadataIssue) {
    super(reason)
    this.issue = issue
  }
}

// Reject a length or enum varint that would wrap to a smaller uint32.
function unsigned(reader: BinaryReader, data: Uint8Array) {
  const start = reader.pos
  const n = reader.uint32()
  const size = reader.pos - start
  check(size < 5 || size === 5 && data[reader.pos - 1]! <= 15)
  return n
}

function slice(reader: BinaryReader, data: Uint8Array) {
  const n = unsigned(reader, data)
  check(n <= reader.len - reader.pos)
  const start = reader.pos
  reader.pos += n
  return data.subarray(start, reader.pos)
}

// Count before constructing the generated graph. The tag pays for one
// element, even for an empty string. Preserve the additional byte charge
// for packed scene lists, including non-minimal varints.
function preflight(bytes: Uint8Array, root: DescMessage) {
  let fields = 0, services = 0, methods = 0, results = 0
  const issue = (): MetadataIssue => root === v2.MessageSchema
    ? { stage: 'envelope', bytes: bytes.length }
    : { stage: 'catalog', bytes: bytes.length, fields, services, methods }
  function limit(ok: boolean) {
    if (!ok) throw new MetadataError('metadata-limit', issue())
  }
  limit(bytes.length <= maxDiscoveryBytes)
  function visit(data: Uint8Array, schema: DescMessage, depth: number) {
    limit(depth <= 16)
    const reader = new BinaryReader(data)
    while (reader.pos < data.length) {
      limit(++fields <= 262144)
      const [tag, wire] = reader.tag()
      const field = schema.fields.find(f => f.number === tag)
      check(field && (wire === 0 || wire === 2))
      if (field.message) {
        check(wire === 2)
        if (field.message.name === 'Service') limit(++services <= 64)
        if (field.message.name === 'ProcedureResult') limit(++results <= 1)
        if (field.message.name === 'Procedure' || field.message.name === 'Accessor') limit(++methods <= 8192)
        visit(slice(reader, data), field.message, depth + 1)
      } else if (field.enum) {
        if (wire === 0) check(Object.hasOwn(field.enum.value, unsigned(reader, data)))
        else {
          check(field.fieldKind === 'list' && field.listKind === 'enum')
          const payload = slice(reader, data)
          const packed = new BinaryReader(payload)
          fields += packed.len
          limit(fields <= 262144)
          while (packed.pos < packed.len) check(Object.hasOwn(field.enum.value, unsigned(packed, payload)))
        }
      } else if (field.scalar === ScalarType.STRING || field.scalar === ScalarType.BYTES) {
        check(wire === 2)
        // P3 ModRequirement.mods is a repeated string. Neither catalog
        // declares repeated bytes. Only a declared bytes field is opaque.
        const value = slice(reader, data)
        if (field.fieldKind === 'list' && field.scalar === ScalarType.STRING) utf8.decode(value)
      } else {
        check(wire === 0 && field.fieldKind === 'scalar' && (field.scalar === ScalarType.UINT32
          || field.scalar === ScalarType.INT32 || field.scalar === ScalarType.UINT64 || field.scalar === ScalarType.BOOL))
        reader.skip(wire)
      }
    }
  }
  try {
    visit(bytes, root, 0)
  } catch (error) {
    if (error instanceof MetadataError) throw error
    throw new MetadataError('metadata', issue())
  }
  return { fields, services, methods }
}
const utf8 = new TextDecoder('utf-8', { fatal: true })

export function preflightEnvelope(bytes: Uint8Array, discovery = false) {
  if (discovery || bytes.length > 1024) preflight(bytes, v2.MessageSchema)
}

export function preflightCatalog(data: Uint8Array, protocol: 2 | 3) {
  return preflight(data, protocol === 2 ? v2.ServicesSchema : v3.ServicesSchema)
}

export function validateServices(bytes: Uint8Array, protocol: 2 | 3 = 2) {
  let issue: MetadataIssue = { stage: 'catalog', bytes: bytes.length }
  let services: Service[]
  try {
    let data = bytes
    if (protocol === 3) {
      const reader = new BinaryReader(bytes)
      data = slice(reader, bytes)
      check(reader.pos === bytes.length)
    }
    issue = { stage: 'catalog', bytes: data.length, ...preflightCatalog(data, protocol) }
    services = protocol === 2
      ? fromBinary(v2.ServicesSchema, data).services : fromBinary(v3.ServicesSchema, data).services
  } catch (error) {
    if (error instanceof MetadataError) throw error
    throw new MetadataError('metadata', issue)
  }
  try {
    validateSignatures(services, protocol)
  } catch {
    throw new MetadataError('signature', { ...issue, stage: 'declarations' })
  }
}

function validateSignatures(services: Service[], protocol: 2 | 3) {
  check(services.length <= 64)
  unique(services)
  function signature(t?: Type, depth = 0): string {
    check(t && depth <= 1)
    const suffix = t.nullable ? '?' : ''
    if (t.code === Code.CLASS || t.code === Code.STRUCT || t.code === Code.ENUMERATION) {
      const service = services.find(s => s.name === t.service)
      check(service && service.id === t.serviceId && !t.types.length)
      const expectedCode = ['GameScene', 'VesselSituation'].includes(t.name) ? Code.ENUMERATION
        : t.name.startsWith('Server') ? Code.STRUCT : Code.CLASS
      check(t.code === expectedCode)
      const definitions = t.code === Code.CLASS ? service.classes
        : t.code === Code.STRUCT ? service.structs : service.enumerations
      check(definitions.some(d => d.name === t.name && d.id === t.id))
      return t.service + '.' + t.name + suffix
    }
    check(!t.service && !t.name && !t.id && !t.serviceId)
    return Code[t.code] + (t.types.length ? '<' + t.types.map(x => signature(x, depth + 1)).join(',') + '>' : '') + suffix
  }

  let total = 0
  for (const service of services) {
    const methods = members(service)
    total += methods.length
    check(total <= 8192)
    if (service.name !== 'KRPC' && service.name !== 'SpaceCenter') continue
    // Both server scanners assign nonzero, distinct IDs within a service.
    // The guard still disallows every numeric dispatch.
    check(methods.every(m => m.id > 0) && new Set(methods.map(m => m.id)).size === methods.length)
    unique([...service.classes, ...service.structs, ...service.enumerations])
    const core = service.name === 'KRPC'
    const enumeration = service.enumerations.find(e => e.name === (core ? 'GameScene' : 'VesselSituation'))
    const labels = core ? ['SpaceCenter', 'Flight', 'TrackingStation', 'EditorVAB', 'EditorSPH', 'MissionBuilder',
      'AstronautComplex', 'MissionControl', 'ResearchAndDevelopment', 'Administration']
      : ['PreLaunch', 'Orbiting', 'SubOrbital', 'Escaping', 'Flying', 'Landed', 'Splashed', 'Docked']
    check(enumeration?.values.length === labels.length
      && labels.every((name, value) => enumeration.values.some(e => e.name === name && e.value === value)))
    if (core) {
      const fields = service.structs.find(s => s.name === 'ServerStatus')?.fields
      check(fields?.length === 4 && fields[0]?.name === 'Version' && signature(fields[0].type) === 'STRING'
        && fields[1]?.name === 'ProtocolVersion' && signature(fields[1].type) === 'UINT32'
        && fields[2]?.name === 'Settings' && signature(fields[2].type) === 'KRPC.ServerSettings'
        && fields[3]?.name === 'Statistics' && signature(fields[3].type) === 'KRPC.ServerStatistics')
    }
    for (const [name, arity] of Object.entries(procedures[service.name])) {
      const key = (n: string) => (name === 'GetServices' ? n : n.replaceAll('_', '')).toLowerCase()
      const matches = methods.filter(m => m.wire === name || key(m.expected) === key(name))
      const m = matches[0]
      check(matches.length === 1 && m?.wire === name && m.expected === name)
      check(!!m.internal === (protocol === 3 && name === 'GetServices'))
      if (protocol === 3) {
        const owner = arity ? name.split('_')[0] : undefined
        const kind = name.includes('get_') ? 'getter' : name.includes('_static_') ? 'static' : 'method'
        check(m.owner === owner && m.kind === kind)
      }
      const offset = m.receiver ? 1 : 0
      check((!m.receiver || m.receiver === argumentClass(name, 0)) && offset + m.parameters.length === arity
        && m.parameters.every((p, i) => !p.hasDefaultValue && !p.defaultValueIsNull && !p.defaultValue.length
          && signature(p.type) === 'SpaceCenter.' + argumentClass(name, i + offset))
        && signature(m.result) === expectedResult(name, protocol))
    }
  }
  check(Object.keys(procedures).every(name => services.some(s => s.name === name)))
}
