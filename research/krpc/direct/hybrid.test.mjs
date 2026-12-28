import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { profiles, releaseBodies, target } from './fixture/release.mjs'

const { outputFiles } = await build({ stdin: { contents: ['model', 'systems', 'scope', 'measurement', 'geometry', '../session']
  .map(name => 'export * from "../../src/telemetry/krpc/' + name + '"').join('\n'), resolveDir: process.cwd() },
  format: 'esm', bundle: true, write: false })
const { createModel, verifySystem, intent, resolveScope, createTelemetry, evidence, checkMeasurement, compareBody, compareVessel } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

function catalog(systemId = target) {
  const rotationS = systemId === 'stock' ? undefined : 21549.425183090
  const { bodies } = verifySystem(releaseBodies(systemId), rotationS, systemId)
  const vessels = ['Duna', 'Mun', 'Minmus', 'Eeloo', 'Efil', 'Onrefni', 'Duna'].map((name, i) =>
    ({ id: 'v' + i, parentId: 'test-' + name })).filter(v => bodies.some(b => b.id === v.parentId))
  return { systemId, sessionId: 'session', bodies, vessels, calendar: 'kerbin', coverage: { complete: true },
    configuration: { basis: { direction: [1, 0, 0], north: [0, 1, 0] }, rotationS, revision: 'model-A' } }
}

test('ten verified effective models retain exact measurements, hierarchy and signed motion', () => {
  for (const id of profiles) {
    const source = catalog(id)
    const model = createModel(source)
    assert.equal(model.profile.id, id)
    for (const b of model.bodies) {
      assert.deepEqual(b.orbit, source.bodies.find(r => r.referenceId === b.id).orbit)
      if (!b.orbit) continue
      assert.ok(Object.isFrozen(b.orbit))
      const { periodS, epochS, meanAnomalyAtEpochRad, eccentricity: e, semiMajorAxisM: a } = b.orbit
      for (const opposite of [0, 1]) {
        const t = epochS + (opposite / 2 - meanAnomalyAtEpochRad / (2 * Math.PI)) * periodS
        const local = model.at(t).relative(b.id, b.parentBodyId)
        const length = v => Math.hypot(v.x, v.y, v.z)
        const r = a * (1 + (opposite ? e : -e))
        assert.ok(Math.abs(length(local.positionM) / r - 1) < 1e-10)
        const speed = 2 * Math.PI * a / periodS * Math.sqrt(2 * a / r - 1)
        assert.ok(Math.abs(length(local.velocityMps) / speed - 1) < 1e-10)
        const z = r * Math.sin(b.orbit.inclinationDeg * Math.PI / 180)
          * Math.sin(b.orbit.argumentOfPeriapsisDeg * Math.PI / 180) * (opposite ? -1 : 1)
        assert.ok(Math.abs((local.positionM.z - z) / r) < 1e-10)
      }
    }
    const frame = model.at(0)
    assert.equal(model.at(0), frame)
    for (let t = 1; t <= 8; t++) model.at(t)
    assert.notEqual(model.at(0), frame)
    assert.throws(() => model.at(NaN))
    assert.throws(() => frame.relative('unknown'))
    model.revoke()
    assert.throws(() => model.at(0))
    assert.throws(() => frame.relative(model.root))
  }
})

test('no canonical substitution, changed physics, missing phases or invalid basis in transit', () => {
  for (const damage of [
    i => { i.bodies[0].referenceId = i.bodies[1].referenceId },
    i => { i.bodies[2].radiusM *= 1.2 },
    i => { i.bodies.find(b => b.name === 'Efil').orbit.meanAnomalyAtEpochRad = undefined },
    i => { i.bodies.find(b => b.name === 'Kcalbeloh').orbit.semiMajorAxisM *= 10 },
    i => { i.configuration.basis.direction = [0, 1, 0] },
    i => { i.coverage.complete = false },
  ]) {
    const inventory = catalog()
    damage(inventory)
    assert.throws(() => createModel(inventory))
  }
})

test('scope is closed over actual parents, sorted by verified inventory, independent of view', () => {
  const i = catalog()
  const resolve = (ids, targets = [], kind = 'scoped') =>
    resolveScope(i, intent(i, 1, 'detailed', ids, { kind, targets }))
  assert.equal(resolve(null, [], 'full').calls, 7)
  assert.equal(resolve([], [], 'full').calls, 142)
  assert.equal(resolve(['v0'], [], 'full').calls, 161)
  assert.equal(resolve(['v0'], ['stock:kerbin']).calls, 37)
  assert.equal(resolve(['v0', 'v6'], ['stock:duna']).calls, 54)
  assert.equal(resolve([], ['stock:kerbin', 'stock:duna'], 'validation').calls, 18)
  const names = ids => resolve(ids).measured.map(b => b.name)
  assert.deepEqual(names(['v1', 'v2']), ['Sun', 'Kerbin', 'Mun', 'Minmus'])
  assert.deepEqual(names(['v3']).sort(), ['Eeloo', 'Sarnus', 'Sun'])
  assert.deepEqual(names(['v4', 'v0']), names(['v0', 'v4']))
  assert.ok(['Sun', 'Kcalbeloh', 'Efil', 'Duna'].every(n => names(['v4', 'v0']).includes(n)))
  assert.ok(!names(['v4', 'v0']).includes('Onrefni'))
  for (const ids of [[], ['v1','v1'], ['foreign'], Array(11).fill('v0')]) assert.throws(() => resolve(ids))
  for (const targets of [['test-Duna'], ['unknown'], ['stock:duna', 'stock:duna']]) assert.throws(() => resolve(['v0'], targets))
  for (const change of [{ revision: 'old' }, { sessionId: 'old' }, { generation: 0 }, { systemId: 'stock' }]) {
    assert.throws(() => resolveScope(i, { ...intent(i, 1, 'analysis', ['v0']), ...change }))
  }
})

// Structural boundary tests only. Independent vectors are supplied by Stock.dll.
function packet(i, read) {
  const scope = resolveScope(i, read)
  const model = createModel(i)
  const frame = model.at(100)
  const bodies = scope.measured.map(b => {
    const { velocityMps, positionM } = frame.relative(b.referenceId)
    return { id: b.id, velocityMps, positionM }
  })
  const residuals = scope.measured.slice(1).map((b, n) => compareBody(bodies[n + 1], bodies.find(v => v.id === b.parentId),
    b.orbit, i.bodies.find(p => p.id === b.parentId).gravitationalParameter, 100, 0))
  const vessels = scope.indices.map(index => {
    const { id, parentId } = i.vessels[index]
    const parent = bodies.find(b => b.id === parentId)
    const local = { positionM: { x: 600000, y: 0, z: 0 }, velocityMps: { x: 0, y: 800, z: 0 } }
    const row = { id, state: { parentId, loaded: true, packed: false, situation: 'orbiting' }, parentFrame: local,
      positionM: { ...parent.positionM, x: parent.positionM.x + 600000 },
      velocityMps: { ...parent.velocityMps, y: parent.velocityMps.y + 800 } }
    residuals.push(compareVessel(row, parent, local, i.bodies.find(b => b.id === parentId).gravitationalParameter, 0))
    return row
  })
  return structuredClone({ fromUT: 100, utS: 100, paused: true, sessionId: i.sessionId, systemId: i.systemId,
    kind: scope.purpose, measurement: evidence(read, scope, 100, 100),
    positions: { bodies, vessels, vessel: vessels.length === 1 ? vessels[0] : undefined, frame: {
      originBodyId: 'test-Sun', systemId: i.systemId, validation: 'diagnostic', basis: i.configuration.basis,
      handedness: 'right', rotating: false, orientation: 'D, D × N, N' } },
    diagnostics: { calls: scope.calls, durationMs: 42, peak: 12, residuals } })
}

test('worker and owner reject forged coherence and refuse stale or joined validation', async () => {
  const i = { ...catalog(), capabilities: { bodyPosition: true, vesselPosition: true, velocity: true,
    limits: { analysis: 10, background: 50, detailed: 10 } } }
  const ids = ['v0','v2']
  const request = intent(i, 1, 'analysis', ids, { kind: 'scoped', targets: ['stock:kerbin'] })
  const valid = packet(i, request)
  checkMeasurement(i, request, valid)
  let ms = 0
  const owner = mutate => createTelemetry({ id: 'test', source: 'game', connect: async () => i,
    observeBatch: assert.fail, observeIntent: async read => {
      const row = packet(i, read)
      mutate?.(row)
      return row
    }, disconnect() {} }, target, 3000, () => ms)
  for (const mutate of [
    r => { r.utS++ }, r => { r.systemId = 'stock' }, r => { r.sessionId = 'old' },
    r => { r.measurement.revision = 'old' }, r => { r.measurement.generation++ },
    r => { r.kind = 'detailed' }, r => { r.measurement.source = 'calculated' }, r => { r.diagnostics.calls++ },
    r => { r.positions.frame.basis.north[1] = -1 }, r => { r.positions.frame.originBodyId = 'test-Duna' },
    r => r.positions.vessels.reverse(), r => r.positions.vessels.pop(), r => { r.positions.vessels[0].state.parentId = 'test-Kerbin' },
    r => { r.positions.vessels[1].id = 'v0' }, r => { r.positions.bodies[1].source = 'calculated' },
    r => { r.positions.bodies[1].velocityMps.y *= -1 }, r => r.positions.bodies.pop(),
    r => r.positions.bodies.push(r.positions.bodies[0]), r => r.positions.bodies.reverse(),
    r => { r.diagnostics.residuals[0].positionM += 1 }, r => { r.diagnostics.residuals[0].limitM += 1 },
    r => { r.diagnostics.residuals.reverse() }, r => { r.positions.vessels[0].parentFrame.positionM.x += 1 },
  ]) {
    const row = structuredClone(valid)
    mutate(row)
    assert.throws(() => checkMeasurement(i, request, row))
    const session = owner(mutate)
    await session.connect()
    assert.ok(session.selectVessels(ids, 'analysis', request.scope.targets))
    await session.observe()
    assert.equal(session.read().status, 'unavailable')
  }
  const session = owner()
  await session.connect()
  assert.ok(session.selectVessels(ids, 'analysis', request.scope.targets))
  await session.observe()
  const model = session.readAnalysis().session.model
  assert.ok(session.setValidation(['stock:kerbin', 'stock:duna']))
  ms += 2000
  await session.observeValidation()
  assert.equal(session.readValidation().observation.positions.bodies.length, 3)
  ms += 1000
  assert.equal(session.readAnalysis(), undefined)
  assert.equal(session.readValidation().status, 'fresh')
  session.disconnect()
  assert.equal(model.active, false)
  assert.equal(session.readValidation().status, 'disconnected')
})
