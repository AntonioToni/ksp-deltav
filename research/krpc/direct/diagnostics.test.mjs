import test from 'node:test'
import assert from 'node:assert/strict'
import { stockPhysicalReferences } from '../../../src/data/stockPhysics.ts'
import { orbitalSummary } from './orbit.ts'
import { benchmarkRows, createMetrics } from './metrics.ts'

test('parent-frame radius, speed, inclination and signed direction at both nodes', () => {
  for (const [radius, reference, speed, degrees] of [[700000, 600000, 2246.139, 0],
    [100000, 60000, 132.883, 30], [300000, 200000, 465.970, 150]]) {
    for (const sign of [-1, 1]) {
      const o = orbitalSummary({
        positionM: { x: sign * radius, y: 0, z: 0 },
        velocityMps: { x: 0, y: sign * speed * Math.cos(degrees * Math.PI / 180), z: sign * speed * Math.sin(degrees * Math.PI / 180) },
      }, reference)
      assert.equal(o.radius, radius)
      assert.equal(o.altitude, radius - reference)
      assert.ok(Math.abs(o.speed - speed) < 1e-8 && Math.abs(o.inclination - degrees) < 1e-8)
    }
  }
  for (const y of [0, 1e-14]) {
    const o = orbitalSummary({ positionM: { x: 700000, y: 0, z: 0 }, velocityMps: { x: 5, y, z: 0 } }, 600000)
    assert.equal(o.inclination, undefined)
  }
})

// Published rounded scalars only. Compare the parent-frame summaries with
// the circular two-body prediction independently of the fixture and solver.
test('reported Stock speed and radius pairs agree with the circular reference', () => {
  for (const [body, radius, speed] of [
    ['kerbin', 700000, 2246.139], ['minmus', 100000, 132.883],
    ['minmus', 100000.283, 132.883], ['kerbin', 799999.761, 2101.071], ['mun', 300000, 465.970],
  ]) {
    const parent = stockPhysicalReferences.find(row => row.bodyId === 'stock:' + body)
    const circular = Math.sqrt(parent.gravitationalParameter / radius)
    assert.ok(Math.abs(circular - speed) < 0.001, body)
  }
})

test('bounded quantiles preserve cumulative counts, freshness gaps and aggregate-only copy', () => {
  const metrics = createMetrics(0)
  const stats = { durationMs: 16, peak: 12, calls: 65 }
  const observation = { fromUT: 2345678, utS: 2345678, diagnostics: stats, sessionId: 'private' }
  const fresh = { status: 'fresh', ageMs: 21, observation }
  metrics.record(fresh, true, 10)
  assert.equal(metrics.summary(10), undefined)
  metrics.record(fresh, true, 100)
  assert.equal(metrics.summary(5100).unavailableMs, 2021)
  for (const reason of ['skew', 'duration']) {
    metrics.record({ status: 'rejected', report: { ...stats, fromUT: 7, utS: 11, reason } }, false, 5200)
  }
  metrics.timedOut(11200)
  const s = metrics.summary(11200)
  assert.deepEqual([s.n, s.percent, s.skew, s.duration, s.timeout, s.span, s.medianAge], [4, 25, 1, 1, 1, 4, 21])
  assert.doesNotMatch(JSON.stringify(benchmarkRows({ ...s, observation })), /private|2345678|sessionId/)
  for (let i = 1; i <= 130; i++) metrics.record(fresh, false, 11200 + i * 1000)
  assert.equal(metrics.summary().n, 134)
})
