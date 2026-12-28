import { localView, preset } from './local'
import { intent, resolveScope } from '../../../src/telemetry/krpc/scope'
import { compatibilityReport } from './compatibility'
import { profileFor, profileLabel, recognizeProfile } from '../../../src/telemetry/krpc/profiles'
import { createTelemetry } from '../../../src/telemetry/session'
import type { ConnectionLoss, Inventory, Rejection } from '../../../src/telemetry/provider'
import { createDirectProvider } from '../../../src/telemetry/krpc/provider'
import { fixtureSocket, gameSocket } from '../../../src/telemetry/krpc/policy'
import { createSchedule } from '../../../src/telemetry/schedule'
import { benchmarkRows, createMetrics, expiryMs, timingLines } from './metrics'
import { element, fields, group, inventoryStats, show, vector, vesselName, write } from './display'
import { vesselList } from './inventory'

declare const FIXTURE: boolean
let provider = createDirectProvider(FIXTURE)
let owner = createTelemetry(provider, recognizeProfile, expiryMs)
const connect = element('connect') as HTMLButtonElement
const disconnect = element('disconnect') as HTMLButtonElement
const select = (id: string) => element(id) as HTMLSelectElement
const version = select('version')
const mode = select('mode')
const checks = select('checks')
const region = select('region')
let local: ReturnType<typeof localView> | undefined
let discovery = ''
const hybrid = () => ['model','model-map','scoped','coherent','scoped-map'].includes(mode.value)
const validating = () => hybrid() && checks.value === 'on'
const coherent = () => mode.value === 'analysis' || mode.value === 'coherent'
const rendering = select('rendering')
const reduced = () => rendering.value === 'reduced'
const delay = select('delay')
const duration = select('duration')
const run = element('run') as HTMLButtonElement
const stop = element('stop') as HTMLButtonElement
const size = element('size') as HTMLInputElement
const tracks = element('tracks') as HTMLInputElement
const copy = element('copy') as HTMLButtonElement
let choices: ReturnType<typeof vesselList> | undefined
let refresh: number | undefined
let end: number | undefined
let rendered = -1
let mapped = -1
let metrics = [createMetrics(), createMetrics(), createMetrics()]
let limits: NonNullable<Inventory['capabilities']['limits']>
let running = false
let started = 0
let context = ''
let aggregate = ''
let failureSummary = ''
let discovered = false
let lifetime: AbortController | undefined
let system = ''
let attempt = 0

function resetFailure() {
  attempt++
  failureSummary = ''
  element('compatibility').hidden = true
  write('failureSummary', '')
  write('failureCopied', '')
}

function showFailure(reason: ConnectionLoss) {
  if (discovered || document.hidden) return
  failureSummary ||= compatibilityReport(FIXTURE, version.value === '3' ? 3 : 2, reason)
  write('failureSummary', failureSummary)
  element('compatibility').hidden = false
}

element('copyProfile').onclick = async event => {
  if (!event.isTrusted || !system || !discovered || document.hidden) return
  const key = attempt
  const label = version.value === '3' ? '0.9.0 / P3' : '0.8.0 / P2'
  try {
    await navigator.clipboard.writeText((FIXTURE ? 'Synthetic' : 'Game') + ' · ' + label
      + ' · Verified configuration · ' + system + ' · signed frame pending')
    if (key === attempt && system) write('profileCopied', 'Report copied')
  } catch {
    if (key === attempt && system) write('profileCopied', 'Clipboard blocked. Share only the profile heading.')
  }
}

element('copyFailure').onclick = async event => {
  if (!event.isTrusted || !failureSummary || document.hidden) return
  const key = attempt
  let message = 'Report copied'
  try {
    await navigator.clipboard.writeText(failureSummary)
  } catch {
    message = 'Clipboard blocked. Select the report above to copy.'
  }
  if (attempt === key) write('failureCopied', message)
}
element('clearFailure').onclick = () => {
  resetFailure()
  connect.focus()
}
version.onchange = resetFailure

if (FIXTURE) {
  duration.add(new Option('Fixture · 1 warm-up + 10 reads (100 ms delay)', 'burst'))
  duration.add(new Option('Fixture · 1 warm-up + 4 reads (normal delay)', 'cadence'))
}

const failures: Record<Exclude<ConnectionLoss, 'disconnected'>, string> = {
  timeout: 'Timed out. Check the server and approval prompt.',
  refused: 'Connection denied or blocked by policy.',
  protocol: 'Protocol or version mismatch. Check the installed release and connect again.',
  metadata: 'Malformed service metadata.',
  'metadata-limit': 'Service metadata limit exceeded.',
  signature: 'Required service signature mismatch.',
  'provider-error': 'Read failed. Check vessel availability and kRPC version.',
  'session-changed': 'Flight, save or vessel changed. Rediscover before continuing.',
  incompatible: 'Could not verify the planetary system.',
  invalid: 'Incomplete or invalid observation.',
  inventory: 'Invalid, incomplete or oversized inventory.',
  'ut-reversed': 'UT reversed. Rediscover the session.',
  lost: 'Socket unavailable. Check the listener and allowed origin.',
  skew: 'Excessive UT uncertainty. Reduce warp before reconnecting.',
  frame: 'Inconsistent frame or motion. Positions withheld.',
}
write('source', FIXTURE ? 'Synthetic fixture' : 'Disposable game')
write('target', FIXTURE ? fixtureSocket : gameSocket)
write('origin', location.origin)

const primaryMode = () => ['mixed', 'detailed', 'analysis', 'scoped', 'coherent', 'scoped-map'].includes(mode.value)
const backgroundMode = () => ['mixed','background','model-map','scoped-map'].includes(mode.value)
const detailLimit = () => coherent() ? limits.analysis : limits.detailed

function configure() {
  if (!choices) return
  finish()
  resetReport()
  local?.clear()
  const reading = owner.read()
  if (!('session' in reading) || !reading.session.model) return
  const { session } = reading
  element('viewGroup').hidden = element('regionGroup').hidden = element('checkGroup').hidden = !hybrid()
  element('supportGroup').hidden = !hybrid() || !primaryMode() && !validating()
  element('reducedNote').hidden = !reduced()
  element('trackedDetails').hidden = reduced()
  const primary = primaryMode()
  const map = backgroundMode()
  const selected = primary ? choices.ids('selected') : []
  const tracked = map ? choices.ids('tracked') : []
  const max = detailLimit()
  element('detailGroup').hidden = !primary
  element('mapGroup').hidden = element('interval').hidden = !map
  size.max = String(Math.min(choices.length, max))
  tracks.max = String(Math.min(choices.length, limits.background))
  choices.update(primary ? max : 0, map ? limits.background : 0)
  write('count', 'Vessels · ' + choices.length + ' discovered · ' + selected.length
    + ' selected · ' + tracked.length + ' tracked')
  write('limits', (primary ? 'Selected limit ' + max + '. ' : '')
    + (map ? 'Tracking limit ' + limits.background + '. Positions expire after 3 s. ' : '')
    + (coherent() ? 'One checked bracket. Live radio unavailable.' : ''))
  const valid = (!primary || selected.length > 0 && size.validity.valid)
    && (!map || tracked.length > 0 && tracks.validity.valid)
  const purpose = coherent() ? 'analysis' : 'detailed'
  const chosen = preset(session, reading.session.model, selected)
  const ids = primary ? selected : mode.value === 'bodies' ? [] : null
  const support = hybrid() && primary ? chosen.keys : undefined
  const eligible = valid && (!hybrid() || chosen.valid) && owner.trackVessels(tracked)
    && owner.selectVessels(ids, purpose, support) && owner.setValidation(validating() ? chosen.checks : [])
  run.disabled = !eligible || mode.value === 'inventory'
  let closure = ''
  if (hybrid() && eligible) {
    const scope = resolveScope(session, intent(session, 1, purpose, ids, support ? { kind: 'scoped', targets: support } : undefined), limits)
    closure = scope.calls + ' primary RPCs · ' + (support ? 'Measured closure · ' + scope.measured.map(b => b.name).join(', ')
      : 'Clock only. Positions calculated locally.')
    if (validating()) closure += ' · separate checks after primary, then 30 s after completion. Samples expire in 3 s.'
  }
  write('closure', closure)
  run.textContent = duration.value === '0' ? 'Start observations' : 'Start benchmark'
  write('progress', eligible ? '' : !valid ? 'Select a group within each active limit.'
    : !chosen.valid ? 'Preset unavailable for those parents. Choose eligible vessels explicitly.'
    : 'Too many validation targets. Narrow the group or disable extra checks.')
  context = (FIXTURE ? 'Synthetic' : 'Game') + ' · ' + version.selectedOptions[0]!.text
    + ' · ' + system + ' · ' + mode.selectedOptions[0]!.text + ' · ' + selected.length + ' selected · ' + tracked.length + ' tracked'
    + (map ? ' · ' + delay.value + ' s delay' : '') + (reduced() ? ' · reduced rendering' : ' · normal rendering')
  render()
}

function first(field: HTMLInputElement, key: 'selected' | 'tracked') {
  if (field.validity.valid) choices?.first(key, field.valueAsNumber)
  configure()
}

function inventory(session: Inventory) {
  const reading = owner.read()
  if (reading.status !== 'waiting' || !reading.session.model) return
  local = localView(reading.session.model, render)
  checks.value = 'off'
  discovery = session.vessels.length + ' discovered · ' + session.discovery!.calls + ' discovery calls · '
    + session.discovery!.inventoryMs.toFixed(1) + ' ms inventory · ' + reading.session.modelMs!.toFixed(2) + ' ms model'
  discovered = true
  inventoryStats(session, FIXTURE)
  system = profileLabel(profileFor(session.systemId)!) + ' · ' + session.bodies.length + ' bodies'
  if (FIXTURE) element('stats').dataset.discovery = JSON.stringify({ ...session.discovery, modelMs: reading.session.modelMs })
  limits = session.capabilities.limits!
  choices = vesselList(session, key => {
    const field = key === 'selected' ? size : tracks
    field.value = ''
    configure()
  })
  element('hierarchy').hidden = element('controls').hidden = false
  configure()
}

function resetReport() {
  aggregate = ''
  element('report').hidden = true
  element('metrics').replaceChildren()
  delete element('metrics').dataset.summary
  write('copied', '')
  write('localTiming', '')
  write('timingRows', '')
  write('context', '')
}

function report() {
  const now = performance.now()
  const summaries = metrics.map(m => m.summary(now))
  const [primary, background, validation] = summaries
  const model = local?.stats()
  const holder = element('metrics')
  if (FIXTURE) holder.dataset.summary = JSON.stringify({ primary, background, validation, model })
  if ((!primary && !background) || running && reduced()) return summaries
  const elapsed = ((now - started) / 1000).toFixed(1) + ' s'
  write('elapsed', (running ? 'Running · ' : 'Stopped · ') + elapsed)
  write('context', context)
  const total = summaries.reduce((n, r) => n + (r?.actual ?? 0), 0)
  const rate = total * 1000 / Math.max(1, now - started)
  const localStats = model?.runs ? ' · ' + model.view + ' · model mean / max '
    + (model.cpu / model.runs).toFixed(2) + ' / ' + model.max.toFixed(2) + ' ms · graph '
    + model.points + ' samples in ' + model.graphMs.toFixed(1) + ' ms' : ''
  const extra = discovery + ' · ' + rate.toFixed(2) + ' completed RPC/s' + localStats
  write('localTiming', extra)
  const lines = [context, 'Elapsed ' + elapsed, extra, 'Completed brackets only. Warp unknown. Orientation provisional.']
  const timing = ['Timing in ms · median / p95 / max (samples)']
  let index = 0
  for (const [i, summary] of summaries.entries()) {
    if (!summary) continue
    const title = ['Primary', 'Background', 'Independent validation'][i]!
    const rows = benchmarkRows(summary)
    timing.push(title, ...timingLines(summary))
    fields(group(holder, index++, title), rows)
    lines.push(title, ...rows.map(([key, value]) => key + '  ' + value))
  }
  write('timingRows', timing.join('\n'))
  aggregate = [...lines, ...timing].join('\n')
  element('report').hidden = false
  return summaries
}

function finish() {
  clearTimeout(end)
  schedule.stop()
  owner.clearSamples()
  if (running) {
    running = false
    report()
  }
  local?.clear()
  stop.disabled = true
  run.disabled = false
}

function clear(keepReport: boolean) {
  finish()
  run.disabled = true
  clearInterval(refresh)
  choices?.clear()
  local?.dispose()
  local = undefined
  write('profileCopied', '')
  write('closure', '')
  discovery = ''
  choices = undefined
  element('controls').hidden = element('hierarchy').hidden = true
  element('verified').hidden = element('deferred').hidden = true
  element('stats').replaceChildren()
  element('settings').replaceChildren()
  system = ''
  for (const id of ['profile', 'available', 'scope']) write(id, '')
  delete element('stats').dataset.discovery
  for (const id of ['bodies', 'progress', 'limits', 'count']) write(id, '')
  if (!keepReport) resetReport()
  mode.value = 'inventory'
  size.value = tracks.value = '0'
  metrics = [createMetrics(), createMetrics(), createMetrics()]
  const old = provider
  // No second worker during the previous socket's close or forced teardown.
  void old.whenClosed().then(() => {
    if (provider === old) version.disabled = connect.disabled = false
  })
}

function unavailable({ status, report }: { status: string; report?: Rejection }) {
  const reason = report?.reason ?? status
  if (report && reason === 'skew' && report.utS - report.fromUT <= 1) {
    return 'Rejected · temporal skew. The ' + (report.utS - report.fromUT).toFixed(4)
      + ' s bracket exceeds the spatial uncertainty limit. Data withheld. Return to 1× or reduce the group.'
  }
  if (reason === 'skew') return 'Rejected · temporal skew. Game time advanced too far for this read. Data withheld. Return to 1×.'
  if (reason === 'duration') return 'Rejected · processing budget exceeded. Reduce the group.'
  if (reason === 'stale') return 'Stale · expired after 3 s. Waiting for fresh data.'
  return 'Waiting for a valid observation'
}

function render() {
  const reading = owner.read()
  const map = owner.readBackground()
  const stopped = reading.status === 'disconnected' || reading.status === 'unavailable'
  version.disabled = connect.disabled = true
  disconnect.disabled = stopped
  const active = mode.value === 'background' ? map : reading
  const status = reading.status === 'unavailable' ? 'Session ended · ' + failures[reading.reason]
    : reading.status === 'disconnected' ? 'Disconnected'
    : !('session' in reading) ? reading.status.replace('-', ' ')
    : !running ? 'Connected · idle'
    : 'Connected · ' + (active.status === 'fresh' && active.observation.paused ? 'fresh · paused' : active.status)
  write('state', status)
  element('state').dataset.warning = String(reading.status === 'unavailable' || ['stale', 'rejected'].includes(active.status))
  element('primary').hidden = !running || mode.value === 'background'
  element('map').hidden = !running || !backgroundMode()
  if (reading.status !== 'fresh' && rendered !== -1) {
    for (const id of ['vectors', 'orbits', 'frame', 'age', 'clock']) write(id, '')
    element('positions').hidden = true
    rendered = -1
  }
  if (map.status !== 'fresh') {
    write('markers', '')
    write('mapAge', unavailable(map))
    element('mapAge').dataset.warning = String(map.status !== 'waiting')
    mapped = -1
  } else {
    const { diagnostics, fromUT, utS, markers, frame } = map.observation
    element('mapAge').dataset.warning = 'false'
    write('mapAge', 'Fresh · ' + markers.length + ' tracked · UT ' + fromUT + ' → ' + utS + ' s · span ' + (utS - fromUT).toFixed(4)
      + ' s · ' + diagnostics.calls + ' calls in ' + diagnostics.durationMs.toFixed(1)
      + ' ms · age ' + Math.round(map.ageMs) + ' ms')
    if (!reduced() && mapped !== map.sequence) {
      mapped = map.sequence
      const root = map.session.bodies.find(b => b.id === frame.originBodyId)
      write('markers', root?.name + ' · non-rotating · ' + frame.orientation
        + ' · diagnostic bracket\n' + markers.map(m => {
          const index = map.session.vessels.findIndex(v => v.id === m.id)
          return vesselName(map.session, index) + ' [' + vector(m.positionM) + '] m'
        }).join('\n'))
    }
  }
  if (stopped) {
    if (reading.status === 'unavailable') showFailure(reading.reason)
    return clear(reading.status === 'unavailable')
  }
  if (!running) return
  if (hybrid()) local?.render(reading, owner.readValidation(), reduced())
  write('progress', 'Running · ' + Math.floor((performance.now() - started) / 1000) + ' s')
  write('purpose', coherent() ? 'Coherent analysis' : mode.value === 'mixed' ? 'Detailed selection' : mode.selectedOptions[0]!.text)
  element('quality').dataset.warning = String(reading.status !== 'fresh')
  if (reading.status !== 'fresh') {
    write('quality', unavailable(reading))
    return
  }
  write('quality', coherent() ? 'Fresh · coherent' : 'Fresh')
  const { diagnostics: stats, fromUT, utS } = reading.observation
  write('age', 'Age ' + Math.round(reading.ageMs) + ' ms · UT span ' + (utS - fromUT).toFixed(4)
    + ' s · ' + stats!.calls + ' calls in ' + stats!.durationMs.toFixed(1) + ' ms · Sample ' + reading.sequence)
  if (rendered !== reading.sequence) {
    rendered = reading.sequence
    show(reading.session, reading.observation, reduced())
  }
}

function complete() {
  finish()
  write('progress', 'Stopped · ' + ((performance.now() - started) / 1000).toFixed(1) + ' s')
  render()
}

function newSchedule() {
  return createSchedule({
    observe: () => owner.observe(),
    observeBackground: () => owner.observeBackground(),
    observeValidation: () => owner.observeValidation(),
    cancelPending: () => owner.cancelPending(),
  }, (map, delayMs, check) => {
    const now = performance.now()
    const index = check ? 2 : Number(map)
    const reading = check ? owner.readValidation() : map ? owner.readBackground() : owner.read()
    if (!('session' in reading)) {
      if (reading.status === 'unavailable' && reading.reason === 'timeout') metrics[index]!.timedOut()
      return render()
    }
    const short = FIXTURE && ['burst', 'cadence'].includes(duration.value)
    const before = performance.now()
    render()
    metrics[index]!.record(reading, short && !check, now, delayMs, performance.now() - before)
    const [primary, background] = report()
    const target = duration.value === 'burst' ? 10 : 4
    if (short && (mode.value === 'background' || (primary?.n ?? 0) >= target)
      && (!backgroundMode() || (background?.n ?? 0) >= target)) complete()
  })
}

const schedule = newSchedule()
connect.onclick = async event => {
  if (!event.isTrusted || document.hidden || connect.disabled || !['2', '3'].includes(version.value)) return
  resetReport()
  resetFailure()
  discovered = false
  lifetime?.abort()
  lifetime = new AbortController()
  const { signal } = lifetime
  window.addEventListener('pagehide', shutdown, { signal })
  document.addEventListener('freeze', shutdown, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) shutdown() }, { signal })
  const protocol = version.value === '2' ? 2 : 3
  const key = attempt
  provider = createDirectProvider(FIXTURE, {}, protocol, issue => {
    if (key === attempt) failureSummary = compatibilityReport(FIXTURE, protocol, 'incompatible', issue)
  }, (reason, metadata) => {
    if (key === attempt) failureSummary = compatibilityReport(FIXTURE, protocol, reason, undefined, metadata)
  })
  const current = createTelemetry(provider, recognizeProfile, expiryMs)
  owner = current
  refresh = window.setInterval(render, 150)
  const ready = current.connect()
  render()
  await ready
  if (owner !== current) return
  const result = current.read()
  if (result.status === 'waiting') inventory(result.session)
  render()
}

run.onclick = event => {
  if (!event.isTrusted || document.hidden || running || run.disabled || !choices) return
  if (!['2', '5', '10'].includes(delay.value)) return
  const burst = FIXTURE && duration.value === 'burst'
  running = true
  started = performance.now()
  run.disabled = true
  stop.disabled = false
  metrics = [createMetrics(started), createMetrics(started), createMetrics(started)]
  resetReport()
  schedule.start({
    validation: validating(),
    primary: mode.value !== 'background', background: backgroundMode(),
    backgroundMs: burst ? 100 : Number(delay.value) * 1000, primaryMs: burst ? 100 : 1000,
  })
  if (duration.value !== '0') end = window.setTimeout(complete, (Number(duration.value) || 90) * 1000)
  render()
}

copy.onclick = async event => {
  if (!event.isTrusted || !aggregate) return
  try {
    await navigator.clipboard.writeText(aggregate)
    write('copied', 'Aggregate copied')
  } catch {
    write('copied', 'Clipboard blocked. Select the benchmark panel to copy.')
  }
}

function shutdown() {
  // A single navigation can deliver visibilitychange, pagehide and freeze
  // after an explicit disconnect. Release the worker before touching DOM.
  if (!lifetime) return
  owner.disconnect()
  lifetime.abort()
  lifetime = undefined
  resetFailure()
  render()
}
stop.onclick = complete
disconnect.onclick = shutdown
size.oninput = () => first(size, 'selected')
tracks.oninput = () => first(tracks, 'tracked')
select('support').onchange = checks.onchange = region.onchange = mode.onchange = rendering.onchange = delay.onchange = duration.onchange = configure
