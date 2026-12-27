import { createTelemetry } from '../../../src/telemetry/session'
import { maxSelectedVessels, type ConnectionLoss, type Inventory, type Observation } from '../../../src/telemetry/provider'
import { createDirectProvider } from '../../../src/telemetry/krpc/provider'
import { fixtureSocket, gameSocket } from '../../../src/telemetry/krpc/policy'
import { utToGameDate } from '../../../src/utils/gameTime'
import type { Vector3 } from '../../../src/types/orbital'

declare const FIXTURE: boolean
const owner = createTelemetry(createDirectProvider(FIXTURE), 'stock', 3000)
const element = (id: string) => document.getElementById(id)!
const connect = element('connect') as HTMLButtonElement
const disconnect = element('disconnect') as HTMLButtonElement
const spatial = element('spatial') as HTMLInputElement
const list = element('vessels')
const choices = new Map<string, HTMLInputElement>()
let active: symbol | undefined
let generation = 0
let poll: number | undefined
let refresh: number | undefined
let rendered = -1

const failures: Record<Exclude<ConnectionLoss, 'disconnected'>, string> = {
  timeout: 'Timed out. Check the server and approval prompt.',
  refused: 'Connection denied or blocked by policy.',
  protocol: 'Unsupported kRPC protocol, service or response.',
  'provider-error': 'Read failed. Check vessel availability and kRPC 0.8.0.',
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
element('target').textContent = 'kRPC 0.8.0 · ' + endpoint
element('origin').textContent = location.origin

function selection() {
  const ids = [...choices].filter(([, box]) => box.checked).map(([id]) => id)
  for (const box of choices.values()) box.disabled = !box.checked && ids.length >= maxSelectedVessels
  element('selection').hidden = !spatial.checked
  element('count').textContent = 'Select vessels · ' + ids.length + ' of ' + maxSelectedVessels + ' selected'
  owner.selectVessels(spatial.checked ? ids : null)
  render()
}

function inventory(session: Inventory) {
  const stats = session.discovery!
  element('stats').textContent = 'Stock verified · ' + session.bodies.length + ' bodies · ' + session.vessels.length
    + ' vessels · Connect ' + stats.durationMs.toFixed(1) + ' ms including inventory ' + stats.inventoryMs.toFixed(1)
    + ' ms · ' + stats.calls + ' calls'
  const parent = (id?: string | null) => session.bodies.find(b => b.id === id)?.name ?? 'root'
  element('bodies').textContent = session.bodies.map(b => b.name + ' · ' + parent(b.parentId)
    + ' · ' + b.radiusM + ' m · GM ' + b.gravitationalParameter + ' m³/s²').join('\n')
  for (const [i, vessel] of session.vessels.entries()) {
    const label = document.createElement('label')
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.onchange = selection
    choices.set(vessel.id, box)
    label.append(box, ' ' + (i + 1) + '. ' + (vessel.name || 'Unnamed') + ' · ' + parent(vessel.parentId))
    list.append(label)
  }
  element('controls').hidden = false
  selection()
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

function render() {
  const reading = owner.read()
  const stopped = reading.status === 'disconnected' || reading.status === 'unavailable'
  connect.disabled = !stopped
  disconnect.disabled = stopped
  const status = reading.status === 'unavailable' ? failures[reading.reason] : reading.status.replace('-', ' ')
  if (element('state').textContent !== status) element('state').textContent = status
  if (reading.status !== 'fresh') {
    for (const id of ['vectors', 'frame', 'age', 'clock']) element(id).textContent = ''
    element('positions').hidden = true
    rendered = -1
  }
  if (stopped) {
    clearInterval(refresh)
    clearTimeout(poll)
    generation++
    active = undefined
    choices.clear()
    list.replaceChildren()
    element('controls').hidden = true
    element('stats').textContent = element('bodies').textContent = ''
    spatial.checked = false
    return
  }
  if (!('session' in reading)) return
  if (active !== reading.session.connectionId) {
    active = reading.session.connectionId
    inventory(reading.session)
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

async function observe(run: number) {
  if (run !== generation) return
  await owner.observe()
  if (run !== generation) return
  render()
  if (run === generation) poll = window.setTimeout(() => void observe(run), 1000)
}

connect.onclick = async event => {
  if (!event.isTrusted || document.hidden) return
  const run = ++generation
  refresh = window.setInterval(render, 150)
  const ready = owner.connect()
  render()
  await ready
  if (generation !== run) return
  render()
  await observe(run)
}
function stop() {
  owner.disconnect()
  render()
}
disconnect.onclick = stop
spatial.onchange = selection
window.addEventListener('pagehide', stop)
document.addEventListener('freeze', stop)
document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })
