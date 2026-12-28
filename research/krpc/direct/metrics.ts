import type { TimingPhase, Timings } from '../../../src/telemetry/provider'
import type { createTelemetry } from '../../../src/telemetry/session'

type Owner = ReturnType<typeof createTelemetry>
type Reading = ReturnType<Owner['read']> | ReturnType<Owner['readBackground']>
type Measurement = { ms: number; age?: number; timings: Timings }
const labels: Record<TimingPhase, string> = {
  schedule: 'Scheduler delay', dispatch: 'Dispatch to worker', flight: 'Flight guards', opening: 'Opening UT',
  axes: 'Frame checks', identity: 'Vessel identity / state', bodies: 'Body motion', vessels: 'Vessel frames / motion',
  markers: 'Background positions', closing: 'Closing UT', validation: 'Residual checks',
  decode: 'Envelope decode (nested)', delivery: 'Delivery to page', render: 'Reading DOM update',
}
const phases = Object.keys(labels) as TimingPhase[]
const timing = (ms?: number) => ms !== undefined && Number.isFinite(ms) && ms >= 0 && ms <= 60000
export const expiryMs = 3000

// Exact run totals with bounded storage for quantiles. Only aggregate
// information leaves this module. Never retain a reading, handle or clock.
export function createMetrics(start = performance.now()) {
  const samples: Measurement[] = []
  let warm = false
  let n = 0, accepted = 0, skew = 0, duration = 0, timeout = 0, expired = 0
  let first = 0, last = 0, max = 0, span = 0, peak = 0, calls = 0, maxAge = 0
  let requested = 0, scoped = 0, verified = 0, position = 0, velocity = 0, limit = 0, speedLimit = 0
  let freshMs = 0, validUntil = 0
  function advance(now: number) {
    freshMs += Math.max(0, Math.min(now, validUntil) - last)
    validUntil = 0
    if (!n) first = now
    last = now
    n++
  }
  function record(reading: Reading, warmup: boolean, now = performance.now(), schedule?: number, render?: number) {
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
    requested += bracket.measurement?.requested ?? stats.calls
    scoped = Math.max(scoped, bracket.measurement?.bodyIds.length ?? 0)
    if (fresh) {
      verified = Math.max(verified, bracket.measurement?.bodyIds.length ?? 0)
      if (reading.observation.kind !== 'background') {
        for (const r of reading.observation.diagnostics?.residuals ?? []) {
          position = Math.max(position, r.positionM)
          velocity = Math.max(velocity, r.velocityMps)
          limit = Math.max(limit, r.limitM)
          speedLimit = Math.max(speedLimit, r.limitMps)
        }
      }
      accepted++
      maxAge = Math.max(maxAge, reading.ageMs)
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
    const timings: Timings = {}
    for (const phase of phases) {
      const ms = phase === 'schedule' ? schedule : phase === 'render' ? render : stats.timings?.[phase]
      if (timing(ms)) timings[phase] = ms
    }
    samples.push({ ms: stats.durationMs, age: fresh ? reading.ageMs : undefined, timings })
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
    const timings: Partial<Record<TimingPhase, { median: number; p95: number; max: number; n: number }>> = {}
    for (const phase of phases) {
      const values = samples.flatMap(s => s.timings[phase] ?? [])
      if (values.length) timings[phase] = { median: percentile(values, .5)!, p95: percentile(values, .95)!,
        max: Math.max(...values), n: values.length }
    }
    const elapsed = now - start
    const available = freshMs + Math.max(0, Math.min(now, validUntil) - last)
    return {
      n, accepted, rejected: n - accepted, percent: 100 * accepted / n, skew, duration, timeout, expired,
      median: percentile(durations, .5), p95: percentile(durations, .95), max: durations.length ? max : undefined,
      medianAge: percentile(ages, .5), age: percentile(ages, .95), maxAge: accepted ? maxAge : undefined, span, timings,
      calls: n > timeout + expired ? calls / (n - timeout - expired) : undefined, peak,
      cadence: n > 1 ? (last - first) / (n - 1) : undefined,
      requested, actual: calls, scoped, verified, position, velocity, limit, speedLimit,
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
    ['Age · median / p95 / max', ms(s.medianAge) + ' / ' + ms(s.age) + ' / ' + ms(s.maxAge)],
    ['Maximum UT span', s.span.toFixed(4) + ' s'],
    ['Mean interval', ms(s.cadence)],
    ['RPCs per read / peak in flight', (s.calls?.toFixed(1) ?? '—') + ' / ' + s.peak],
    ['RPCs requested / sent¹', s.requested + ' / ' + s.actual],
    ['Measured scope / accepted bodies', s.scoped + ' / ' + s.verified],
    ['Peak residual / peak limit · m', s.limit ? s.position.toFixed(3) + ' / ' + s.limit.toFixed(3) : '—'],
    ['Peak residual / peak limit · m/s', s.speedLimit ? s.velocity.toFixed(4) + ' / ' + s.speedLimit.toFixed(4) : '—'],
    ['Without fresh data', (s.unavailableMs / 1000).toFixed(2) + ' s'],
  ] as const
}

// Fixed labels, bounded numeric values and no browser or input identifiers.
// Phase times overlap. They must never be added to estimate the UT bracket.
export function timingLines(s: Summary) {
  return phases.flatMap(phase => {
    const row = s.timings[phase]
    if (!row || ![row.median, row.p95, row.max].every(timing) || !Number.isInteger(row.n) || row.n < 1 || row.n > 120) return []
    return [labels[phase] + '  ' + [row.median, row.p95, row.max].map(n => n.toFixed(2)).join(' / ') + '  (' + row.n + ')']
  })
}
