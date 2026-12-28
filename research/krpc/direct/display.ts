import { profileFor, profileLabel } from '../../../src/telemetry/krpc/profiles'
import type { Inventory, Observation } from '../../../src/telemetry/provider'
import { utToGameDate } from '../../../src/utils/gameTime'
import type { Vector3 } from '../../../src/types/orbital'
import { orbitalSummary } from './orbit'

export const element = (id: string) => document.getElementById(id)!
export function write(id: string, value: string) {
  const node = element(id)
  if (node.textContent !== value) node.textContent = value
}

export function fields(holder: HTMLElement, rows: readonly (readonly [string, string])[]) {
  // Retain the layout and current focus as measurements change.
  if (holder.childElementCount !== rows.length) {
    holder.replaceChildren(...rows.map(([key]) => {
      const row = document.createElement('div')
      const term = document.createElement('dt')
      term.textContent = key
      row.append(term, document.createElement('dd'))
      return row
    }))
  }
  rows.forEach(([, value], i) => {
    const node = holder.children[i]!.lastElementChild!
    if (node.textContent !== value) node.textContent = value
  })
}

export function group(holder: HTMLElement, i: number, title: string) {
  if (!holder.children[i]) {
    const card = document.createElement('article')
    card.append(document.createElement('h3'), document.createElement('dl'))
    holder.append(card)
  }
  const card = holder.children[i]!
  if (card.firstElementChild!.textContent !== title) card.firstElementChild!.textContent = title
  return card.querySelector('dl')!
}

export function vesselName(session: Inventory, index: number) {
  return (index + 1) + '. ' + (session.vessels[index]?.name || 'Unnamed')
}

export function inventoryStats(session: Inventory) {
  const stats = session.discovery!
  const parent = (id?: string | null) => session.bodies.find(b => b.id === id)?.name ?? 'root'
  fields(element('stats'), [
    ['Verified server', stats.serverVersion + ' · P' + stats.protocol],
    ['Verified system', profileLabel(profileFor(session.systemId)!) + ' · ' + session.bodies.length + ' bodies'],
    ['Vessels', session.vessels.length + ' of ' + session.coverage!.vesselLimit + ' max'],
    ['Connect incl. approval', stats.durationMs.toFixed(1) + ' ms'],
    ['Inventory time', stats.inventoryMs.toFixed(1) + ' ms'],
    ['Discovery RPCs', String(stats.calls)],
  ])
  write('bodies', session.bodies.map(b => b.name + ' · ' + parent(b.parentId)
    + ' · ' + b.radiusM + ' m · GM ' + b.gravitationalParameter + ' m³/s²').join('\n'))
}

export const vector = (v: Readonly<Vector3>) => [v.x, v.y, v.z].map(x => x.toFixed(3)).join(', ')

export function show(session: Inventory, sample: Observation) {
  const date = utToGameDate(sample.utS, session.calendar!)
  write('clock', 'UT ' + sample.fromUT + ' → ' + sample.utS + ' s'
    + (date ? ' · Kerbin Y' + date.year + ' D' + date.day : '') + (sample.paused ? ' · Paused' : ''))
  if (!sample.positions) return
  const { frame, bodies, vessels } = sample.positions
  const body = (id: string) => session.bodies.find(b => b.id === id)
  write('frame', body(frame.originBodyId)?.name + ' · ' + frame.handedness + '-handed · ' + frame.orientation
    + ' · D [' + frame.basis!.direction.join(', ') + '] · N [' + frame.basis!.north.join(', ') + ']')
  const rows = [...(vessels ?? []), ...bodies].map((p, i) => {
    const parent = p.state && body(p.state.parentId)
    const title = p.state ? vesselName(session, session.vessels.findIndex(v => v.id === p.id)) + ' · ' + parent?.name
      + ' · ' + p.state.situation + (p.state.loaded ? ' · loaded' : ' · unloaded') + (p.state.packed ? ' · packed' : ' · unpacked')
      : body(p.id)?.name
    const r = sample.diagnostics!.residuals.find(r => r.id === p.id)
    const position = r && r.positionM.toFixed(3) + ' / ' + r.limitM.toFixed(3) + ' m'
    const velocity = r && r.velocityMps.toFixed(4) + ' / ' + r.limitMps.toFixed(4) + ' m/s'
    if (p.parentFrame && parent?.radiusM && title) {
      const o = orbitalSummary(p.parentFrame, parent.radiusM)
      const list = group(element('orbits'), i, title)
      list.className = 'grid'
      fields(list, [
        ['From parent centre', o.radius.toFixed(3) + ' m'],
        ['Above reference radius', o.altitude.toFixed(3) + ' m'],
        ['Parent-relative speed', o.speed.toFixed(3) + ' m/s'],
        ['Inclination', o.inclination === undefined ? 'Undefined' : o.inclination.toFixed(4) + '°'],
        ['Position residual / limit', position ?? 'Unavailable'],
        ['Velocity residual / limit', velocity ?? 'Unavailable'],
      ])
    }
    return title + '\n[' + vector(p.positionM) + '] m\n[' + vector(p.velocityMps!) + '] m/s'
      + (p.parentFrame ? '\nParent frame [' + vector(p.parentFrame.positionM) + '] m · [' + vector(p.parentFrame.velocityMps) + '] m/s' : '')
      + (r ? '\nResidual / limit   ' + position + '    ' + velocity : '')
  })
  write('vectors', rows.join('\n\n'))
  element('positions').hidden = false
}
