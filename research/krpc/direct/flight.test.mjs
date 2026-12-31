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
    await assert.rejects(discover(c, 0, () => 0), count === 257 ? /inventory/ : /incompatible/)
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

test('background reads recheck identity, bracket and root frame without requesting detailed craft data', async () => {
  const { c, catalog, vessel } = fixture()
  for (const key of ['getLoaded', 'getSituation', 'getPacked', 'velocity']) vessel[key] = () => assert.fail(key)
  const map = await observe(c, catalog, ['new/1'], -.25, 'background')
  assert.equal(map.kind, 'background')
  assert.equal(map.frame.validation, 'diagnostic')
  assert.equal(map.positions, undefined)
  assert.deepEqual(map.markers, [{ id: 'new/1', positionM: { x: 1e10, y: 0, z: 0 } }])
  vessel.getName = () => 'Renamed'
  await assert.rejects(observe(c, catalog, ['new/1'], -.25, 'background'), /session-changed/)
})

test('shares only independent slots in a single bracket and stops at every wave boundary', async () => {
  // All calls issued together complete together, without wall-clock timing.
  const waves = []
  const pending = []
  function defer(obj) {
    for (const [key, fn] of Object.entries(obj)) {
      if (typeof fn !== 'function') continue
      obj[key] = (...args) => new Promise(resolve => {
        if (!pending.length) queueMicrotask(() => {
          waves.push(pending.length)
          for (const done of pending.splice(0)) done()
        })
        pending.push(() => resolve(fn(...args)))
      })
    }
  }
  const { c, catalog, vessel, star } = fixture()
  c.spaceCenter.getUT = () => 0
  const parent = vessel.getOrbit()
  vessel.getOrbit = () => parent
  // A 65-row timing fixture. Each circular test body has a = 10¹⁰ m,
  // v = 10⁴ m/s, epoch zero, with the same signed X and Y directions.
  const satellite = { position: vessel.position, velocity: vessel.velocity }
  const orbit = { semiMajorAxisM: 1e10, eccentricity: 0, inclinationDeg: 0, longitudeAscendingNodeDeg: 0,
    argumentOfPeriapsisDeg: 0, epochS: 0, meanAnomalyAtEpochRad: 0, periodS: 2 * Math.PI * 1e6 }
  for (const obj of [c.krpc, c.spaceCenter, c.spaceCenter.Orbit, star, parent, satellite, vessel]) defer(obj)
  for (let i = 1; i < 65; i++) catalog.bodies.push({
    handle: satellite, body: { id: 'b' + i, parentId: 'sun', orbit },
  })
  const single = [2, 2, 2, 15, 15, 15, 16, 16, 16, 16, 16, 16, 2, 5, 1, 3, 1, 2]
  for (const count of [0, 1, 3, 5, 10]) {
    const ids = Array.from({ length: count }, (_, i) => String(i))
    catalog.handles = ids.map(() => vessel)
    catalog.inventory.vessels = ids.map(id => ({ id, parentId: 'sun', name: 'Twin' }))
    const mode = count ? 'analysis' : 'detailed'
    waves.length = 0
    const sample = await observe(c, catalog, ids, 0, mode)
    assert.equal(sample.diagnostics.residuals.length, 64 + count)
    assert.deepEqual(sample.positions.bodies.map(b => b.id), catalog.bodies.map(r => r.body.id))
    assert.equal(Math.max(...waves), 16)
    assert.equal(waves.reduce((a, b) => a + b), 142 + 19 * count)
    if (count !== 1) continue
    assert.deepEqual(waves, single)
    for (let stop = 1; stop <= single.length; stop++) {
      waves.length = 0
      await assert.rejects(observe(c, catalog, ids, 0, mode, () => waves.length >= stop), /cancelled/)
      assert.deepEqual(waves, single.slice(0, stop))
      assert.equal(pending.length, 0)
    }
  }
})

test('cancellation drains the dispatched wave without sending any subsequent call or clock', async () => {
  for (const mode of ['analysis', 'detailed', 'background']) {
    const { c, catalog, vessel } = fixture()
    let stop = true
    let calls = 0
    const clock = c.spaceCenter.getUT
    c.spaceCenter.getUT = () => { calls++; return clock() }
    c.krpc.getGameStateLoads = () => { calls++; return 2 }
    await assert.rejects(observe(c, catalog, ['new/1'], undefined, mode, () => stop), /cancelled/)
    assert.equal(calls, 0)
    stop = false
    const flip = () => { stop = true }
    vessel.getOrbit = async () => {
      await Promise.resolve()
      flip()
      return { getBody: () => assert.fail('parent request after cancellation') }
    }
    await assert.rejects(observe(c, catalog, ['new/1'], undefined, mode, () => stop),
      e => e.message === 'cancelled' && e.lastUT === -.25)
    assert.equal(calls, 2)
    c.krpc.getGameStateLoads = () => 3
    await assert.rejects(observe(c, catalog, null), /session-changed/)
  }
})

test('in-flight budget rejection still closes the bracket and detects session changes', async t => {
  const { c, catalog } = fixture()
  let calls = 0, now = 0
  t.mock.method(performance, 'now', () => now)
  c.krpc.getGameStateLoads = () => calls++ === 0 ? 2 : 3
  c.spaceCenter.getUT = () => { now = 2600; return 2 }
  await assert.rejects(observe(c, catalog, ['new/1']), /session-changed/)
})

test('rejects fast warp for marker and analysis data, and invalidates reversed time', async () => {
  for (const mode of ['analysis', 'background']) {
    const { c, catalog } = fixture()
    let tick = 0
    c.spaceCenter.getUT = () => tick++ * 1000
    await assert.rejects(observe(c, catalog, ['new/1'], 0, mode), e => e.report.reason === 'skew')
    c.spaceCenter.getUT = () => 1
    await assert.rejects(observe(c, catalog, ['new/1'], 1000, mode), /ut-reversed/)
  }
})

test('a slow prefix exceeds the soft budget without starting the rest of the sweep', async t => {
  const { c, catalog, vessel } = fixture()
  let now = 0
  t.mock.method(performance, 'now', () => now)
  let calls = 0
  vessel.position = () => { calls++; now = 2600; return [1e10, 0, 0] }
  const ids = Array.from({ length: 17 }, (_, i) => String(i))
  catalog.handles = ids.map(() => vessel)
  catalog.inventory.vessels = ids.map(id => ({ id, parentId: 'sun', name: 'Twin' }))
  await assert.rejects(observe(c, catalog, ids, -.25, 'background'),
    e => e.report.reason === 'duration' && e.report.durationMs === 2600)
  assert.equal(calls, 16)
  const next = await observe(c, catalog, null, -.25)
  assert.equal(next.kind, 'clock')
})

test('an unavailable handle invalidates the batch without publishing partial markers', async () => {
  const { c, catalog, vessel } = fixture()
  vessel.position = async () => { throw new Error('destroyed') }
  await assert.rejects(observe(c, catalog, ['new/1'], -.25, 'background'), /destroyed/)
})

test('protocol 3 requires the exact 0.9.0 status, without fallback', async () => {
  const { c } = fixture()
  for (const [version, protocolVersion] of [['0.8.0', 2], ['0.9.0', 2], ['0.9.1', 3]]) {
    c.krpc.getStatus = () => ({ version, protocolVersion })
    await assert.rejects(discover(c, 0, () => 0, undefined, 3), /protocol/)
  }
})
