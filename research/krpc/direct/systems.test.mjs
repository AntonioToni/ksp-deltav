import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { profiles, releaseBodies, target } from './fixture/release.mjs'

const { outputFiles } = await build({ entryPoints: ['../../src/telemetry/krpc/systems.ts'], format: 'esm', bundle: true, write: false })
const { verifySystem, verifyStock } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const spin = 21549.425183090
const byName = (rows, name) => rows.find(b => b.name === name)
const refused = field => e => e.reason === 'incompatible' && e.issue?.field === field

test('exact released graphs including OPM Eeloo, signed motion, WH parents and separate factors', () => {
  for (const id of profiles) {
    const rows = releaseBodies(id).reverse()
    const result = verifySystem(rows, spin)
    assert.equal(result.profile.id, id)
    assert.equal(result.bodies.length, rows.length)
    assert.equal(byName(result.bodies, 'Sun').referenceId, 'stock:kerbol')
    if (id !== 'stock') assert.throws(() => verifyStock(rows), refused('system'))
    if (id.includes('+')) {
      assert.equal(byName(result.bodies, 'SimeSystem').referenceId, 'kcalbeloh:simesystem')
      assert.equal(byName(result.bodies, 'AralcB').referenceId, 'kcalbeloh:aralcb')
    }
  }
  const rows = releaseBodies(target)
  assert.equal(rows.length, 65)
  assert.throws(() => verifySystem(rows, spin, target.replace('0.1', '1')), refused('system'))
  for (const rotation of [undefined, 0, NaN, 86400]) assert.throws(() => verifySystem(rows, rotation), refused('rotation'))
})

test('anonymous extras, missing or duplicate identities, roots, cycles and bad physical facts', () => {
  for (const [name, patch, field] of [
    ['Eeloo', { parentId: 'test-Sun' }, 'parent'],
    ['WH3141A', { parentId: 'test-Jool' }, 'parent'],
    ['WH3141B', { parentId: 'test-Sunorc' }, 'parent'],
    ['Simetra', { parentId: 'test-Simeht' }, 'parent'],
    ['Kerbin', { parentId: 'test-Sera' }, 'parent'],
    ['Sun', { parentId: 'test-Kerbin' }, 'parent'],
    ['Kerbin', { parentId: null, orbit: undefined }, 'parent'],
    ['SimeSystem', { name: 'Simetra–Simeht system' }, 'identity'],
    ['Sun', { name: 'Kerbol' }, 'identity'],
    ['AralcA', { name: 'Aralc-A' }, 'identity'],
    ['Mun', { id: 'test-Eeloo' }, 'identity'],
    ['Mun', { name: 'Kerbin' }, 'identity'],
    ['Kerbin', { radiusM: 1500000 }, 'radiusM'],
    ['Sun', { radiusM: 261600000 }, 'radiusM'],
    ['Sun', { gravitationalParameter: 1.17233e17 }, 'gravitationalParameter'],
    ['Maelg', { radiusM: 6185456.509632 * .241764 }, 'radiusM'],
    ['Sera', { gravitationalParameter: NaN }, 'gravitationalParameter'],
  ]) {
    const rows = releaseBodies(target)
    Object.assign(byName(rows, name), patch)
    assert.throws(() => verifySystem(rows, spin), refused(field), name)
  }
  const rows = releaseBodies(target)
  assert.throws(() => verifySystem(rows.filter(b => b.name !== 'Noi'), spin), refused('count'))
  assert.throws(() => verifySystem([...rows, { name: '<img private>' }], spin), e =>
    e.issue.ordinal === 66 && !JSON.stringify(e.issue).includes('private'))
})

test('rejects scale, phase, period and handedness errors while recognizing equivalent singular angles', () => {
  const change = (name, patch) => {
    const rows = releaseBodies(target)
    Object.assign(byName(rows, name).orbit, patch)
    return rows
  }
  for (const [name, patch, field] of [
    ['Kcalbeloh', { semiMajorAxisM: 2.718e12 }, 'semiMajorAxisM'],
    ['Kcalbeloh', { semiMajorAxisM: 2.718e14 }, 'periodS'],
    ['Kcalbeloh', { epochS: 180 }, 'epochS'],
    ['Kcalbeloh', { meanAnomalyAtEpochRad: .002 }, 'meanAnomalyAtEpochRad'],
    ['Efil', { meanAnomalyAtEpochRad: 12 }, 'meanAnomalyAtEpochRad'],
    ['Efil', { meanAnomalyAtEpochRad: 0 }, 'meanAnomalyAtEpochRad'],
    ['Efil', { inclinationDeg: 3 }, 'position'],
    ['Simeht', { periodS: 2 * Math.PI * Math.sqrt(17062420.88911386 ** 3 / 382378065440000) }, 'periodS'],
    ['WH3141A', { meanAnomalyAtEpochRad: 0 }, 'position'],
    ['Suluco', { eccentricity: .02 }, 'eccentricity'],
    ['Mun', { longitudeAscendingNodeDeg: 30 }, 'position'],
    ['Mun', { longitudeAscendingNodeDeg: 720 }, 'longitudeAscendingNodeDeg'],
    ['Mun', { argumentOfPeriapsisDeg: NaN }, 'argumentOfPeriapsisDeg'],
  ]) assert.throws(() => verifySystem(change(name, patch), spin), refused(field), name)
  for (const rows of [
    change('Mun', { longitudeAscendingNodeDeg: 90, argumentOfPeriapsisDeg: -90 }),
    change('Efil', { inclinationDeg: 3, longitudeAscendingNodeDeg: 255, argumentOfPeriapsisDeg: 216 }),
    change('Efil', { inclinationDeg: 357 }),
  ]) assert.equal(verifySystem(rows, spin).profile.id, target)
})
