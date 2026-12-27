import type { createTelemetry } from '../../../src/telemetry/session'

type Owner = ReturnType<typeof createTelemetry>
type Reading = ReturnType<Owner['read']> | ReturnType<Owner['readBackground']>
type Measurement = {
  ms: number; calls: number; age?: number; span: number; peak: number; end: number; rejected?: string
}

// Bounded, aggregate-only diagnostics. Absolute game time, handles, inventory
// content and coordinates never enter the performance record.
export function createMetrics() {
  const samples: Measurement[] = []
  let warm = false
  function record(reading: Reading, warmup: boolean) {
    const fresh = reading.status === 'fresh'
    if (!fresh && reading.status !== 'rejected') return
    const bracket = fresh ? reading.observation : reading.report
    const stats = fresh ? reading.observation.diagnostics! : reading.report
    if (warmup && !warm) {
      warm = true
      return
    }
    if (samples.length === 120) samples.shift()
    samples.push({
      ms: stats.durationMs, calls: stats.calls, peak: stats.peak ?? 0, span: bracket.utS - bracket.fromUT,
      age: fresh ? reading.ageMs : undefined, end: performance.now(), rejected: fresh ? undefined : reading.report.reason,
    })
  }
  function summary() {
    const n = samples.length
    if (!n) return
    function percentile(values: number[], fraction: number) {
      return values.sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1]
    }
    const durations = samples.map(r => r.ms)
    const ages = samples.flatMap(r => r.age === undefined ? [] : [r.age])
    return {
      n, accepted: ages.length, rejected: n - ages.length,
      skew: samples.filter(r => r.rejected === 'skew').length,
      duration: samples.filter(r => r.rejected === 'duration').length,
      median: percentile(durations, .5)!, p95: percentile(durations, .95)!,
      age: percentile(ages, .95), span: Math.max(...samples.map(r => r.span)),
      calls: samples.reduce((sum, r) => sum + r.calls, 0) / n,
      peak: Math.max(...samples.map(r => r.peak)),
      cadence: n > 1 ? (samples[n - 1]!.end - samples[0]!.end) / (n - 1) : undefined,
    }
  }
  return { record, summary }
}

export function describeMetrics(label: string, values: ReturnType<ReturnType<typeof createMetrics>['summary']>) {
  if (!values) return ''
  return label + ' · ' + values.accepted + ' accepted · ' + values.rejected + ' rejected'
    + ' (' + values.skew + ' skew, ' + values.duration + ' over budget)'
    + '\nMedian / p95 ' + values.median.toFixed(1) + ' / ' + values.p95.toFixed(1) + ' ms · '
    + values.calls.toFixed(1) + ' calls/read · peak ' + values.peak + ' in flight'
    + '\nMax UT span ' + values.span.toFixed(4) + ' s · p95 age ' + (values.age?.toFixed(1) ?? '—')
    + ' ms · mean interval ' + (values.cadence?.toFixed(1) ?? '—') + ' ms'
}
