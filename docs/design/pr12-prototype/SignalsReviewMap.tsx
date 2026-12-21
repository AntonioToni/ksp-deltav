import { useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Box, IconButton, Stack, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery } from '@mui/material'
import AddRounded from '@mui/icons-material/AddRounded'
import RemoveRounded from '@mui/icons-material/RemoveRounded'
import FitScreenRounded from '@mui/icons-material/FitScreenRounded'
import RestartAltRounded from '@mui/icons-material/RestartAltRounded'
import type { OrbitalBody, OrbitalTrack, Vector3 } from '../types/orbital'
import { addVectors, orbitalPositionAtTrueAnomaly } from '../utils/orbitalGeometry'
import { signalResultSurface, signalType } from './signalsStyles'

type LinkState = 'available' | 'marginal' | 'blocked' | 'out-of-range' | 'unknown'
interface Link {
  from: string
  to: string
  state: LinkState
  strength: number
  distanceM: number
  blockers: string[]
  alternative?: boolean
}
interface Props {
  bodies: readonly OrbitalBody[]
  positions: Record<string, Vector3>
  tracks?: OrbitalTrack[]
  links: Link[]
  ordered: readonly string[]
  title: string
  focusCenter?: string | null
  actualTracks?: boolean
  circular?: boolean
  focusedHop?: number
  onHop?: (index: number) => void
  moving?: { id: string; samples: { point: Vector3; parameter: number }[]; select: (parameter: number) => void }
}

const styles: Record<LinkState, { color: string; dash?: string; label: string }> = {
  available: { color: '#91d8c8', label: 'Available' },
  marginal: { color: '#edc57d', dash: '9 4', label: 'At modeled limit' },
  blocked: { color: '#ee939f', dash: '8 6', label: 'Blocked' },
  'out-of-range': { color: '#c4a5ab', dash: '2 6', label: 'Out of range' },
  unknown: { color: '#d3b780', dash: '9 4 2 4', label: 'Local visibility unknown' },
}
export type { Link as ReviewMapLink }
const endpointColors = ['#7dcaf5', '#cab6ed', '#e9c381']
const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const noTracks: OrbitalTrack[] = []
const initialCamera = { x: 0, y: 0, zoom: 1 }
type Camera = typeof initialCamera
type Point = { x: number; y: number }
const capZoom = (value: number) => Math.min(20, Math.max(.45, value))

/** Renders engine positions in x/y only. Camera, guides and pointer hit testing never enter a link calculation. */
export default function SignalsReviewMap({
  bodies, positions, tracks = noTracks, links, ordered, title, focusCenter, actualTracks, circular, focusedHop, onHop, moving,
}: Props) {
  const narrow = useMediaQuery('(max-width: 599px)')
  const short = useMediaQuery('(max-height: 500px)')
  const [dimensions, setDimensions] = useState({ width: 720, height: 410 })
  const { width, height } = dimensions
  const [scope, setScope] = useState<'path' | 'system'>('path')
  const [camera, setCamera] = useState<Camera>(initialCamera)
  const [selectedBody, setSelectedBody] = useState<string>()
  const [ghost, setGhost] = useState<Vector3>()
  const drag = useRef<{ id: number; start: Point; camera: Camera; moving: boolean; parameter?: number } | null>(null)
  const pinch = useRef<{ start: number; zoom: number } | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const svg = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    const element = svg.current
    if (!element) return
    const resize = new ResizeObserver(([entry]) => {
      if (!entry || !entry.contentRect.width || !entry.contentRect.height) return
      setDimensions({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    resize.observe(element)
    return () => resize.disconnect()
  }, [])
  const prefix = useId()
  const byId = useMemo(() => new Map(bodies.map(body => [body.id, body])), [bodies])
  const name = (id: string) => byId.get(id)?.name ?? id
  const blockers = links.flatMap(link => link.blockers)

  const focusTracks = tracks.filter(track => track.bodyId !== focusCenter)
  const ancestors = new Set(focusTracks.map(track => track.parentBodyId))
  for (const id of [...ordered, ...blockers]) {
    const parent = byId.get(id)?.parentBodyId
    if (id !== focusCenter && parent && positions[parent]) ancestors.add(parent)
  }
  const pathIds = [...new Set([...ordered, ...blockers, ...ancestors])]
  const systemIds = useMemo(() => bodies.filter(body => positions[body.id] && (body.parentBodyId === null ||
    byId.get(body.parentBodyId)?.parentBodyId === null)).slice(0, 24).map(body => body.id), [bodies, byId, positions])
  const visibleIds = scope === 'path' ? pathIds : [...new Set([...pathIds, ...systemIds])]
  const contextTracks = useMemo(() => {
    if (scope !== 'system' || !actualTracks) return []
    const known = new Set(tracks.map(track => track.bodyId))
    return bodies.filter(body => !known.has(body.id) && systemIds.includes(body.id) && body.parentBodyId && positions[body.parentBodyId])
      .flatMap(body => {
        const orbit = body.orbit
        if (!orbit || !orbit.semiMajorAxisM || orbit.eccentricity === undefined || orbit.inclinationDeg === undefined ||
          orbit.longitudeAscendingNodeDeg === undefined || orbit.argumentOfPeriapsisDeg === undefined) return []
        const center = positions[body.parentBodyId!]!
        const elements = { semiMajorAxisM: orbit.semiMajorAxisM, eccentricity: orbit.eccentricity, inclinationDeg: orbit.inclinationDeg,
          longitudeAscendingNodeDeg: orbit.longitudeAscendingNodeDeg, argumentOfPeriapsisDeg: orbit.argumentOfPeriapsisDeg }
        return [{ bodyId: body.id, center, points: Array.from({ length: 65 }, (_, step) =>
          addVectors(center, orbitalPositionAtTrueAnomaly(elements, step * 360 / 64))) }]
      })
  }, [scope, actualTracks, bodies, positions, tracks, systemIds])
  const allTracks = scope === 'path' ? focusTracks : [...tracks, ...contextTracks]
  const points = [...visibleIds.flatMap(id => positions[id] ? [positions[id]!] : []), ...allTracks.flatMap(track => track.points)]
  const xs = points.map(point => point.x)
  const ys = points.map(point => point.y)
  const dx = (Math.max(...xs) + Math.min(...xs)) / 2
  const dy = (Math.max(...ys) + Math.min(...ys)) / 2
  const pixelsPerMetre = Math.min((width - (narrow ? 68 : 100)) / Math.max(1, Math.max(...xs) - Math.min(...xs)),
    (height - (short ? 43 : 75)) / Math.max(1, Math.max(...ys) - Math.min(...ys))) * camera.zoom
  const project = (point: Vector3): Point => ({
    x: width / 2 + (point.x - dx) * pixelsPerMetre + camera.x,
    y: height / 2 - (point.y - dy) * pixelsPerMetre + camera.y,
  })
  const fromScreen = (event: PointerEvent<SVGSVGElement>) => {
    const matrix = svg.current?.getScreenCTM()
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : null
  }
  const pointerDistance = () => {
    const [a, b] = [...pointers.current.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }

  function pointerDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return
    const point = fromScreen(event)
    if (!point) return
    const target = event.target as Element
    if (target.closest('[data-review-hop]')) return
    const node = target.closest('[data-review-body]')?.getAttribute('data-review-body')
    if (node) setSelectedBody(node)
    pointers.current.set(event.pointerId, point)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (pointers.current.size === 2) {
      pinch.current = { start: pointerDistance(), zoom: camera.zoom }
      drag.current = null
      setGhost(undefined)
    } else {
      drag.current = { id: event.pointerId, start: point, camera, moving: Boolean(moving && node === moving.id) }
    }
  }

  function pointerMove(event: PointerEvent<SVGSVGElement>) {
    if (!pointers.current.has(event.pointerId)) return
    const point = fromScreen(event)
    if (!point) return
    pointers.current.set(event.pointerId, point)
    const pinchGesture = pinch.current
    if (pinchGesture && pinchGesture.start > 0) {
      const zoom = capZoom(pinchGesture.zoom * pointerDistance() / pinchGesture.start)
      setCamera(previous => ({ ...previous, zoom }))
      return
    }
    const gesture = drag.current
    if (!gesture || gesture.id !== event.pointerId) return
    if (gesture.moving && moving) {
      let closest: typeof moving.samples[number] | undefined
      let nearest = Infinity
      for (const sample of moving.samples) {
        const projected = project(sample.point)
        const distance = Math.hypot(projected.x - point.x, projected.y - point.y)
        if (distance < nearest) {
          nearest = distance
          closest = sample
        }
      }
      if (closest) {
        gesture.parameter = closest.parameter
        setGhost(closest.point)
      }
    } else {
      setCamera({ ...gesture.camera, x: gesture.camera.x + point.x - gesture.start.x, y: gesture.camera.y + point.y - gesture.start.y })
    }
  }

  function endPointer(event: PointerEvent<SVGSVGElement>, commit: boolean) {
    pointers.current.delete(event.pointerId)
    if (commit && drag.current?.parameter !== undefined) moving?.select(drag.current.parameter)
    drag.current = null
    pinch.current = null
    setGhost(undefined)
  }

  const zoom = (factor: number) => setCamera(previous => ({ ...previous, zoom: capZoom(previous.zoom * factor) }))
  const fit = () => { setScope('path'); setCamera(initialCamera) }
  const reset = () => { setCamera(initialCamera); setSelectedBody(undefined); onHop?.(-1) }
  const drawing = (points: Vector3[]) => points.map((point, index) => {
    const { x, y } = project(point)
    return `${index ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`
  }).join(' ')
  const selectedStyles = [...new Set(links.filter(link => !link.alternative).map(link => link.state))]
  return <Box sx={{ ...signalResultSurface, p: 0, overflow: 'hidden' }} data-testid="review-map-card">
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: .25, px: 1.4, py: .75 }}>
      <Typography component="h3" sx={{ ...signalType.heading, m: 0 }}>Orbital map</Typography>
      <ToggleButtonGroup aria-label="Map scope" value={scope} exclusive size="small"
        onChange={(_, value: typeof scope | null) => { if (value) { setScope(value); setCamera(initialCamera) } }}
        sx={{ '& button': { minHeight: narrow ? 44 : 34, px: 1, fontSize: 12, border: 'none' } }}>
        <ToggleButton value="path">Path</ToggleButton><ToggleButton value="system">System</ToggleButton>
      </ToggleButtonGroup>
    </Stack>
    <Box sx={{ position: 'relative', bgcolor: '#0a1221' }}>
      <Box component="svg" ref={svg} role="group" aria-label="Top-down orbital map" tabIndex={0}
        data-testid="review-orbit-map" data-scope={scope} data-zoom={camera.zoom} data-pan={`${camera.x},${camera.y}`}
        viewBox={`0 0 ${width} ${height}`} onPointerDown={pointerDown} onPointerMove={pointerMove}
        onPointerUp={event => endPointer(event, true)} onPointerCancel={event => endPointer(event, false)}
        onKeyDown={event => {
          if (event.target !== event.currentTarget) return
          const offset = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[event.key]
          if (!offset) return
          event.preventDefault()
          setCamera(previous => ({ ...previous, x: previous.x + offset[0]!, y: previous.y + offset[1]! }))
        }}
        sx={{ display: 'block', width: '100%', height: short ? 150 : narrow ? 'clamp(242px, 42dvh, 355px)' : 'clamp(300px, 49dvh, 575px)',
          touchAction: 'none', cursor: 'grab', '&:focus-visible': { outline: '2px solid #7dcaf5', outlineOffset: -2 },
          '& [role="button"]:focus-visible': { outline: 'none', filter: 'brightness(1.7)' } }}>
        <desc>Top-down projection of existing three-dimensional positions. Markers are enlarged. Arrow keys pan the map. Zoom and fit controls follow. Only the supported phase marker can be dragged.</desc>
        <defs>{Object.entries(styles).map(([key, style]) => <marker key={key} id={`${prefix}-${key}`} markerWidth="7" markerHeight="7" refX="10" refY="3" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0 0L6 3L0 6Z" fill={style.color} />
        </marker>)}</defs>
        {allTracks.map(track => <path key={track.bodyId} data-review-orbit={track.bodyId} d={drawing(track.points)} fill="none"
          stroke={ordered.includes(track.bodyId) ? '#61819f' : '#35495f'} strokeWidth={ordered.includes(track.bodyId) ? 1.15 : .7} />)}
        {links.map((link, index) => {
          const a = positions[link.from], b = positions[link.to]
          if (!a || !b) return null
          const from = project(a), to = project(b)
          const look = styles[link.state]
          const label = `${name(link.from)} to ${name(link.to)} · ${link.alternative ? 'Comparison · ' : ''}${look.label} · ${format.format(link.distanceM / 1e9)} Gm${link.blockers.length ? ' · ' + link.blockers.map(name).join(', ') : ''}`
          const select = onHop ? () => onHop(index) : undefined
          return <g key={index} data-review-hop={index} data-link-state={link.state} data-alternative={link.alternative ? 'true' : undefined} data-distance-m={link.distanceM} opacity={link.alternative ? .4 : 1}
            role={select ? 'button' : undefined} tabIndex={select ? 0 : undefined} aria-label={label}
            aria-pressed={select ? focusedHop === index : undefined} onClick={select}
            onKeyDown={select ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select() } } : undefined}>
            <title>{label}</title>
            {select && <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="transparent" strokeWidth={20} />}
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={look.color} strokeWidth={focusedHop === index ? 4 : link.strength > .5 ? 2.8 : 1.7}
              strokeDasharray={look.dash || (link.alternative ? '5 6' : undefined)} markerEnd={`url(#${prefix}-${link.state})`} />
          </g>
        })}
        {visibleIds.flatMap(id => {
          const coordinate = positions[id]
          if (!coordinate) return []
          const { x, y } = project(coordinate)
          const index = ordered.indexOf(id)
          const highlighted = selectedBody === id
          const blocker = blockers.includes(id)
          const parent = tracks.some(track => track.parentBodyId === id)
          const star = byId.get(id)?.parentBodyId === null
          const color = blocker ? '#ee939f' : index < 0 ? (star ? '#e9c381' : '#7891ad')
            : endpointColors[index === 0 ? 0 : index === ordered.length - 1 ? 2 : 1]
          const textX = Math.min(width - 9, Math.max(9, x + (x > width * .73 ? -10 : 10)))
          const higher = index === 0 || blocker
          return [<g key={id} role="button" tabIndex={0} aria-pressed={highlighted} aria-label={`Inspect ${name(id)}`}
            data-review-body={id} data-x-m={coordinate.x} data-y-m={coordinate.y} data-z-m={coordinate.z}
            onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedBody(id) } }}
            style={{ cursor: moving?.id === id ? 'ew-resize' : 'pointer' }}>
            <title>{name(id)}{moving?.id === id ? ' · drag along sampled positions' : ''}</title>
            <circle cx={x} cy={y} r={13} fill="transparent" />
            {(blocker || highlighted || moving?.id === id) && <circle cx={x} cy={y} r={11} fill="none" stroke={color} strokeWidth={1} strokeDasharray={blocker ? '3 3' : undefined} />}
            <circle cx={x} cy={y} r={index >= 0 ? 5 : star ? 6 : blocker ? 5 : 2.2} fill={color} stroke="#0a1221" strokeWidth={1.2} />
            {x >= 4 && x <= width - 4 && y >= 4 && y <= height - 4 &&
              (index >= 0 || highlighted || star || parent || blocker) && <text x={textX} y={Math.max(14, Math.min(height - 8, y + (higher ? -12 : 17)))}
              fill={color} fontSize={narrow ? 12 : 14} textAnchor={x > width * .73 ? 'end' : 'start'}>{name(id)}{blocker ? ' · blocker' : index > 0 && index < ordered.length - 1 ? ` · R${index}` : ''}</text>}
          </g>]
        })}
        {ghost && <circle cx={project(ghost).x} cy={project(ghost).y} r={8} stroke="#7dcaf5" fill="#263e58" strokeDasharray="3 2" />}
      </Box>
      <Stack direction="row" aria-label="Map camera controls" sx={{ position: 'absolute', right: 6, bottom: 6, p: .25, bgcolor: '#101c2c', borderRadius: 1,
        '& button': { minHeight: narrow ? 44 : 34, minWidth: narrow ? 44 : 34, p: .5 } }}>
        <IconButton title="Zoom out" aria-label="Zoom out" onClick={() => zoom(1 / 1.35)}><RemoveRounded fontSize="small" /></IconButton>
        <IconButton title="Zoom in" aria-label="Zoom in" onClick={() => zoom(1.35)}><AddRounded fontSize="small" /></IconButton>
        <IconButton title="Fit communication path" aria-label="Fit communication path" onClick={fit}><FitScreenRounded fontSize="small" /></IconButton>
        <IconButton title="Reset map view" aria-label="Reset map view" onClick={reset}><RestartAltRounded fontSize="small" /></IconButton>
      </Stack>
    </Box>
    <Stack spacing={.5} sx={{ px: 1.4, py: .85 }}>
      <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{title} · Top-down · {circular ? 'Circular reference' : 'Body markers enlarged'}{!tracks.length ? ' · Path positions only' : ''}</Typography>
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
        {selectedStyles.map(state => <Typography key={state} sx={{ ...signalType.caption, color: styles[state].color }}>⎯ {styles[state].label}</Typography>)}
        {links.some(link => link.alternative) && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>┄ Comparison</Typography>}
        {moving && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Drag {name(moving.id)} along its orbit</Typography>}
        {selectedBody && positions[selectedBody] && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Inspecting {name(selectedBody)}</Typography>}
      </Stack>
    </Stack>
  </Box>
}
