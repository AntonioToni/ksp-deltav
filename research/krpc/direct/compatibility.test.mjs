import assert from 'node:assert/strict'
import test from 'node:test'
import { compatibilityReport } from './compatibility.ts'
import { releaseBodies, target } from './fixture/release.mjs'

const issue = { kind: 'mismatch', stage: 'orbit', count: 65, candidate: target, distanceKnown: true,
  body: 'kcalbeloh:kcalbeloh', field: 'semiMajorAxisM', expected: 2.718e13, observed: 2.718e14 }
const format = patch => compatibilityReport(true, 3, 'incompatible', { ...issue, ...patch })

test('bounded troubleshooting describes reviewed facts, differences, alternatives and ambiguity', () => {
  const s = format({})
  assert.match(s, /P3.*\nMeasured mismatch · Orbital reference/)
  assert.match(s, /OPM \+ Kcalbeloh · wormholes on · DistanceFactor 0.1/)
  assert.match(s, /expected 65 · observed 65/)
  assert.match(s, /Semimajor axis \(m\).*\nExpected 27180000000000 · observed 271800000000000 · difference 244620000000000/)
  assert.match(format({ distanceKnown: false }), /2.718e13 or 2.718e14/)
  assert.match(format({ kind: 'unavailable', field: 'epochS', expected: 0, observed: 180 }), /Unavailable reference/)
  assert.match(format({ body: 'kcalbeloh:efil', field: 'meanAnomalyAtEpochRad' }), /meanAnomalyAtEpochD/)
  assert.match(format({ field: 'parent', expectedParent: 'opm:sarnus', observedParent: 'stock:jool' }),
    /opm:sarnus · observed stock:jool/)
  assert.match(format({ stage: 'identities', field: 'identity', ordinal: 7 }), /object #7/)
  for (const [reason, pattern] of [['lost', /Transport failure/], ['protocol', /Protocol incompatibility/],
    ['refused', /Approval or policy refusal/], ['inventory', /oversized/]]) {
    assert.match(compatibilityReport(false, 2, reason), pattern)
  }
})

test('copy is a closed vocabulary even if a reply contains injected private fields', () => {
  const secret = '<b>private-label</b> C:\\Users\\Alice\\saves'
  for (const patch of [
    { field: 'parent', expectedParent: secret, observedParent: secret },
    { stage: 'profile', field: 'system', expectedProfile: secret },
    { stage: secret }, { field: '__proto__' }, { kind: secret }, { body: secret, observed: secret },
    { ordinal: secret, count: secret, candidate: secret, expected: secret },
    { field: 'position', observed: { x: 12345 } },
    { field: 'periodS', expected: NaN, observed: Infinity },
  ]) {
    const s = format({ ...patch, handle: secret, vessel: secret, utS: 2345678, vectors: [12345, 99] })
    assert.doesNotMatch(s, /private|Users|Alice|saves|<b>|2345678|12345|proto|NaN|Infinity|undefined/)
    assert(s.length <= 640)
  }
  for (const row of releaseBodies(target)) {
    const key = row.name.toLowerCase()
    const base = releaseBodies('stock').some(b => b.name === row.name) ? 'stock'
      : releaseBodies('opm').some(b => b.name === row.name) ? 'opm' : 'kcalbeloh'
    assert.doesNotMatch(format({ body: base + ':' + (key === 'sun' ? 'kerbol' : key) }), /unrecognized/)
  }
})

test('metadata rejection reports only fixed stages and bounded integer counts', () => {
  const format = (reason, metadata) => compatibilityReport(false, 3, reason, undefined, metadata)
  assert.match(format('signature', { stage: 'declarations', bytes: 296, services: 2, methods: 40, fields: 76 }),
    /signature mismatch.*\nStage · Reviewed declarations\nBytes 296 · Services seen 2 · Members seen 40 · Field cost 76/)
  assert.match(format('metadata-limit', { stage: 'catalog', services: 65 }), /limit exceeded.*\nStage · Service catalog\nServices seen 65/)
  assert.match(format('metadata', { stage: 'envelope' }), /Malformed service metadata.*\nStage · Discovery envelope/)
  for (const value of ['private remote text', '__proto__', Infinity, -1, 0.1, 8388609, { private: true }]) {
    const out = format('metadata', { stage: value, bytes: value, fields: value, methods: value, services: value, path: value })
    assert.equal(out, format('metadata', { stage: 'catalog' }))
  }
})
