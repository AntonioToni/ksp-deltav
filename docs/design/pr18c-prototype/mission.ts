import { createPlanetarySystem } from '../data/planetarySystem'
import type { MissionPlanning } from '../planning/state'
import type { PlanetPack, RouteNode } from '../types/planner'
import { applyAtmosphericAssistance } from '../utils/atmosphericAssistance'
import { calculateBudget } from '../utils/budget'
import { buildGraph } from '../utils/buildGraph'
import { applyConnectionAllowances } from '../utils/connectionAllowances'
import { findMissionRoute } from '../utils/mission'
import type { Action, Resolve, Surface, Target } from './contract'

export function seedMission({ store, scenario, pack }: Surface) {
  const has = (id: string) => pack.nodes.some(node => node.id === id)
  const startId = ['stock:kerbin:surface', 'rss:earth:surface'].find(has)
  const endId = ['stock:duna:surface', 'rss:mars:surface'].find(has)
  if (!startId || !endId) return
  const stops = ['stock:mun:orbit', 'stock:minmus:orbit', 'stock:mun:orbit']
  store.change('mission', m => ({ ...m, startId, endId, redundancy: 10,
    waypointIds: scenario === 'visits' && stops.every(has) ? stops : [],
  }), store.getState().mission)
}

// Mission stores a list of node IDs, including duplicates. Keep occurrence
// keys in memory across our own edits. An external replacement ends the list.
let serial = 0
const visit = (node: string) => ({ node, key: 'visit-' + ++serial })
type Visit = ReturnType<typeof visit>
const keys = new WeakMap<string[], Visit[]>()

function routeFor(pack: PlanetPack, m: MissionPlanning) {
  if (!m.startId || !m.endId) return
  const allowed = applyConnectionAllowances(buildGraph(pack), pack, m.connectionPlan)
  const { graph } = applyAtmosphericAssistance(allowed.graph, pack, m.atmosphericPlan)
  return findMissionRoute(graph, m.startId, m.endId, m.missionMode, m.waypointIds)
}

export const resolveMission: Resolve = (element, _point, { pack, store }) => {
  const base = store.getState().mission
  const label = (id: string | null) => pack.nodes.find(n => n.id === id)?.label ?? 'Unset'
  const finish: Action = { icon: 'info', label: 'Done', run: () => {} }
  const maneuver = element.closest('[data-maneuver]')
  if (maneuver) {
    const index = [...document.querySelectorAll('[data-maneuver]')].indexOf(maneuver)
    const result = routeFor(pack, base)
    const edge = result?.status === 'success' && result.legs[index]?.edge
    if (!edge) return
    const id = 'burn-' + index + '-' + edge.id
    const title = edge.label
    const summary = label(edge.from) + ' → ' + label(edge.to) + ' · ' + edge.deltaV + ' m/s'
    return { id, title, kind: 'Maneuver ' + (index + 1), summary,
      actions: [{ icon: 'info', label: 'Show maneuver details', run: () => ({
        id, title, kind: 'Cost basis', summary: [summary, maneuver.getAttribute('aria-description'), ...edge.assumptions].join(' · '),
        actions: [finish],
      }) }] }
  }

  const nodeId = element.closest('[data-node-id]')?.getAttribute('data-node-id')
  const exact = pack.nodes.find(n => n.id === nodeId)
  const bodyId = exact?.bodyId ?? element.closest('[data-body-label]')?.getAttribute('data-body-label')
  const found = pack.bodies.find(b => b.id === bodyId)
  if (!found) return
  const body = found
  const id = exact?.id ?? body.id
  const title = exact?.label ?? body.name
  const nodes = pack.nodes.filter(n => n.bodyId === body.id)
  const stops = keys.get(base.waypointIds) ?? base.waypointIds.map(visit)
  keys.set(base.waypointIds, stops)
  const stopName = (v: Visit) => 'Stop ' + (stops.indexOf(v) + 1) + ' · ' + label(v.node)
  const here = stops.filter(v => v.node === nodeId)
  const mode = { 'one-way': 'One way', 'round-trip': 'Round trip', 'return-only': 'Return only' }[base.missionMode]
  const atLimit = stops.length >= 4 ? 'All four stops are in use.' : undefined

  function preview(title: string, button: string, order: Visit[], patch: Partial<MissionPlanning> = {}): Target {
    const next = { ...base, ...patch, waypointIds: order.map(v => v.node) }
    const route = routeFor(pack, next)
    const unavailable = route && route.status !== 'success' ? route.message : undefined
    const path = [next.startId, ...next.waypointIds, next.endId].map(label)
    const trip = (base.missionMode === 'return-only' ? path.reverse() : path).join(' → ')
    const total = route?.status === 'success'
      ? calculateBudget(route.totalDeltaV, next.redundancy).totalDeltaV.toLocaleString('en-US') + ' m/s with reserve'
      : 'Budget unavailable'
    return { id, title, kind: mode + ' · Preview', summary: trip + ' · ' + total, confirm: true, actions: [{
      label: button, icon: button === 'Remove stop' ? 'remove' : 'move', disabled: unavailable,
      run: () => {
        if (unavailable || store.getState().mission !== base) return
        keys.set(next.waypointIds, order)
        store.change('mission', () => next, base)
      },
    }] }
  }
  function manage(v: Visit): Target {
    const i = stops.indexOf(v)
    const move = (offset: number): Action => ({
      label: offset === -1 ? 'Move earlier' : 'Move later', icon: 'move',
      disabled: stops[i + offset] ? undefined : offset === -1 ? 'First stop' : 'Last stop',
      run: () => preview(stopName(v) + ' → ' + (i + offset + 1), 'Apply order',
        stops.toSpliced(i, 1).toSpliced(i + offset, 0, v)),
    })
    return { id: v.key, title: stopName(v), kind: 'Intermediate stop',
      summary: 'Listed order · Return legs visit stops in reverse.',
      actions: [move(-1), move(1), { label: 'Remove stop', icon: 'remove',
        run: () => preview('Remove ' + stopName(v) + '?', 'Remove stop', stops.filter(s => s !== v)) }] }
  }
  function choose(action: string, command: (n: RouteNode) => Target): Target {
    if (exact) return command(exact)
    return { id, title: action, kind: body.name, summary: 'Choose a map point.',
      actions: nodes.map(n => ({ icon: 'locate', label: n.label, run: () => command(n) })) }
  }
  function info(): Target {
    const system = createPlanetarySystem(pack)
    const reference = system.references.resolve(body.id)
    const parent = pack.bodies.find(b => b.id === body.parentId)
    const summary = reference.status === 'available'
      ? 'Reference radius ' + reference.reference.radiusM / 1000 + ' km · ' + reference.reference.source.title
      : 'Reference radius unavailable'
    const handoff = (network: boolean): Action => {
      const field = network ? 'Network body' : 'Signals receiver'
      const candidates = network ? system.relayBodies : system.signalBodies
      const { signals, relay } = store.getState()
      const current = network ? relay?.bodyId : signals?.bId
      const before = pack.bodies.find(b => b.id === current)?.name ?? 'Unset'
      const transmitter = signals?.aId ?? pack.transferHubBodyId
      const disabled = !candidates.some(b => b.id === body.id) ? 'Unavailable in this system.'
        : !network && transmitter === body.id ? 'Choose a different transmitter first.' : undefined
      return { label: network ? 'Plan a network' : 'Open in Signals', icon: network ? 'antenna' : 'to',
        disabled,
        run: () => ({ id, title: 'Preview only', kind: pack.name,
          summary: field + ' · ' + before + ' → ' + body.name + '. Keep the route and other inputs. No workspace change in this study.',
          actions: [finish] }) }
    }
    return { id, title: body.name, kind: parent ? 'Orbits ' + parent.name : pack.name, summary,
      actions: [handoff(false), handoff(true), finish] }
  }
  const choices: Action[] = [
    { label: 'Set origin', icon: 'from', disabled: exact && base.startId === id ? 'Current origin' : undefined,
      run: () => choose('Set origin', n => preview('Origin · ' + n.label, 'Apply origin', stops, { startId: n.id })) },
    { label: 'Set destination', icon: 'to', disabled: exact && base.endId === id ? 'Current destination' : undefined,
      run: () => choose('Set destination', n => preview('Destination · ' + n.label, 'Apply destination', stops, { endId: n.id })) },
    { label: 'Add stop', icon: 'add', disabled: atLimit,
      run: () => choose('Add stop', n => preview('Add ' + n.label + '?', 'Apply stop', [...stops, visit(n.id)])) },
  ]
  if (stops.length) choices.push({ label: 'Insert before…', icon: 'add', disabled: atLimit,
    run: () => choose('Insert before…', n => ({ id, title: n.label, kind: 'Insert before', summary: 'Choose a visit in listed order.',
      actions: stops.map((v, i) => ({ label: stopName(v), icon: 'move',
        run: () => preview('Insert before stop ' + (i + 1) + '?', 'Apply stop', stops.toSpliced(i, 0, visit(n.id))) })) })) })
  if (here.length) choices.push({ label: 'Manage visits', icon: 'edit',
    run: () => ({ id, title, kind: 'Visits', summary: 'Choose the exact stop to change.',
      actions: here.map(v => ({ label: stopName(v), icon: 'edit', run: () => manage(v) })) }) })
  const kind = exact ? exact.altitudeKm === undefined ? 'Map point' : 'Orbit · ' + exact.altitudeKm + ' km' : body.kind
  const route = [label(base.startId), label(base.endId)]
  if (base.missionMode === 'return-only') route.reverse()
  const summary = mode + ' · ' + (exact ? here.length ? here.map(stopName).join(' · ') : route.join(' → ')
    : nodes.length + ' map points')
  const compact = exact && !here.length ? {
    fact: exact.altitudeKm === undefined ? kind : 'Altitude · ' + exact.altitudeKm + ' km',
    context: 'Current route · ' + route.map(node => node.replaceAll(' ', '\u00a0')).join(' → '),
    brief: 'Current destination · ' + route[1],
  } : undefined
  return { id, title, kind, summary, compact, actions: [...(nodes.length ? choices : []),
    { label: 'View body information', icon: 'info', run: info }] }
}
