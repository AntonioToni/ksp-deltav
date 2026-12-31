import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { compatibilityReport } from './compatibility.ts'
import { profiles, releaseBodies, target } from './fixture/release.mjs'
import { batchBudget, discoveryBudget, discoveryCeiling } from '../../../src/telemetry/krpc/policy.ts'

const { outputFiles } = await build({ entryPoints: ['direct/flight.ts'], format: 'esm', bundle: true, write: false })
const { discover } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

function fixture(protocol, rows, n = 3) {
  const handles = new Map()
  let calls = 1 // SDK bootstrap
  let inventory = 0, periods = 0, spin = 0
  const get = fn => () => { calls++; return fn() }
  const value = v => get(() => v)
  for (const row of rows) {
    const o = row.orbit
    const rad = field => value(o[field] * Math.PI / 180)
    handles.set(row.name, {
      getName: value(row.name), getEquatorialRadius: value(row.radiusM),
      getGravitationalParameter: value(row.gravitationalParameter),
      getRotationalPeriod: get(() => { assert.equal(row.name, 'Kerbin'); spin++; return 21549.425183090 }),
      getNonRotatingReferenceFrame: value({}),
      getOrbit: value(o ? {
        getBody: get(() => handles.get(row.parentId.slice(5))),
        getPeriod: get(() => { periods++; return o.periodS }),
        getSemiMajorAxis: value(o.semiMajorAxisM), getEccentricity: value(o.eccentricity),
        getInclination: rad('inclinationDeg'), getLongitudeOfAscendingNode: rad('longitudeAscendingNodeDeg'),
        getArgumentOfPeriapsis: rad('argumentOfPeriapsisDeg'), getMeanAnomalyAtEpoch: value(o.meanAnomalyAtEpochRad),
        getEpoch: value(o.epochS),
      } : null),
    })
  }
  const c = {
    krpc: { getStatus: value({ version: protocol === 3 ? '0.9.0' : '0.8.0', protocolVersion: protocol }),
      getGameStateLoads: value(2), getGameScene: value({ name: 'flight' }) },
    spaceCenter: {
      getBodies: value(handles), Orbit: { referencePlaneDirection: value([1, 0, 0]), referencePlaneNormal: value([0, 1, 0]) },
      getUT: () => assert.fail('discovery must never sample UT'),
      getVessels: get(() => {
        inventory++
        return Array.from({ length: n }, () => ({
          getName: value('Twin'), getLoaded: value(false), getPacked: value(true), getSituation: value({ name: 'orbiting' }),
          getOrbit: value({ getBody: value(handles.get('Mun')) }),
        }))
      }),
    },
  }
  return { c, handles, stats: () => ({ inventory, periods, spin, calls }),
    open: expected => discover(c, performance.now(), () => calls, undefined, protocol, expected) }
}

for (const protocol of [2, 3]) {
  test('P' + protocol + ' measures independent periods and stays within the absolute budget at 1,000 vessels', async () => {
    for (const id of profiles) {
      const rows = releaseBodies(id)
      const b = rows.length
      for (const n of [0, 3, 50, ...id === target ? [893, 894] : [], 1000]) {
        const f = fixture(protocol, rows, n)
        const { inventory } = await f.open(id)
        assert.equal(inventory.systemId, id)
        assert.equal(inventory.vessels.length, n)
        assert.equal(inventory.calendar, 'kerbin')
        const fixed = 3 + (id === 'stock' ? 12 : 13) * b
        const full = fixed + 6 * n <= 6207
        const calls = fixed + n * (full ? 6 : 5)
        assert.deepEqual(f.stats(), { inventory: 1, periods: id === 'stock' ? 0 : b - 1, spin: Number(id !== 'stock'), calls })
        assert.equal(discoveryBudget(b, n), calls)
        assert(calls <= discoveryCeiling)
        if (n) assert.equal(!!inventory.vessels[0].atDiscovery.situation, full)
      }
    }
    const huge = fixture(protocol, releaseBodies(target), 1001)
    await assert.rejects(huge.open(), /inventory/)
    assert.equal(huge.stats().calls, 846)
  })

  test('P' + protocol + ' names missing and invalid numerical facts without filling in phase or period', async () => {
    for (const [body, key, bad, label] of [
      ['Kcalbeloh', 'epochS', undefined, 'Orbit epoch (s)'],
      ['Efil', 'meanAnomalyAtEpochRad', NaN, 'Mean anomaly at epoch (rad)'],
      ['Simetra', 'periodS', undefined, 'Orbital period (s)'],
      ['Efil', 'longitudeAscendingNodeDeg', Infinity, 'Longitude of ascending node (°)'],
      ['Efil', 'argumentOfPeriapsisDeg', 720, 'Argument of periapsis (°)'],
      ['Sera', 'gravitationalParameter', 0, 'GM (m³/s²)'],
      ['WH3141A', 'radiusM', NaN, 'Equatorial radius (m)'],
    ]) {
      const rows = releaseBodies(target)
      const row = rows.find(r => r.name === body)
      const fields = key in row ? row : row.orbit
      fields[key] = bad
      const f = fixture(protocol, rows)
      await assert.rejects(f.open(), e => {
        assert.equal(e.reason, 'incompatible')
        assert.equal(e.issue.field, key)
        assert.equal(e.issue.body, 'kcalbeloh:' + body.toLowerCase())
        const text = compatibilityReport(true, protocol, e.reason, e.issue)
        assert(text.includes(label) && text.includes('expected 65 · observed 65'))
        assert.doesNotMatch(text, /NaN|undefined|Infinity|test-|Twin|UT /)
        assert.equal(e.issue.kind, Number.isFinite(bad) ? 'mismatch' : 'unavailable')
        return true
      })
      assert.equal(f.stats().inventory, 0)
    }
  })

  test('P' + protocol + ' explains a missing wormhole, a second root and a pinned expectation without querying craft', async () => {
    const empty = fixture(protocol, [])
    await assert.rejects(empty.open(), e =>
      compatibilityReport(true, protocol, e.reason, e.issue).includes('expected unknown · observed 0'))
    assert.equal(empty.stats().calls, 5)
    assert.equal(empty.stats().inventory, 0)
    for (const profile of [target, 'stock+kcalbeloh:1:wh']) {
      for (const missing of ['WH3141A', 'WH3141B']) {
        const f = fixture(protocol, releaseBodies(profile).filter(b => b.name !== missing))
        await assert.rejects(f.open(), e => {
          const s = compatibilityReport(true, protocol, e.reason, e.issue)
          assert(s.includes('incomplete wormhole pair') && s.includes('Missing ID · kcalbeloh:' + missing.toLowerCase()))
          assert(s.includes(profile === target ? 'expected 63 or 65 · observed 64' : 'expected 48 or 50 · observed 49'))
          assert.doesNotMatch(s, /object #|DistanceFactor|unrecognized/)
          return true
        })
        assert.equal(f.stats().calls, 5)
        assert.equal(f.stats().inventory, 0)
      }
    }
    const root = fixture(protocol, releaseBodies(target))
    root.handles.get('Kerbin').getOrbit = () => null
    await assert.rejects(root.open(), e =>
      compatibilityReport(true, protocol, e.reason, e.issue).includes('Expected stock:kerbol · observed root'))
    assert.equal(root.stats().inventory, 0)
    for (const expected of ['opm+kcalbeloh:1:wh', 'stock', 'private-alias']) {
      const f = fixture(protocol, releaseBodies(target))
      await assert.rejects(f.open(expected), e => {
        const s = compatibilityReport(true, protocol, e.reason, e.issue)
        assert(s.includes('Candidate · OPM + Kcalbeloh · wormholes on · DistanceFactor 0.1'))
        assert(s.includes(expected === 'stock' ? 'expected 17 · observed 65' : expected === 'private-alias'
          ? 'unreviewed configuration' : 'Expected · OPM + Kcalbeloh · wormholes on · DistanceFactor 1'))
        assert.doesNotMatch(JSON.stringify(e.issue) + s, /private-alias/)
        return true
      })
      assert.equal(f.stats().inventory, 0)
    }
  })

  test('P' + protocol + ' rejects unverified bodies and incompatible expectations before any inventory read', async () => {
    for (const change of [
      rows => rows.splice(1, 1),
      rows => rows.push({ name: '<private>' }),
      (_, f) => f.handles.set('Mun', f.handles.get('Kerbin')),
      (_, f) => { f.handles.get('Mun').getName = () => 'Kerbin' },
      (_, f) => { f.handles.get('Kerbin').getRotationalPeriod = () => 86400 },
      (_, f) => { f.handles.get('Kerbin').getOrbit = () => null },
      rows => { rows.find(b => b.name === 'Eeloo').parentId = 'test-Sun' },
      rows => { rows.find(b => b.name === 'Efil').orbit.meanAnomalyAtEpochRad = 12 },
      rows => { rows.find(b => b.name === 'Kcalbeloh').orbit.epochS = 180 },
      rows => { rows.find(b => b.name === 'Simetra').orbit.periodS = undefined },
      rows => { rows.find(b => b.name === 'Sera').gravitationalParameter *= 10 },
      rows => { rows.find(b => b.name === 'Kerbin').radiusM *= 2.5 },
      rows => { rows.find(b => b.name === 'Kcalbeloh').orbit.semiMajorAxisM *= 10 },
      rows => { rows.find(b => b.name === 'AralcB').orbit.inclinationDeg *= -1 },
      rows => { rows.find(b => b.name === 'Onrefni').orbit.longitudeAscendingNodeDeg = NaN },
      'stock', 'opm+kcalbeloh:1:wh', 'unknown',
    ]) {
      const rows = releaseBodies(target)
      if (typeof change === 'function' && change.length === 1) change(rows)
      const f = fixture(protocol, rows)
      if (typeof change === 'function' && change.length === 2) change(rows, f)
      await assert.rejects(f.open(typeof change === 'string' ? change : undefined), /incompatible|inventory/)
      assert.equal(f.stats().inventory, 0)
      assert(f.stats().calls <= 845)
    }
  })
}

test('budgets account for verified bodies only in spatial primary reads', () => {
  for (const b of [17, 32, 48, 50, 63, 65]) {
    assert.equal(batchBudget(b, false, null), 7)
    assert.equal(batchBudget(b, false, 0), 12 + 2 * b)
    assert.equal(batchBudget(b, false, 10), 12 + 2 * b + 190)
    assert.equal(batchBudget(b, true, 50), 214)
  }
})
