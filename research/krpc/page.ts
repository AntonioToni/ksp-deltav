import { freshness, intervalMs } from './lifecycle.ts'
import type { Inventory, Sample } from './telemetry.ts'

const start = document.querySelector<HTMLButtonElement>('#connect')!
const stop = document.querySelector<HTMLButtonElement>('#disconnect')!
const selection = document.querySelector('select')!
const state = document.querySelector('#state')!
const detail = document.querySelector('#detail')!
const inventory = document.querySelector('#inventory')!
const data = document.querySelector('#data')!
const age = document.querySelector('#age')!
let active: Worker | undefined
let deadline: number
let next: number
let tick: number
let last: { at: number, sample: Sample } | undefined

function render() {
  const ageMs = last && performance.now() - last.at
  const status = last && ageMs !== undefined
    ? freshness(ageMs, last.sample.vessel?.id ?? '', selection.value) : 'unavailable'
  state.textContent = status
  age.textContent = ageMs === undefined ? 'No sample' : 'Read started ' + (ageMs / 1000).toFixed(1) + ' s ago'
  data.textContent = status === 'live' ? JSON.stringify(last?.sample, null, 2) : ''
}

function disconnect(message: string, unavailable = false) {
  const worker = active
  active = undefined
  clearTimeout(deadline)
  clearTimeout(next)
  clearInterval(tick)
  if (worker) {
    // close() sends the protocol disconnect. Termination also covers a stalled
    // connect/GetServices, for which the client has no cancellation handle.
    const fallback = window.setTimeout(() => worker.terminate(), 1250)
    worker.onmessage = ({ data }) => {
      if (data.closed) {
        clearTimeout(fallback)
        worker.terminate()
      }
    }
    worker.postMessage({ close: true })
  }
  last = undefined
  selection.replaceChildren(new Option('UT only', ''))
  selection.disabled = stop.disabled = true
  start.disabled = false
  data.textContent = age.textContent = inventory.textContent = ''
  state.textContent = unavailable ? 'unavailable' : 'disconnected'
  detail.textContent = message
}

type Reply = {
  inventory?: Inventory
  connectMs?: number
  observation?: Sample
  fault?: string
  disconnected?: boolean
}

start.onclick = () => {
  if (active) return
  const worker = new Worker('/worker.js', { type: 'module' })
  active = worker
  start.disabled = true
  stop.disabled = false
  detail.textContent = 'Connecting. Check the server approval prompt.'
  render()
  tick = window.setInterval(render, 250)
  let requestedAt: number

  function read(timeout = 6000) {
    requestedAt = performance.now()
    deadline = window.setTimeout(() => disconnect('Timed out. Reconnect manually.', true), timeout)
    worker.postMessage({ id: selection.value })
  }

  worker.onerror = () => {
    if (active === worker) disconnect('Worker failed', true)
  }
  worker.onmessage = ({ data: reply }: MessageEvent<Reply>) => {
    if (active !== worker) return
    if (reply.fault) return disconnect(reply.fault, !reply.disconnected)
    if (reply.inventory) {
      const { handles, ...summary } = reply.inventory
      detail.textContent = 'Connected. Reconnect for a fresh inventory.'
      inventory.textContent = JSON.stringify({ ...summary, vessels: handles.length, connectMs: reply.connectMs }, null, 2)
      for (const id of handles) selection.add(new Option('Session handle ' + id, id))
      selection.disabled = false
      // The first sample starts only after discovery and player approval.
      clearTimeout(deadline)
      return read()
    }
    if (reply.observation) {
      clearTimeout(deadline)
      last = { at: requestedAt, sample: reply.observation }
      render()
      next = window.setTimeout(read, intervalMs)
    }
  }
  read(25000)
}

selection.onchange = () => {
  last = undefined
  render()
}
stop.onclick = () => disconnect('Closed locally')
window.addEventListener('pagehide', () => disconnect('Page left'))
window.addEventListener('pageshow', () => { if (active) render() })
document.addEventListener('visibilitychange', () => { if (active) render() })
