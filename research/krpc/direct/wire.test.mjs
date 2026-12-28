import assert from 'node:assert/strict'
import test from 'node:test'
import { create, toBinary } from '@bufbuild/protobuf'
import { MessageSchema, ServicesSchema } from '../node_modules/@krpc-org/krpc/src/schema/krpc_pb.js'
import { BinaryWriter } from '@bufbuild/protobuf/wire'
import { checkInventory, checkValue, guardProtocol, handleId } from './wire.ts'
import { preflightEnvelope, validateServices } from './services.ts'
import { checkRead, clientName } from '../../../src/telemetry/krpc/policy.ts'

const encode = (name, value) => toBinary(MessageSchema, create(MessageSchema, { content: { case: name, value } }))
const request = (call, id = 1n) => encode('request', { id, calls: [call] })
const hello = encode('connectionRequest', { protocolVersion: 2, clientName })
const response = fields => encode('connectionResponse',
  { clientIdentifier: new Uint8Array(16), protocolVersion: 2, ...fields }).buffer
const discovery = { service: 'KRPC', procedure: 'GetServices' }

test('rejects negotiation failures and unrequested traffic before SDK dispatch', () => {
  for (const [input, error] of [[response({ status: 5 }), /refused/], [response({ protocolVersion: 1 }), /protocol/],
    [response({ clientIdentifier: new Uint8Array() }), /protocol/], [encode('streamUpdate', {}).buffer, /protocol/],
    [new ArrayBuffer(65537), /protocol/], ['text', /protocol/]]) {
    const guard = guardProtocol(() => {})
    guard.send(hello)
    assert.throws(() => guard.receive(input), error)
    assert.equal(guard.count(), 0)
  }
})

test('permits one service negotiation and denies setters, streams, unreviewed calls and numeric dispatch', () => {
  const phases = []
  const guard = guardProtocol(phase => phases.push(phase))
  assert.throws(() => guard.send(request(discovery)))
  guard.send(hello)
  guard.receive(response({}))
  assert.deepEqual(phases, ['awaiting-approval', 'verifying'])
  for (const [service, procedure] of [
    ['KRPC', 'set_Paused'], ['KRPC', 'AddStream'], ['KRPC', 'Run'], ['KRPC', 'HoldTick'],
    ['SpaceCenter', 'WarpTo'], ['SpaceCenter', 'Load'], ['SpaceCenter', 'Vessel_set_Name'],
    ['SpaceCenter', 'Antenna_set_Deployed'], ['SpaceCenter', 'Control_ActivateNextStage'],
    ['Fixture', 'get_UT'], ['SpaceCenter', 'constructor'], ['__proto__', 'get_UT'],
  ]) {
    assert.throws(() => checkRead(service, procedure, 0), /protocol/)
    assert.throws(() => guard.send(request({ service, procedure })), /protocol/)
  }
  for (const invalid of [{ procedureId: 42 }, { serviceId: 42 }, { arguments: [{ position: 0 }] }]) {
    assert.throws(() => guard.send(request({ ...discovery, ...invalid })), /protocol/)
  }
  assert.throws(() => guard.send(encode('request', { id: 1n, calls: [discovery, discovery] })))
  guard.send(request(discovery))
  assert.throws(() => guard.send(request(discovery, 2n)))
  assert.throws(() => guard.receive(encode('response', { id: 9n }).buffer))
  assert.throws(() => guard.receive(encode('response', { id: 1n, results: [{ value: new Uint8Array() }] }).buffer))
  assert.equal(guard.count(), 1)
  guard.send(encode('disconnect', {}))
})

test('requires a bounded, complete service catalog with unambiguous declarations', () => {
  const krpc = { name: 'KRPC', procedures: [{ name: 'GetServices' }] }
  for (const services of [[], [krpc], [krpc, krpc], Array.from({ length: 65 }, (_, i) => ({ name: String(i) }))]) {
    assert.throws(() => validateServices(toBinary(ServicesSchema, create(ServicesSchema, { services }))),
      { reason: services.length > 64 ? 'metadata-limit' : 'signature' })
  }
  assert.throws(() => validateServices(new Uint8Array([255])), { reason: 'metadata' })
})

test('never increases the allowlist or dispatches work beyond a batch before negotiation', () => {
  const guard = guardProtocol(() => {})
  assert.throws(() => guard.beginBatch(100), /protocol/)
  guard.send(hello)
  guard.receive(response({}))
  guard.send(request(discovery))
  assert.equal(guard.peak(), 1)
  assert.throws(() => guard.beginBatch(7), /protocol/)
  assert.throws(() => guard.send(request({ service: 'SpaceCenter', procedure: 'Vessel_get_Parts' }, 2n)), /protocol/)
  assert.equal(guard.count(), 1)
})

for (const protocol of [2, 3]) {
  test('protocol ' + protocol + ' requires canonical, positive, exact-class handles', () => {
    const id = protocol === 2 ? [129, 1] : [8, 129, 1]
    assert.equal(handleId(Uint8Array.from(id), protocol), 129n)
    for (const bad of [[], [0], [8, 0], [128], [8, 128], [...id, 16, 1], [...id, 24, 1], [...id, ...id],
      [8, 129, 128, 0], [255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 1]]) {
      assert.throws(() => handleId(Uint8Array.from(bad), protocol))
    }
  })
}

test('collection decoding stops at the limit and rejects duplicate or malformed dictionary keys', () => {
  for (const vessels of [true, false]) {
    const size = vessels ? 1000 : 256
    const writer = new BinaryWriter()
    for (let i = 0; i <= size; ++i) {
      const key = new BinaryWriter().string('K' + i).finish()
      const item = new BinaryWriter().uint32(i + 1).finish()
      writer.uint32(10).bytes(vessels ? item : new BinaryWriter().uint32(10).bytes(key).uint32(18).bytes(item).finish())
    }
    let count = 0
    assert.throws(() => checkInventory(writer.finish(), vessels, () => BigInt(++count)), /inventory/)
    assert.equal(count, size)
  }
  for (const bytes of [[18, 0], [10, 1, 0], [10, 2, 10, 0]]) {
    assert.throws(() => checkInventory(Uint8Array.from(bytes), false, () => assert.fail()))
  }
})

test('large bootstrap frames have one result and opaque service bytes', () => {
  const part = { value: new Uint8Array(4096) }
  preflightEnvelope(encode('response', { id: 1n, results: [part] }))
  assert.throws(() => preflightEnvelope(encode('response', { id: 1n, results: [part, part] })), { reason: 'metadata-limit' })
})

for (const protocol of [2, 3]) {
  test('P' + protocol + ' bounds and checks the vector, period, spin, clock and state payloads before SDK decode', () => {
    const number = n => new BinaryWriter().double(n).finish()
    const tuple = values => values.reduce((w, n) => w.uint32(10).bytes(number(n)), new BinaryWriter()).finish()
    const valid = tuple([1, 0, -3])
    for (const name of ['Orbit_static_ReferencePlaneNormal', 'Vessel_Velocity', 'CelestialBody_Position']) {
      checkValue(name, valid, protocol)
      for (const bad of [tuple([1, 2, NaN]), tuple([1, 2, Infinity]), tuple([1, 2]), tuple([1, 2, 3, 4]),
        valid.with(0, 18), valid.with(1, 7)]) {
        assert.throws(() => checkValue(name, bad, protocol), /protocol/)
      }
    }
    for (const name of ['get_UT', 'Orbit_get_Period', 'CelestialBody_get_RotationalPeriod', 'Orbit_get_Epoch']) {
      checkValue(name, number(0), protocol)
      for (const bad of [number(NaN), number(Infinity), valid, valid.slice(0, 7)]) {
        assert.throws(() => checkValue(name, bad, protocol), /protocol/)
      }
    }
    checkValue('get_Paused', Uint8Array.of(1), protocol)
    assert.throws(() => checkValue('Vessel_get_Loaded', Uint8Array.of(2), protocol), /protocol/)
    assert.throws(() => checkValue('Vessel_get_Packed', Uint8Array.of(1, 0), protocol), /protocol/)
  })
}

test('scoped allowance binds body and vessel receivers on both protocols without counting caller hints', async () => {
  const { permittedReads } = await import('./wire.ts')
  const { resolveScope, intent } = await import('../../../src/telemetry/krpc/scope.ts')
  const bodies = [{ name: 'Sun', id: 'sun', parentId: null }, { name: 'Mun', id: 'm', parentId: 'sun' },
    { name: 'Onrefni', id: 'o', parentId: 'sun' }]
  const i = { bodies, vessels: [{ id: 'ship', parentId: 'm' }], configuration: { revision: 'new' } }
  for (const protocol of [2,3]) {
    const id = n => handleId((protocol === 3 ? new BinaryWriter().uint32(8) : new BinaryWriter()).uint64(n).finish(), protocol)
    const allowance = read => permittedReads(i, resolveScope(i, { ...read, calls: 9999, bodyCount: 123 }),
      new Map(bodies.map((b, n) => [b.name, id(n + 1)])), [id(4)])
    const batch = allowance(intent(i, 1, 'analysis', ['ship'], { kind: 'scoped', targets: [] }))
    assert.throws(() => batch.consume('CelestialBody_Position', id(3)), /protocol/)
    assert.throws(() => batch.consume('Vessel_Velocity', id(5)), /protocol/)
    batch.consume('CelestialBody_Velocity', id(2))
    assert.throws(() => batch.consume('CelestialBody_Velocity', id(2)), /protocol/)
    const clock = allowance(intent(i, 2, 'detailed', null))
    assert.throws(() => clock.consume('CelestialBody_Position', id(1)), /protocol/)
    assert.throws(() => clock.consume('Vessel_get_Name', id(4)), /protocol/)
    for (const name of ['get_GameScene', 'get_GameStateLoads', 'get_UT']) {
      clock.consume(name)
      clock.consume(name)
    }
    clock.consume('get_Paused')
    assert.ok(clock.empty())
  }
})

test('bad discovery never enables reads and exposes only stage, reason and bounded counts', () => {
  for (const [payload, stage, reason] of [
    [Uint8Array.of(10, 4), 'envelope', 'metadata'],
    [new Uint8Array(8388609), 'envelope', 'metadata-limit'],
    ...[Uint8Array.of(10, 4), new Uint8Array()].map((value, i) => [
      encode('response', { id: 1n, results: [{ value }] }), i ? 'declarations' : 'catalog', i ? 'signature' : 'metadata',
    ]),
  ]) {
    const guard = guardProtocol(() => {})
    guard.send(hello)
    guard.receive(response({}))
    guard.send(request(discovery))
    assert.throws(() => guard.receive(payload.buffer), error => error.reason === reason && error.issue.stage === stage)
    assert.throws(() => guard.send(request({ service: 'KRPC', procedure: 'GetStatus' }, 2n)))
    assert.equal(guard.count(), 1)
  }
})
