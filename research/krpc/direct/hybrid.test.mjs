import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { profiles, releaseBodies, target } from './fixture/release.mjs'

const { outputFiles } = await build({ stdin: { contents: ['model', 'systems', 'scope']
  .map(name => 'export * from "../../src/telemetry/krpc/' + name + '"').join('\n'), resolveDir: process.cwd() },
  format: 'esm', bundle: true, write: false })
const { createModel, verifySystem, intent, resolveScope } =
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
