import type { Vector3 } from '../../../src/types/orbital'
import type { Inventory } from '../../../src/telemetry/provider'
import type { TelemetryReading } from '../../../src/telemetry/session'
import type { SessionModel } from '../../../src/telemetry/krpc/model'
import { inspect } from '../../../src/telemetry/inspection'
import { createChart, modelPath } from '../../../src/telemetry/modelPath'
import { addVectors, orbitalPositionAtTrueAnomaly, vectorDistance } from '../../../src/utils/orbitalGeometry'
import { element, write } from './display'

const select = (id: string) => element(id) as HTMLSelectElement
const region = select('region')
const view = select('view')
const center = select('center')
const date = select('date')
const manual = element('manual') as HTMLInputElement
const sky = element('sky') as HTMLCanvasElement
const graph = element('graph') as HTMLCanvasElement
const kerbin = 'stock:kerbin', duna = 'stock:duna', efil = 'kcalbeloh:efil'
const fast = 'kcalbeloh:onrefni'
const presets: Record<string, string[]> = {
  path: [kerbin, duna], local: [kerbin, duna], moon: [kerbin, 'stock:mun'],
  outer: ['kcalbeloh:kcalbeloh', efil], cross: [duna, efil], fast: ['kcalbeloh:kcalbeloh', fast],
}

export function preset(inventory: Inventory, model: SessionModel, ids: readonly string[]) {
  const keys = presets[region.value]!
  const parents = ids.map(id => model.bodies.find(b => b.runtimeId === inventory.vessels.find(v => v.id === id)?.parentId)!)
  const branch = (id: string) => {
    const line = []
    let row = model.bodies.find(b => b.id === id)
    while (row) {
      line.push(row.id)
      row = model.bodies.find(b => b.id === row!.parentBodyId)
    }
    return line
  }
  const lines = parents.map(p => branch(p.id))
  const outer = lines.filter(line => line.includes('kcalbeloh:kcalbeloh')).length
  const valid = keys.every(id => model.bodies.some(b => b.id === id)) && (!ids.length || (
    region.value === 'cross' ? outer > 0 && outer < ids.length
    : region.value === 'outer' ? outer === ids.length
    : region.value === 'fast' ? parents.every(b => b.id === fast)
    : region.value === 'moon' ? lines.every(line => line.length >= 3 && !line.includes('kcalbeloh:kcalbeloh'))
    : !outer))
  // Check a bounded set explicitly. Never silently truncate a selection.
  const targets = [...new Set([...keys, ...[select('support').value].filter(Boolean)])]
  const checks = [...new Set([...targets, ...parents.map(b => b.id)])]
  return { valid, keys: targets, checks }
}

const hop = { name: 'Diagnostic', maximumRangeM: 50e9, baseRate: null }
const radio = { status: 'success' as const, direct: hop, hops: [hop],
  network: { edges: [{ from: 0, to: 1, hop }], candidates: [[0]] } }

export function localView(model: SessionModel, refresh: () => void) {
  const chart = createChart(model)
  let last = ''
  let keys: string[] = []
  let zoom = 1, panX = 0, panY = 0
  let cpu = 0, runs = 0, max = 0, graphMs = 0, points = 0
  let intent = ''
  let path: ReturnType<typeof modelPath>
  let plan: Parameters<typeof modelPath>[1] | undefined
  let measured: string[] = []
  select('support').replaceChildren(new Option('None', ''), ...model.bodies.map(b => new Option(b.name, b.id)))
  center.replaceChildren(...model.bodies.map(b => new Option(b.name, b.id)))
  for (const option of region.options) {
    option.disabled = !presets[option.value]!.every(id => model.bodies.some(b => b.id === id))
  }
  region.value = view.value = 'path'
  date.value = 'follow'
  manual.value = '0'
  element('scrub').hidden = true
  const reset = () => { zoom = 1; panX = panY = 0 }
  const repaint = () => { last = ''; refresh() }
  function fit() { reset(); repaint() }
  center.onchange = view.onchange = fit
  date.onchange = () => { element('scrub').hidden = date.value !== 'manual'; repaint() }
  manual.oninput = repaint
  element('plus').onclick = () => { zoom = Math.min(1e8, zoom * 2); repaint() }
  element('minus').onclick = () => { zoom = Math.max(.25, zoom / 2); repaint() }
  element('fit').onclick = fit
  sky.onpointerdown = e => sky.setPointerCapture(e.pointerId)
  sky.onpointermove = e => {
    if (!sky.hasPointerCapture(e.pointerId) || !e.buttons) return
    panX += e.movementX
    panY += e.movementY
    repaint()
  }
  sky.onkeydown = e => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return
    e.preventDefault()
    panX += e.key === 'ArrowLeft' ? -30 : e.key === 'ArrowRight' ? 30 : 0
    panY += e.key === 'ArrowUp' ? -30 : e.key === 'ArrowDown' ? 30 : 0
    repaint()
  }
  function clear() {
    chart.clear()
    plan = path = undefined
    intent = last = ''
    cpu = runs = max = graphMs = points = 0
    graph.hidden = sky.hidden = element('local').hidden = true
    for (const id of ['graphText','geometry','visible','coverage','comparison']) write(id, '')
    for (const canvas of [sky, graph]) canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height)
  }
  function dispose() {
    clear()
    select('support').replaceChildren()
    center.replaceChildren()
    manual.value = '0'
    center.onchange = view.onchange = date.onchange = manual.oninput = null
    sky.onpointerdown = sky.onpointermove = sky.onkeydown = null
    for (const id of ['plus', 'minus', 'fit', 'history']) element(id).onclick = null
  }
  const names = (ids: string[]) => ids.map(id => model.bodies.find(b => b.id === id)!.name).join(', ')
  element('history').onclick = () => {
    if (!plan) return
    const start = performance.now()
    const window = plan
    write('graphText', 'Sampling fixed window locally…')
    chart.request(plan, result => {
      graphMs = performance.now() - start
      points = result.points.length
      graph.hidden = false
      const ctx = graph.getContext('2d')!
      ctx.clearRect(0,0,graph.width,graph.height)
      ctx.strokeStyle = '#88dfec'
      ctx.lineWidth = 3
      ctx.beginPath()
      let gap = true
      for (const { utS, reading } of result.points) {
        if (reading.source === 'unknown') { gap = true; continue }
        const x = (utS - window.start) / (window.end - window.start) * graph.width
        const y = graph.height - 4 - reading.result.performance.signal * (graph.height - 8)
        if (gap) ctx.moveTo(x,y)
        else ctx.lineTo(x,y)
        gap = false
      }
      ctx.stroke()
      write('graphText', '50 Gm example · ' + points + ' local samples · UT ' + window.start.toFixed(1) + ' to '
        + window.end.toFixed(1) + ' · ' + graphMs.toFixed(1) + ' ms elapsed · '
        + (result.unresolved ? 'Unresolved intervals. ' : '') + 'Sampled signal only. Brief events may be missed.')
    })
  }
  function draw(rows: SessionModel['bodies'], frame: ReturnType<SessionModel['at']>) {
    const origin = center.value
    const ctx = sky.getContext('2d')!
    const width = sky.clientWidth, height = sky.clientHeight
    const dpr = Math.min(2, devicePixelRatio)
    sky.width = width * dpr
    sky.height = height * dpr
    ctx.scale(dpr,dpr)
    const points = rows.map(b => ({ b, p: frame.relative(b.id, origin).positionM }))
    const extent = Math.max(1, ...points.map(({p}) => Math.hypot(p.x,p.y)))
    const scale = .42 * Math.min(width, height) * zoom / extent
    const x = (p: Vector3) => width / 2 + panX + p.x * scale
    const y = (p: Vector3) => height / 2 + panY - p.y * scale
    ctx.strokeStyle = '#2c536c'
    ctx.lineWidth = 1
    for (const { b } of points) {
      if (!b.orbit || !b.parentBodyId) continue
      const parent = frame.relative(b.parentBodyId, origin).positionM
      ctx.beginPath()
      for (let a = 0; a <= 360; a += 4) {
        const pos = addVectors(parent, orbitalPositionAtTrueAnomaly(b.orbit, a))
        ctx.lineTo(x(pos), y(pos))
      }
      ctx.stroke()
    }
    ctx.font = '13px system-ui'
    const labels: Vector3[] = []
    const visible: string[] = []
    for (const { b, p } of points.sort((a,b) => Number(keys.includes(b.b.id)) - Number(keys.includes(a.b.id)))) {
      if (x(p) < 0 || y(p) < 0 || x(p) > width || y(p) > height) continue
      visible.push(b.id)
      const focus = keys.includes(b.id)
      ctx.fillStyle = b.id === model.root || b.id === 'kcalbeloh:kcalbeloh' ? '#ffd68a' : focus ? '#86eee0' : '#89b2da'
      ctx.beginPath()
      ctx.arc(x(p), y(p), focus ? 5 : 3, 0, Math.PI * 2)
      ctx.fill()
      if (labels.every(q => Math.abs(x(p)-x(q)) > 76 || Math.abs(y(p)-y(q)) > 19)) {
        ctx.fillText(b.name, Math.min(x(p) + 8, width - ctx.measureText(b.name).width - 3), Math.max(15, y(p) - 5))
        labels.push(p)
      }
    }
    return visible
  }
  function render(reading: TelemetryReading, check: TelemetryReading, reduced: boolean) {
    element('local').hidden = false
    const sample = reading.status === 'fresh' ? reading.observation : undefined
    measured = sample?.positions?.bodies.map(p => model.bodies.find(b => b.runtimeId === p.id)!.name) ?? []
    const checked = check.status === 'fresh' && check.observation
    const checkedNames = checked ? checked.positions!.bodies.map(p => model.bodies.find(b => b.runtimeId === p.id)!.name) : []
    write('coverage', 'Primary measured ' + measured.length + (measured.length ? ' · ' + measured.join(', ') : '')
      + ' · Independent checks ' + (select('checks').value === 'off' ? 'off' : checked
        ? checkedNames.join(', ') + ' · age ' + Math.round(check.ageMs) + ' ms'
        : check.status === 'rejected' ? 'withheld · ' + check.report.reason : check.status))
    write('comparison', checked ? 'Separate bracket · ' + checked.diagnostics!.calls + ' calls · span '
      + (checked.utS - checked.fromUT).toFixed(4) + ' s · peak residual '
      + Math.max(0, ...checked.diagnostics!.residuals.map(r => r.positionM)).toFixed(3) + ' m' : '')
    const inspection = inspect(model, date.value === 'manual' ? { kind: 'manual', utS: manual.valueAsNumber } : { kind: 'follow' }, reading)
    if (!inspection) {
      sky.hidden = true
      last = ''
      write('geometry', 'Geometry withheld. Use a valid manual date or wait for fresh primary data.')
      write('visible', '')
      return
    }
    const { frame } = inspection
    const ut = frame.utS
    const next = [view.value, center.value, date.value, ut, reduced, date.value === 'follow' && sample?.measurement?.generation].join('/')
    if (last === next) return
    last = next
    const before = performance.now()
    keys = presets[region.value]!
    if (!plan) {
      const start = Math.floor(ut)
      plan = { ids: keys, radio, start, end: start + 9201600 }
      path = modelPath(model, plan)
    }
    const system = view.value === 'system'
    intent = system ? 'System' : 'Path'
    const rows = model.bodies.filter(b => system || keys.includes(b.id) || b.id === center.value || b.id === model.root)
    for (const row of rows) frame.relative(row.id, center.value)
    const distance = vectorDistance(frame.relative(keys[0]!, keys[1]!).positionM, { x: 0, y: 0, z: 0 })
    const exact = path?.exact(ut)
    cpu += performance.now() - before
    runs++
    max = Math.max(max, performance.now() - before)
    sky.hidden = reduced
    const visible = reduced ? [] : draw(rows, frame)
    write('visible', names(visible) || 'Drawing disabled')
    const range = path?.possible
    write('geometry', names(keys) + ' · ' + inspection.date + ' UT ' + ut.toFixed(2) + ' · '
      + (distance / 1e9).toFixed(3) + ' Gm · ' + rows.length + ' modeled · ' + visible.length + ' in view · '
      + (exact?.source === 'modeled' ? '50 Gm example ' + (exact.result.performance.signal * 100).toFixed(2) + '%'
        + (range ? ' · geometric bounds ' + (range.lower.signal * 100).toFixed(1) + '–' + (range.upper.signal * 100).toFixed(1) + '%' : '')
        : 'Model signal unknown'))
  }
  return { clear, dispose, render, stats: () => ({ view: intent, cpu, runs, max, graphMs, points }) }
}
