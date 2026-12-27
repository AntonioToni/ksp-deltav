import type { createTelemetry } from '../../../src/telemetry/session'

type Owner = ReturnType<typeof createTelemetry>
type Reading = ReturnType<Owner['read']> | ReturnType<Owner['readBackground']>
type Measurement = { ms: number; age?: number }
export const expiryMs = 3000

// Exact run totals with bounded storage for quantiles. Only aggregate
// information leaves this module. Never retain a reading, handle or clock.
export function createMetrics(start = performance.now()) {
  const samples: Measurement[] = []
  let warm = false
  let n = 0, accepted = 0, skew = 0, duration = 0, timeout = 0, expired = 0
  let first = 0, last = 0, max = 0, span = 0, peak = 0, calls = 0
  let freshMs = 0, validUntil = 0
  function advance(now: number) {
    freshMs += Math.max(0, Math.min(now, validUntil) - last)
    validUntil = 0
    if (!n) first = now
    last = now
    n++
  }
  function record(reading: Reading, warmup: boolean, now = performance.now()) {
    if (warmup && !warm) {
      warm = true
      last = start = now
      if (reading.status === 'fresh') validUntil = now + expiryMs - reading.ageMs
      return
    }
    if (reading.status === 'stale') {
      advance(now)
      expired++
      return
    }
    const fresh = reading.status === 'fresh'
    if (!fresh && reading.status !== 'rejected') return
    advance(now)
    const bracket = fresh ? reading.observation : reading.report
    const stats = fresh ? reading.observation.diagnostics! : reading.report
    if (fresh) {
      accepted++
      validUntil = now + expiryMs - reading.ageMs
    } else {
      if (reading.report.reason === 'skew') skew++
      if (reading.report.reason === 'duration') duration++
    }
    max = Math.max(max, stats.durationMs)
    span = Math.max(span, bracket.utS - bracket.fromUT)
    peak = Math.max(peak, stats.peak ?? 0)
    calls += stats.calls
    if (samples.length === 120) samples.shift()
    samples.push({ ms: stats.durationMs, age: fresh ? reading.ageMs : undefined })
  }
  function timedOut(now = performance.now()) {
    advance(now)
    timeout++
  }
  function summary(now = performance.now()) {
    if (!n) return
    function percentile(values: number[], fraction: number) {
      return values.sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1]
    }
    const durations = samples.map(r => r.ms)
    const ages = samples.flatMap(r => r.age === undefined ? [] : [r.age])
    const elapsed = now - start
    const available = freshMs + Math.max(0, Math.min(now, validUntil) - last)
    return {
      n, accepted, rejected: n - accepted, percent: 100 * accepted / n, skew, duration, timeout, expired,
      median: percentile(durations, .5), p95: percentile(durations, .95), max: durations.length ? max : undefined,
      medianAge: percentile(ages, .5), age: percentile(ages, .95), span,
      calls: n > timeout + expired ? calls / (n - timeout - expired) : undefined, peak,
      cadence: n > 1 ? (last - first) / (n - 1) : undefined,
      elapsed, unavailableMs: Math.max(0, elapsed - available),
    }
  }
  return { record, timedOut, summary }
}

export type Summary = NonNullable<ReturnType<ReturnType<typeof createMetrics>['summary']>>
const ms = (v?: number) => v === undefined ? '—' : v.toFixed(1) + ' ms'

// Both the clipboard and the display use this explicit list of numeric fields.
export function benchmarkRows(s: Summary) {
  return [
    ['Accepted / rejected', s.accepted + ' / ' + s.rejected + ' · ' + s.percent.toFixed(1) + '%'],
    ['Skew / budget / timeout / expired', [s.skew, s.duration, s.timeout, s.expired].join(' / ')],
    ['Latency · median / p95', ms(s.median) + ' / ' + ms(s.p95)],
    ['Maximum latency', ms(s.max)],
    ['Age · median / p95', ms(s.medianAge) + ' / ' + ms(s.age)],
    ['Maximum UT span', s.span.toFixed(4) + ' s'],
    ['Mean interval', ms(s.cadence)],
    ['RPCs per read / peak in flight', (s.calls?.toFixed(1) ?? '—') + ' / ' + s.peak],
    ['Without fresh data', (s.unavailableMs / 1000).toFixed(2) + ' s'],
  ] as const
}
