import { createTelemetry } from '../../../src/telemetry/session'
import type { ConnectionLoss, Inventory, Observation } from '../../../src/telemetry/provider'
import { createDirectProvider } from '../../../src/telemetry/krpc/provider'
import { fixtureSocket, gameSocket } from '../../../src/telemetry/krpc/policy'
import { utToGameDate } from '../../../src/utils/gameTime'
import type { Vector3 } from '../../../src/types/orbital'
import { createSchedule } from '../../../src/telemetry/schedule'
import { createMetrics, describeMetrics } from './metrics'

declare const FIXTURE: boolean
let owner = createTelemetry(createDirectProvider(FIXTURE), 'stock', 3000)
const element = (id: string) => document.getElementById(id)!
const connect = element('connect') as HTMLButtonElement
const disconnect = element('disconnect') as HTMLButtonElement
const select = (id: string) => element(id) as HTMLSelectElement
const version = select('version')
const mode = select('mode')
const delay = select('delay')
const duration = select('duration')
const run = element('run') as HTMLButtonElement
const stop = element('stop') as HTMLButtonElement
const size = element('size') as HTMLInputElement
const tracks = element('tracks') as HTMLInputElement
const list = element('vessels')
const choices: { id: string; selected: HTMLInputElement; tracked: HTMLInputElement }[] = []
let refresh: number | undefined
let end: number | undefined
let rendered = -1
let mapped = -1
let metrics = [createMetrics(), createMetrics()]
let limits: NonNullable<Inventory['capabilities']['limits']>
let running = false
let started = 0

if (FIXTURE) {
  duration.add(new Option('Fixture · 1 warm-up + 10 reads (100 ms delay)', 'burst'))
  duration.add(new Option('Fixture · 1 warm-up + 4 reads (normal delay)', 'cadence'))
}

const failures: Record<Exclude<ConnectionLoss, 'disconnected'>, string> = {
  timeout: 'Timed out. Check the server and approval prompt.',
  refused: 'Connection denied or blocked by policy.',
  protocol: 'Protocol, version or service mismatch. Check the installed release and connect again.',
  'provider-error': 'Read failed. Check vessel availability and kRPC version.',
  'session-changed': 'Flight, save or vessel changed. Rediscover before continuing.',
  incompatible: 'Could not verify the Stock system.',
  invalid: 'Incomplete or invalid observation.',
  inventory: 'Invalid, incomplete or oversized inventory.',
  'ut-reversed': 'UT reversed. Rediscover the session.',
  lost: 'Socket unavailable. Check the listener and allowed origin.',
  skew: 'Excessive UT uncertainty. Reduce warp before reconnecting.',
  frame: 'Inconsistent frame or motion. Positions withheld.',
}
const endpoint = FIXTURE ? 'Synthetic fixture · ' + fixtureSocket : 'Disposable game · ' + gameSocket
element('target').textContent = endpoint
element('origin').textContent = location.origin

const primaryMode = () => ['mixed', 'detailed', 'analysis'].includes(mode.value)
const backgroundMode = () => mode.value === 'mixed' || mode.value === 'background'
const detailLimit = () => mode.value === 'analysis' ? limits.analysis : limits.detailed

function configure() {
  finish()
  const primary = primaryMode()
  const map = backgroundMode()
  const selected = primary ? choices.filter(r => r.selected.checked).map(r => r.id) : []
  const tracked = map ? choices.filter(r => r.tracked.checked).map(r => r.id) : []
  const max = detailLimit()
  element('detailGroup').hidden = !primary
  element('mapGroup').hidden = element('interval').hidden = !map
  size.max = String(Math.min(choices.length, max))
  tracks.max = String(Math.min(choices.length, limits.background))
  for (const { selected: a, tracked: b } of choices) {
    a.parentElement!.hidden = !primary
    b.parentElement!.hidden = !map
    a.disabled = !a.checked && selected.length >= max
    b.disabled = !b.checked && tracked.length >= limits.background
  }
  element('count').textContent = 'Vessels · ' + choices.length + ' discovered · ' + selected.length
    + ' selected · ' + tracked.length + ' tracked'
  element('limits').textContent = (primary ? 'Selected limit ' + max + '. ' : '')
    + (map ? 'Tracking limit ' + limits.background + '. Positions expire after 3 s. ' : '')
    + (mode.value === 'analysis' ? 'One checked bracket. No signal calculation.' : '')
  const valid = (!primary || selected.length > 0 && size.validity.valid)
    && (!map || tracked.length > 0 && tracks.validity.valid)
  run.disabled = !valid || mode.value === 'inventory'
  const purpose = mode.value === 'analysis' ? 'analysis' : 'detailed'
  if (valid && (!owner.trackVessels(tracked)
      || !owner.selectVessels(primary ? selected : mode.value === 'bodies' ? [] : null, purpose))) {
    run.disabled = true
  }
  run.textContent = duration.value === '0' ? 'Start observations' : 'Start benchmark'
  element('progress').textContent = valid ? '' : 'Select a group within each active limit.'
  element('metrics').hidden = true
  delete element('metrics').dataset.summary
  render()
}

function first(field: HTMLInputElement, key: 'selected' | 'tracked') {
  if (field.validity.valid) choices.forEach((row, i) => { row[key].checked = i < field.valueAsNumber })
  configure()
}

function inventory(session: Inventory) {
  const stats = session.discovery!
  element('stats').textContent = 'Verified kRPC ' + stats.serverVersion + ' · Protocol ' + stats.protocol + ' · Stock verified · ' + session.bodies.length + ' bodies · ' + session.vessels.length
    + ' vessels · Connect ' + stats.durationMs.toFixed(1) + ' ms including inventory ' + stats.inventoryMs.toFixed(1)
    + ' ms · ' + stats.calls + ' calls'
  const parent = (id?: string | null) => session.bodies.find(b => b.id === id)?.name ?? 'root'
  element('bodies').textContent = session.bodies.map(b => b.name + ' · ' + parent(b.parentId)
    + ' · ' + b.radiusM + ' m · GM ' + b.gravitationalParameter + ' m³/s²').join('\n')
  limits = session.capabilities.limits!
  element('stats').textContent += ' · Complete within ' + session.coverage!.vesselLimit + ' vessels'
  for (const [i, vessel] of session.vessels.entries()) {
    const row = document.createElement('div')
    row.className = 'row'
    const title = document.createElement('span')
    const name = (i + 1) + '. ' + (vessel.name || 'Unnamed')
    const state = vessel.atDiscovery!
    title.textContent = name + ' · ' + parent(vessel.parentId) + ' · ' + state.situation
      + (state.loaded ? ' · loaded' : ' · unloaded') + (state.packed ? ' · packed' : ' · unpacked')
    row.append(title)
    function box(label: string, field: HTMLInputElement) {
      const holder = document.createElement('label')
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.setAttribute('aria-label', label + ' ' + name)
      input.onchange = () => { field.value = ''; configure() }
      holder.append(input, label)
      row.append(holder)
      return input
    }
    choices.push({ id: vessel.id, selected: box('Select', size), tracked: box('Track', tracks) })
    list.append(row)
  }
  element('controls').hidden = false
  configure()
}

const vector = (v: Readonly<Vector3>) => [v.x, v.y, v.z].map(x => x.toFixed(3)).join(', ')

function show(session: Inventory, sample: Observation) {
  const date = utToGameDate(sample.utS, 'kerbin')
  element('clock').textContent = 'UT ' + sample.fromUT + ' → ' + sample.utS + ' s'
    + (date ? ' · Kerbin Y' + date.year + ' D' + date.day : '') + (sample.paused ? ' · Paused' : '')
  const positions = sample.positions
  if (!positions) return
  const { frame, bodies, vessels } = positions
  const body = (id: string) => session.bodies.find(b => b.id === id)?.name
  element('frame').textContent = body(frame.originBodyId) + ' · ' + frame.handedness + '-handed · ' + frame.orientation
    + ' · D [' + frame.basis!.direction.join(', ') + '] · N [' + frame.basis!.north.join(', ') + ']'
  element('vectors').textContent = [...(vessels ?? []), ...bodies].map(p => {
    const idx = session.vessels.findIndex(v => v.id === p.id)
    const title = p.state ? (idx + 1) + '. ' + (session.vessels[idx]?.name || 'Unnamed') + ' · ' + body(p.state.parentId)
      + ' · ' + p.state.situation + (p.state.loaded ? ' · loaded' : ' · unloaded') + (p.state.packed ? ' · packed' : ' · unpacked')
      : body(p.id)
    const r = sample.diagnostics!.residuals.find(r => r.id === p.id)
    return title + '\n[' + vector(p.positionM) + '] m\n[' + vector(p.velocityMps!) + '] m/s'
      + (p.parentFrame ? '\nParent frame [' + vector(p.parentFrame.positionM) + '] m · [' + vector(p.parentFrame.velocityMps) + '] m/s' : '')
      + (r ? '\nResidual / limit   ' + r.positionM.toFixed(3) + ' / ' + r.limitM.toFixed(3) + ' m    '
        + r.velocityMps.toFixed(4) + ' / ' + r.limitMps.toFixed(4) + ' m/s' : '')
  }).join('\n\n')
  element('positions').hidden = false
}

function finish() {
  clearTimeout(end)
  schedule.stop()
  owner.clearSamples()
  running = false
  stop.disabled = true
  run.disabled = false
}

function clear() {
  finish()
  clearInterval(refresh)
  choices.length = 0
  list.replaceChildren()
  element('controls').hidden = true
  for (const id of ['stats', 'bodies', 'metrics', 'progress', 'limits', 'count']) element(id).textContent = ''
  delete element('metrics').dataset.summary
  mode.value = 'inventory'
  size.value = tracks.value = '0'
  metrics = [createMetrics(), createMetrics()]
}

function render() {
  const reading = owner.read()
  const map = owner.readBackground()
  const stopped = reading.status === 'disconnected' || reading.status === 'unavailable'
  version.disabled = connect.disabled = !stopped
  disconnect.disabled = stopped
  const status = reading.status === 'unavailable' ? failures[reading.reason]
    : 'session' in reading && !running ? 'Connected · idle'
    : mode.value === 'background' ? map.status : reading.status.replace('-', ' ')
  if (element('state').textContent !== status) element('state').textContent = status
  if (reading.status !== 'fresh') {
    for (const id of ['vectors', 'frame', 'age', 'clock']) element(id).textContent = ''
    element('positions').hidden = true
    rendered = -1
  }
  element('map').hidden = stopped || !backgroundMode()
  if (map.status !== 'fresh') {
    element('markers').textContent = ''
    element('mapAge').textContent = map.status === 'rejected' ? 'Rejected · ' + map.report.reason : map.status
    mapped = -1
  } else {
    const { diagnostics, fromUT, utS, markers, frame } = map.observation
    element('mapAge').textContent = 'UT ' + fromUT + ' → ' + utS + ' s · span ' + (utS - fromUT).toFixed(4)
      + ' s · ' + diagnostics.calls + ' calls in ' + diagnostics.durationMs.toFixed(1)
      + ' ms · age ' + Math.round(map.ageMs) + ' ms'
    if (mapped !== map.sequence) {
      mapped = map.sequence
      const root = map.session.bodies.find(b => b.id === frame.originBodyId)
      element('markers').textContent = root?.name + ' · non-rotating · ' + frame.orientation
        + ' · diagnostic bracket\n' + markers.map(m => {
          const index = map.session.vessels.findIndex(v => v.id === m.id)
          return (index + 1) + '. ' + (map.session.vessels[index]?.name || 'Unnamed') + ' [' + vector(m.positionM) + '] m'
        }).join('\n')
    }
  }
  if (stopped) return clear()
  if (running) element('progress').textContent = 'Running · ' + Math.floor((performance.now() - started) / 1000) + ' s'
  if (reading.status === 'rejected') {
    element('age').textContent = 'Group rejected · ' + reading.report.reason + '. Reduce group size or warp.'
  }
  if (reading.status !== 'fresh') return
  const { diagnostics: stats, fromUT, utS } = reading.observation
  element('age').textContent = 'Age ' + Math.round(reading.ageMs) + ' ms · UT span ' + (utS - fromUT).toFixed(4)
    + ' s · ' + stats!.calls + ' calls in ' + stats!.durationMs.toFixed(1) + ' ms · Sample ' + reading.sequence
  if (rendered !== reading.sequence) {
    rendered = reading.sequence
    show(reading.session, reading.observation)
  }
}

function complete() {
  finish()
  element('progress').textContent = 'Stopped · ' + ((performance.now() - started) / 1000).toFixed(1) + ' s'
  render()
}

function newSchedule() { return createSchedule(owner, map => {
  const reading = map ? owner.readBackground() : owner.read()
  if (!('session' in reading)) return render()
  const short = FIXTURE && ['burst', 'cadence'].includes(duration.value)
  metrics[Number(map)]!.record(reading, short)
  const [primary, background] = metrics.map(m => m.summary())
  const output = element('metrics')
  output.hidden = false
  output.textContent = [describeMetrics('Primary', primary), describeMetrics('Background', background)]
    .filter(Boolean).join('\n') || 'Warm-up'
  if (FIXTURE) output.dataset.summary = JSON.stringify({ primary, background })
  render()
  const target = duration.value === 'burst' ? 10 : 4
  if (short && (mode.value === 'background' || (primary?.n ?? 0) >= target)
    && (!backgroundMode() || (background?.n ?? 0) >= target)) complete()
})

}
let schedule = newSchedule()
connect.onclick = async event => {
  if (!event.isTrusted || document.hidden) return
  if (connect.disabled || !['2', '3'].includes(version.value)) return
  owner = createTelemetry(createDirectProvider(FIXTURE, {}, version.value === '2' ? 2 : 3), 'stock', 3000)
  schedule = newSchedule()
  refresh = window.setInterval(render, 150)
  const ready = owner.connect()
  render()
  await ready
  const result = owner.read()
  if (result.status === 'waiting') inventory(result.session)
  render()
}

run.onclick = event => {
  if (!event.isTrusted || document.hidden || running) return
  if (!['2', '5', '10'].includes(delay.value)) return
  const burst = FIXTURE && duration.value === 'burst'
  running = true
  started = performance.now()
  run.disabled = true
  stop.disabled = false
  metrics = [createMetrics(), createMetrics()]
  element('metrics').hidden = true
  delete element('metrics').dataset.summary
  schedule.start({
    primary: mode.value !== 'background', background: backgroundMode(),
    backgroundMs: burst ? 100 : Number(delay.value) * 1000, primaryMs: burst ? 100 : 1000,
  })
  if (duration.value !== '0') end = window.setTimeout(complete, (Number(duration.value) || 90) * 1000)
  render()
}

function shutdown() {
  owner.disconnect()
  render()
}
stop.onclick = complete
disconnect.onclick = shutdown
size.oninput = () => first(size, 'selected')
tracks.oninput = () => first(tracks, 'tracked')
mode.onchange = delay.onchange = duration.onchange = configure
window.addEventListener('pagehide', shutdown)
document.addEventListener('freeze', shutdown)
document.addEventListener('visibilitychange', () => { if (document.hidden) shutdown() })
