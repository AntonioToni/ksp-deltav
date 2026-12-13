import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { checkClock, checkServer, enumerate, sample } from './telemetry.ts'
import { freshness } from './lifecycle.ts'
import { addVectors, orbitalPositionAtUT, vectorDistance } from '../../src/utils/orbitalGeometry.ts'

test('accept only the researched release and protocol', () => {
  checkServer('0.8.0', 2)
  for (const [v, p] of [['0.7.0', 1], ['0.8.0', 1], ['0.9.0', 2], ['unknown', 2]]) {
    assert.throws(() => checkServer(v, p))
  }
})

test('paused and warped clocks, signed fractional seconds and discontinuities', () => {
  checkClock(1, 1, 'flight', -0.5, -0.5)
  checkClock(1, 1, 'flight', 1e9, 0)
  assert.throws(() => checkClock(1, 1, 'flight', -1, 0), /reversed/)
  assert.throws(() => checkClock(1, 2, 'flight', 200, 1), /reloaded/)
  assert.throws(() => checkClock(1, 1, 'trackingStation', 1), /Flight/)
  for (const t of [NaN, Infinity, null, '1']) assert.throws(() => checkClock(1, 1, 'flight', t))
})

test('suppress stale positions and in-flight replies for a previous selection', () => {
  assert.equal(freshness(2999, '4', '4'), 'live')
  assert.equal(freshness(3000, '4', '4'), 'stale')
  assert.equal(freshness(0, '4', '5'), 'unavailable')
  assert.equal(freshness(NaN, '', ''), 'unavailable')
})

function fake() {
  const calls = []
  const read = value => async () => { calls.push(value); return value }
  const krpc = {
    getStatus: read({ version: '0.8.0', protocolVersion: 2 }),
    getGameStateLoads: read(3), getPaused: read(true), getGameScene: read({ name: 'flight' }),
  }
  const spaceCenter = {
    getUT: read(0), getBodies: read(new Map([['Mun', {}]])), getVessels: read([]),
  }
  return { krpc, spaceCenter, calls }
}

test('zero vessels and paused UT are usable. Unknown handles are never substituted', async () => {
  const c = fake()
  const catalog = await enumerate(c)
  const value = await sample(c, catalog, '')
  assert.equal(value.vessel, null)
  assert.equal(value.utS, 0)
  assert.equal(value.paused, true)
  await assert.rejects(sample(c, catalog, '123'), /Unknown selection/)
})

test('load or UT reversal within a read discards the whole observation', async () => {
  const c = fake()
  const catalog = await enumerate(c)
  const times = [8, 7, 9, 10]
  c.spaceCenter.getUT = async () => times.shift()
  await assert.rejects(sample(c, catalog, ''), /reversed/)
  const loads = [3, 4]
  c.krpc.getGameStateLoads = async () => loads.shift()
  await assert.rejects(sample(c, catalog, ''), /reloaded/)
})

test('discovery fails closed on missing capabilities and malformed catalogs', async () => {
  const c = fake()
  delete c.spaceCenter.getUT
  await assert.rejects(enumerate(c), /capabilities/)
  for (const value of [null, new Map(), new Map([['', {}]])]) {
    const bad = fake()
    bad.spaceCenter.getBodies = async () => value
    await assert.rejects(enumerate(bad))
  }
  const large = fake()
  large.spaceCenter.getVessels = async () => Array(1001)
  await assert.rejects(enumerate(large), /oversized/)
})

test('invalid vectors and destroyed objects do not return a partial position', async () => {
  const c = fake()
  const body = { getName: () => 'Mun', getNonRotatingReferenceFrame: () => ({}) }
  const vessel = {
    getOrbit: () => ({ getBody: () => body }), getName: () => 'Synthetic', getLoaded: () => false,
    position: () => [1, NaN, 0], velocity: () => [0, 0, 1],
  }
  c.spaceCenter.Orbit = { referencePlaneDirection: () => [1, 0, 0], referencePlaneNormal: () => [0, 1, 0] }
  const catalog = { bodies: new Map([['Mun', body]]), byId: new Map([['7', vessel]]), loads: 3 }
  await assert.rejects(sample(c, catalog, '7'), /vector/)
  vessel.position = () => { throw Error('Destroyed') }
  await assert.rejects(sample(c, catalog, '7'), /Destroyed/)
})

// Candidate handedness conversion. The numerical cross product here operates
// on left-handed component triples, so the order is direction x north.
function project(v, d = [1, 0, 0], n = [0, 1, 0]) {
  const tangent = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]]
  const dot = axis => axis.reduce((sum, component, i) => sum + component * v[i], 0)
  return { x: dot(d), y: dot(tangent), z: dot(n) }
}

test('candidate basis handles a rotated zero direction and preserves scale', () => {
  assert.deepEqual(project([2, 3, 5]), { x: 2, y: 5, z: 3 })
  assert.deepEqual(project([-5, 3, 2], [0, 0, 1]), { x: 2, y: 5, z: 3 })
})

test('Stock at UT 0, inclined Minmus, and a synthetic quarter-orbit above Mun', async () => {
  // Resolve the planner's extensionless TypeScript imports without modifying the app.
  const bundle = await build({ entryPoints: ['../../src/data/stockOrbitalElements.ts'],
    bundle: true, format: 'esm', write: false })
  const { stockOrbitalElements } = await import('data:text/javascript;base64,' +
    Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
  const atZero = id => orbitalPositionAtUT(stockOrbitalElements.find(row => row.bodyId === 'stock:' + id).elements, 0)
  const kerbin = atZero('kerbin')
  const mun = atZero('mun')
  const minmus = atZero('minmus')
  const close = (actual, expected) => assert.ok(vectorDistance(actual, expected) < 1e-4)
  close(mun, project([-1546134.498916, 0, 11899977.651713]))
  close(minmus, project([-45645797.970957, 4912696.963485, 10066108.291668]))
  const vessel = orbitalPositionAtUT({
    semiMajorAxisM: 250000, eccentricity: 0, periodS: 3000, epochS: -750,
    meanAnomalyAtEpochRad: 0, inclinationDeg: 90, longitudeAscendingNodeDeg: 0, argumentOfPeriapsisDeg: 0,
  }, 0)
  close(vessel, project([0, 250000, 0]))
  const relative = addVectors(mun, vessel)
  close(addVectors(kerbin, relative), addVectors(addVectors(kerbin, mun), vessel))
  assert.ok(Math.abs(vectorDistance(addVectors(kerbin, relative), addVectors(kerbin, minmus))
    - vectorDistance(relative, minmus)) < 1e-4)
})
