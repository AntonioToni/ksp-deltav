import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type PointerEvent, type ReactNode, type SetStateAction } from 'react'
import { Box, Button, IconButton, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery } from '@mui/material'
import AddRounded from '@mui/icons-material/AddRounded'
import RemoveRounded from '@mui/icons-material/RemoveRounded'
import FitScreenRounded from '@mui/icons-material/FitScreenRounded'
import RestartAltRounded from '@mui/icons-material/RestartAltRounded'
import type { OrbitalBody, OrbitalElements, OrbitalTrack, Vector3 } from '../types/orbital'
import { addVectors, orbitalPositionAtTrueAnomaly, subtractVectors, vectorDistance } from '../utils/orbitalGeometry'
import type { CommNetRadioProfile } from '../data/radioProfiles'
import type { AntennaArrayEntry } from '../utils/antennaArray'
import { MAX_SIGNAL_RELAYS } from '../utils/signalPath'
import AntennaArrayDialog from './AntennaArrayDialog'
import { placeInRelayRegion, pointAtInspection, relayRegion } from './reviewRelayGeometry'
import { signalAction, signalResultSurface, signalType } from './signalsStyles'

type LinkState = 'unvalidated' | 'available' | 'marginal' | 'blocked' | 'out-of-range' | 'unknown'
interface Link {
  from: string
  to: string
  state: LinkState
  strength: number
  distanceM?: number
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
  review?: RelayReviewOptions
  moving?: { id: string; samples: { point: Vector3; parameter: number }[]; select: (parameter: number) => void }
}

export interface RelayReviewOptions {
  systemId: string
  relayDraft: ReviewRelay[]
  setRelayDraft: Dispatch<SetStateAction<ReviewRelay[]>>
  nextRelayId: () => number
  dated: boolean
  utS: number
  setDate: () => void
  setTime: (value: number) => void
  verifiedRoot: string | null
  soi: Record<string, number>
  radio: CommNetRadioProfile
  notify: (value: string) => void
  holdTime: (value: boolean) => void
  renderChain: (value: ReactNode) => ReactNode
}
export interface ReviewRelay {
  systemId: string
  id: string
  label: string
  parentId: string
  orbit: OrbitalElements
  antenna: string
  array?: AntennaArrayEntry[]
}

const styles: Record<LinkState, { color: string; dash?: string; label: string }> = {
  unvalidated: { color: '#b7ace5', dash: '4 6', label: 'Path preview · signal not validated' },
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
const getBounds = (points: Vector3[]) => {
  const x = points.map(point => point.x)
  const y = points.map(point => point.y)
  return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)] as const
}
const capZoom = (value: number) => Math.min(20, Math.max(.45, value))

/** Renders engine positions in x/y only. Camera, guides and pointer hit testing never enter a link calculation. */
export default function SignalsReviewMap({
  bodies: catalog, positions: bodyPositions, tracks = noTracks, links: bodyLinks, ordered: bodyPath, title, focusCenter, actualTracks, circular, focusedHop, onHop, moving, review,
}: Props) {
  const narrow = useMediaQuery('(max-width: 599px)')
  const short = useMediaQuery('(max-height: 500px)')
  const relayDraft = review?.relayDraft.filter(item => item.systemId === review.systemId) ?? []
  const [placement, setPlacement] = useState<string>()
  const [preview, setPreview] = useState<Vector3>()
  const [scenarioHop, setScenarioHop] = useState<number>()
  const [relaySelection, setRelaySelection] = useState<string>()
  const [radiusText, setRadiusText] = useState('')
  const [angleText, setAngleText] = useState('')
  const [arrayOpen, setArrayOpen] = useState(false)
  const [mock, setMock] = useState<{ ut: number; positions: Record<string, Vector3> }>()
  const [copyReview, setCopyReview] = useState(false)
  const confirmedPreview = useRef<Vector3 | undefined>(undefined)
  const touchApproval = useRef<{ id: number; x: number; y: number } | null>(null)
  const placeButton = useRef<HTMLButtonElement>(null)
  const parent = catalog.find(body => body.id === review?.verifiedRoot && body.id === focusCenter)
  const origin = parent && bodyPositions[parent.id]
  const region = review?.dated && actualTracks && parent && origin && Number.isFinite(review.utS)
    ? relayRegion(parent, origin, catalog) : undefined
  const allowed = Boolean(region && review && !mock)
  const relays = allowed ? relayDraft.filter(relay => relay.parentId === parent?.id) : []
  const active = relays.find(relay => relay.id === relaySelection)
  const room = relayDraft.length + bodyPath.length - 2 < MAX_SIGNAL_RELAYS
  const previewResult = placement && preview && region && review ? placeInRelayRegion(preview, region, review.utS,
    catalog.flatMap(body => {
      const position = bodyPositions[body.id]
      return body.id === parent?.id || !position ? [] : [{
        name: body.name ?? body.id, center: position, radiusM: Math.max(body.radiusM || 0, review.soi[body.id] || 0),
      }]
    })) : undefined
  const context = mock ? 'Synthetic observation · no live connection' : relays.length ? 'Orbital relay preview · signal not validated' : ''
  const notify = review?.notify
  const holdTime = review?.holdTime
  useEffect(() => {
    notify?.(context)
    return () => notify?.('')
  }, [context, notify])
  useEffect(() => {
    holdTime?.(Boolean(placement || mock))
    return () => holdTime?.(false)
  }, [placement, mock, holdTime])

  function finishPlacement() {
    setPlacement(undefined)
    setPreview(undefined)
    setRadiusText('')
    setAngleText('')
  }

  useEffect(() => {
    if (!placement || arrayOpen) return
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      finishPlacement()
      placeButton.current?.focus()
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [placement, arrayOpen])

  function stage(point: Vector3) {
    if (!region) return
    const relative = subtractVectors(point, region.origin)
    setPreview(point)
    setRadiusText(String(Number((Math.hypot(relative.x, relative.y) / 1e9).toPrecision(8))))
    setAngleText(String(Number((Math.atan2(relative.y, relative.x) * 180 / Math.PI).toFixed(4))))
  }

  function applyOrbit() {
    if (!preview || confirmedPreview.current === preview || !previewResult || 'error' in previewResult ||
      !parent || !review || !placement) return
    confirmedPreview.current = preview
    if (placement === 'new') {
      const antenna = review.radio.relayAntennas.find(choice => choice.id === 'ra-100') ?? review.radio.relayAntennas[0]
      if (!room || !antenna) return
      const sequence = review.nextRelayId()
      const id = 'review-relay-' + sequence
      const label = 'Orbital relay ' + sequence
      review.setRelayDraft(previous => [...previous, { id, label, orbit: previewResult.orbit, parentId: parent.id,
        systemId: review.systemId, antenna: antenna.id }])
      setRelaySelection(id)
    } else {
      review.setRelayDraft(previous => previous.map(relay => relay.id === placement ? { ...relay, orbit: previewResult.orbit } : relay))
    }
    finishPlacement()
  }

  function moveInOrder(id: string, offset: number) {
    const original = relayDraft.findIndex(relay => relay.id === id)
    const neighbor = relayDraft[original + offset]
    if (original < 0 || !neighbor || !review) return
    review.setRelayDraft(previous => {
      const current = previous.findIndex(relay => relay.id === id)
      const other = previous.findIndex(relay => relay.id === neighbor.id)
      if (current < 0 || other < 0) return previous
      return previous.map((relay, index) => index === current ? previous[other]! : index === other ? previous[current]! : relay)
    })
  }

  const syntheticIds = ['review-observed-a', 'review-observed-b']
  const visibleRelays = mock ? syntheticIds.map((id, index) => ({ id, label: 'Mock vessel ' + (index + 1) })) : relays
  const extraPositions = mock?.positions ?? (region && review ? Object.fromEntries(relays.map(relay =>
    [relay.id, pointAtInspection(relay.orbit, region.origin, review.utS)])) : {})
  const positions = mock ? mock.positions : { ...bodyPositions, ...extraPositions }
  const bodies: readonly OrbitalBody[] = [...catalog, ...visibleRelays.map(relay =>
    ({ id: relay.id, name: relay.label, parentBodyId: parent?.id ?? null, radiusM: 0 }))]
  const ordered = [...bodyPath.slice(0, -1), ...visibleRelays.map(relay => relay.id), bodyPath.at(-1)!]
  const links: Link[] = visibleRelays.length ? ordered.slice(1).map((id, index) =>
    ({ from: ordered[index]!, to: id, state: 'unvalidated', strength: 0, blockers: [] })) : bodyLinks

  function showMock() {
    if (!region || !review) return
    // A frozen, synthetic scene in the review frame. No kRPC provider or real vessel records.
    const positions = { ...bodyPositions }
    syntheticIds.forEach((id, index) => {
      const radius = region.outerRadiusM * (.21 + .15 * index)
      const phase = index ? 1.1 : 2.4
      positions[id] = addVectors(region.origin, { x: radius * Math.cos(phase), y: radius * Math.sin(phase), z: 0 })
    })
    finishPlacement()
    setMock({ ut: review.utS, positions })
  }

  const [dimensions, setDimensions] = useState({ width: 720, height: 410 })
  const { width, height } = dimensions
  const [scope, setScope] = useState<'path' | 'system'>('path')
  const [camera, setCamera] = useState<Camera>(initialCamera)
  const [selectedBody, setSelectedBody] = useState<string>()
  const [ghost, setGhost] = useState<Vector3>()
  const drag = useRef<{ id: number; start: Point; camera: Camera; moving: boolean; relay?: string; moved?: boolean; point?: Vector3; parameter?: number } | null>(null)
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
  const [fitRevision, setFitRevision] = useState(0)
  const cachedFit = useRef<{ key: string; bounds: ReturnType<typeof getBounds> } | undefined>(undefined)
  const fitKey = [scope, review?.systemId, bodyPath.join('/'), focusCenter, fitRevision, Boolean(mock)].join('|')
  const fitIds = scope === 'path' ? pathIds : visibleIds
  const fitPoints = [...fitIds.flatMap(id => positions[id] ? [positions[id]!] : []), ...allTracks.flatMap(track => track.points)]
  if (!review || cachedFit.current?.key !== fitKey) cachedFit.current = { key: fitKey, bounds: getBounds(fitPoints) }
  const [minX, maxX, minY, maxY] = cachedFit.current.bounds
  const dx = (maxX + minX) / 2
  const dy = (maxY + minY) / 2
  const pixelsPerMetre = Math.min((width - (narrow ? 68 : 100)) / Math.max(1, maxX - minX),
    (height - (short ? 43 : 75)) / Math.max(1, maxY - minY)) * camera.zoom
  const project = (point: Vector3): Point => ({
    x: width / 2 + (point.x - dx) * pixelsPerMetre + camera.x,
    y: height / 2 - (point.y - dy) * pixelsPerMetre + camera.y,
  })
  const unproject = (point: Point): Vector3 => ({
    x: (point.x - width / 2 - camera.x) / pixelsPerMetre + dx,
    y: (height / 2 - point.y + camera.y) / pixelsPerMetre + dy,
    z: region?.origin.z ?? 0,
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
    if (!placement && target.closest('[data-review-hop]')) return
    const node = target.closest('[data-review-body]')?.getAttribute('data-review-body')
    const relay = !placement && relays.find(item => item.id === node)
    if (relay) { setRelaySelection(relay.id); setScenarioHop(undefined) }
    else if (node && !placement) setSelectedBody(node)
    pointers.current.set(event.pointerId, point)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (pointers.current.size === 2) {
      pinch.current = { start: pointerDistance(), zoom: camera.zoom }
      drag.current = null
      setGhost(undefined)
    } else {
      drag.current = { id: event.pointerId, start: point, camera, relay: relay ? relay.id : undefined, moving: Boolean(!placement && moving && node === moving.id) }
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
    if (Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) > 7) gesture.moved = true
    if (gesture.relay) {
      if (gesture.moved) {
        gesture.point = unproject(point)
        setGhost(gesture.point)
      }
    } else if (gesture.moving && moving) {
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
    } else if (gesture.moved) {
      setCamera({ ...gesture.camera, x: gesture.camera.x + point.x - gesture.start.x, y: gesture.camera.y + point.y - gesture.start.y })
    }
  }

  function endPointer(event: PointerEvent<SVGSVGElement>, commit: boolean) {
    pointers.current.delete(event.pointerId)
    const gesture = drag.current
    if (commit && gesture?.id === event.pointerId) {
      if (placement && !gesture.moved) stage(unproject(gesture.start))
      else if (gesture.relay && gesture.point) {
        setPlacement(gesture.relay)
        stage(gesture.point)
      } else if (gesture.parameter !== undefined) moving?.select(gesture.parameter)
    }
    drag.current = null
    pinch.current = null
    setGhost(undefined)
  }

  const zoom = (factor: number) => setCamera(previous => ({ ...previous, zoom: capZoom(previous.zoom * factor) }))
  const fit = () => { setScope('path'); setCamera(initialCamera); setFitRevision(value => value + 1) }
  const reset = () => { setCamera(initialCamera); setFitRevision(value => value + 1); setSelectedBody(undefined); onHop?.(-1) }
  const drawing = (points: Vector3[]) => points.map((point, index) => {
    const { x, y } = project(point)
    return `${index ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`
  }).join(' ')
  const highlightedHop = (link: Link, index: number) => index === scenarioHop ||
    Boolean(active && (link.from === active.id || link.to === active.id))
  function inspectHop(index: number) {
    setRelaySelection(undefined)
    setScenarioHop(previous => previous === index ? undefined : index)
  }
  const chain = context && <Stack spacing={.5} data-testid="orbital-review-chain">
    {links.map((link, index) => {
      const start = positions[link.from], end = positions[link.to]
      if (!start || !end) return null
      return <Button key={index} size="small" fullWidth aria-pressed={highlightedHop(link, index)}
        sx={{ ...signalAction, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: .5, textAlign: 'left',
          bgcolor: highlightedHop(link, index) ? 'action.selected' : 'transparent' }} onClick={() => inspectHop(index)}>
        <span>{name(link.from)} → {name(link.to)}</span>
        {!mock && <span>{format.format(vectorDistance(start, end) / 1e9)} Gm</span>}
      </Button>
    })}
  </Stack>
  const selectedStyles = [...new Set(links.filter(link => !link.alternative).map(link => link.state))]
  return <Box sx={{ ...signalResultSurface, p: 0, overflow: 'hidden', ...(review && { '& button': { touchAction: 'manipulation' } }) }} data-testid="review-map-card">
    {review?.renderChain(chain)}
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: .25, px: 1.4, py: .75 }}>
      <Typography component="h3" sx={{ ...signalType.heading, m: 0 }}>Orbital map</Typography>
      {review && <Button ref={placeButton} size="small" variant="contained" disabled={Boolean(mock) || !room || !review.radio.relayAntennas.length}
        aria-pressed={placement === 'new'} onClick={() => { if (placement) finishPlacement(); else { setPlacement('new'); setScenarioHop(undefined) } }}
        sx={{ ml: 'auto', minHeight: narrow ? 44 : 34, textTransform: 'none' }}>Place relay</Button>}
      <ToggleButtonGroup aria-label="Map scope" value={scope} exclusive size="small"
        onChange={(_, value: typeof scope | null) => { if (value) { setScope(value); setCamera(initialCamera) } }}
        sx={{ '& button': { minHeight: narrow ? 44 : 34, px: 1, fontSize: 12, border: 'none' } }}>
        <ToggleButton value="path">Path</ToggleButton><ToggleButton value="system">System</ToggleButton>
      </ToggleButtonGroup>
    </Stack>
    <Box sx={{ position: 'relative', bgcolor: '#0a1221' }}>
      <Box component="svg" ref={svg} role="group" aria-label="Top-down orbital map" tabIndex={0}
        data-testid="review-orbit-map" data-scope={scope} data-review-fit={cachedFit.current?.bounds.join(",")} data-zoom={camera.zoom} data-pan={`${camera.x},${camera.y}`}
        viewBox={`0 0 ${width} ${height}`} onPointerDown={pointerDown} onPointerMove={pointerMove}
        onPointerUp={event => endPointer(event, true)} onPointerCancel={event => endPointer(event, false)}
        onKeyDown={event => {
          if (event.target !== event.currentTarget) return
          if (placement && allowed && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            stage(unproject({ x: width / 2, y: height / 2 }))
            return
          }
          const offset = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[event.key]
          if (!offset) return
          event.preventDefault()
          setCamera(previous => ({ ...previous, x: previous.x + offset[0]!, y: previous.y + offset[1]! }))
        }}
        sx={{ display: 'block', width: '100%', height: short ? 150 : narrow ? 'clamp(242px, 42dvh, 355px)' : review ? 'clamp(280px, 44dvh, 550px)' : 'clamp(300px, 49dvh, 575px)',
          touchAction: 'none', cursor: placement && allowed ? 'crosshair' : 'grab', '&:focus-visible': { outline: '2px solid #7dcaf5', outlineOffset: -2 },
          '& [role="button"]:focus-visible': { outline: 'none', filter: 'brightness(1.7)' } }}>
        <desc>Top-down projection of existing three-dimensional positions. Markers are enlarged. Arrow keys pan. During placement, Enter previews the map center. Use the numerically labeled fields for precision.</desc>
        <defs>{Object.entries(styles).map(([key, style]) => <marker key={key} id={`${prefix}-${key}`} markerWidth="7" markerHeight="7" refX="10" refY="3" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0 0L6 3L0 6Z" fill={style.color} />
        </marker>)}</defs>
        {allTracks.map(track => <path key={track.bodyId} data-review-orbit={track.bodyId} d={drawing(track.points)} fill="none"
          stroke={review ? (byId.get(track.bodyId) as { color?: string } | undefined)?.color ?? '#61819f' : ordered.includes(track.bodyId) ? '#61819f' : '#35495f'}
          strokeOpacity={review ? ordered.includes(track.bodyId) ? .52 : .25 : 1} strokeWidth={ordered.includes(track.bodyId) ? 1.15 : .7} />)}
        {placement && region && <circle cx={project(region.origin).x} cy={project(region.origin).y}
          r={region.outerRadiusM * pixelsPerMetre} fill="none" stroke="#7999b9" strokeDasharray="4 7" opacity={.75} />}
        {active && region && <circle cx={project(region.origin).x} cy={project(region.origin).y}
          r={active.orbit.semiMajorAxisM * pixelsPerMetre} fill="none" stroke="#baa7e0" strokeDasharray="4 5" opacity={.6} />}
        {links.map((link, index) => {
          const a = positions[link.from], b = positions[link.to]
          if (!a || !b) return null
          const from = project(a), to = project(b)
          const look = styles[link.state]
          const label = `${name(link.from)} to ${name(link.to)} · ${link.alternative ? 'Comparison · ' : ''}${look.label} · ${link.distanceM === undefined ? 'Geometry preview' : format.format(link.distanceM / 1e9) + ' Gm'}${link.blockers.length ? ' · ' + link.blockers.map(name).join(', ') : ''}`
          const selectedRelayHop = highlightedHop(link, index)
          const select = visibleRelays.length ? () => inspectHop(index) : onHop ? () => onHop(index) : undefined
          return <g key={index} data-review-hop={index} data-link-state={link.state} data-alternative={link.alternative ? 'true' : undefined} data-distance-m={link.distanceM} opacity={link.alternative ? .4 : 1}
            role={select ? 'button' : undefined} tabIndex={select ? 0 : undefined} aria-label={label}
            aria-pressed={select ? visibleRelays.length ? selectedRelayHop : focusedHop === index : undefined} onClick={select}
            onKeyDown={select ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select() } } : undefined}>
            <title>{label}</title>
            {select && <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="transparent" strokeWidth={20} />}
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={look.color} strokeWidth={selectedRelayHop || (!visibleRelays.length && focusedHop === index) ? 4 : link.strength > .5 ? 2.8 : 1.7}
              strokeDasharray={look.dash || (link.alternative ? '5 6' : undefined)} markerEnd={`url(#${prefix}-${link.state})`} />
          </g>
        })}
        {visibleIds.flatMap(id => {
          const coordinate = positions[id]
          if (!coordinate) return []
          const { x, y } = project(coordinate)
          const index = ordered.indexOf(id)
          const foundRelay = relays.find(relay => relay.id === id)
          const isVessel = visibleRelays.some(relay => relay.id === id)
          const highlighted = selectedBody === id || relaySelection === id
          const blocker = blockers.includes(id)
          const parent = tracks.some(track => track.parentBodyId === id)
          const star = byId.get(id)?.parentBodyId === null
          const color = blocker ? '#ee939f' : index < 0 ? (star ? '#e9c381' : '#7891ad')
            : endpointColors[index === 0 ? 0 : index === ordered.length - 1 ? 2 : 1]
          const textX = Math.min(width - 9, Math.max(9, x + (x > width * .73 ? -10 : 10)))
          const higher = index === 0 || blocker
          return [<g key={id} role="button" tabIndex={0} aria-pressed={highlighted} aria-label={`Inspect ${name(id)}`}
            data-review-body={id} data-epoch={foundRelay?.orbit.epochS} data-period={foundRelay?.orbit.periodS} data-x-m={coordinate.x} data-y-m={coordinate.y} data-z-m={coordinate.z}
            onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (foundRelay) { setRelaySelection(id); setScenarioHop(undefined) } else setSelectedBody(id) } }}
            style={{ cursor: foundRelay ? 'move' : moving?.id === id ? 'ew-resize' : 'pointer' }}>
            <title>{name(id)}{moving?.id === id ? ' · drag along sampled positions' : ''}</title>
            <circle cx={x} cy={y} r={13} fill="transparent" />
            {(blocker || highlighted || moving?.id === id) && <circle cx={x} cy={y} r={11} fill="none" stroke={color} strokeWidth={1} strokeDasharray={blocker ? '3 3' : undefined} />}
            {isVessel ? <rect x={x - 4.5} y={y - 4.5} width={9} height={9} fill={mock ? '#7ccbd3' : '#cbb4f0'}
              transform={'rotate(45 ' + x + ' ' + y + ')'} stroke="#0a1221" /> : <circle cx={x} cy={y} r={index >= 0 ? 5 : star ? 6 : blocker ? 5 : 2.2} fill={color} stroke="#0a1221" strokeWidth={1.2} />}
            {x >= 4 && x <= width - 4 && y >= 4 && y <= height - 4 &&
              (index >= 0 || highlighted || star || parent || blocker) && <text x={textX} y={Math.max(14, Math.min(height - 8, y + (higher ? -12 : 17)))}
              fill={color} fontSize={narrow ? 12 : 14} textAnchor={x > width * .73 ? 'end' : 'start'}>{name(id)}{blocker ? ' · blocker' : !isVessel && index > 0 && index < ordered.length - 1 ? ` · R${index}` : ''}</text>}
          </g>]
        })}
        {preview && <circle data-testid="relay-placement-preview" cx={project(preview).x} cy={project(preview).y}
          r={9} fill="#17283c" stroke={previewResult && 'error' in previewResult ? '#ee939f' : '#9ad9ef'} strokeDasharray="4 2" />}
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
      <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{mock ? 'Synthetic UT ' + mock.ut : title} · Top-down · {circular ? 'Circular reference' : 'Body markers enlarged'}{!tracks.length ? ' · Path positions only' : ''}</Typography>
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
        {selectedStyles.map(state => <Typography key={state} sx={{ ...signalType.caption, color: styles[state].color }}>⎯ {styles[state].label}</Typography>)}
        {links.some(link => link.alternative) && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>┄ Comparison</Typography>}
        {moving && !visibleRelays.length && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Drag {name(moving.id)} along its orbit</Typography>}
        {selectedBody && positions[selectedBody] && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Inspecting {name(selectedBody)}</Typography>}
      </Stack>
      {review && !mock && <Stack direction="row" sx={{ flexWrap: 'wrap', gap: .5, alignItems: 'center' }}>
        {relayDraft.length > 0 && !allowed && <Typography sx={signalType.caption}>Relay drafts are retained. Return to this stellar region in date mode.</Typography>}
        {allowed && <Button sx={signalAction} size="small" onClick={showMock}>Synthetic observation</Button>}
        {relays.map(relay => <Button key={relay.id} size="small" sx={signalAction} aria-pressed={relay.id === relaySelection}
          onClick={() => { setRelaySelection(relay.id); setScenarioHop(undefined) }}>{relay.label}</Button>)}
      </Stack>}
      {placement && <Stack spacing={.75} sx={{ py: .75 }}>
        <Typography role="status" sx={{ ...signalType.body, color: previewResult && 'error' in previewResult ? 'warning.light' : 'text.secondary' }}>
          {!review?.dated ? 'Orbit placement needs a shared date. Your phase settings are retained.'
            : !region ? 'Placement needs a reviewed stellar frame. Local and multi-star orbits are outside this review.'
            : previewResult && 'error' in previewResult ? previewResult.error
            : previewResult ? (placement === 'new' ? 'Confirm this circular orbit' : 'Redefine orbit at this inspection UT')
            : 'Select a point or enter radius and phase.'}
        </Typography>
        {region && <Typography sx={signalType.caption}>{region.parent.name} · Circular prograde · Outer boundary {format.format(region.outerRadiusM / 1e9)} Gm</Typography>}
        {region && <Box component="details">
          <Box component="summary" sx={{ ...signalType.caption, minHeight: 34, alignContent: 'center' }}>Enter radius and phase</Box>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: .75, mt: .5 }}>
            <TextField size="small" type="number" label="Radius (Gm)" value={radiusText} onChange={event => setRadiusText(event.target.value)} />
            <TextField size="small" type="number" label="Phase (°)" value={angleText} onChange={event => setAngleText(event.target.value)} />
            <Button sx={signalAction} disabled={!radiusText.trim() || !angleText.trim()} onClick={() => {
              const radius = Number(radiusText) * 1e9
              const angle = Number(angleText) * Math.PI / 180
              setPreview(addVectors(region.origin, {
                x: radius > 0 ? radius * Math.cos(angle) : NaN, y: radius * Math.sin(angle), z: 0,
              }))
            }}>Preview coordinates</Button>
          </Stack>
        </Box>}
        <Stack direction="row" sx={{ gap: .5, flexWrap: 'wrap' }}>
          {!review?.dated && <Button sx={signalAction} onClick={review?.setDate}>Switch to in-game date</Button>}
          {region && <Button variant="contained" disabled={!previewResult || 'error' in previewResult}
            onClick={applyOrbit}
            onPointerDown={event => {
              if (event.pointerType === 'touch' && event.isPrimary) touchApproval.current = {
                id: event.pointerId, x: event.clientX, y: event.clientY,
              }
            }}
            onPointerCancel={() => { touchApproval.current = null }}
            onPointerUp={event => {
              const touch = touchApproval.current
              touchApproval.current = null
              if (!touch || event.pointerId !== touch.id || Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 7) return
              const bounds = event.currentTarget.getBoundingClientRect()
              if (event.clientX >= bounds.left && event.clientX <= bounds.right &&
                event.clientY >= bounds.top && event.clientY <= bounds.bottom) applyOrbit()
            }}
            sx={{ minHeight: 44, textTransform: 'none' }}>{placement === 'new' ? 'Confirm relay' : 'Apply orbit'}</Button>}
          <Button sx={signalAction} onClick={() => { finishPlacement(); placeButton.current?.focus() }}>Cancel placement</Button>
        </Stack>
      </Stack>}
      {active && review && !placement && <Box sx={{ pt: .5 }} data-testid="review-relay-selection">
        <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: .75 }}>
          <Typography sx={signalType.heading}>{active.label}</Typography>
          <TextField select size="small" label="Orbital relay antenna" value={active.array ? 'array' : active.antenna}
            sx={{ minWidth: 152 }} onChange={event => {
              if (event.target.value === 'array') setArrayOpen(true)
              else review.setRelayDraft(previous => previous.map(relay => relay.id === active.id
                ? { ...relay, antenna: event.target.value, array: undefined } : relay))
            }}>
            {review.radio.relayAntennas.map(antenna => <MenuItem key={antenna.id} value={antenna.id}>{antenna.name}</MenuItem>)}
            <MenuItem value="array">Antenna array</MenuItem>
          </TextField>
          {active.array && <Button sx={signalAction} onClick={() => setArrayOpen(true)}>Edit array</Button>}
          <Button sx={signalAction} onClick={() => { setPlacement(active.id); stage(positions[active.id]!) }}>Edit orbit</Button>
          <Button sx={signalAction} aria-label="Move orbital relay earlier" disabled={relayDraft.indexOf(active) <= 0} onClick={() => moveInOrder(active.id, -1)}>↑</Button>
          <Button sx={signalAction} aria-label="Move orbital relay later" disabled={relayDraft.indexOf(active) >= relayDraft.length - 1} onClick={() => moveInOrder(active.id, 1)}>↓</Button>
          <Button sx={signalAction} onClick={() => { review.setRelayDraft(previous => previous.filter(relay => relay.id !== active.id)); setRelaySelection(undefined) }}>Remove relay</Button>
        </Stack>
        <Typography sx={{ ...signalType.caption, fontVariantNumeric: 'tabular-nums', color: 'text.secondary', mt: .5 }}>
          {parent?.name} · {format.format(active.orbit.semiMajorAxisM / 1e9)} Gm radius · Epoch UT {format.format(active.orbit.epochS)} s
        </Typography>
        <AntennaArrayDialog open={arrayOpen} role="relay" antennas={review.radio.relayAntennas} requireRelay
          entries={active.array ?? [{ antennaId: active.antenna, count: 1 }]} onClose={() => setArrayOpen(false)}
          onApply={array => { review.setRelayDraft(previous => previous.map(relay => relay.id === active.id ? { ...relay, array } : relay)); setArrayOpen(false) }} />
      </Box>}
      {mock && <Stack spacing={.5}>
        <Typography sx={signalType.caption}>Synthetic observation · Read-only. No game connection or measured signal.</Typography>
        {copyReview ? <>
          <Typography sx={signalType.body}>Copy the inspected UT and retain the body path. Vessel positions lack validated orbits for propagation.</Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap' }}>
            <Button sx={signalAction} onClick={() => { review?.setTime(mock.ut); setMock(undefined); setCopyReview(false) }}>Use UT in Planning</Button>
            <Button sx={signalAction} onClick={() => setCopyReview(false)}>Cancel copy</Button>
          </Stack>
        </> : <Stack direction="row" sx={{ flexWrap: 'wrap' }}>
          <Button sx={signalAction} onClick={() => setCopyReview(true)}>Review copy to Planning</Button>
          <Button sx={signalAction} onClick={() => setMock(undefined)}>Back to Planning</Button>
        </Stack>}
      </Stack>}
    </Stack>
  </Box>
}
