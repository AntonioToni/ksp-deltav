import { useTouchActions } from './contextActions/useTouchActions'
import MapActions from './contextActions/MapActions'
import type { ActionHost } from './contextActions/model'
import { useCallback, useId, useLayoutEffect, useMemo, useState } from 'react'
import { keyframes } from '@emotion/react'
import { Box, Button, IconButton, ListSubheader, MenuItem, TextField, Tooltip, Typography, useMediaQuery } from '@mui/material'
import AddRounded from '@mui/icons-material/AddRounded'
import RemoveRounded from '@mui/icons-material/RemoveRounded'
import FitScreenRounded from '@mui/icons-material/FitScreenRounded'
import type { CSSProperties, KeyboardEvent, ReactNode, RefObject } from 'react'
import type { ManeuverEdge, NodeKind, PlanetPack, RouteResult } from '../types/planner'
import { arrowPosition, connectionPoints, createMapLayout, hasKcalbelohSystemView, kcalbelohSystemViewId, maneuverPoints, packForMapRegion, pathFromPoints } from './mapLayout'
import type { MapMode, Point } from './mapLayout'
import { mapModeForViewport, phoneOverviewMode } from './mapViewport'
import { getAerobrakingEdges } from '../utils/aerobraking'
import type { AtmosphericAdjustment } from '../utils/atmosphericAssistance'
import { createRouteFlow } from './routeFlow'
import { mapUnderpasses } from './mapCrossings'
import { surfaces } from '../theme'
import { phoneSheetQuery, phoneStyles } from '../responsive'
import { actionSize } from './planPresentation'
import { useMapCamera } from './useMapCamera'
import type { MapCamera } from './mapCamera'
import { atmosphericArrowColors, atmosphericArrowPath } from './atmosphericArrowStyle'

export interface MissionMapView {
  camera: MapCamera
  mode: MapMode
  regionId: string
  referencePack: PlanetPack
  replacement: number
}

interface DeltaVMapProps {
  actions?: ActionHost
  mapViewRef: RefObject<MissionMapView | null>
  referencePack: PlanetPack
  replacement: number
  pack: PlanetPack
  startId: string | null
  endId: string | null
  waypointIds?: readonly string[]
  adjustments?: ReadonlyMap<string, AtmosphericAdjustment>
  enabledAerobraking: ReadonlySet<string>
  appliedAerobraking: ReadonlySet<string>
  route: RouteResult | null
  /** Last explicit selection, including choices made outside the visible map. */
  focusNodeId?: string | null
  relayPlannerOpen?: boolean
  notice?: ReactNode
  onSelect: (nodeId: string) => void
}

const stateNames: Record<NodeKind, string> = { surface: 'Land', orbit: 'Orbit', reference: 'Ref', elliptical: 'High', encounter: 'Flyby' }
const originColor = '#73c8fa'
const destinationColor = '#e7bd7b'
const waypointColor = '#8fcdbd'
const connectionOpacity = { idle: 0.68, inactive: 0.40, selected: 0.95 }
const saturatedStroke = (color: string) => `hsl(from ${color} h calc(s * 1.24) l / alpha)`
const noWaypoints: readonly string[] = []
const noAdjustments: ReadonlyMap<string, AtmosphericAdjustment> = new Map()
const connectionKey = (from: string, to: string) => JSON.stringify([from, to].sort())
const routeTravel = keyframes`
  from { stroke-dashoffset: var(--route-flow-from); }
  to { stroke-dashoffset: var(--route-flow-to); }
`

export default function DeltaVMap({ actions, pack, mapViewRef, referencePack, replacement, startId, endId, waypointIds = noWaypoints, adjustments = noAdjustments, enabledAerobraking, appliedAerobraking, route, focusNodeId = null, relayPlannerOpen = false, notice, onSelect }: DeltaVMapProps) {
  const [canResume] = useState(startId !== null || endId !== null)
  const [mode, setMode] = useState<MapMode>('wide')
  const [inspectedId, setInspectedId] = useState<string | null>(null)
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  if (relayPlannerOpen && viewMenuOpen) setViewMenuOpen(false)
  const [regionChoice, setRegionChoice] = useState(() => ({ packId: pack.id, focusNodeId, regionId: pack.mapRegions?.[0]?.id ?? 'all' }))
  if (regionChoice.packId !== pack.id) setRegionChoice({ packId: pack.id, focusNodeId, regionId: pack.mapRegions?.[0]?.id ?? 'all' })
  const prefix = useId().replace(/:/g, '')
  const nodeById = useMemo(() => new Map(pack.nodes.map(node => [node.id, node])), [pack])
  const regions = pack.mapRegions ?? []
  const hasSystemOverview = useMemo(() => hasKcalbelohSystemView(pack), [pack])
  const localRegions = hasSystemOverview ? regions.filter(region => ['kcalbeloh', 'maelg', 'sunorc', 'aralc'].includes(region.id)) : []
  const focusedBodyId = focusNodeId ? nodeById.get(focusNodeId)?.bodyId : undefined
  const focusedRegion = regions.find(region => focusedBodyId && region.bodyIds.includes(focusedBodyId))
  const chosenRegion = regions.find(region => region.id === regionChoice.regionId)
  const focusedView = regionChoice.regionId === 'all'
    || focusedBodyId && chosenRegion?.bodyIds.includes(focusedBodyId)
    || regionChoice.regionId === kcalbelohSystemViewId && localRegions.some(region => region.id === focusedRegion?.id)
    ? regionChoice.regionId : focusedRegion?.id
  // The selection key lets a manual view choice survive unrelated renders,
  // while an endpoint/stop selected outside this view can reveal its region.
  const regionId = String(regionChoice.packId !== pack.id ? regions[0]?.id ?? 'all'
    : regionChoice.focusNodeId !== focusNodeId ? focusedView ?? regionChoice.regionId
      : regionChoice.regionId)
  if (regionChoice.packId === pack.id && regionChoice.focusNodeId !== focusNodeId) {
    setRegionChoice({ packId: pack.id, focusNodeId, regionId })
  }
  const visiblePack = useMemo(() => packForMapRegion(pack, regionId), [pack, regionId])
  const wideLayout = useMemo(() => createMapLayout(visiblePack, 'wide'), [visiblePack])
  const mobile = useMediaQuery(`${phoneSheetQuery}, (max-width: 1000px) and (orientation: landscape) and (pointer: coarse)`)
  const phoneOverviews = useMemo(() => wideLayout.presentation === 'overview' ? {
    side: createMapLayout(visiblePack, 'phone', true),
    stacked: createMapLayout(visiblePack, 'phone-stacked', true),
  } : undefined, [wideLayout, visiblePack])
  const layout = useMemo(() => {
    if (phoneOverviews && mode === 'phone') return phoneOverviews.side
    if (phoneOverviews && mode === 'phone-stacked') return phoneOverviews.stacked
    return mode === 'wide' && !mobile ? wideLayout : createMapLayout(visiblePack, mode, mobile)
  }, [visiblePack, mode, wideLayout, phoneOverviews, mobile])
  const phone = mode === 'phone' || mode === 'phone-stacked'
  const portrait = mode === 'portrait' || phone
  const restoreCamera = useCallback(() => {
    const saved = mapViewRef.current
    // A replacement may remount the map while keeping the same reference pack.
    if (!canResume || saved?.referencePack !== referencePack || saved.replacement === replacement) return undefined
    if (saved.mode !== mode || saved.regionId !== regionId) {
      setMode(saved.mode)
      setRegionChoice(previous => ({ ...previous, regionId: saved.regionId }))
      return null // Wait for the saved map geometry before restoring its camera.
    }
    return saved.camera
  }, [canResume, mapViewRef, mode, referencePack, regionId, replacement])
  const rememberCamera = useCallback((camera: MapCamera) => {
    const saved = mapViewRef.current
    if (saved?.camera === camera && saved.mode === mode && saved.regionId === regionId && saved.referencePack === referencePack && saved.replacement === replacement) return
    mapViewRef.current = { camera, mode, regionId, referencePack, replacement }
  }, [mapViewRef, mode, regionId, referencePack, replacement])
  const overviewActions = layout.presentation === 'overview' && regions.length > 0
  const touch = useTouchActions()
  const toolbarActions = !!actions && touch && !overviewActions
  const { viewport: container, svg, limit, zoomIn, zoomOut, fit } = useMapCamera(
    layout, wideLayout, regionId, toolbarActions, restoreCamera, rememberCamera)
  const kcalbelohMap = layout.presentation === 'system' || layout.presentation === 'regional' || layout.presentation === 'overview'
  const connectionWidth = kcalbelohMap ? 12.3 : portrait ? 8 : 13.2
  const aerobrakingArrow = atmosphericArrowPath(connectionWidth)
  const isSystemOverview = hasSystemOverview && regionId === kcalbelohSystemViewId
  const isCloseUp = localRegions.some(region => region.id === regionId)
  const viewLabel = isSystemOverview ? 'Kcalbeloh system' : regions.find(region => region.id === regionId)?.label ?? 'All systems'
  useLayoutEffect(() => {
    const element = container.current
    if (!element) return
    const observer = new ResizeObserver(entries => {
      const bounds = entries[0]?.contentRect
      if (!bounds || !bounds.width || !bounds.height) return
      const next = mapModeForViewport(bounds.width, bounds.height, wideLayout, window.matchMedia('(orientation: portrait)').matches)
      if (next !== 'phone' || !phoneOverviews) { setMode(next); return }
      const toolbarButton = element.querySelector<HTMLElement>('[data-map-controls] button')
      const inset = Number.parseFloat(getComputedStyle(element).getPropertyValue('--map-controls-inset'))
      setMode(phoneOverviewMode(bounds.width, bounds.height, phoneOverviews.side, phoneOverviews.stacked, toolbarButton?.offsetWidth, inset))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [container, wideLayout, phoneOverviews])
  const bodyById = useMemo(() => new Map(pack.bodies.map(body => [body.id, body])), [pack])
  const waypointIndexes = useMemo(() => {
    const indexes = new Map<string, number[]>()
    waypointIds.forEach((id, index) => {
      const visits = indexes.get(id) ?? []
      visits.push(index + 1)
      indexes.set(id, visits)
    })
    return indexes
  }, [waypointIds])
  const routeEdges = useMemo(() => new Set(route?.status === 'success' ? route.legs.map(leg => leg.edge.id) : []), [route])
  const routeNodes = useMemo(() => new Set(route?.status === 'success' ? route.nodeIds : []), [route])
  const aerobrakingEdges = useMemo(() => getAerobrakingEdges(visiblePack), [visiblePack])
  const connectionGroups = useMemo(() => {
    const groups = new Map<string, ManeuverEdge[]>()
    for (const edge of visiblePack.maneuvers) {
      const pair = connectionKey(edge.from, edge.to)
      if ((edge.directTransfer || layout.backgroundPairs && !layout.backgroundPairs.has(pair)) && !routeEdges.has(edge.id)) continue
      const group = groups.get(pair) ?? []
      group.push(edge)
      groups.set(pair, group)
    }
    return [...groups.values()]
  }, [visiblePack, routeEdges, layout.backgroundPairs])
  // Preserve the flown order and repeated traversals. A set of selected edges
  // cannot distinguish a visit to a stop from the subsequent flight back.
  const routeFlow = useMemo(() => {
    if (route?.status !== 'success') return createRouteFlow([])
    const visibleEdges = new Set(visiblePack.maneuvers.map(edge => edge.id))
    return createRouteFlow(route.legs.map(({ edge }) => {
      if (!visibleEdges.has(edge.id)) return []
      return maneuverPoints(edge, layout, visiblePack)
    }))
  }, [route, visiblePack, layout])
  const flowKey = JSON.stringify([mode, regionId, routeFlow.period, routeFlow.runs.map(run => [run.startDistance, run.path])])
  const unpricedConnections = useMemo(() => (visiblePack.unpricedConnections ?? []).filter(connection =>
    (!layout.backgroundPairs || layout.backgroundPairs.has(connectionKey(connection.from, connection.to)))
    && !visiblePack.maneuvers.some(edge => edge.id === `allowance:${connection.id}:forward` || edge.id === `allowance:${connection.id}:reverse`)),
    [layout.backgroundPairs, visiblePack])
  const underpassRadius = kcalbelohMap ? 12 : 9
  const underpasses = useMemo(() => {
    if (mobile || (layout.presentation !== 'branching' && !(phone && layout.presentation === 'overview'))) return new Map<string, Point[]>()
    const bands = connectionGroups.map(([edge]) => ({ ...edge!, points: maneuverPoints(edge!, layout, visiblePack) }))
    const dashed = unpricedConnections.flatMap(connection => {
      const from = nodeById.get(connection.from), to = nodeById.get(connection.to)
      return from && to ? [{ ...connection, points: connectionPoints(from, to, layout, visiblePack) }] : []
    })
    const home = layout.hubId ? layout.nodePositions.get(layout.hubId) : undefined
    // The rising lanes share the departure fan. Keep even the edges of mask
    // cutouts clear of that interchange, including when it is scaled in All systems.
    const sharedDeparture = home && layout.homeDepartureRadius ? { center: home, radius: layout.homeDepartureRadius + underpassRadius } : undefined
    return mapUnderpasses([...dashed.filter(edge => edge.forwardKind !== 'wormhole'), ...bands,
      ...dashed.filter(edge => edge.forwardKind === 'wormhole')], layout.radius + 10, sharedDeparture)
  }, [layout, mobile, phone, unpricedConnections, nodeById, connectionGroups, visiblePack, underpassRadius])
  const crossingMask = (id: string) => underpasses.has(id) ? `url(#${prefix}-underpass-${id})` : undefined
  const wormholeLabel = useMemo(() => {
    if (!phone || layout.presentation !== 'overview') return
    const [kerbol, kcalbeloh] = layout.panels ?? []
    const wormhole = visiblePack.unpricedConnections?.find(connection => connection.forwardKind === 'wormhole')
    const from = wormhole && nodeById.get(wormhole.from), to = wormhole && nodeById.get(wormhole.to)
    if (!kerbol || !kcalbeloh || !from || !to) return
    const axis = mode === 'phone-stacked' ? 'y' : 'x'
    const across = axis === 'x' ? 'y' : 'x'
    const seam = axis === 'x' ? (kerbol.x + kerbol.width + kcalbeloh.x) / 2 : (kerbol.y + kerbol.height + kcalbeloh.y) / 2
    const points = connectionPoints(from, to, layout, visiblePack)
    const crossing = points.findIndex((point, index) => index > 0 && (point[axis] - seam) * (points[index - 1]![axis] - seam) < 0)
    const a = points[crossing - 1], b = points[crossing]
    if (!a || !b) return
    const value = a[across] + (b[across] - a[across]) * (seam - a[axis]) / (b[axis] - a[axis])
    return axis === 'x' ? { x: seam, y: value - 9 } : { x: Math.min(layout.width - 75, Math.max(75, value + 76)), y: seam }
  }, [phone, mode, layout, visiblePack, nodeById])
  const routeRegions = route?.status === 'success' ? route.nodeIds.flatMap(id => {
    const bodyId = nodeById.get(id)?.bodyId
    const region = regions.find(candidate => bodyId && candidate.bodyIds.includes(bodyId))
    return region ? [region] : []
  }).filter((region, index, all) => region.id !== all[index - 1]?.id) : []
  const regionSummary = routeRegions.length === 1 && (regionId === routeRegions[0]?.id || isCloseUp) ? null
    : routeRegions.length ? `Route: ${routeRegions.map(region => region.label).join(' → ')}`
    : layout.presentation === 'overview' ? 'Zoom in for details, or choose a system for a closer look.'
      : kcalbelohMap ? 'Select destinations to reveal extra transfer connections.'
      : regionId === 'all' ? 'All systems · Choose a system for a closer look.' : 'Routes use the whole map, whichever view you choose.'
  const actionButton = actions && <MapActions svg={svg} touch={touch}
    host={{ ...actions, revision: [...actions.revision, regionId, mode] }} />
  const inspected = inspectedId ? visiblePack.nodes.find(node => node.id === inspectedId) : undefined
  const inspectedStops = inspected ? waypointIndexes.get(inspected.id) : undefined

  function activate(event: KeyboardEvent<SVGGElement>, id: string) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setRegionChoice({ packId: pack.id, focusNodeId: id, regionId })
      onSelect(id)
    }
  }

  function changeView(next: string) {
    setRegionChoice({ packId: pack.id, focusNodeId, regionId: next })
    setInspectedId(null)
  }

  function edgeColor(edge: ManeuverEdge) {
    const from = bodyById.get(nodeById.get(edge.from)?.bodyId ?? '')
    const to = bodyById.get(nodeById.get(edge.to)?.bodyId ?? '')
    if (from?.kind === 'moon') return from.color
    if (to?.kind === 'moon') return to.color
    const hubBodyId = layout.hubId ? nodeById.get(layout.hubId)?.bodyId : undefined
    return (from?.id === hubBodyId ? to?.color : from?.color) ?? '#a7aaba'
  }

  const backgroundConnectionOpacity = routeEdges.size ? connectionOpacity.inactive : connectionOpacity.idle

  function pointsFor(edge: ManeuverEdge) {
    return maneuverPoints(edge, layout, visiblePack)
  }

  function adjustmentDescription(edge: ManeuverEdge, adjustment: AtmosphericAdjustment) {
    const assumption = adjustment.kind === 'capture' ? 'Atmospheric capture'
      : enabledAerobraking.has(edge.id) ? 'Atmospheric landing' : 'Custom powered landing'
    return `${assumption}: ${adjustment.deltaV.toLocaleString()} m/s. Reference: ${adjustment.originalDeltaV.toLocaleString()} m/s`
  }

  function edgeDescription(edge: ManeuverEdge) {
    const adjustment = adjustments.get(edge.id)
    return `${edge.label}: ${adjustment ? adjustmentDescription(edge, adjustment) : `${edge.deltaV.toLocaleString()} m/s`}`
  }

  return (
    <Box data-map-region={regions.length ? regionId : undefined} sx={{ position: 'relative', display: 'flex', flexDirection: 'column', width: '100%', height: '100%', minWidth: 0, minHeight: 0, overflow: 'hidden' }} onMouseLeave={() => setInspectedId(null)}>
      {regions.length > 0 && <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: { xs: 'wrap', sm: 'nowrap' }, columnGap: 1, rowGap: .5, px: 1, pt: 1.25, pb: .25, width: '100%', maxWidth: 1800, mx: 'auto', minWidth: 0, flexShrink: 0 }}>
        <TextField select size="small" label="Map view" value={regionId} onChange={event => changeView(event.target.value)}
          slotProps={{ select: { open: viewMenuOpen && !relayPlannerOpen, onOpen: () => setViewMenuOpen(!relayPlannerOpen), onClose: () => setViewMenuOpen(false) } }}
          sx={{ width: { xs: 170, sm: 220 }, flexShrink: 0, '& .MuiInputBase-root': { fontSize: 13, minHeight: { xs: 42, sm: 36 }, bgcolor: surfaces.inset }, '& .MuiInputLabel-root': { fontSize: 13 }, '& .MuiSelect-select': { py: .75 } }}>
          {hasSystemOverview ? [
            <ListSubheader key="overviews" sx={{ fontSize: 12, lineHeight: '28px' }}>Overview</ListSubheader>,
            ...regions.filter(region => !localRegions.includes(region)).map(region => <MenuItem key={region.id} value={region.id} sx={{ fontSize: 13 }}>{region.label}</MenuItem>),
            <MenuItem key={kcalbelohSystemViewId} value={kcalbelohSystemViewId} sx={{ fontSize: 13 }}>Kcalbeloh system</MenuItem>,
            <MenuItem key="all" value="all" sx={{ fontSize: 13 }}>All systems</MenuItem>,
            <ListSubheader key="close-ups" sx={{ fontSize: 12, lineHeight: '28px' }}>Close-ups</ListSubheader>,
            ...localRegions.map(region => <MenuItem key={region.id} value={region.id} sx={{ fontSize: 13 }}>{region.label}</MenuItem>),
          ] : [
            ...regions.map(region => <MenuItem key={region.id} value={region.id} sx={{ fontSize: 13 }}>{region.label}</MenuItem>),
            <MenuItem key="all" value="all" sx={{ fontSize: 13 }}>All systems</MenuItem>,
          ]}
        </TextField>
        {isCloseUp && <Button size="small" onClick={() => changeView(kcalbelohSystemViewId)} aria-description="Shows Kcalbeloh, Maelg, Sunorc and Aralc together" sx={{ flexShrink: 0, minWidth: 0, minHeight: { xs: 42, sm: 32 }, px: .75, fontSize: 12, textTransform: 'none', whiteSpace: 'nowrap' }}>System overview</Button>}
        {touch && overviewActions && actionButton}
        {regionSummary && <Typography role="status" sx={{ flexBasis: { xs: '100%', sm: 'auto' }, fontSize: 12, lineHeight: 1.4, color: 'text.secondary', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          ...(hasSystemOverview && !isCloseUp && {
            [regionId === 'all' ? phoneStyles : `${phoneStyles} and (orientation: portrait)`]: {
              flex: '1 1 0', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', whiteSpace: 'normal',
            },
          }),
        }}>{regionSummary}</Typography>}
      </Box>}
      <Box sx={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex' }}>
      <Box ref={container} data-map-viewport="true" sx={{
        position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, minWidth: 0, minHeight: 0,
        overflow: 'clip', touchAction: 'none', userSelect: 'none', cursor: 'grab',
        '--map-controls-inset': '8px', '--map-button': '32px',
        [phoneStyles]: { '--map-controls-inset': '4px', '--map-button': '44px' },
        '&[data-map-toolbar-position$="-left"] [data-map-controls]': { left: 'var(--map-controls-inset)', right: 'auto' },
        '&[data-map-toolbar-position^="top-"] [data-map-controls]': { top: 'var(--map-controls-inset)', bottom: 'auto' },
        '& > [data-keyboard-actions]': { top: 'var(--map-controls-inset)', left: 'var(--map-controls-inset)' },
        '&[data-map-toolbar-position$="-left"] > [data-keyboard-actions]': { left: 'auto', right: 'var(--map-controls-inset)' },
        '&[data-map-toolbar-grid] [data-map-controls]': {
          display: 'grid', gridTemplateColumns: '44px 44px', gridAutoRows: '44px',
          '& .MuiIconButton-root': { width: 44, height: 44 },
        },
        '&[data-map-toolbar-vertical] [data-map-controls]': { flexDirection: 'column', [phoneStyles]: { '&::before': { inset: '1px 4px' } } },
        '&[data-map-toolbar-position="bottom-left"] + [data-map-inspected]': { left: 'auto', right: 10 },
        '&[data-map-dragging]': { cursor: 'grabbing', '& svg, & svg *': { pointerEvents: 'none' } },
        '&[data-map-dragging] + [data-map-inspected]': { visibility: 'hidden' },
      }}>
      <Box role="group" aria-label="Map navigation" data-map-controls="true" sx={{
        position: 'absolute', zIndex: 1, right: 'var(--map-controls-inset)', bottom: 'var(--map-controls-inset)', display: 'flex', bgcolor: surfaces.inset, cursor: 'default',
        border: '1px solid', borderColor: 'divider', borderRadius: 1, alignItems: 'center',
        maxWidth: 'calc(100% - 2 * var(--map-controls-inset))', maxHeight: 'calc(100% - 2 * var(--map-controls-inset))',
        overflow: 'auto', '& > *': { flexShrink: 0 },
        [phoneStyles]: {
          bgcolor: 'transparent', borderColor: 'transparent',
          '&::before': { content: '""', position: 'absolute', inset: '4px 1px', zIndex: -1, pointerEvents: 'none', bgcolor: surfaces.inset,
            opacity: .85, border: '1px solid', borderColor: 'divider', borderRadius: 1 },
        },
        '& .MuiIconButton-root': { width: 'var(--map-button)', height: 'var(--map-button)', borderRadius: .75 },
      }}>
        {[
          { label: 'Zoom out', icon: RemoveRounded, action: zoomOut, disabled: limit === 'fit' },
          { label: 'Zoom in', icon: AddRounded, action: zoomIn, disabled: limit === 'maximum' },
          { label: 'Fit map to view', icon: FitScreenRounded, action: fit, disabled: false },
        ].map(({ label, icon: Icon, action, disabled }) => <Tooltip key={label} title={label} disableInteractive>
          <Box component="span" sx={{ display: 'inline-flex' }}>
            <IconButton aria-label={label} disabled={disabled} onClick={action}><Icon sx={{ fontSize: 18 }} /></IconButton>
          </Box>
        </Tooltip>)}
        {toolbarActions && actionButton}
      </Box>
      {!touch && actionButton}
      <Box
        component="svg" tabIndex={-1}
        ref={svg}
        role="group"
        data-map-presentation={layout.presentation}
        data-map-mode={mode}
        data-map-layout-width={layout.width}
        data-map-layout-height={layout.height}
        aria-label={regions.length ? `${viewLabel} Delta-V state map` : `${pack.bodies.find(body => body.kind === 'star')?.name ?? pack.name} system Delta-V state map`}
        aria-describedby={`${prefix}-map-description`}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        preserveAspectRatio="xMidYMid meet"
        sx={{
          display: 'block', width: '100%', height: '100%', minHeight: 0, flex: '0 1 auto', overflow: 'hidden',
          '& .map-node': { cursor: 'pointer', outline: 'none' },
          '& .map-node .state-circle': { transition: 'fill 120ms ease, stroke 120ms ease, stroke-width 120ms ease, stroke-opacity 120ms ease' },
          '& .map-node .focus-ring': { opacity: 0 },
          '& .map-node:focus-visible .focus-ring': { opacity: 1 },
          '& .map-node:hover .state-circle': { stroke: 'color-mix(in srgb, var(--node-stroke) 82%, white)', strokeOpacity: 1 },
          '& .map-node[aria-pressed="false"]:hover .state-circle': { fill: 'color-mix(in srgb, var(--node-fill) 92%, white)' },
          '& .route-flow-trail': {
            strokeDashoffset: 'var(--route-flow-from)',
            animation: `${routeTravel} var(--route-flow-duration) linear infinite`,
            animationDelay: 'var(--route-flow-delay)',
          },
          '@media (prefers-reduced-motion: reduce)': {
            '& .map-node .state-circle': { transition: 'none' },
            '& [data-route-animation]': { display: 'none' },
            '& .route-flow-trail': { animation: 'none' },
          },
        }}
      >
        <desc id={`${prefix}-map-description`}>Select a surface, orbit, reference or flyby point for your mission. Use the map zoom buttons, scroll over the map, or pinch to zoom. Drag to pan. Bright lines mark your route. White arrows mark available atmospheric braking. Neon green arrows mark assistance enabled in Landing &amp; Capture.{mobile ? ' Lines that cross without a map node remain separate.' : underpasses.size > 0 ? ' Gaps at crossings indicate separate transfer lines.' : ''}</desc>
        {underpasses.size > 0 && <defs>
          {[...underpasses].map(([id, points]) => <mask key={id} id={`${prefix}-underpass-${id}`} maskUnits="userSpaceOnUse"
            x={0} y={0} width={layout.width} height={layout.height} data-map-underpass={id}>
            <rect width={layout.width} height={layout.height} fill="white" />
            {points.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r={underpassRadius} fill="black" />)}
          </mask>)}
        </defs>}
        {layout.presentation === 'overview' && layout.panels?.map(panel => <g key={panel.id} data-map-panel={panel.id} pointerEvents="none">
          {panel.heading && <text x={panel.heading.x} y={panel.heading.y} fill={panel.color} fontSize={28} fontWeight={600}>{panel.label}</text>}
        </g>)}

        {unpricedConnections.map(connection => {
          const from = nodeById.get(connection.from)
          const to = nodeById.get(connection.to)
          if (!from || !to) return null
          const description = `Delta-V not supplied: ${connection.label}. Open Link allowances to add your estimate.`
          const interSystem = layout.presentation === 'overview' && layout.nodePanels?.get(connection.from) !== layout.nodePanels?.get(connection.to)
          const wormhole = interSystem && phone && connection.forwardKind === 'wormhole'
          return <Tooltip key={`unpriced-${connection.id}`} describeChild disableTouchListener disableInteractive title={<span>{description}</span>}>
            <path aria-description={description} d={pathFromPoints(connectionPoints(from, to, layout, visiblePack))} fill="none" stroke="#ddbf91" strokeWidth={wormhole ? 9 : kcalbelohMap || portrait ? 6 : 10} strokeOpacity={wormhole ? .95 : interSystem ? .65 : kcalbelohMap ? .45 : .6} strokeDasharray="14 12" strokeLinejoin="round" strokeLinecap="round" data-unpriced-id={connection.id} />
          </Tooltip>
        })}

        {connectionGroups.map(edges => {
          const edge = edges[0]!
          const assisted = edges.some(candidate => adjustments.has(candidate.id))
          const description = assisted ? edges.map(edgeDescription).join('. ') : edgeDescription(edge)
          return <Tooltip key={edge.id} describeChild disableTouchListener disableInteractive title={<span>{description}</span>}>
            <path
              d={pathFromPoints(pointsFor(edge))}
              fill="none"
              stroke={edgeColor(edge)}
              strokeWidth={connectionWidth}
              strokeOpacity={backgroundConnectionOpacity}
              style={{ stroke: saturatedStroke(edgeColor(edge)) }}
              strokeLinejoin="round"
              strokeLinecap="round"
              mask={crossingMask(edge.id)}
              data-connection-id={edge.id}
              data-from={edge.from} data-to={edge.to}
              data-assisted={assisted ? 'true' : undefined}
              aria-description={description}
            />
          </Tooltip>
        })}

        {visiblePack.maneuvers.filter(edge => routeEdges.has(edge.id)).map(edge => {
          const points = pointsFor(edge)
          const d = pathFromPoints(points)
          const color = edgeColor(edge)
          return <g key={edge.id}>
            {!mobile && (kcalbelohMap || layout.presentation === 'branching') && <path d={d} fill="none" stroke={surfaces.canvas} strokeWidth={portrait ? 18 : 27} strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" data-route-separation="true" />}
            <Tooltip describeChild disableTouchListener disableInteractive title={<span>{edgeDescription(edge)}</span>}>
              <path d={d} fill="none" stroke={color} strokeWidth={portrait ? 12 : 19} strokeOpacity={connectionOpacity.selected} style={{ stroke: saturatedStroke(color) }} strokeLinejoin="round" strokeLinecap="round" data-edge-id={edge.id} data-from={edge.from} data-to={edge.to} data-route-edge="true" data-direct-transfer={edge.directTransfer ? 'true' : undefined} data-assisted={adjustments.has(edge.id) ? 'true' : undefined} aria-description={edgeDescription(edge)} />
            </Tooltip>
          </g>
        })}

        {routeFlow.runs.length > 0 && <g key={flowKey}
          data-route-animation="true" data-flow-distance={routeFlow.totalDistance}
          data-flow-period={routeFlow.period} data-flow-duration={routeFlow.duration}
          aria-hidden="true" pointerEvents="none"
          style={{
            '--route-flow-duration': `${routeFlow.duration}s`,
            '--route-flow-delay': `${-routeFlow.runs[0]!.startDistance / routeFlow.period * routeFlow.duration}s`,
          } as CSSProperties}
        >
          {routeFlow.runs.map((run, index) => <g key={index}
            data-flow-run={index} data-first-segment={run.firstSegment} data-last-segment={run.lastSegment}
            style={{ '--route-flow-from': `${run.startDistance + routeFlow.trailLength}px`, '--route-flow-to': `${run.startDistance + routeFlow.trailLength - routeFlow.period}px` } as CSSProperties}
          >
            <path className="route-flow-trail" d={run.path} data-flow-start={run.startDistance}
              fill="none" stroke="#c5eaff" strokeWidth={mode === 'portrait' ? 9 : 13}
              strokeOpacity={.3} strokeDasharray={`${routeFlow.trailLength} ${routeFlow.period - routeFlow.trailLength}`}
              strokeLinecap="round" strokeLinejoin="round" />
            <path className="route-flow-trail" d={run.path} data-flow-start={run.startDistance}
              fill="none" stroke="#f1faff" strokeWidth={mode === 'portrait' ? 3 : 4}
              strokeOpacity={.9} strokeDasharray={`${routeFlow.trailLength} ${routeFlow.period - routeFlow.trailLength}`}
              strokeLinecap="round" strokeLinejoin="round" />
          </g>)}
        </g>}

        {aerobrakingEdges.filter(edge => !edge.directTransfer || routeEdges.has(edge.id)).map(edge => {
          const arrow = arrowPosition(pointsFor(edge))
          if (!arrow) return null
          const selected = routeEdges.has(edge.id)
          const enabled = enabledAerobraking.has(edge.id)
          const applied = appliedAerobraking.has(edge.id)
          const state = applied ? 'applied' : enabled ? 'enabled' : 'possible'
          const endpoints = `${nodeById.get(edge.from)?.label} → ${nodeById.get(edge.to)?.label}`
          const label = `Atmospheric braking ${state}: ${endpoints}`
          const adjustment = adjustments.get(edge.id)
          const help = applied
            ? `${adjustment ? adjustmentDescription(edge, adjustment) : 'Applied to this maneuver'}. Entry safety and trajectory are outside the model.`
            : enabled ? `Enabled in Landing & Capture.${route?.status === 'success' ? ' Outside this mission.' : ''}`
            : edge.directTransfer ? 'Includes departure and arrival. The full transfer budget stays unchanged.'
            : selected && adjustment?.kind === 'landing' ? 'This maneuver uses a custom powered landing budget.'
            : edge.kind === 'transfer' ? 'The transfer budget bundles arrival costs. No separate atmospheric savings.'
            : 'Available in this direction. Enable in Landing & Capture.'
          return <Tooltip key={`aero-${edge.id}`} describeChild disableTouchListener disableInteractive title={<Box component="span" sx={{ display: 'block', maxWidth: 'calc(100vw - 48px)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Atmospheric braking {enabled ? 'enabled' : 'available'}<br />{endpoints}
          </Box>}>
            <g role="img" aria-label={label}
              aria-description={help} data-assisted={applied ? 'true' : undefined}
              data-aerobraking-state={state} data-aerobraking-edge={edge.id} data-from={edge.from} data-to={edge.to} data-selected={selected ? 'true' : 'false'}
              transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.angle})`}>
              {/* Keep the fitted arrow target wider than the pointer rounding error. */}
              <path d={aerobrakingArrow} pointerEvents="all" strokeWidth={14} strokeLinejoin="round" fill={enabled ? atmosphericArrowColors.enabled : atmosphericArrowColors.available} />
            </g>
          </Tooltip>
        })}

        {wormholeLabel && <text {...wormholeLabel} textAnchor="middle" fill="#efd09e" stroke={surfaces.canvas} strokeWidth={4} paintOrder="stroke" fontSize={24} fontWeight={600} pointerEvents="none">Wormhole</text>}
        {layout.labels.map(({ body, x, y, anchor, maxWidth, displayName, fontSize = layout.labelFontSize, fontWeight = 500 }) => <text
          key={body.id} x={x} y={y} textAnchor={anchor}
          data-body-label={body.id}
          fontSize={fontSize}
          textLength={maxWidth && (displayName ?? body.name).length * fontSize * 0.6 > maxWidth ? maxWidth : undefined}
          lengthAdjust="spacingAndGlyphs"
          fontWeight={fontWeight} fill={body.color} style={{ pointerEvents: 'none', filter: 'brightness(1.11) saturate(1.12)' }}
        >{displayName ?? body.name}</text>)}

        {visiblePack.nodes.map(node => {
          const point = layout.nodePositions.get(node.id)
          if (!point) return null
          const start = node.id === startId
          const end = node.id === endId
          const stopIndexes = waypointIndexes.get(node.id)
          const stop = stopIndexes !== undefined
          const stopDescription = stopIndexes ? `Intermediate ${stopIndexes.length === 1 ? 'stop' : 'stops'} ${stopIndexes.join(', ')}` : undefined
          const selected = start || end || stop
          const body = bodyById.get(node.bodyId)
          const color = end ? destinationColor : start ? originColor : stop ? waypointColor : body?.color ?? '#a7aaba'
          const fill = selected ? color : routeNodes.has(node.id) ? '#354355' : surfaces.inset
          const hub = node.id === layout.hubId && layout.mode !== 'portrait'
          const radius = hub ? layout.radius + 9 : layout.radius
          const description = [
            node.altitudeKm === undefined ? undefined : `${node.altitudeKm} km`,
            start ? 'Origin A' : undefined,
            end ? 'Destination B' : undefined,
            stopDescription,
          ].filter(Boolean).join(' · ')
          // Keep stop badges within the existing hit area, including large hubs.
          const stopBadgeOffset = Math.max(0, Math.min(radius - 1, layout.hitRadius - 8))
          return <g
            key={node.id} transform={`translate(${point.x} ${point.y})`}
            role="button" tabIndex={0} aria-label={node.label} aria-pressed={selected}
            aria-description={description || undefined} data-waypoint-indexes={stopIndexes?.join(',')}
            data-action-key={node.id} data-node-id={node.id} className="map-node"
            onClick={() => { setInspectedId(node.id); setRegionChoice({ packId: pack.id, focusNodeId: node.id, regionId }); onSelect(node.id) }}
            onKeyDown={event => activate(event, node.id)}
            onMouseEnter={() => setInspectedId(node.id)}
            onFocus={() => setInspectedId(node.id)}
            onBlur={() => setInspectedId(null)}
          >
            <rect x={-layout.hitRadius} y={-layout.hitRadius} width={layout.hitRadius * 2} height={layout.hitRadius * 2} fill="transparent" rx={8} />
            {selected && <circle r={radius + 5} fill={color} fillOpacity={0.12} />}
            <circle className="focus-ring" r={radius + 6} fill="none" stroke="#f2f4fa" strokeWidth={2} />
            <circle data-action-glyph="" className="state-circle" r={radius} fill={fill} stroke={color} strokeWidth={selected ? 2.5 : 1.5} strokeOpacity={selected || routeNodes.has(node.id) ? 1 : 0.95} style={{ '--node-stroke': color, '--node-fill': fill } as CSSProperties} />
            {hub ? <>
              <text y={-3} textAnchor="middle" fill={selected ? '#20212d' : '#e2e4ed'} fontSize={Math.min(13, radius * 1.7 / Math.max(1, (body?.name.length ?? 3) * 0.6))} fontWeight={600} pointerEvents="none">{body?.name ?? 'Hub'}</text>
              <text y={13} textAnchor="middle" fill={selected ? '#20212d' : '#b2b7c7'} fontSize={12} pointerEvents="none">{node.kind === 'encounter' ? 'escape' : stateNames[node.kind]}</text>
            </> : <text dominantBaseline="central" textAnchor="middle" fill={selected ? '#20212d' : '#e1e6ef'} fontSize={layout.nodeFontSize} fontWeight={selected ? 700 : 500} pointerEvents="none">{stateNames[node.kind]}</text>}
            {(start || end) && <>
              <circle cx={radius - 1} cy={-radius + 1} r={9} fill="#20212d" stroke={color} strokeWidth={1} />
              <text x={radius - 1} y={-radius + 1} dominantBaseline="central" textAnchor="middle" fill={color} fontSize={10} fontWeight={700} pointerEvents="none">{start && end ? 'AB' : start ? 'A' : 'B'}</text>
            </>}
            {stopIndexes && <g pointerEvents="none" data-waypoint-badge="true">
              <circle cx={start || end ? -stopBadgeOffset : stopBadgeOffset} cy={start || end ? stopBadgeOffset : -stopBadgeOffset} r={8} fill="#172b2b" stroke={waypointColor} strokeWidth={1} />
              <text x={start || end ? -stopBadgeOffset : stopBadgeOffset} y={start || end ? stopBadgeOffset : -stopBadgeOffset} dominantBaseline="central" textAnchor="middle" fill={waypointColor} fontSize={stopIndexes.length > 1 ? 8 : 10} fontWeight={700}>{stopIndexes[0]}{stopIndexes.length > 1 ? '+' : ''}</text>
            </g>}
          </g>
        })}
      </Box>
      </Box>
      {inspected && mode === 'wide' && <Box data-map-inspected="true" sx={{ position: 'absolute', left: 10, bottom: 5, pointerEvents: 'none', px: 1, py: 0.5, bgcolor: surfaces.overlay, border: '1px solid', borderColor: 'divider', borderRadius: 1, maxWidth: 'calc(100% - 135px)' }}>
        <Typography variant="caption" sx={{ color: '#d7dbe6', fontSize: { xs: 10, sm: 11 }, display: 'block' }}>{inspected.label}{inspected.altitudeKm === undefined ? '' : ` · ${inspected.altitudeKm} km`}{inspectedStops ? ` · ${inspectedStops.length === 1 ? 'Stop' : 'Stops'} ${inspectedStops.join(', ')}` : ''}</Typography>
      </Box>}
      {notice && <Box sx={{
        position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', zIndex: 2,
        width: 'max-content', maxWidth: 'min(640px, calc(100% - 20px))',
        // Preserve a strip of canvas above the bottom toolbar for pan gestures.
        maxHeight: 'max(0px, 100% - 74px)', display: 'flex',
        // Keep the notice clear of the toolbar's fitted position.
        '[data-map-toolbar-position^="top-"]:not([data-map-toolbar-vertical]) ~ &': { top: 54, maxHeight: 'max(0px, 100% - 118px)' },
        '[data-map-toolbar-vertical] ~ &': { maxWidth: 'min(640px, calc(100% - 66px))' },
        '[data-map-toolbar-vertical][data-map-toolbar-position$="-left"] ~ &': { left: 'calc(50% + 23px)' },
        '[data-map-toolbar-vertical][data-map-toolbar-position$="-right"] ~ &': { left: 'calc(50% - 23px)' },
        '& .MuiAlert-root': {
          bgcolor: surfaces.panel, border: '1px solid', borderColor: 'divider',
          // Bound the alert itself so its text and actions scroll inside the map.
          minHeight: 0, overflow: 'auto', overscrollBehavior: 'contain',
          py: .5, '& .MuiAlert-message': { minWidth: 0, overflowWrap: 'anywhere', py: .5 },
          '@media (max-width: 359px)': {
            px: 1, lineHeight: 1.35,
            '& .MuiAlert-icon': { mr: 1 },
            '& .MuiAlert-message > .MuiStack-root': {
              display: 'grid', gridTemplateColumns: 'minmax(0, .85fr) minmax(0, 1.15fr)',
              '& .MuiButton-root': { minWidth: 0, px: .25, lineHeight: 1.15 },
            },
          },
          '& .MuiButton-root': { ...actionSize, whiteSpace: 'normal' },
        },
      }}>{notice}</Box>}
      </Box>
    </Box>
  )
}
