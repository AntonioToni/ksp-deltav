import test from 'node:test'
import assert from 'node:assert/strict'
import { stockPhysicalReferences } from '../../../src/data/stockPhysics.ts'
import { orbitalSummary } from './orbit.ts'
import { transit } from '../../../src/telemetry/krpc/timing.ts'
import { benchmarkRows, createMetrics, timingLines } from './metrics.ts'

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
    ['minmus', 100001.656, 132.883], ['kerbin', 800000.503, 2101.070], ['mun', 300000.154, 465.970],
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

test('uses common monotonic origins and stores bounded named phase timings for accepted and skewed reads', () => {
  assert.equal(transit(1000 + 100, 1095 + 6), 1)
  assert.equal(transit(1000.5, 1000), 0)
  for (const invalid of [NaN, undefined, -Infinity, 0, 9000]) assert.equal(transit(invalid, 8000), undefined)
  const metrics = createMetrics(0)
  for (let i = 1; i <= 130; ++i) {
    const timings = { dispatch: 1, decode: i, closing: NaN, delivery: -1, markers: Infinity, keys: 'secret', clientX: 120 }
    const stats = { durationMs: 180, peak: 16, calls: 65, timings }
    const reading = i % 2 ? { status: 'fresh', ageMs: 190,
      observation: { fromUT: 2345678, utS: 2345678, diagnostics: stats } }
      : { status: 'rejected', report: { ...stats, fromUT: 2345678, utS: 2345680, reason: 'skew' } }
    metrics.record(reading, false, 200 * i, 3, 5)
  }
  const summary = metrics.summary(26000)
  assert.deepEqual(summary.timings.decode, { n: 120, median: 70, p95: 124, max: 130 })
  assert.equal(summary.timings.schedule.median, 3)
  assert.equal(summary.timings.render.median, 5)
  assert.equal(summary.skew, 65)
  assert.equal(summary.accepted, 65)
  assert.equal(summary.span, 2)
  assert.equal(summary.maxAge, 190)
  assert.doesNotMatch(JSON.stringify(summary), /secret|2345678|clientX|closing|delivery|markers/)
  assert.match(timingLines(summary).join(' '), /Envelope decode/)
  assert.doesNotMatch(timingLines({ timings: { dispatch: { n: 1, max: 'private' } } }).join(' '), /private/)
})
