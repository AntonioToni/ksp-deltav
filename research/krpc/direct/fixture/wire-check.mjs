import { intent } from '../../../../src/telemetry/krpc/scope.ts'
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
export async function readCatalog(page, protocol) {
  const { MessageSchema } = protocol === 2 ? p2 : p3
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
      // Keep Playwright's serialization bounded for the large synthetic case.
      const bytes = new Uint8Array(data)
      let binary = ''
      for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
      received.push(btoa(binary))
      if (received.length === 2) ws.close()
      else send()
    }
  }), [[...hello], [...discovery]])
  const [approval, catalog] = replies.map(r => Uint8Array.from(Buffer.from(r, 'base64')).buffer)
  const value = fromBinary(MessageSchema, new Uint8Array(catalog)).content.value.results[0].value
  const bytes = protocol === 2 ? value : new BinaryReader(value).bytes()
  return { hello, approval, discovery, catalog, value, bytes, encode }
}

export async function exerciseWire(page, protocol) {
  const { ServicesSchema, ListSchema, DictionarySchema } = protocol === 2 ? p2 : p3
  const { hello, approval, discovery, catalog, value, bytes, encode } = await readCatalog(page, protocol)
  validateServices(value, protocol)
  // Add only synthetic metadata to the released, known-good declarations.
  if (protocol === 3) {
    for (const [member, mods] of [
      [(_, v) => v.methods.find(m => m.name === 'Position'), ['SyntheticLens']],
      [(_, v) => v.properties.find(p => p.name === 'Name').getter, ['SyntheticLens', 'SyntheticPanel']],
      [sc => sc.properties.find(p => p.name === 'UT').getter, ['SyntheticTimer']],
    ]) {
      const model = fromBinary(ServicesSchema, bytes)
      const sc = model.services.find(s => s.name === 'SpaceCenter')
      const target = member(sc, sc.classes.find(c => c.name === 'Vessel'))
      target.requiredMods.push(create(p3.ModRequirementSchema, { mods }))
      const changed = new BinaryWriter().bytes(toBinary(ServicesSchema, model)).finish()
      validateServices(changed, protocol)
    }
  }
  function reject(change) {
    const model = fromBinary(ServicesSchema, bytes)
    const sc = model.services.find(s => s.name === 'SpaceCenter')
    change(sc, sc.classes.find(c => c.name === 'Vessel'))
    const bad = toBinary(ServicesSchema, model)
    assert.throws(() => validateServices(protocol === 2 ? bad : new BinaryWriter().bytes(bad).finish(), protocol))
  }
  reject(sc => { sc.id = 0 })
  const vectorMethod = (sc, vessel) => protocol === 2 ? sc.procedures.find(p => p.name === 'Vessel_Position')
    : vessel.methods.find(p => p.name === 'Position')
  reject((sc, vessel) => { sc.procedures = Array(8193).fill(vectorMethod(sc, vessel)) })
  reject((sc, vessel) => {
    const method = vectorMethod(sc, vessel)
    let type = method.returnType
    for (let i = 0; i < 24; ++i) type = { ...type, types: [type] }
    method.returnType = type
  })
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
  for (const [owner, label] of [['Orbit', 'Period'], ['CelestialBody', 'RotationalPeriod']]) {
    const member = sc => protocol === 2 ? sc.procedures.find(p => p.name === owner + '_get_' + label)
      : sc.classes.find(c => c.name === owner).properties.find(p => p.name === label)
    reject(sc => { (protocol === 2 ? member(sc).returnType : member(sc).type).nullable = true })
    reject(sc => {
      if (protocol === 2) member(sc).parameters[0].type.name = 'Vessel'
      else member(sc).getter.procedure = owner + '_set_' + label
    })
    reject(sc => {
      if (protocol === 2) member(sc).parameters.pop()
      else member(sc).type.code = p3.Type_TypeCode.FLOAT
    })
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
  assert.throws(() => guard.send(call('get_Vessels')))
  assert.throws(() => guard.send(call('get_UT')))
  assert.throws(() => guard.permitInventory(17))
  assert.throws(() => guard.beginBatch('detailed', null))

  const handleOf = n => protocol === 2 ? Uint8Array.of(n) : Uint8Array.of(8, n)
  const entries = Array.from({ length: 17 }, (_, i) =>
    ({ key: new BinaryWriter().string('name' + i).finish(), value: handleOf(i + 2) }))
  const reply = (id, value) => encode('response', { id, results: [{ value }] }).buffer
  // In-memory wire replay. Simulate the exact discovery counter without
  // asking a server for any additional calls. Only the flight verifier can
  // open the inventory gate in the real worker.
  function prefix(rows = entries) {
    const g = negotiated()
    for (const [i, name] of ['GetStatus', 'get_GameStateLoads', 'get_GameScene'].entries()) {
      g.send(call(name, BigInt(i + 2), { service: 'KRPC' }))
      g.receive(reply(BigInt(i + 2), new Uint8Array()))
    }
    g.send(call('get_Bodies', 5n))
    g.receive(reply(5n, toBinary(DictionarySchema, create(DictionarySchema, { entries: rows }))))
    return g
  }
  assert.throws(() => prefix([entries[0], { ...entries[1], key: entries[0].key }]))
  assert.throws(() => prefix([entries[0], { ...entries[1], value: entries[0].value }]))
  const unknown = prefix(entries.slice(1))
  assert.throws(() => unknown.send(call('CelestialBody_get_Name', 6n, arg(entries[0].value))))
  assert.throws(() => unknown.permitInventory(16))
  const extension = prefix(Array.from({ length: 65 }, (_, i) =>
    ({ key: new BinaryWriter().string(i === 0 ? 'Kerbin' : 'b' + i).finish(), value: handleOf(i + 2) })))
  const day = 'CelestialBody_get_RotationalPeriod'
  assert.throws(() => extension.send(call(day, 6n, arg(handleOf(3)))))
  extension.send(call(day, 6n, arg(handleOf(2))))
  extension.receive(reply(6n, new BinaryWriter().double(21549.425183090).finish()))
  assert.throws(() => extension.send(call(day, 7n, arg(handleOf(2)))))
  extension.send(call('CelestialBody_get_Orbit', 7n, arg(handleOf(2))))
  extension.receive(reply(7n, handleOf(100)))
  const period = id => call('Orbit_get_Period', id, arg(handleOf(100)))
  extension.send(period(8n))
  assert.throws(() => extension.send(period(9n)))
  extension.receive(reply(8n, new BinaryWriter().double(9203545).finish()))
  assert.throws(() => extension.send(period(9n)))
  // Filling the counter with legal getters cannot replace missing periods.
  for (let id = 9n; id <= 845n; ++id) {
    extension.send(call('CelestialBody_get_Name', id, arg(handleOf(2))))
    extension.receive(reply(id, new BinaryWriter().string('Kerbin').finish()))
  }
  assert.throws(() => extension.permitInventory(65))
  const stock = prefix()
  assert.throws(() => stock.send(call('CelestialBody_get_RotationalPeriod', 6n, arg(entries[0].value))))
  assert.throws(() => stock.send(call('get_Vessels', 6n)))
  assert.throws(() => stock.permitInventory(17))
  function inventory(items) {
    const g = prefix()
    for (let id = 6n; id <= 204n; ++id) {
      g.send(call('CelestialBody_get_Name', id, arg(entries[0].value)))
      g.receive(reply(id, Uint8Array.of(1, 65)))
    }
    assert.throws(() => g.send(call('get_Vessels', 205n)))
    g.permitInventory(17)
    assert.throws(() => g.permitInventory(17))
    g.send(call('get_Vessels', 205n))
    g.receive(reply(205n, toBinary(ListSchema, create(ListSchema, { items }))))
    return g
  }
  for (const items of [[handle, handle], [new Uint8Array()], [Uint8Array.of(8, 1, 16, 1, 24, 1)]]) {
    assert.throws(() => inventory(items))
  }
  const busy = inventory(Array.from({ length: 3 }, (_, i) => handleOf(i + 50)))
  assert.throws(() => busy.send(call('Orbit_get_Body', 206n, arg(handleOf(50)))))
  for (let id = 206n; id < 222n; id++) busy.send(call('Vessel_get_Name', id, arg(handleOf(50))))
  assert.equal(busy.peak(), 16)
  assert.throws(() => busy.send(call('Vessel_get_Name', 222n, arg(handleOf(50)))))
  const batch = inventory([])
  for (const [index, name] of ['get_GameStateLoads', 'get_GameScene'].entries()) {
    const id = BigInt(index + 206)
    batch.send(call(name, id, { service: 'KRPC' }))
    batch.receive(reply(id, Uint8Array.of(1)))
  }
  const inventoryProof = { configuration: { revision: 'checked' }, sessionId: 'current', systemId: 'stock',
    bodies: entries, vessels: [] }
  assert.throws(() => batch.beginBatch(inventoryProof, intent(inventoryProof, 1, 'analysis', ['missing'])))
  batch.beginBatch(inventoryProof, intent(inventoryProof, 1, 'detailed', null))
  batch.send(call('get_UT', 208n))
  batch.send(call('get_UT', 209n))
  assert.throws(() => batch.send(call('get_UT', 210n)))
  assert.throws(() => batch.send(call('CelestialBody_get_Name', 210n, arg(entries[0].value))))
  for (const [index, name] of ['get_GameStateLoads', 'get_GameScene', 'get_Paused', 'get_GameStateLoads', 'get_GameScene'].entries()) {
    batch.send(call(name, BigInt(210 + index), { service: 'KRPC' }))
  }
  assert.throws(() => batch.send(call('get_UT', 215n)))
  stock.stop()
  assert.throws(() => stock.send(call('CelestialBody_get_Name', 6n, arg(entries[0].value))))
}
