import { useTouchActions } from '../contextActions/useTouchActions'
import { locateRelay, type RelayProposal } from './relayProposal'
import { projectWorld, worldAt } from './spatialRelay'
import MapActions from '../contextActions/MapActions'
import type { ActionHost } from '../contextActions/model'
import { pathPercent, pathRate } from '../../utils/formatPathMetrics'
import { useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Box, IconButton, Stack, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery } from '@mui/material'
import AddRounded from '@mui/icons-material/AddRounded'
import RemoveRounded from '@mui/icons-material/RemoveRounded'
import FitScreenRounded from '@mui/icons-material/FitScreenRounded'
import RestartAltRounded from '@mui/icons-material/RestartAltRounded'
import type { Vector3 } from '../../types/orbital'
import { celestialBodyImage } from '../../data/celestialBodyImages'
import BodyInfoButton from '../BodyInfoButton'
import { signalResultSurface, signalType } from '../signalsStyles'
import { systemTracks, type SignalOrbitScene, type SignalMapLink } from './signalOrbitScene'

type Scope = 'path' | 'system'
type Point = Pick<Vector3, 'x' | 'y'>
const style: Record<SignalMapLink['status'], { color: string; spacing?: string; text: string }> = {
  available: { color: '#91d8c8', text: 'Available' },
  marginal: { color: '#eac57c', spacing: '9 4', text: 'At modeled limit' },
  blocked: { color: '#ee939f', spacing: '8 6', text: 'Blocked' },
  'out-of-range': { color: '#c4a5ab', spacing: '2 6', text: 'Out of range' },
  unknown: { color: '#d3b780', spacing: '9 4 2 4', text: 'Local visibility unknown' },
}
const baseCamera = { x: 0, y: 0, zoom: 1 }
const roles = { transmitter: '#7dcaf5', receiver: '#e9c381', relay: '#cab6ed' }
const distanceFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const capZoom = (value: number) => Math.min(20, Math.max(.45, value))

function crossesLabel(from: Point, to: Point, x: number, y: number, length: number) {
  let start = 0, end = 1
  for (const [origin, delta, low, high] of [
    [from.x, to.x - from.x, x - 2, x + length + 2],
    [from.y, to.y - from.y, y - 15, y + 4],
  ] as const) {
    if (delta === 0) {
      if (origin < low || origin > high) return false
      continue
    }
    const a = (low - origin) / delta, b = (high - origin) / delta
    start = Math.max(start, Math.min(a, b))
    end = Math.min(end, Math.max(a, b))
    if (start > end) return false
  }
  return true
}

function framing(points: readonly Point[]) {
  if (!points.length) return { x: 0, y: 0, width: 1, height: 1 }
  const xs = points.map(point => point.x)
  const ys = points.map(point => point.y)
  const left = Math.min(...xs), right = Math.max(...xs), bottom = Math.min(...ys), top = Math.max(...ys)
  return { x: (left + right) / 2, y: (bottom + top) / 2, width: Math.max(1, right - left), height: Math.max(1, top - bottom) }
}

export interface SignalOrbitMapProps {
  actions?: ActionHost
  rememberScopeCamera?: boolean
  scene: SignalOrbitScene | undefined
  unavailable: string
  selection: string | null
  onSelect: (id: string) => void
  scopeHop: number
  directSelected: boolean
  onHop: (index: number) => void
  placement?: {
    propose?: (point: Point) => RelayProposal
    controls: ReactNode
    compactActionsBelow?: boolean
    sharedTrackIds?: readonly string[]
    spacingPoints?: readonly { id: number; point: Vector3 }[]
    form?: ReactNode
    preview?: { points: readonly Vector3[]; origin: Vector3; radiusM: number }
    onPoint?: (point: Point) => void
    onDrag?: (id: string, point: Point) => void
    onDragStart?: () => void
  }
  network?: boolean
  phaseMotion?: { bodyId: string; samples: readonly { point: Vector3; value: number }[]; inspect: (value: number) => void }
}

export default function SignalOrbitMap({ actions, scene, unavailable, selection, onSelect, scopeHop, directSelected, onHop, phaseMotion, placement, network, rememberScopeCamera }: SignalOrbitMapProps) {
  const narrow = useMediaQuery('(max-width: 599px)')
  const short = useMediaQuery('(max-height: 500px)')
  const [dimensions, resize] = useState({ width: 720, height: 400 })
  const { width, height } = dimensions
  const [scope, setScope] = useState<Scope>('path')
  const [allLinks, showAllLinks] = useState(false)
  const links = scene?.links.filter(link => !link.candidateOnly || allLinks) ?? []
  const [camera, setCamera] = useState(baseCamera)
  const previousCamera = useRef<{ frame: string; camera: typeof baseCamera } | null>(null)
  const [frame, setFrame] = useState<{ id: string; bounds: ReturnType<typeof framing> }>()
  const [inspectedBody, setInspectedBody] = useState<string>()
  const [ghost, setGhost] = useState<Vector3>()
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: number; point: Point; camera: typeof baseCamera; moving: boolean; place: boolean; orbit?: string; value?: number } | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const prefix = useId()
  const available = !!scene
  const touch = useTouchActions()

  useLayoutEffect(() => {
    const element = svg.current
    if (!available || !element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width && entry.contentRect.height) resize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(element)
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey || event.deltaY === 0 || !element) return
      const matrix = element.getScreenCTM()
      if (!matrix) return
      event.preventDefault()
      if (pointers.current.size) return
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
      const { width, height } = element.viewBox.baseVal
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1
      const delta = Math.max(-160, Math.min(160, event.deltaY * unit))
      setCamera(previous => {
        const zoom = capZoom(previous.zoom * Math.exp(-delta * .004))
        if (zoom === previous.zoom) return previous
        const factor = zoom / previous.zoom
        const x = point.x - width / 2, y = point.y - height / 2
        return { zoom, x: x + (previous.x - x) * factor, y: y + (previous.y - y) * factor }
      })
    }
    element.addEventListener('wheel', wheel, { passive: false })
    const active = pointers.current
    return () => {
      observer.disconnect()
      element.removeEventListener('wheel', wheel)
      for (const id of active.keys()) if (element.hasPointerCapture(id)) element.releasePointerCapture(id)
      active.clear()
    }
  }, [available])

  const contextualTracks = useMemo(() => scene && scope === 'system' ? systemTracks(scene) : [], [scene, scope])
  const chain = scene?.chain ?? []
  const chainIds = new Set(chain.flatMap(node => node.reference.kind === 'body' ? [node.reference.bodyId] : []))
  const blockers = new Set(links.flatMap(link => link.blockers))
  const pathTracks = scene?.tracks.filter(track => track.bodyId !== scene.centerId) ?? []
  const tracks = scope === 'path' ? pathTracks : [...(scene?.tracks ?? []), ...contextualTracks]
  const focusIds = new Set([...chainIds, ...blockers, ...pathTracks.map(track => track.parentBodyId), ...(scene?.centerId ? [scene.centerId] : [])])
  const bodyById = new Map(scene?.bodies.map(body => [body.id, body]))
  const idsFor = (target: Scope) => target === 'path' ? [...focusIds] : [...new Set([...focusIds,
    ...(scene?.bodies.filter(body => body.parentBodyId === null || bodyById.get(body.parentBodyId)?.parentBodyId === null)
      .filter(body => scene.positions[body.id]).slice(0, 24).map(body => body.id) ?? []),
  ])]
  const ids = idsFor(scope)
  function boundsFor(target: Scope, includePreview = false) {
    const preview = includePreview ? placement?.preview : undefined
    const extent: Point[] = preview ? [
      { x: preview.origin.x - preview.radiusM, y: preview.origin.y - preview.radiusM },
      { x: preview.origin.x + preview.radiusM, y: preview.origin.y + preview.radiusM },
    ] : []
    return framing([...(scene ? Object.values(scene.nodePositions) : []), ...idsFor(target).flatMap(id => scene?.positions[id] ? [scene.positions[id]] : []),
      ...(target === 'path' ? pathTracks : [...(scene?.tracks ?? []), ...(scene ? systemTracks(scene) : [])]).flatMap(track => track.points), ...extent])
  }
  if (scene && frame?.id !== scene.frame) {
    setFrame({ id: scene.frame, bounds: boundsFor(scope) })
    setCamera(baseCamera)
  }
  const bounds = frame?.bounds ?? framing([])
  const scale = Math.min(Math.max(1, width - (narrow ? 56 : 76)) / bounds.width,
    Math.max(1, height - (short ? 36 : 58)) / bounds.height) * camera.zoom
  const projection = { width, height, bounds, scale, camera }
  const project = (point: Vector3) => projectWorld(point, projection)
  const propose = placement?.propose
  function fit(target: Scope, includePreview = false, restore = false) {
    if (!scene) return
    // A fixed event has just two frames. Swap cameras on a scope toggle,
    // leaving explicit Fit and Reset (and the ordinary planner) unchanged.
    const saved = rememberScopeCamera && restore ? previousCamera.current : undefined
    if (rememberScopeCamera && target !== scope) previousCamera.current = { frame: scene.frame, camera }
    setScope(target)
    setCamera(saved?.frame === scene.frame ? saved.camera : baseCamera)
    setFrame({ id: scene.frame, bounds: boundsFor(target, includePreview) })
  }
  const fromScreen = (event: PointerEvent<SVGSVGElement>) => {
    const matrix = event.currentTarget.getScreenCTM()
    return matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
  }
  function pointerDistance() {
    const [a, b] = [...pointers.current.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  function pointerDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || (event.target as Element).closest('[data-signal-map-hop]')) return
    const point = fromScreen(event)
    if (!point) return
    const target = (event.target as Element).closest('[data-signal-map-body]')
    pointers.current.set(event.pointerId, point)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (pointers.current.size === 2) {
      pinch.current = { distance: pointerDistance(), zoom: camera.zoom }
      drag.current = null
      setGhost(undefined)
    } else if (pointers.current.size === 1) {
      const node = target?.getAttribute('data-chain-node')
      const body = target?.getAttribute('data-signal-map-body')
      const orbit = node && placement?.onDrag && chain.find(item => item.id === node)?.reference.kind === 'orbital-relay' ? node : undefined
      if (orbit) placement?.onDragStart?.()
      if (node) onSelect(node)
      if (body) setInspectedBody(body)
      drag.current = { id: event.pointerId, point, camera, orbit, place: !!placement?.onPoint && !target,
        moving: !!phaseMotion && body === phaseMotion.bodyId }
    }
  }
  function pointerMove(event: PointerEvent<SVGSVGElement>) {
    if (!pointers.current.has(event.pointerId)) return
    const point = fromScreen(event)
    if (!point) return
    pointers.current.set(event.pointerId, point)
    const zoomGesture = pinch.current
    if (zoomGesture?.distance) {
      const zoom = capZoom(zoomGesture.zoom * pointerDistance() / zoomGesture.distance)
      setCamera(previous => ({ ...previous, zoom }))
      return
    }
    const gesture = drag.current
    if (!gesture || gesture.id !== event.pointerId) return
    if (gesture.orbit) {
      if (Math.hypot(point.x - gesture.point.x, point.y - gesture.point.y) >= 7) setGhost(worldAt(point, projection))
      return
    }
    if (gesture.place && Math.hypot(point.x - gesture.point.x, point.y - gesture.point.y) < 7) return
    if (gesture.place) gesture.place = false
    if (gesture.moving && phaseMotion) {
      let closest: typeof phaseMotion.samples[number] | undefined
      let min = Infinity
      for (const sample of phaseMotion.samples) {
        const candidate = project(sample.point)
        const distance = Math.hypot(candidate.x - point.x, candidate.y - point.y)
        if (distance < min) { closest = sample; min = distance }
      }
      if (closest) { gesture.value = closest.value; setGhost(closest.point) }
    } else {
      setCamera({ ...gesture.camera, x: gesture.camera.x + point.x - gesture.point.x, y: gesture.camera.y + point.y - gesture.point.y })
    }
  }
  function endPointer(event: PointerEvent<SVGSVGElement>, commit: boolean) {
    pointers.current.delete(event.pointerId)
    const gesture = drag.current
    if (gesture?.id === event.pointerId) {
      const at = commit ? fromScreen(event) : undefined
      if (at) {
        const moved = Math.hypot(at.x - gesture.point.x, at.y - gesture.point.y) >= 7
        const world = worldAt(at, projection)
        if (gesture.orbit && moved) placement?.onDrag?.(gesture.orbit, world)
        else if (gesture.place && !moved) placement?.onPoint?.(world)
        else if (gesture.value !== undefined) phaseMotion?.inspect(gesture.value)
      }
      drag.current = null
      setGhost(undefined)
    }
    if (pointers.current.size < 2) pinch.current = null
  }
  const name = (id: string) => chain.find(node => node.id === id)?.label ?? bodyById.get(id)?.name ?? id
  const activeLinks = links.filter(link => !link.alternative)
  const activeNodes = new Set(activeLinks.flatMap(link => [link.from, link.to]))
  const linkSegments = links.flatMap(link => {
    const from = scene?.nodePositions?.[link.from], to = scene?.nodePositions?.[link.to]
    return from && to ? [[project(from), project(to)] as const] : []
  })
  const states = [...new Set((activeLinks.length ? activeLinks : links).map(link => link.status))]
  const chainMarkers = chain.flatMap(node => {
    const point = scene?.nodePositions[node.id]
    const id = node.reference.kind === 'body' ? node.reference.bodyId : node.id
    return point ? [{ id, node, key: node.id, point }] : []
  })
  const markers = [...chainMarkers, ...ids.flatMap(id => {
    const point = scene?.positions[id]
    return point && !chainIds.has(id) ? [{ id, node: undefined, key: id, point }] : []
  })]
  const current = markers.find(marker => selection ? marker.key === selection : marker.id === inspectedBody)
  const priority = ({ id, key, node }: typeof markers[number]) => node?.role === 'transmitter' ? 0
    : node?.role === 'receiver' ? 1 : node && (key === selection || activeNodes.has(key)) ? 2
      : blockers.has(id) || id === scene?.centerId || inspectedBody === id ? 3 : 4
  const importantMarkers = markers.filter(marker => priority(marker) < 4).map(marker => ({ key: marker.key, ...project(marker.point) }))
  const labelSize = narrow ? 13 : 14
  const labelWidth = labelSize * .57
  const contextThreshold = scope === 'system' ? 1.6 : 1.15
  const drawnLabels: { x: number; y: number; length: number }[] = []
  const labelOrder = markers.toSorted((a, b) => priority(a) - priority(b))
  const labelPositions = new Map(labelOrder.flatMap(marker => {
    const { id, node, key, point } = marker
    if (!node && priority(marker) === 4 && camera.zoom < contextThreshold) return []
    const at = project(point)
    if (at.x < 3 || at.x > width - 3 || at.y < 3 || at.y > height - 3) return []
    const label = node?.role === 'relay' && node.reference.kind === 'body' ? `${node.label} · R${chain.indexOf(node)}` : name(id)
    const length = Math.min(width - 16, label.length * labelWidth)
    const offsets = at.x > width / 2 ? [-length - 13, 13] : [13, -length - 13]
    const anchors = [at.y - 10, at.y + 18, at.y - 28, at.y + 36].flatMap(y =>
      offsets.map(offset => ({ x: Math.max(6, Math.min(width - length - 6, at.x + offset)), y })))
    const clear = anchors.filter(({ x, y }) => y >= labelSize && y <= height - 6 &&
      drawnLabels.every(previous => Math.abs(previous.y - y) > labelSize + 3 || x + length < previous.x - 3 || x > previous.x + previous.length + 3) &&
      importantMarkers.every(mark => mark.key === key || mark.x + 9 < x || mark.x - 9 > x + length || mark.y + 9 < y - 12 || mark.y - 9 > y + 3))
    const anchor = clear.find(({ x, y }) => linkSegments.every(([from, to]) => !crossesLabel(from, to, x, y, length)))
      ?? (priority(marker) <= 2 ? clear[0] : undefined)
    if (!anchor) return []
    drawnLabels.push({ ...anchor, length })
    return [[key, { ...anchor, length, label }] as const]
  }))
  const selectedReference = chain.find(node => node.id === selection)?.reference
  const selectedOrbitId = selectedReference?.kind === 'orbital-relay' ? selectedReference.orbitId : undefined
  const inspectedReference = selectedReference?.kind === 'body' ? selectedReference
    : chain.find(node => node.role === 'receiver' && node.reference.kind === 'body')?.reference
      ?? chain.find(node => node.role === 'transmitter')?.reference
  const sharedTracks = placement?.sharedTrackIds ?? []
  const sharedTrack = selectedOrbitId && sharedTracks.includes(selectedOrbitId) ? selectedOrbitId : sharedTracks[0]
  const focusedLink = links.find(link => scopeHop >= 0 ? link.scope === scopeHop : directSelected && link.scope === -1)
  const showActionsBelow = (narrow || short) && placement?.compactActionsBelow
  const fitLabel = placement?.preview ? 'Fit orbital preview' : 'Fit communication path'
  return <Box sx={{ ...signalResultSurface, p: 0, overflow: 'hidden' }} data-testid="signal-orbit-card">
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: .5, px: 1.25, py: .5, flexWrap: 'wrap' }}>
      <Typography component="h3" sx={signalType.heading}>Orbital map</Typography>
      {!showActionsBelow && placement?.controls}
      <Stack direction="row" sx={{ alignItems: 'center', gap: .75 }}>
      {network && <ToggleButton aria-label="All links" value="links" selected={allLinks} onChange={() => showAllLinks(!allLinks)}
        size="small" sx={{ minHeight: narrow ? 44 : 34, border: 0 }}>All links</ToggleButton>}
      {scene && <ToggleButtonGroup aria-label="Map scope" value={scope} exclusive size="small"
        onChange={(_, next: Scope | null) => { if (next && next !== scope) fit(next, false, true) }}
        sx={{ '& button': { minHeight: narrow ? 44 : 34, border: 0 } }}>
        <ToggleButton value="path">Path</ToggleButton><ToggleButton value="system">System</ToggleButton>
      </ToggleButtonGroup>}
      </Stack>
    </Stack>
    {scene ? <>
      <Box sx={{ position: 'relative', bgcolor: '#0a1221' }}>
        {actions && <Box sx={{ position: 'absolute', top: 6, left: 6, zIndex: 1 }}>
          <MapActions svg={svg} touch={touch} host={{ ...actions,
            locate: propose ? (map, client) => pointers.current.size ? undefined : locateRelay(map, client, projection, propose) : undefined,
            selected: current && { key: current.key, label: current.node?.label ?? name(current.id) },
            revision: [...actions.revision, scope, allLinks, camera, inspectedBody, bounds, width, height, scale, !!propose],
          }} />
        </Box>}
        <Box component="svg" ref={svg} role="group" aria-label="Top-down orbital map" tabIndex={0}
          data-testid="signal-orbit-map" data-scope={scope} data-camera={JSON.stringify({ ...camera, center: bounds })}
          viewBox={`0 0 ${width} ${height}`} onPointerDown={pointerDown} onPointerMove={pointerMove}
          onPointerUp={event => endPointer(event, true)} onPointerCancel={event => endPointer(event, false)}
          onLostPointerCapture={event => endPointer(event, false)}
          onKeyDown={event => {
            if (event.target !== event.currentTarget) return
            const shift = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[event.key]
            if (!shift) return
            event.preventDefault()
            setCamera(previous => ({ ...previous, x: previous.x + shift[0]!, y: previous.y + shift[1]! }))
          }}
          sx={{ display: 'block', width: '100%', height: short ? 150 : narrow ? 'clamp(230px, 42dvh, 355px)' : 'clamp(270px, 46dvh, 570px)',
            touchAction: 'none', cursor: placement?.onPoint ? 'crosshair' : 'grab', '&:focus-visible': { outline: '2px solid #7dcaf5', outlineOffset: -2 },
            '& [role="button"]:focus-visible': { outline: 'none', filter: 'brightness(1.7)' } }}>
          <desc>Top-down projection of calculated three-dimensional positions. Markers are enlarged. Arrow keys pan. Use the wheel or zoom and fit buttons for scale.</desc>
          <defs>{Object.entries(style).map(([key, look]) => <marker key={key} id={prefix + '-' + key} markerWidth="7" markerHeight="7"
            refX="10" refY="3" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L6 3L0 6Z" fill={look.color} /></marker>)}</defs>
          {tracks.filter(track => !track.bodyId.startsWith('/relay/') || track.bodyId === selectedOrbitId || track.bodyId === sharedTrack).map(track => <path key={track.bodyId} d={track.points.map((point, index) => {
            const at = project(point)
            return `${index ? 'L' : 'M'}${at.x.toFixed(2)},${at.y.toFixed(2)}`
          }).join(' ')} fill="none" stroke={bodyById.get(track.bodyId)?.color ?? '#8baaca'}
            strokeDasharray={track.bodyId.startsWith('/relay/') ? '6 5' : undefined} strokeOpacity={track.bodyId === selectedOrbitId ? .75 : chainIds.has(track.bodyId) ? .55 : .32} />)}
          {links.toSorted((a, b) => Number(!!b.alternative) - Number(!!a.alternative)).map(link => {
            const a = scene.nodePositions[link.from]
            const b = scene.nodePositions[link.to]
            if (!a || !b) return null
            const from = project(a), to = project(b)
            const look = style[link.status]
            const selected = directSelected ? link.scope === -1 : scopeHop >= 0 ? scopeHop === link.scope : !!selection && (link.from === selection || link.to === selection)
            const amount = link.distanceM >= 1e9 ? distanceFormatter.format(link.distanceM / 1e9) + ' Gm' : distanceFormatter.format(link.distanceM / 1e3) + ' km'
            const label = `${name(link.from)} → ${name(link.to)} · ${look.text} · ${amount}${link.alternative ? ' · comparison' : ''}${link.blockers.length ? ' · ' + link.blockers.map(name).join(', ') : ''}`
            const paired = allLinks && links.some(reverse => reverse.from === link.to && reverse.to === link.from)
            const length = Math.hypot(to.x - from.x, to.y - from.y)
            const offset = paired && length > 0 ? 12 / length : 0
            const dx = (from.y - to.y) * offset, dy = (to.x - from.x) * offset
            const line = { x1: from.x + dx, y1: from.y + dy, x2: to.x + dx, y2: to.y + dy }
            return <g key={link.id} role="button" tabIndex={0} aria-label={label} aria-pressed={selected}
              data-signal-map-hop={link.scope} data-link-status={link.status} data-distance-m={link.distanceM} data-alternative={!!link.alternative}
              onClick={() => onHop(link.scope)} onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onHop(link.scope) }
              }}>
              <line {...line} data-link-hit-area="" stroke="transparent" strokeWidth={paired ? 18 : 22} />
              <line {...line} stroke={look.color} opacity={link.alternative && !selected ? .42 : 1}
                strokeWidth={selected ? 4 : link.strength > .5 ? 2.6 : 1.7}
                strokeDasharray={look.spacing ?? (link.alternative ? '5 6' : undefined)} markerEnd={`url(#${prefix}-${link.status})`} />
            </g>
          })}
          {markers.map(({ id, node, key, point }) => {
            const at = project(point)
            const selected = selection === key || inspectedBody === id && !node
            const label = labelPositions.get(key)
            const color = blockers.has(id) ? '#ee939f' : node ? roles[node.role] : bodyById.get(id)?.color ?? '#92a8bd'
            const thumbnail = node && scope === 'path' && camera.zoom >= 1.35 && width > 520 && chain.length <= 3 &&
              label && celestialBodyImage(scene.packId, id)
            const select = () => { if (node) onSelect(node.id); setInspectedBody(id) }
            return <g key={key} role="button" tabIndex={0} aria-label={node?.role === 'relay' ? `Inspect relay ${chain.indexOf(node)} · ${node.label}` : `Inspect ${name(id)}`}
              aria-pressed={selected} data-action-key={actions ? key : undefined} data-signal-map-body={id} data-chain-node={node?.id} data-x-m={point.x} data-y-m={point.y} data-z-m={point.z}
              onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select() } }}
              style={{ cursor: phaseMotion?.bodyId === id ? 'ew-resize' : 'pointer' }}>
              <circle cx={at.x} cy={at.y} r={13} fill="transparent" />
              {(selected || blockers.has(id) || phaseMotion?.bodyId === id) && <circle cx={at.x} cy={at.y} r={11}
                fill="none" stroke={color} strokeDasharray={blockers.has(id) ? '3 3' : undefined} />}
              {thumbnail ? <image href={thumbnail} x={at.x - 8} y={at.y - 8} width={16} height={16} aria-hidden />
                : node?.reference.kind === 'orbital-relay' ? <rect x={at.x - 5} y={at.y - 5} width={10} height={10} rx={2} fill={color} stroke="#0a1221" />
                : node?.role === 'relay' ? <path d={`M${at.x} ${at.y - 6}l6 6 -6 6 -6 -6Z`} fill={color} stroke="#0a1221" />
                  : <circle cx={at.x} cy={at.y} r={node || focusIds.has(id) ? 5 : 2.5} fill={color} stroke="#0a1221" />}
              {label && <text x={label.x} y={label.y} fill={color} fontSize={labelSize} paintOrder="stroke" stroke="#0a1221" strokeWidth={3}
                textLength={label.label.length * labelWidth > label.length ? label.length : undefined} lengthAdjust="spacingAndGlyphs">{label.label}</text>}
            </g>
          })}
          {placement?.preview && <g aria-hidden="true" pointerEvents="none">
            <circle data-testid="orbital-constellation-track" cx={project(placement.preview.origin).x} cy={project(placement.preview.origin).y}
              r={placement.preview.radiusM * scale} fill="none" stroke="#7dcaf5" strokeDasharray="5 6" opacity={.7} />
            {placement.preview.points.map((point, index) => {
              const at = project(point)
              return <g key={index}>
                <circle data-testid="orbital-relay-preview" data-x-m={point.x} data-y-m={point.y}
                  cx={at.x} cy={at.y} r={9} fill="#101c2c" stroke="#7dcaf5" strokeDasharray="3 2" strokeWidth={2} />
                {placement.preview!.points.length > 1 && <text x={at.x} y={at.y + 3.5} textAnchor="middle" fill="#b9e8ff" fontSize={10}>{index + 1}</text>}
              </g>
            })}
          </g>}
          {placement?.spacingPoints?.map(({ id, point }) => <circle key={id} data-testid="relay-spacing-preview"
            cx={project(point).x} cy={project(point).y} r={8} fill="#263e58" stroke="#7dcaf5" strokeDasharray="3 2" pointerEvents="none" />)}
          {ghost && <circle cx={project(ghost).x} cy={project(ghost).y} r={8} fill="#263e58" stroke="#7dcaf5" strokeDasharray="3 2" />}
        </Box>
        <Stack direction="row" aria-label="Map camera controls" sx={{ position: 'absolute', right: 6, bottom: 6, p: .25, bgcolor: '#101c2c', borderRadius: 1,
          '& button': { minHeight: narrow ? 44 : 34, minWidth: narrow ? 44 : 34 } }}>
          <IconButton title="Zoom out" aria-label="Zoom out" onClick={() => setCamera(value => ({ ...value, zoom: capZoom(value.zoom / 1.35) }))}><RemoveRounded fontSize="small" /></IconButton>
          <IconButton title="Zoom in" aria-label="Zoom in" onClick={() => setCamera(value => ({ ...value, zoom: capZoom(value.zoom * 1.35) }))}><AddRounded fontSize="small" /></IconButton>
          <IconButton title={fitLabel} aria-label={fitLabel} onClick={() => fit('path', !!placement?.preview)}><FitScreenRounded fontSize="small" /></IconButton>
          <IconButton title="Reset map view" aria-label="Reset map view" onClick={() => { fit(scope); setInspectedBody(undefined) }}><RestartAltRounded fontSize="small" /></IconButton>
        </Stack>
      </Box>
      <Stack direction="row" sx={{ px: 1.25, py: .75, gap: 1.25, flexWrap: 'wrap', alignItems: 'center' }}>
        {states.map(state => <Typography key={state} sx={{ ...signalType.secondary, color: style[state].color }}>
          {style[state].spacing ? '┄' : '━'} {style[state].text}</Typography>)}
        {focusedLink && allLinks && <Typography data-testid="focused-direction-metrics" sx={signalType.caption}>
          {name(focusedLink.from)} → {name(focusedLink.to)} · {style[focusedLink.status].text}
          {' · '}{pathPercent(focusedLink.strength)}{focusedLink.science !== undefined && ` · ${pathRate(focusedLink.science)}`}
        </Typography>}
        {links.some(link => link.alternative) && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>┄ Comparison</Typography>}
        <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{scene.circular ? 'Circular reference · ' : ''}Top-down · Enlarged markers</Typography>
        {inspectedReference?.kind === 'body' && <BodyInfoButton bodyId={inspectedReference.bodyId} sx={{ ml: 'auto' }} />}
      </Stack>
    </> : <Typography sx={{ ...signalType.body, color: 'text.secondary', px: 1.25, pb: 1.25 }}>{unavailable}</Typography>}
    {placement?.form}
    {showActionsBelow && <Box sx={{ px: 1.25, pb: 1.25 }}>{placement?.controls}</Box>}
  </Box>
}
