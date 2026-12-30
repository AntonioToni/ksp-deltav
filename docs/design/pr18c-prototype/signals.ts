// Study only. The disposable installer exposes existing component commands on the
// SVG they own. No planner lifecycle, replacement store, event replay or storage.
import type { Action, Point, Resolve, Surface, Target } from './contract'
import type { SignalOrbitScene } from '../components/signals/signalOrbitScene'
import { createPlanetarySystem } from '../data/planetarySystem'
import { defaultRadio, defaultSignalLoadout, defaultSignals } from '../planning/state'
import { relayPlane, relayRegion } from '../utils/orbitalRelay'
import { pathPercent, pathRate } from '../utils/formatPathMetrics'
import { MAX_SIGNAL_RELAYS } from '../utils/signalPath'

export function seedSignals({ store, pack, scenario }: Surface) {
  const { signalBodies, catalog } = createPlanetarySystem(pack)
  const plan = defaultSignals(signalBodies, pack.transferHubBodyId, null, scenario === 'phase' ? 'phase' : 'date')
  const region = relayRegion(catalog.bodies, [plan.aId, plan.bId])
  if (pack.id === 'stock' && !['phase', 'graph'].includes(scenario) && !('error' in region)) {
    plan.pathMode = 'forced'
    const phases = scenario === 'full' ? [-90, 85, 145] : scenario === 'overlap' ? [-90, -89] : [-90]
    plan.relays = phases.map((degrees, index) => ({
      kind: 'orbit', id: index + 1,
      orbit: { systemId: pack.id, parentId: region.parent.id, plane: relayPlane,
        radiusM: (17 + (scenario === 'overlap' ? 0 : 10 * index)) * 1e9, phaseRad: degrees * Math.PI / 180, epochS: 0 },
    }))
    plan.relayLoadouts = new Map(plan.relays.map(({ id }) => [id, { ...defaultSignalLoadout }]))
  }
  store.visit('radio', defaultRadio(pack.id))
  store.visit('signals', plan)
}

export interface Commands {
  busy: boolean
  disabled?: string
  dated: boolean
  selectedUT: number
  regionOrigin?: Point
  canReverse: boolean
  reverse(): void
  removeRelay(id: number): void
  addRelay(bodyId: string): void
  changeBody(slot: 'a' | 'b', bodyId: string): void
  editOrbit(id: number): void
  place(point: Point): void
  antenna(id: number): void
}

interface MapFrame {
  commands: Commands
  scene: SignalOrbitScene
  scope: 'path' | 'system'
  worldAt(position: Point): Point
  onSelect(key: string): void
  onHop(index: number): void
  fit(): void
  zoomAt(position: Point): void
}
interface Graph {
  start: number
  end: number
  x(fraction: number): number
  inspect(ut: number): void
  formatTime(ut: number): string
  zoomAt(ut: number): void
}
const maps = new WeakMap<SVGSVGElement, MapFrame>()
const graphs = new WeakMap<SVGSVGElement, Graph>()
export function bindMap(svg: SVGSVGElement, frame: MapFrame) { maps.set(svg, frame) }
export function bindGraph(svg: SVGSVGElement, graph: Graph) { graphs.set(svg, graph) }

function review(id: string, title: string, summary: string, action: Action): Target {
  return { id, title, kind: 'Review change', summary, confirm: true, actions: [action] }
}

function graphTarget(graph: Graph, x: number, surface: Surface): Target | undefined {
  const fraction = (x - graph.x(0)) / (graph.x(1) - graph.x(0))
  if (fraction < 0 || fraction > 1) return
  const ut = graph.start + fraction * (graph.end - graph.start)
  const title = graph.formatTime(ut)
  const id = 'ut-' + ut
  const calendar = surface.pack.id === 'rss' ? 'Earth' : 'Kerbin'
  return { id, title, kind: calendar + ' · Model time', summary: 'Inspect the instant under the pointer. The curve joins sampled estimates.',
    actions: [
      { label: 'Inspect this time', icon: 'time', run: () => graph.inspect(ut) },
      { label: 'Zoom around here', icon: 'zoom', run: () => graph.zoomAt(ut) },
      { label: 'Copy date/time', icon: 'copy', run: () => ({
        id, title: 'Copy preview', kind: calendar + ' · Clipboard simulation',
        summary: title + ' · UT ' + ut + ' s', actions: [{ label: 'Done', icon: 'time', run: () => {} }],
      }) },
    ] }
}

function targetFor(element: Element, frame: MapFrame, point: Point, { store, pack }: Surface): Target | undefined {
  const { scene, commands, scope } = frame
  const plan = store.getState().signals
  if (!plan || commands.busy) return
  const full = plan.relays.length >= MAX_SIGNAL_RELAYS ? 'All three relay slots are in use.' : undefined
  const node = element.closest('[data-signal-map-body]')
  const hop = element.closest('[data-signal-map-hop]')
  const name = (id: string) => scene.chain.find(c => c.id === id)?.label ?? scene.bodies.find(b => b.id === id)?.name ?? id
  if (hop) {
    const link = scene.links.find(l => l.scope === Number(hop.getAttribute('data-signal-map-hop')))
    if (!link) return
    const id = 'hop-' + link.id
    const title = name(link.from) + ' → ' + name(link.to)
    const blocked = link.blockers.map(name).join(', ')
    const summary = (hop.getAttribute('aria-label') ?? title).slice(title.length + 3)
    const detail = `Strength ${pathPercent(link.strength)}` + (link.science === undefined ? '' : ' · ' + pathRate(link.science))
    const inspect: Action = { label: 'Inspect hop', icon: 'locate', run() {
      if (hop.getAttribute('aria-pressed') !== 'true') frame.onHop(link.scope)
    } }
    return { id, title, kind: link.alternative ? 'Comparison link' : 'Active link', summary,
      actions: [inspect, { label: 'Link budget', icon: 'info', run: () => ({
        id, title, kind: 'Current model', summary: [summary, detail, blocked && 'Obstruction · ' + blocked].filter(Boolean).join(' · '),
        actions: [inspect],
      }) }] }
  }
  const key = node?.getAttribute('data-chain-node')
  const authored = scene.chain.find(item => item.id === key)
  if (authored?.reference.kind === 'orbital-relay') {
    const id = authored.id
    const relay = plan.relays.find(item => 'relay:' + item.id === id)
    if (relay?.kind !== 'orbit') return
    const title = authored.label
    const antenna = plan.relayLoadouts.get(relay.id)?.selection ?? defaultSignalLoadout.selection
    const summary = `${relay.orbit.radiusM / 1e9} Gm · ${name(relay.orbit.parentId)} · ${antenna.toUpperCase()}`
    return { id, title, kind: 'Circular prograde', summary,
      compact: { fact: 'Circular prograde', context: summary }, actions: [
      { label: 'Inspect', icon: 'locate', run() { if (node?.getAttribute('aria-pressed') !== 'true') frame.onSelect(id) } },
      { label: 'Edit orbit', icon: 'edit', run: () => commands.editOrbit(relay.id) },
      { label: 'Change antenna', icon: 'antenna', run: () => commands.antenna(relay.id) },
      { label: 'Remove relay', icon: 'remove', run: () => review(id, 'Remove ' + title + '?',
        'The orbit and its antenna will leave this route. Other relays keep their order.',
        { label: 'Confirm removal', icon: 'remove', run: () => commands.removeRelay(relay.id) }) },
    ] }
  }
  const bodyId = node?.getAttribute('data-signal-map-body')
  if (bodyId) {
    const body = scene.bodies.find(b => b.id === bodyId)
    if (!body) return
    const title = name(bodyId)
    const parent = body.parentBodyId && name(body.parentBodyId)
    const info: Action = { label: 'View body information', icon: 'info', run: () => {
      const reference = createPlanetarySystem(pack).catalog.bodies.find(b => b.id === bodyId)
      return { id: bodyId, title, kind: 'Pack reference · ' + pack.name,
        summary: [parent && 'Parent · ' + parent, reference && 'Radius · ' + reference.radiusM / 1000 + ' km',
          reference?.sourceId].filter(Boolean).join(' · ') || 'No reference data available.',
        actions: [{ label: 'Done', icon: 'info', run: () => {} }] }
    } }
    const actions: Action[] = []
    const sender = plan.receivingEndpoint === 'b' ? 'a' : 'b'
    if (bodyId === plan.aId || bodyId === plan.bId) {
      actions.push({ label: 'Reverse route', icon: 'move',
        disabled: !commands.canReverse ? 'Review receiver capability in Setup.' : undefined,
        run: () => review(bodyId, 'Reverse route?', scene.chain.toReversed().map(n => n.label).join(' → '),
          { label: 'Confirm reversal', icon: 'move', run: commands.reverse }) })
    } else if (createPlanetarySystem(pack).signalBodies.some(b => b.id === bodyId)) {
      for (const slot of [sender, plan.receivingEndpoint] as const) {
        const label = slot === sender ? 'Set transmitter' : 'Set receiver'
        const current = name(slot === 'a' ? plan.aId : plan.bId)
        const dsn = (slot === 'a' ? plan.savedADraft : plan.savedBDraft).selection.startsWith('dsn:')
        actions.push({ label, icon: slot === sender ? 'from' : 'to',
          disabled: dsn ? 'Review the DSN change in Setup.' : undefined,
          run: () => review(bodyId, label + '?', current + ' → ' + title + ' · Keep antenna and relay order.',
            { label: 'Apply change', icon: 'edit', run: () => commands.changeBody(slot, bodyId) }) })
      }
      actions.push({ label: 'Add body relay', icon: 'add', disabled: full ?? (authored ? 'Already in the path.' : undefined),
        run: () => review(bodyId, 'Add body relay?', 'Insert ' + title + ' before ' + scene.chain.at(-1)?.label + '.',
          { label: 'Confirm relay', icon: 'add', run: () => commands.addRelay(bodyId) }) })
    }
    return { id: bodyId, title, compact: !authored && parent ? { fact: 'Orbits ' + parent } : undefined,
      kind: authored?.role ?? 'System body', summary: parent ? 'Orbits ' + parent : 'Stellar reference', actions: [...actions, info] }
  }

  const world = frame.worldAt(point)
  const origin = commands.regionOrigin
  const radius = origin ? Math.hypot(world.x - origin.x, world.y - origin.y) : NaN
  const disabled = full ?? commands.disabled ?? (!commands.dated || !origin ? 'Use actual orbits and an in-game date.' : undefined)
  return { id: [scope, world.x, world.y, commands.selectedUT].join('/'), title: 'Orbital map', kind: scope + ' · Top-down',
    summary: Number.isFinite(radius) ? (radius / 1e9).toFixed(3) + ' Gm · Preview a circular prograde orbit before adding it.' : 'Inspect the path or adjust the camera.',
    actions: [
      { label: 'Place orbital relay here', icon: 'add', disabled, run: () => commands.place(world) },
      { label: 'Zoom in here', icon: 'zoom', run: () => frame.zoomAt(point) },
      { label: scope === 'path' ? 'Fit path' : 'Fit system', icon: 'locate', run: frame.fit },
    ] }
}

export const resolveSignals: Resolve = (element, point, surface) => {
  const svg = element.closest('svg')
  const matrix = svg?.getScreenCTM()
  if (!svg || !matrix) return
  const local = new DOMPoint(point.x, point.y).matrixTransform(matrix.inverse())
  const graph = graphs.get(svg)
  if (graph) return graphTarget(graph, local.x, surface)
  const frame = maps.get(svg)
  if (!frame) return
  const candidates = [...new Set(document.elementsFromPoint(point.x, point.y)
    .map(e => e.closest('[data-signal-map-body]')).filter((e): e is Element => !!e && svg.contains(e)))]
  const marker = element.closest('[data-signal-map-body]')
  if (candidates.length > 1 && marker && candidates.includes(marker)) {
    const choices = candidates.flatMap(candidate => targetFor(candidate, frame, local, surface) ?? [])
    return { id: choices.map(c => c.id).join('/'), title: 'Choose a marker', kind: frame.scope,
      summary: 'Several objects share this part of the map.',
      actions: choices.map(choice => ({ label: choice.title, icon: 'locate', run: () => choice })) }
  }
  return targetFor(element, frame, local, surface)
}
