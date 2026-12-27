import assert from 'node:assert/strict'
import { create, fromBinary, toBinary } from '@bufbuild/protobuf'
import { BinaryReader, BinaryWriter } from '@bufbuild/protobuf/wire'
import * as p2 from '../../node_modules/@krpc-org/krpc/src/schema/krpc_pb.js'
import * as p3 from '../../node_modules/krpc-v3/src/schema/krpc_pb.js'
import { clientName } from '../../../../src/telemetry/krpc/policy.ts'
import { guardProtocol } from '../wire.ts'
import { validateServices } from '../services.ts'

// Read the actual catalog from the matched simulator. Replay corruptions
// entirely in memory. Only the handshake and GetServices reach the server.
export async function exerciseWire(page, protocol) {
  const { MessageSchema, ServicesSchema, ListSchema } = protocol === 2 ? p2 : p3
  const encode = (name, value) => toBinary(MessageSchema, create(MessageSchema, { content: { case: name, value } }))
  const hello = encode('connectionRequest', { clientName, protocolVersion: protocol })
  const discovery = encode('request', { id: 1n, calls: [{ service: 'KRPC', procedure: 'GetServices' }] })
  const replies = await page.evaluate(messages => new Promise((resolve, reject) => {
    const ws = new WebSocket('ws://127.0.0.1:50011/')
    const received = []
    const timeout = setTimeout(() => ws.close(), 15000)
    ws.binaryType = 'arraybuffer'
    ws.onclose = () => {
      clearTimeout(timeout)
      if (received.length === 2) resolve(received)
      else reject(Error('Missing synthetic metadata'))
    }
    function send() { ws.send(Uint8Array.from(messages[received.length])) }
    ws.onopen = send
    ws.onmessage = ({ data }) => {
      received.push([...new Uint8Array(data)])
      if (received.length === 2) ws.close()
      else send()
    }
  }), [[...hello], [...discovery]])
  const [approval, catalog] = replies.map(r => Uint8Array.from(r).buffer)
  const value = fromBinary(MessageSchema, new Uint8Array(catalog)).content.value.results[0].value
  const bytes = protocol === 2 ? value : new BinaryReader(value).bytes()
  validateServices(value, protocol)
  function reject(change) {
    const model = fromBinary(ServicesSchema, bytes)
    const sc = model.services.find(s => s.name === 'SpaceCenter')
    change(sc, sc.classes.find(c => c.name === 'Vessel'))
    const bad = toBinary(ServicesSchema, model)
    assert.throws(() => validateServices(protocol === 2 ? bad : new BinaryWriter().bytes(bad).finish(), protocol))
  }
  reject(sc => { sc.id = 0 })
  reject((sc, vessel) => sc.classes.push(vessel))
  reject((sc, vessel) => { vessel.id++ })
  reject(sc => { sc.enumerations[0].values[1].value = 0 })
  if (protocol === 2) {
    reject(sc => { sc.procedures[0].id = sc.procedures[1].id })
    reject(sc => { sc.procedures.find(p => p.name === 'get_UT').internal = true })
    reject(sc => { sc.procedures.find(p => p.name === 'Vessel_Position').parameters[1].type.name = 'Vessel' })
    reject(sc => { sc.procedures.find(p => p.name === 'get_UT').returnType.nullable = true })
  } else {
    const position = v => v.methods.find(m => m.name === 'Position')
    const name = v => v.properties.find(p => p.name === 'Name')
    reject((_, v) => { name(v).getter.id = 0 })
    reject((_, v) => { position(v).id = name(v).getter.id })
    reject((_, v) => { position(v).internal = true })
    reject((_, v) => { name(v).getter.procedure = 'Vessel_set_Name' })
    reject((_, v) => { name(v).setter = name(v).getter })
    reject((_, v) => { position(v).procedure = 'Vessel_Velocity' })
    reject((_, v) => { position(v).name = 'Fire' })
    reject((_, v) => { v.base = position(v).parameters[0].type })
    reject((_, v) => { position(v).parameters[0].type.serviceId++ })
    reject((_, v) => { position(v).returnType.types.pop() })
    reject((_, v) => { v.methods.push({ ...position(v), name: 'GetName', procedure: 'Vessel_SetName' }) })
    reject(sc => { sc.properties.find(p => p.name === 'Vessels').type.types[0].service = 'KRPC' })
    assert.throws(() => validateServices(Uint8Array.from([...value, 1]), protocol))
  }
  function negotiated() {
    const guard = guardProtocol(() => {}, protocol)
    guard.send(hello)
    guard.receive(approval)
    guard.send(discovery)
    guard.receive(catalog)
    return guard
  }
  const guard = negotiated()
  const call = (procedure, id = 2n, extra = {}) => encode('request', {
    id, calls: [{ service: 'SpaceCenter', procedure, ...extra }],
  })
  for (const [service, procedure] of [
    ['KRPC', 'get_Services'], ['KRPC', 'set_Paused'], ['KRPC', 'AddStream'], ['KRPC', 'RunFunction'],
    ['SpaceCenter', 'WarpTo'], ['SpaceCenter', 'Load'], ['SpaceCenter', 'Control_ActivateNextStage'],
    ['SpaceCenter', 'Vessel_set_Name'], ['Other', 'get_UT'],
  ]) assert.throws(() => guard.send(call(procedure, 2n, { service })))
  assert.throws(() => guard.send(call('get_UT', 2n, { procedureId: 7 })))
  assert.throws(() => guard.send(new Uint8Array(1025)))
  assert.throws(() => guard.receive(new ArrayBuffer(65537)))
  assert.throws(() => guard.send(discovery))
  const arg = value => ({ arguments: [{ value }] })
  const handle = protocol === 2 ? Uint8Array.of(1) : Uint8Array.of(8, 1)
  const vessels = items => encode('response', { id: 2n, results: [{ value: toBinary(ListSchema, create(ListSchema, { items })) }] }).buffer
  for (const items of [[handle, handle], [new Uint8Array()], [Uint8Array.of(8, 1, 16, 1, 24, 1)]]) {
    const bad = negotiated()
    bad.send(call('get_Vessels'))
    assert.throws(() => bad.receive(vessels(items)))
  }
  guard.send(call('get_Vessels'))
  guard.receive(vessels([handle]))
  assert.throws(() => guard.send(call('Orbit_get_Body', 3n, arg(handle))))
  guard.send(call('Vessel_get_Name', 3n, arg(handle)))
  for (let id = 4n; id <= 18n; id++) guard.send(call('get_UT', id))
  assert.equal(guard.peak(), 16)
  assert.throws(() => guard.send(call('get_UT', 19n)))
  const batch = negotiated()
  batch.beginBatch(1)
  batch.send(call('get_UT'))
  assert.throws(() => batch.send(call('get_UT', 3n)))
}
