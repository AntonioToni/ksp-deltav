import test from 'node:test'
import assert from 'node:assert/strict'
import { create, toBinary } from '@bufbuild/protobuf'
import { BinaryWriter } from '@bufbuild/protobuf/wire'
import * as p2 from '../node_modules/@krpc-org/krpc/src/schema/krpc_pb.js'
import * as p3 from '../node_modules/krpc-v3/src/schema/krpc_pb.js'
import { maxDiscoveryBytes, preflightCatalog, validateServices } from './services.ts'

const field = (tag, data) => new BinaryWriter().uint32(8 * tag + 2).bytes(data).finish()
const catalog = (schema, service) => toBinary(schema.ServicesSchema, create(schema.ServicesSchema, { services: [service] }))
const mods = data => field(1, field(3, field(7, field(12, data))))

test('P3 nested methods and property accessors each charge every schema string once', () => {
  const count = values => preflightCatalog(catalog(p3, { classes: [{
    methods: [{ requiredMods: [{ mods: values }] }],
    properties: [{ getter: { requiredMods: [{ mods: values }] }, setter: { requiredMods: [{ mods: values }] } }],
  }] }), 3)
  const base = count([])
  assert.equal(base.methods, 3)
  assert.equal(count(['SyntheticLens']).fields, base.fields + 3)
  assert.equal(count(['', 'SyntheticLens', 'Δ']).fields, base.fields + 9)
  assert.throws(() => preflightCatalog(mods(field(1, Uint8Array.of(1))), 2))
  for (const bad of [[8,1], [10], [10,2,65], [10,1,255], [10,128,128,128,128,16]]) {
    assert.throws(() => preflightCatalog(mods(Uint8Array.from(bad)), 3))
  }
  assert.throws(() => validateServices(Uint8Array.of(1, 0, 0), 3))
})

test('zero-byte string elements exhaust the same field budget as nonempty elements', () => {
  const bytes = new Uint8Array((262144 - 4 + 1) * 2)
  for (let i = 0; i < bytes.length; i += 2) bytes[i] = 10
  assert.equal(preflightCatalog(mods(bytes.subarray(2)), 3).fields, 262144)
  assert.throws(() => preflightCatalog(mods(bytes), 3))
})

for (const [protocol, schema, tag] of [[2,p2,2],[3,p3,12]]) {
  const check = bytes => preflightCatalog(bytes, protocol)
  const procedure = data => field(1, field(tag, data))
  test('P' + protocol + ' validates packed and unpacked scenes without treating bytes as a list', () => {
    assert.equal(check(procedure(Uint8Array.of(48,0,48,1))).fields, 4)
    assert.equal(check(procedure(Uint8Array.of(50,2,0,1))).fields, 5)
    assert.equal(check(procedure(Uint8Array.of(50,2,129,0))).fields, 5)
    for (const bad of [[48,99],[50,1,99],[50,1,128],[50,2,1],[50,5,129,128,128,128,16],[8,0],[74,0]]) {
      assert.throws(() => check(procedure(Uint8Array.from(bad))))
    }
    assert.equal(check(catalog(schema, { procedures: [{ gameScenes:[0,1],
      parameters: [{ defaultValue: Uint8Array.of(255,255) }] }] })).methods, 1)
  })
  test('P' + protocol + ' enforces byte, depth, service and member boundaries before decoding', () => {
    const limit = field(1, field(6, new Uint8Array(maxDiscoveryBytes - 10)))
    assert.equal(limit.length, maxDiscoveryBytes)
    check(limit)
    assert.throws(() => check(field(1, field(6, new Uint8Array(maxDiscoveryBytes - 9)))))
    const many = (bytes, n) => Buffer.concat(Array(n).fill(bytes))
    assert.equal(check(many(field(1, new Uint8Array()), 64)).services, 64)
    assert.throws(() => check(many(field(1, new Uint8Array()), 65)))
    const member = protocol === 2 ? field(tag, new Uint8Array()) : field(11, field(4, new Uint8Array()))
    assert.equal(check(field(1, many(member,8192))).methods, 8192)
    assert.throws(() => check(field(1, many(member,8193))))
    let type = new Uint8Array()
    for (let n = 0; n < 13; n++) type = field(4, type)
    check(procedure(field(3, type)))
    assert.throws(() => check(procedure(field(3, field(4, type)))))
  })
}
