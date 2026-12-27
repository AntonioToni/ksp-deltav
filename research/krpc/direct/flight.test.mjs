import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

// Bundle the same typed flight adapter as the worker for Node, without a socket.
const { outputFiles } = await build({ entryPoints: ['direct/flight.ts'], format: 'esm', bundle: true, write: false })
const { discover, observe } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

function fixture() {
  const frame = {}
  const direction = [1, 0, 0]
  const north = [0, 1, 0]
  const star = {
    position: () => [0, 0, 0], velocity: () => [0, 0, 0], getNonRotatingReferenceFrame: () => frame,
  }
  const root = { handle: star, body: { id: 'sun', parentId: null, gravitationalParameter: 1e18 } }
  const vessel = {
    getName: () => 'Twin', getOrbit: () => ({ getBody: () => star }),
    getLoaded: () => false, getPacked: () => true, getSituation: () => ({ name: 'orbiting' }),
    position: () => [1e10, 0, 0], velocity: () => [0, 0, 1e4],
  }
  const catalog = {
    loads: 2, root, bodies: [root], handles: [vessel], frame, basis: { direction, north }, calls: () => 0,
    inventory: { systemId: 'stock', sessionId: 'new', vessels: [{ id: 'new/1', name: 'Twin', parentId: 'sun' }] },
  }
  const c = {
    krpc: { getStatus: () => ({ version: '0.8.0', protocolVersion: 2 }), getGameStateLoads: () => 2,
      getGameScene: () => ({ name: 'flight' }), getPaused: () => true },
    spaceCenter: { getUT: () => -.25, Orbit: { referencePlaneDirection: () => direction, referencePlaneNormal: () => north } },
  }
  return { c, catalog, vessel, star }
}

test('checks kRPC version and refuses incomplete or oversized body inventories before walking handles', async () => {
  const { c } = fixture()
  for (const count of [0, 3, 257]) {
    c.spaceCenter.getBodies = () => new Map(Array.from({ length: count }, (_, i) => [i, null]))
    await assert.rejects(discover(c, 0, () => 0), count === 3 ? /incompatible/ : /inventory/)
  }
  for (const [version, protocolVersion] of [['0.7.0', 2], ['0.8.0', 1], ['0.9.0', 2]]) {
    c.krpc.getStatus = () => ({ version, protocolVersion })
    await assert.rejects(discover(c, 0, () => 0), /protocol/)
  }
})

test('UT alone does not read handles, body-only and selected observations preserve scope', async () => {
  const { c, catalog } = fixture()
  const clock = await observe({ ...c, spaceCenter: { getUT: () => -.25 } }, catalog, null, -.25)
  assert.equal(clock.utS, -.25)
  assert.equal(clock.positions, undefined)
  assert.equal((await observe(c, catalog, [])).positions.vessels.length, 0)
  const { positions } = await observe(c, catalog, ['new/1'])
  assert.deepEqual(positions.vessel.state, { loaded: false, packed: true, situation: 'orbiting', parentId: 'sun' })
  assert.equal(positions.vessel.velocityMps.y, 10000)
  for (const ids of [['old/1'], ['new/1', 'new/1'], Array.from('abcdef')]) {
    await assert.rejects(observe(c, catalog, ids), /inventory/)
  }
})

test('invalidates an entire read on a scene, load, frame, name, SOI or vessel state change', async () => {
  const transition = (before, after) => {
    let n = 0
    return () => n++ === 0 ? before : after
  }
  for (const change of [
    ({ c }) => { c.krpc.getGameStateLoads = transition(2, 3); c.spaceCenter.getUT = transition(1, 2) },
    ({ c }) => { c.krpc.getGameScene = transition({ name: 'flight' }, { name: 'spaceCenter' }) },
    ({ c }) => { c.spaceCenter.Orbit.referencePlaneNormal = transition([0, 1, 0], [0, -1, 0]) },
    ({ c }) => { c.spaceCenter.getUT = transition(-1, 100) },
    ({ vessel }) => { vessel.getName = transition('Twin', 'New') },
    ({ vessel }) => { vessel.getLoaded = transition(false, true) },
    ({ vessel }) => { vessel.getPacked = transition(true, false) },
    ({ vessel }) => { vessel.getSituation = transition({ name: 'orbiting' }, { name: 'docked' }) },
    ({ vessel, star }) => { vessel.getOrbit = transition({ getBody: () => star }, { getBody: () => ({}) }) },
    ({ vessel }) => { vessel.velocity = () => [NaN, 0, 0] },
    ({ star }) => { star.getNonRotatingReferenceFrame = () => ({}) },
  ]) {
    const data = fixture()
    change(data)
    await assert.rejects(observe(data.c, data.catalog, ['new/1']), /session-changed|frame|skew|inventory/)
  }
})
