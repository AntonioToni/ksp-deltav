import { useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import {
  Box, Button, IconButton, Slider, Stack,
  ToggleButton, ToggleButtonGroup, Tooltip, Typography, useMediaQuery,
} from '@mui/material'
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded'
import RestartAltRounded from '@mui/icons-material/RestartAltRounded'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import { missionMounted } from '../welcome/startup'
import WorkspaceLayout from '../components/WorkspaceLayout'
import AttachmentEntry from '../attachments/Entry'
import AltRouteRounded from '@mui/icons-material/AltRouteRounded'
import ParaglidingRounded from '@mui/icons-material/ParaglidingRounded'
import EditOutlined from '@mui/icons-material/EditOutlined'
import { defaultMission } from '../planning/state'
import { bodyAction } from '../components/bodyAction'
import { missionActions as createMapActions } from './missionActions'
import { BodyNavigationContext, useBodyContextOpen } from '../app/bodyNavigation'
import type { PlanningStore } from '../planning/store'
import { usePlanningSlice } from '../planning/usePlanningSlice'
import { stockPack } from '../data/stock'
import { builtInConfigurations } from '../data/planetPacks'
import DeltaVMap, { type MissionMapView } from '../components/DeltaVMap'
import SpaceBackground from '../components/SpaceBackground'
import StopsDialog from '../components/StopsDialog'
import AtmosphereDialog from '../components/AtmosphereDialog'
import ConnectionAllowancesDialog from '../components/ConnectionAllowancesDialog'
import EstimateInfoDialog, { type EstimateSection } from '../components/EstimateInfoDialog'
import CelestialBodyImage from '../components/CelestialBodyImage'
import BodyInfoButton from '../components/BodyInfoButton'
import MissionItinerary, { MissionItineraryToolbar } from './MissionItinerary'
import { buildGraph } from '../utils/buildGraph'
import { findMissionRoute, type MissionMode } from '../utils/mission'
import { calculateBudget } from '../utils/budget'
import { applyAtmosphericAssistance, getEnabledAerobraking } from '../utils/atmosphericAssistance'
import { applyConnectionAllowances } from '../utils/connectionAllowances'
import { hasPotentialConnectionRoute } from '../utils/connectionAvailability'
import { describeManeuverBasis, summarizeBudgetBasis } from '../utils/estimateBasis'
import { referenceParkingStops } from '../utils/referenceParking'
import { atmosphericRouteContexts } from '../utils/atmosphericContext'
import { surfaces } from '../theme'
import { atmosphericArrowColors, atmosphericArrowIcon, atmosphericArrowPath } from '../components/atmosphericArrowStyle'
import { compactWorkspace, phone, phoneStyles, shortLandscape } from '../responsive'

const format = new Intl.NumberFormat('en-US')
const compactBreakdown = '@media (max-height: 500px), (max-width: 699px) and (max-height: 650px)'
const landscapeStyles = `@media ${shortLandscape}`
const selectorGroupStyles = {
  display: 'flex', width: '100%', border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: surfaces.inset,
  '& .MuiToggleButtonGroup-grouped': { flex: 1, minWidth: 0, m: 0, border: '1px solid transparent', borderRadius: '10px !important' },
  '& .MuiToggleButton-root': {
    minHeight: 38, px: .375, py: .5, gap: .75, fontSize: 14, lineHeight: 1.2, fontWeight: 500, whiteSpace: 'nowrap',
    [phoneStyles]: { minHeight: 44, fontSize: 13, whiteSpace: 'normal', '@media (max-width: 359px)': { fontSize: 12, px: .25 } },
    [landscapeStyles]: { minHeight: 44, whiteSpace: 'normal' },
  },
} as const

const wideDock = '@media (min-width: 700px), (min-width: 600px) and (max-height: 500px)'
const narrowDock = '@media (max-width: 359px)'
const tightEndpoint = '@media (max-width: 359px), (min-width: 600px) and (max-width: 899px) and (max-height: 500px)'
const desktopDock = '@media (min-width: 900px)'
const compactDesktopDock = '@media (min-width: 900px) and (max-width: 1023px)'
const portraitDock = `${phoneStyles} and (orientation: portrait)`
const desktopDockInset = 'max(20px, (100% - 1440px) / 2)'
const routeStatusText = {
  fontSize: 13, lineHeight: 1.3, overflowWrap: 'anywhere',
  [phoneStyles]: { fontSize: 12 },
  '@media (max-height: 500px)': { fontSize: 12, lineHeight: 1.2 },
} as const

const routeAction = {
  minWidth: 104, minHeight: 38, px: 1, py: .25, fontSize: 14, fontWeight: 500,
  letterSpacing: 0, borderRadius: 1, whiteSpace: 'nowrap',
  '& .MuiButton-startIcon': { ml: 0, mr: .5, '& > svg': { fontSize: '16px !important' } },
  [landscapeStyles]: { minHeight: 44 },
} as const

interface Props {
  pack: import('../types/planner').PlanetPack
  mapViewRef: import('react').RefObject<MissionMapView | null>
  replacement: number
  store: PlanningStore
  isCustomPack: boolean
  showRelays: boolean
  notice?: React.ReactNode
  showPacks: boolean
  showAllowances: boolean
  setShowAllowances: (open: boolean) => void
  showAtmosphere: boolean
  setShowAtmosphere: (open: boolean) => void
  about: boolean
  onWelcome: (news: boolean) => void
  legacyLink?: ComponentProps<typeof EstimateInfoDialog>['legacyLink']
  closeAbout: () => void
  onAboutExited: () => void
}

export default function Mission({ store, pack, showRelays, isCustomPack, notice,
  showPacks, showAllowances, setShowAllowances, showAtmosphere, setShowAtmosphere,
  about, onWelcome, legacyLink, closeAbout, onAboutExited, mapViewRef, replacement }: Props) {
  const [mission, fields, updateMission] = usePlanningSlice(store, 'mission', () => defaultMission(stockPack, true))
  const { connectionPlan, atmosphericPlan, startId, endId, waypointIds, redundancy, missionMode } = mission
  const { connectionPlan: setConnectionPlan, atmosphericPlan: setAtmosphericPlan,
    startId: setStartId, endId: setEndId, waypointIds: setWaypointIds, redundancy: setRedundancy, missionMode: setMissionMode } = fields
  const compact = useMediaQuery(compactWorkspace)
  const inspectingBody = useBodyContextOpen()
  const bodyNav = useContext(BodyNavigationContext)
  const activeConfiguration = builtInConfigurations.find(configuration => configuration.pack.id === pack.id)
  const [atmosphereBodyId, setAtmosphereBodyId] = useState<string | null>(null)
  const [mapFocusNodeId, setMapFocusNodeId] = useState<string | null>(null)
  const kerbinReentryEnabled = atmosphericPlan.some(option => option.landing && option.landingPreset === 'kerbin-reentry')
  const referenceGraph = useMemo(() => buildGraph(pack), [pack])
  const { graph: allowanceGraph, edges: allowanceEdges } = useMemo(() => applyConnectionAllowances(referenceGraph, pack, connectionPlan), [referenceGraph, pack, connectionPlan])
  const displayPack = useMemo(() => allowanceEdges.length ? { ...pack, maneuvers: [...pack.maneuvers, ...allowanceEdges] } : pack, [pack, allowanceEdges])
  const { graph, adjustments } = useMemo(() => applyAtmosphericAssistance(allowanceGraph, pack, atmosphericPlan), [allowanceGraph, pack, atmosphericPlan])
  const nodesById = useMemo(() => new Map(pack.nodes.map(node => [node.id, node])), [pack])
  const bodiesById = useMemo(() => new Map(pack.bodies.map(body => [body.id, body])), [pack])
  const [selection, setSelection] = useState<'start' | 'end' | 'stop'>(() => startId !== null && endId === null ? 'end' : 'start')
  const [previousSelection, setPreviousSelection] = useState<'start' | 'end'>('start')
  const [showStops, setShowStops] = useState(false)
  const roundTrip = missionMode === 'round-trip'
  const returnOnly = missionMode === 'return-only'
  const [showBreakdown, setShowBreakdown] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [infoSection, setInfoSection] = useState<EstimateSection>('sources')
  const itineraryScroll = useRef<HTMLDivElement>(null)
  const route = useMemo(
    () => startId !== null && endId !== null ? findMissionRoute(graph, startId, endId, missionMode, waypointIds) : null,
    [graph, startId, endId, missionMode, waypointIds],
  )
  const compareAtmosphere = route?.status === 'success' && route.legs.some(({ edge }) => adjustments.has(edge.id))
  const referenceRoute = useMemo(
    () => compareAtmosphere && startId !== null && endId !== null ? findMissionRoute(allowanceGraph, startId, endId, missionMode, waypointIds) : null,
    [allowanceGraph, compareAtmosphere, startId, endId, missionMode, waypointIds],
  )
  const atmosphericDifference = route?.status === 'success' && referenceRoute?.status === 'success'
    ? route.totalDeltaV - referenceRoute.totalDeltaV : null
  const atmosphericComparison = atmosphericDifference !== null && referenceRoute?.status === 'success'
    ? `${atmosphericDifference > 0 ? '+' : ''}${format.format(atmosphericDifference)} m/s vs ${format.format(referenceRoute.totalDeltaV)} m/s reference · before reserve.` : null
  const budget = useMemo(() => route?.status === 'success' ? calculateBudget(route.totalDeltaV, redundancy) : null, [route, redundancy])
  const budgetText = budget ? format.format(budget.totalDeltaV) : ''
  // Reserve enough width for tabular digits, separators, and the smaller unit.
  const budgetTextWidth = [...budgetText].reduce((width, char) => width + (/\d/.test(char) ? .58 : .3), 1.5)
  const directTransferCount = route?.status === 'success' ? route.legs.filter(({ edge }) => edge.directTransfer).length : 0
  const hubName = bodiesById.get(pack.transferHubBodyId ?? '')?.name ?? 'the reference planet'
  const referenceStops = route?.status === 'success'
    ? referenceParkingStops(pack, route.legs, [startId, ...waypointIds, endId].filter((id): id is string => id !== null)) : []
  const hasLayover = referenceStops.length > 0 || route?.status === 'success' && [...route.outboundStages, ...route.returnStages].some(leg => leg.legs.filter(({ edge }) =>
    edge.kind === 'transfer' && nodesById.get(edge.from)?.kind === 'encounter' && nodesById.get(edge.to)?.kind === 'encounter',
  ).length > 1)
  const layoverSummary = referenceStops.length > 0
    ? `Map route via ${referenceStops.map(node => node.label).join(', ')}`
    : isCustomPack || pack.mapRegions ? 'Includes intermediate transfers.' : `Includes an intermediate transfer via ${hubName}.`
  const hasUnpricedLinks = (pack.unpricedConnections?.length ?? 0) > 0
  const needsLinkAllowances = useMemo(() => hasUnpricedLinks && route?.status === 'unreachable'
    && startId !== null && endId !== null
    && hasPotentialConnectionRoute(referenceGraph, pack, startId, endId, missionMode, waypointIds),
  [hasUnpricedLinks, route, startId, endId, referenceGraph, pack, missionMode, waypointIds])
  const itineraryRegions = [startId, ...waypointIds, endId].map(id => {
    const bodyId = nodesById.get(id ?? '')?.bodyId
    return pack.mapRegions?.find(region => bodyId && region.bodyIds.includes(bodyId))?.id
  })
  const unavailableInterstellarNotice = activeConfiguration?.settings?.wormholes === false
    && route?.status === 'unreachable' && itineraryRegions.includes('kerbol')
    && itineraryRegions.some(region => region !== undefined && region !== 'kerbol')
    ? 'Wormholes are disabled. This pack has no route between Kerbol and Kcalbeloh without them.' : null
  const allowanceEdgeIds = useMemo(() => new Set(allowanceEdges.map(edge => edge.id)), [allowanceEdges])
  const usesLinkAllowances = route?.status === 'success' && route.legs.some(({ edge }) => allowanceEdgeIds.has(edge.id))
  const basisOptions = useMemo(() => ({ customPack: isCustomPack, allowanceEdgeIds, atmosphericPlan }), [isCustomPack, allowanceEdgeIds, atmosphericPlan])
  const basisGroups = useMemo(() => route?.status === 'success' ? summarizeBudgetBasis(route.legs, pack, basisOptions) : [], [route, pack, basisOptions])
  const basisByEdge = useMemo(() => new Map(route?.status === 'success' ? route.legs.map(({ edge }) => [edge.id, describeManeuverBasis(edge, pack, basisOptions)]) : []), [route, pack, basisOptions])
  const enabledAerobraking = useMemo(() => getEnabledAerobraking(pack, atmosphericPlan), [pack, atmosphericPlan])
  const appliedAerobraking = useMemo(() => new Set(
    [...basisByEdge].filter(([, basis]) => basis.kind === 'ideal').map(([edgeId]) => edgeId),
  ), [basisByEdge])
  const defaultReentry = route?.status === 'success' && route.legs.some(({ edge }) => edge.kind === 'descent' && basisByEdge.get(edge.id)?.kind === 'ideal' && nodesById.get(edge.to)?.bodyId === 'stock:kerbin' && kerbinReentryEnabled)
  const atmosphericLanding = route?.status === 'success' && route.legs.some(({ edge }) => edge.kind === 'descent' && basisByEdge.get(edge.id)?.kind === 'ideal' && !(nodesById.get(edge.to)?.bodyId === 'stock:kerbin' && kerbinReentryEnabled))
  const idealCapture = route?.status === 'success' && route.legs.some(({ edge }) => edge.kind === 'capture' && basisByEdge.get(edge.id)?.kind === 'ideal')
  const atmosphericContexts = useMemo(() => route?.status === 'success' ? atmosphericRouteContexts(pack, route.legs, atmosphericPlan, adjustments) : [], [pack, route, atmosphericPlan, adjustments])
  const primaryAtmosphericContext = atmosphericContexts.find(context => context.body.id === nodesById.get(endId ?? '')?.bodyId)
    ?? atmosphericContexts.find(context => context.landingCount > 0) ?? atmosphericContexts[0]
  const estimateNotices = [
    ...(hasLayover ? [referenceStops.length > 0 ? `${layoverSummary}; other transfers may use less Δv.` : layoverSummary] : []),
    ...(referenceStops.length > 0 ? ['The route uses the orbit stops available in this pack. Direct transfers between moons of different planets, meetings on the same orbital path, or transfers between moons orbiting in opposite directions can need a different calculation. An orbit stop shown here is part of this estimate; other flight plans may avoid it.'] : []),
    ...(directTransferCount > 0 ? [
      isCustomPack
        ? 'The pack author supplies the full departure-and-arrival cost for each direct transfer. Atmospheric options leave these complete transfer budgets unchanged.'
        : 'Calculated direct transfers include both departure and powered arrival burns. Sources & assumptions describes the orbits used. Atmospheric options leave these complete transfer budgets unchanged.',
    ] : []),
    'Each stop includes reaching the selected map point, such as a surface or orbit. Return only starts at the destination; the reserve is added once to the full mission.',
  ]

  // The endpoint being edited survives a compatible planetary system switch.
  const [previousPack, setPreviousPack] = useState(pack.id)
  if (previousPack !== pack.id) {
    setPreviousPack(pack.id)
    setMapFocusNodeId(endId ?? startId)
    setSelection(startId === null ? 'start' : endId === null || selection === 'stop' ? 'end' : selection)
    setShowStops(false)
    setShowBreakdown(false)
  }

  // Body inspection and About (including tour replay) suspend shortcuts
  // without resetting a pick, the itinerary or the map viewport.
  const [covered, setCovered] = useState(false)
  const overlay = showRelays || showPacks || !!notice
  if (covered !== overlay) {
    setCovered(overlay)
    if (overlay) {
      if (selection === 'stop') setSelection(previousSelection)
      setShowStops(false)
      setShowBreakdown(false)
    }
    if (showRelays) setShowInfo(false)
  }

  function openInfo(section: EstimateSection) {
    setInfoSection(section)
    setShowInfo(true)
  }

  function openAtmosphere(bodyId: string | null = primaryAtmosphericContext?.body.id ?? null) {
    if (selection === 'stop') setSelection(previousSelection)
    setAtmosphereBodyId(bodyId)
    setShowStops(false)
    setShowInfo(false)
    setShowAtmosphere(true)
  }

  useEffect(() => {
    if (selection !== 'stop' || inspectingBody) return
    const closeOnEscape = (event: KeyboardEvent) => {
      // The previous dialog may still be fading out after returning focus.
      const inOverlay = event.target instanceof Element && event.target.closest('[aria-modal="true"], [role="menu"], [role="listbox"]')
      if (event.key === 'Escape' && !event.defaultPrevented && !inOverlay && !document.querySelector('[data-picking]')) {
        // Finish the active map pick before the originating disclosure handles Escape.
        event.preventDefault()
        setSelection(previousSelection)
        setShowStops(true)
      }
    }
    window.addEventListener('keydown', closeOnEscape, true)
    return () => window.removeEventListener('keydown', closeOnEscape, true)
  }, [selection, previousSelection, inspectingBody])

  function resetItinerary() {
    if (itineraryScroll.current) itineraryScroll.current.scrollTop = 0
  }

  function changeStops(ids: string[], reveal = true) {
    if (reveal && ids.length > waypointIds.length) setMapFocusNodeId(ids.at(-1) ?? null)
    setWaypointIds(ids)
    resetItinerary()
  }

  const target = createMapActions({ mission, store, graph, nodes: nodesById })
  const actions = {
    ...target,
    resolve: (key: string) => target.resolve(key, {
      body: id => bodyAction(bodyNav, id),
      stops: ids => {
        changeStops(ids, false)
        if (selection === 'stop' && ids.length === 4) setSelection(previousSelection)
      },
      endpoint: (side, id) => {
        if (side === 'start') setStartId(id)
        else setEndId(id)
        resetItinerary()
      },
    }),
  }

  function selectStopOnMap() {
    if (waypointIds.length >= 4) return
    if (selection !== 'stop') setPreviousSelection(selection)
    setSelection('stop')
    setShowStops(false)
    setShowBreakdown(false)
  }

  function selectNode(id: string) {
    setMapFocusNodeId(id)
    resetItinerary()
    if (selection === 'stop') {
      setWaypointIds(ids => ids.length < 4 ? [...ids, id] : ids)
      setSelection(previousSelection)
      setShowStops(true)
      return
    }
    if (selection === 'start') {
      setStartId(id)
      setSelection('end')
    } else setEndId(id)
  }

  function clearRoute() {
    updateMission(previous => ({ ...previous, startId: null, endId: null, waypointIds: [] }))
    setMapFocusNodeId(null)
    setSelection('start')
    setShowStops(false)
    resetItinerary()
    setShowBreakdown(false)
  }

  const status = selection === 'stop' ? `Select stop ${waypointIds.length + 1} on the map. Escape cancels.`
    : unavailableInterstellarNotice ?? (needsLinkAllowances ? 'Some connections need a Delta-V estimate.'
      : route?.status === 'invalid' || route?.status === 'unreachable' ? route.message
        : route?.status === 'success' && route.legs.length === 0 ? 'No maneuvers required.'
          : usesLinkAllowances ? 'Includes your link allowances' : '')

  const mapNotice = !showRelays && notice
  const isPhone = useMediaQuery(phone)
  const referenceComparison = (primaryAtmosphericContext && atmosphericDifference !== null && referenceRoute?.status === 'success' && selection !== 'stop' && <Box role="group" aria-label="Landing and capture budget" sx={{ display: 'flex', flexShrink: 0, maxWidth: '100%', color: '#92d5c6' }}>
        <Tooltip describeChild title={atmosphericContexts.map(context => context.label).join('. ')}>
          <Button aria-label={`Edit landing and capture at ${primaryAtmosphericContext.body.name}`}
            aria-description={`${atmosphericContexts.map(context => context.label).join('. ')}. ${atmosphericComparison}`}
            onClick={() => openAtmosphere(primaryAtmosphericContext.body.id)}
            sx={{ minWidth: 0, minHeight: 22, p: 0, gap: .5, textAlign: 'left', color: 'inherit', fontSize: 12, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2, '&:hover': { color: 'text.primary' } }}>
            <Box component="span">
              <Box component="span" data-testid="atmospheric-change" sx={{ whiteSpace: 'nowrap' }}>{atmosphericDifference > 0 ? '+' : ''}{format.format(atmosphericDifference)} m/s</Box> vs <Box component="span" data-testid="atmospheric-reference" sx={{ whiteSpace: 'nowrap' }}>{format.format(referenceRoute.totalDeltaV)} m/s reference</Box> · <Box component="span" sx={{ whiteSpace: 'nowrap' }}>pre-reserve</Box>
            </Box>
            <EditOutlined sx={{ fontSize: 15 }} />
          </Button>
        </Tooltip>
      </Box>
  )
  const pickEndpoint = selection === 'stop' && !showBreakdown ? nodesById.get(endId ?? startId ?? '') : undefined
  const statusLine = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: { xs: 1.25, sm: 0 }, minHeight: !compact ? 28 : isPhone ? 29 : status || pack.dataNotice || referenceComparison ? 22 : 0,
      [narrowDock]: { gap: .5 },
      // Let the route explanation use the whole row when the source and
      // atmospheric comparison would otherwise leave a few pixels for it.
      '@media (min-width: 600px) and (max-width: 999px) and (min-height: 501px)': {
        flexWrap: 'wrap', rowGap: 0, justifyContent: 'space-between',
        '& > :first-child:not(:empty)': { flexBasis: '100%' },
      },
    }}>
      <Typography role={route?.status === 'invalid' || route?.status === 'unreachable' ? 'alert' : 'status'}
        data-testid="route-status" sx={{ ...routeStatusText, flex: 1, minWidth: 0, minHeight: status ? '1lh' : 0,
          ...(!compact && { fontSize: 12, lineHeight: '14px' }), color: selection === 'stop' ? '#92d5c6' : 'text.secondary' }}>
        {status}
      </Typography>
      {pickEndpoint && <BodyInfoButton bodyId={pickEndpoint.bodyId} sx={{ maxWidth: '40%' }} />}
      {needsLinkAllowances ? <Button size="small" color="secondary" onClick={() => setShowAllowances(true)} sx={{ minHeight: compact ? 28 : 26, minWidth: 0, p: 0, fontSize: 12, whiteSpace: 'nowrap' }}>Link allowances</Button>
        : pack.dataNotice && <Button size="small" color="secondary" onClick={() => openInfo('sources')} aria-description={pack.dataNotice} sx={{ minHeight: 18, minWidth: 0, maxWidth: isCustomPack ? '40%' : pack.mapRegions ? '45%' : undefined, flexShrink: 0, p: 0, fontSize: 10, lineHeight: 1.5, [phoneStyles]: { display: isCustomPack ? undefined : 'none' } }}><Box component="span" sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{pack.dataNotice}</Box></Button>}
      {compact && referenceComparison}
    </Box>
  )
  const assistanceState = atmosphericPlan.some(option => option.capture || option.landing && !option.landingPreset) ? 'custom'
    : atmosphericPlan.some(option => option.landing) ? 'default' : 'off'
  const missionAction = {
    minWidth: 44, minHeight: 44, gap: .75, px: { xs: .5, sm: 1 }, fontSize: 13, whiteSpace: 'nowrap',
    color: 'text.secondary', borderRadius: 1,
    ...(!compact && { minHeight: 'var(--mission-control-height)', px: 1.25, border: '1px solid', borderColor: 'divider' }),
    '&:hover': { bgcolor: surfaces.selected, color: 'text.primary' },
    '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: -3 },
  } as const
  const missionActions = <Stack role="group" aria-label="Mission actions" direction="row" sx={{ flexShrink: 0 }}>
    <Box role="note" aria-label="Aerobraking legend" aria-description="White arrows mark available atmospheric braking. Neon green arrows mark assistance enabled in Landing & Capture. The maneuver breakdown identifies assistance used by the mission.">
      <Tooltip describeChild disableInteractive title={<Box>
        Configure landing and atmospheric capture.
        <Stack direction="row" useFlexGap sx={{ gap: 1.5, flexWrap: 'wrap', mt: .5 }}>
          {(['available', 'enabled'] as const).map(state => <Box key={state} component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: .5 }}>
            <svg {...atmosphericArrowIcon} role="img" aria-label={state === 'available' ? 'White arrow' : 'Neon green arrow'}>
              <path d={atmosphericArrowPath()} fill={atmosphericArrowColors[state]} />
            </svg>
            {state === 'available' ? 'Available' : 'Enabled'}
          </Box>)}
        </Stack>
      </Box>}>
        <Button aria-label="Landing & Capture" aria-description="Configure landing and atmospheric capture. White arrows mark available assistance. Neon green arrows mark enabled assistance."
          aria-haspopup="dialog" aria-expanded={showAtmosphere} data-assistance-state={assistanceState}
          onClick={() => openAtmosphere(null)} sx={{ ...missionAction, whiteSpace: 'normal', textAlign: 'left', lineHeight: 1.15,
            [narrowDock]: { maxWidth: 92, '& > svg': { display: 'none' } }, color: assistanceState === 'custom' ? 'primary.light' : 'text.secondary' }}>
          <ParaglidingRounded sx={{ fontSize: 18 }} />
          <Box component="span">Landing &amp; Capture</Box>
          <Box component="span" sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: assistanceState === 'custom' ? 'primary.main' : assistanceState === 'default' ? '#92d5c6' : 'text.secondary' }} />
        </Button>
      </Tooltip>
    </Box>
  </Stack>

  const tripControls = <Box sx={{ gridArea: 'selectors', width: '100%', maxWidth: 320, minWidth: 0,
    ...(!compact && { gridColumn: '1 / 3', gridRow: 1, alignSelf: 'start' }) }}>
    <Typography sx={{ mb: .375, fontSize: 12, display: compact ? undefined : 'none', lineHeight: 1.15, color: 'text.secondary', letterSpacing: '.06em', textTransform: 'uppercase', [isCustomPack ? '@media (max-height: 500px)' : compactBreakdown]: { display: 'none' } }}>Trip</Typography>
    <ToggleButtonGroup exclusive fullWidth aria-label="Mission mode" value={missionMode} onChange={(_, value: MissionMode | null) => { if (value !== null) { setMissionMode(value); resetItinerary() } }} sx={{ ...selectorGroupStyles, ...(!compact && { '& .MuiToggleButton-root': { minHeight: 'calc(var(--mission-control-height) - 2px)', fontSize: 13, px: .25, py: .5, gap: .5 } }), '@media (max-width: 1199px)': { '& [aria-hidden]': { display: 'none' }, '& .MuiToggleButton-root': { gap: 0 } }, '@media (max-width: 359px)': { '& .MuiToggleButton-root': { fontSize: 12 } } }}>
      <ToggleButton value="one-way"><Box component="span" aria-hidden="true" sx={{ fontSize: 17, lineHeight: 1 }}>→</Box>One way</ToggleButton>
      <ToggleButton value="round-trip"><Box component="span" aria-hidden="true" sx={{ fontSize: 17, lineHeight: 1 }}>⇄</Box>Round trip</ToggleButton>
      <ToggleButton value="return-only"><Box component="span" aria-hidden="true" sx={{ fontSize: 17, lineHeight: 1 }}>←</Box>Return only</ToggleButton>
    </ToggleButtonGroup>
  </Box>

  const controls = (resultsToggle: ReactNode) => (
    <Box sx={{ width: '100%', maxWidth: 1800, minWidth: 0, mx: 'auto',
      [landscapeStyles]: { '& > section': { pt: 0, pb: 1, rowGap: .25, px: 1.5 } },
    }}>
      <Box component="section" aria-label="Mission controls" sx={{
        display: 'grid', minWidth: 0, columnGap: 2, rowGap: .75,
        gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
        gridTemplateAreas: '"selectors selectors" "mission mission" "reserve budget" "actions budget"',
        px: { xs: 1.25, sm: 2.5 }, pt: { xs: 1, sm: 1.25 }, pb: .375,
        // Reserve two rows for the budget and keep its spare height out of the action buttons.
        [phoneStyles]: { columnGap: 1.25, rowGap: .5, pt: .5, pb: .25, gridTemplateRows: 'auto auto auto 44px' },
        [narrowDock]: { gridTemplateColumns: 'minmax(0, .55fr) minmax(0, .45fr)' },
        [wideDock]: {
          gridTemplateColumns: 'minmax(0, 1.45fr) minmax(75px, .72fr) minmax(125px, .72fr) auto',
          gridTemplateAreas: '"selectors selectors budget actions" "mission reserve budget actions"',
          alignItems: 'center', columnGap: { sm: 1.5, md: 2 },
        },
        [desktopDock]: {
          gridTemplateColumns: 'minmax(0, 1fr) minmax(215px, .62fr) clamp(180px, 16vw, 220px)',
          gridTemplateAreas: '"selectors actions budget" "mission reserve budget"',
          px: desktopDockInset, pt: .625, pb: .75,
        },
        ...(!compact && { '&&': {
          // The status and reference slots stay the same size as mission inputs change.
          '--mission-control-height': '40px', '--mission-endpoint-row': '54px',
          '@media (pointer: coarse)': { '--mission-control-height': '44px', '--mission-endpoint-row': '64px' },
          gridTemplateColumns: 'minmax(0, 1.8fr) minmax(215px, 1fr) clamp(238px, 20vw, 290px)',
          gridTemplateRows: 'calc(var(--mission-control-height) + 5px) var(--mission-endpoint-row) minmax(28px, auto)',
          gridTemplateAreas: '"mission actions budget" "mission reserve budget" "status status budget"',
          alignItems: 'center', px: desktopDockInset, pt: .25, pb: .125, rowGap: .375,
        } }),
        [compactBreakdown]: { pt: .25, pb: .125, rowGap: .5 },
        [landscapeStyles]: {
          gridTemplateColumns: 'minmax(0, 1.55fr) minmax(0, 1fr) clamp(113px, 20vw, 150px)',
          gridTemplateAreas: '"selectors actions budget" "mission reserve budget"',
          alignItems: 'center',
        },
        '@media (max-height: 500px)': { pt: .25, columnGap: 1.5 },
        [portraitDock]: { rowGap: .625, pt: .25, pb: .375, gridTemplateRows: 'auto auto auto',
          gridTemplateAreas: '"selectors selectors" "mission mission" "options budget"' },
      }}>
        {compact && tripControls}
        <Box sx={{ gridArea: 'mission', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 30px minmax(0, 1fr)', gap: .5, alignItems: 'center', minWidth: 0,
          ...(!compact && { gridTemplateRows: 'calc(var(--mission-control-height) + 5px) var(--mission-endpoint-row)', rowGap: .375 }), [phoneStyles]: { gridTemplateColumns: 'minmax(0, 1fr) 44px minmax(0, 1fr)' }, [landscapeStyles]: { gridTemplateColumns: 'minmax(0, 1fr) 44px minmax(0, 1fr)' } }}>
          {!compact && tripControls}
          {!compact && <Box sx={{ gridColumn: 3, gridRow: 1, placeSelf: 'start' }}>{missionActions}</Box>}
          {(['start', 'end'] as const).map((endpoint, index) => {
            const nodeId = endpoint === 'start' ? startId : endId
            const node = nodeId ? nodesById.get(nodeId) : undefined
            const body = node ? bodiesById.get(node.bodyId) : undefined
            const color = endpoint === 'start' ? 'primary' : 'secondary'
            const label = endpoint === 'start' ? 'Origin' : 'Destination'
            const active = selection === endpoint
            return <Box key={endpoint} sx={{ gridColumn: index === 0 ? 1 : 3, gridRow: compact ? 1 : 2, minWidth: 0 }}>
              <Tooltip describeChild placement="top" disableInteractive title={node ? <span>{node.label}</span> : ''}>
                <Button fullWidth variant="outlined" color={color} aria-label={`Choose ${label.toLowerCase()}`} aria-describedby={`${endpoint}-state`} aria-pressed={selection === endpoint} onClick={() => {
                  setSelection(endpoint)
                }} sx={{
                  px: 1, py: .75, gap: .75, minHeight: 44, justifyContent: 'flex-start', textAlign: 'left', borderRadius: 1.25, overflow: 'hidden',
                  [portraitDock]: { py: .5 },
                  [tightEndpoint]: { px: .5, py: .25 },
                  [narrowDock]: { minHeight: 54, display: 'grid', gridTemplateColumns: '24px minmax(0, 1fr)', columnGap: .5, rowGap: 0, alignContent: 'center' },
                  [landscapeStyles]: { minHeight: 52 },
                  ...(!compact && { height: 54, py: .25 }),
                  [compactDesktopDock]: { gap: .5, pr: .75 },
                  borderColor: active ? `${color}.main` : 'divider',
                  bgcolor: active ? surfaces.selected : surfaces.inset,
                }}>
                  {body && <Box component="span" sx={{
                    display: 'inline-flex', flexShrink: 0,
                    [desktopDock]: { '--body-image-size': '36px' },
                    [compactDesktopDock]: { '--body-image-size': '28px' },
                    [tightEndpoint]: { '--body-image-size': '20px' },
                    [narrowDock]: { '--body-image-size': '24px', gridColumn: 1, gridRow: 2 },
                  }}><CelestialBodyImage packId={pack.id} body={body} /></Box>}
                  <Box component="span" sx={{ minWidth: 0, flex: 1, [narrowDock]: { display: 'contents' } }}>
                    <Typography component="span" sx={{ display: 'block', fontSize: 12, letterSpacing: '.045em', textTransform: 'uppercase', lineHeight: 1.2, opacity: .9, whiteSpace: 'nowrap', [narrowDock]: { gridColumn: '1 / -1', gridRow: 1, fontSize: 11, letterSpacing: '.025em', whiteSpace: 'normal' }, '@media (min-width: 700px) and (max-width: 899px), (max-height: 500px) and (max-width: 699px)': { fontSize: 11, letterSpacing: '.035em' } }}>{endpoint === 'start' ? 'A' : 'B'} · {label}</Typography>
                    <Typography component="span" id={`${endpoint}-state`} sx={{
                      display: 'block', fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere', lineHeight: 1.2, mt: .25,
                      [narrowDock]: { gridColumn: body ? 2 : '1 / -1', gridRow: 2, minWidth: 0, fontSize: 13 }, [landscapeStyles]: { fontSize: 13 },
                      ...(!compact && { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.1 }),
                    }}>{node?.label ?? `Select ${label.toLowerCase()}`}</Typography>
                  </Box>
                </Button>
              </Tooltip>
            </Box>
          })}
          <Tooltip disableInteractive title={!startId || !endId ? 'Select both endpoints to swap' : 'Swap endpoints and reverse stops'}><span style={{ gridColumn: 2, gridRow: compact ? 1 : 2 }}><IconButton aria-label="Swap origin and destination" disabled={!startId || !endId} onClick={() => { updateMission(previous => ({ ...previous, startId: previous.endId, endId: previous.startId, waypointIds: previous.waypointIds.toReversed() })); resetItinerary() }} size="small" sx={{ color: startId && endId ? 'primary.main' : 'text.disabled', '&.Mui-disabled': { color: 'text.disabled' }, [phoneStyles]: { width: 44, height: 44 }, [landscapeStyles]: { width: 44, height: 44 } }}><SwapHorizRounded sx={{ fontSize: 20 }} /></IconButton></span></Tooltip>
        </Box>

        <Box data-options='' sx={{ display: 'contents', [portraitDock]: { display: 'grid', gridArea: 'options', gridTemplateAreas: '"reserve" "actions"', gridTemplateRows: '1fr 44px', rowGap: .75, pt: .25, minWidth: 0 } }}>
          <Box sx={{ gridArea: 'reserve', minWidth: 0, px: .5, ...(!compact && { alignSelf: 'start' }), [phoneStyles]: { alignSelf: 'end' }, [portraitDock]: { alignSelf: 'start', pt: .5 }, [narrowDock]: { px: 0 } }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography component="label" htmlFor="delta-v-reserve-slider" sx={{ fontSize: 14, color: 'text.secondary', [narrowDock]: { fontSize: 13, whiteSpace: 'nowrap' }, [landscapeStyles]: { fontSize: 12, lineHeight: 1.05 } }}>Delta-V reserve</Typography>
              <Typography data-testid="reserve-percentage" sx={{ fontSize: 12, fontWeight: 500, color: 'primary.main', fontVariantNumeric: 'tabular-nums' }}>+{redundancy}%</Typography>
            </Stack>
            <Slider id="delta-v-reserve-slider" aria-label="Delta-V reserve" min={0} max={100} step={5} value={redundancy} onChange={(_, value) => { if (typeof value === 'number') setRedundancy(value) }} getAriaValueText={value => `${value}% reserve`} valueLabelDisplay="auto" valueLabelFormat={value => `+${value}%`} size="small" sx={{ display: 'block', width: 'calc(100% - 12px)', mx: '6px', py: 1.5, [portraitDock]: { py: 1 }, [landscapeStyles]: { py: 1 }, '& .MuiSlider-thumb': { width: 13, height: 13 } }} />
          </Box>

          <Stack sx={{ gridArea: 'actions', gap: .5, alignItems: { xs: 'flex-start', sm: 'stretch' }, justifyContent: 'center',
            [desktopDock]: { flexDirection: 'row', alignSelf: compact ? 'end' : 'start', '& > button': { flex: 1, minHeight: 38, ...(!compact && { minWidth: 0, minHeight: 'var(--mission-control-height)' }) } },
            [`@media ${phone}, ${shortLandscape}`]: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', alignItems: 'stretch',
              '& > button': { minWidth: 0, minHeight: 44, px: .5, fontSize: 13, whiteSpace: 'normal' },
              '& .MuiButton-startIcon': { display: 'none' },
            },
          }}>
            <Button variant="outlined" aria-label={selection === 'stop' ? 'Cancel stop selection' : `Stops (${waypointIds.length})`} aria-haspopup="dialog" aria-expanded={showStops}
              startIcon={<AltRouteRounded />} onClick={() => {
                if (selection === 'stop') setSelection(previousSelection)
                setShowStops(true)
              }} sx={{ ...routeAction, color: waypointIds.length ? 'success.main' : 'text.secondary', borderColor: 'divider' }}>
              {selection === 'stop' ? 'Cancel' : <>Stops (<Box component="span" data-testid={waypointIds.length > 0 ? 'stop-count' : undefined}>{waypointIds.length}</Box>)</>}
            </Button>
            <Button variant="outlined" startIcon={<RestartAltRounded />} onClick={clearRoute}
              sx={{ ...routeAction, color: 'text.secondary', borderColor: 'divider', '&:hover': { color: 'error.main', borderColor: 'error.main' } }}>Clear route</Button>
          </Stack>
        </Box>

        <Box sx={{ gridArea: 'budget', minWidth: 0, containerType: 'inline-size', alignSelf: 'center', textAlign: 'center',
          [portraitDock]: { display: 'grid', justifyItems: 'center' },
          ...(!compact && { display: 'grid', gridTemplateRows: '22px 35.2px 29px auto', alignContent: 'center', justifyItems: 'start',
            alignSelf: 'stretch', textAlign: 'left', pl: 1.5, borderLeft: '1px solid', borderColor: 'divider' }),
        }}>
          <Button aria-label="Budget assumptions" aria-haspopup="dialog" onClick={() => openInfo('mission')} sx={{ minHeight: 22, minWidth: 0, maxWidth: '100%', p: 0, gap: .5, color: 'text.secondary', fontSize: 12, letterSpacing: '.035em', textTransform: 'uppercase', [narrowDock]: { fontSize: 10 }, [portraitDock]: { minHeight: 20 }, [landscapeStyles]: { fontSize: 10 }, ...(!compact && { width: '100%', justifyContent: 'flex-start' }) }}>
            <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{roundTrip ? 'Round-trip budget' : returnOnly ? 'Return-only budget' : 'One-way budget'}</Box><InfoOutlined sx={{ fontSize: 13, flexShrink: 0 }} />
          </Button>
          <Typography component='output' aria-label='Delta-V budget' data-testid={budget ? 'route-total' : undefined} sx={{
            display: 'block', width: '100%', minHeight: 35.2, fontSize: budget ? `min(${compact ? 28 : 34}px, ${100 / budgetTextWidth}cqi)` : 28,
            color: budget ? 'primary.main' : 'text.secondary', lineHeight: '35.2px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontWeight: 700, letterSpacing: '-.025em',
            [phoneStyles]: { minHeight: 30, lineHeight: '30px' },
            [portraitDock]: { width: '100%' },
            '@container (max-width: 170px)': { fontSize: budget ? `min(27px, ${100 / budgetTextWidth}cqi)` : 'min(24px, 16cqi)' },
            [compactBreakdown]: { minHeight: 28, lineHeight: '28px' },
          }}>
            {budget ? budgetText : route ? 'Unavailable' : '—'} <Box component="span" sx={{ fontSize: '.55em', color: 'text.secondary', [portraitDock]: { lineHeight: 1 } }}>{(budget || !route) && 'm/s'}</Box>
          </Typography>
          {!compact && <><Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0, width: '100%' }}>{referenceComparison}</Box>{resultsToggle}</>}
        </Box>
        {!compact && <Box sx={{ gridArea: 'status', minWidth: 0 }}>{statusLine}</Box>}
      </Box>
      {isPhone && statusLine}
    </Box>
  )

  const itineraryIssue = route?.status === 'success' && budget ? undefined
    : status || 'Select an origin and destination to see the maneuvers.'
  const breakdownContent = route?.status === 'success' && budget
    ? <MissionItinerary route={route} budget={budget} packId={pack.id} nodes={nodesById} bodies={bodiesById}
        basisByEdge={basisByEdge} adjustments={adjustments} appliedAerobraking={appliedAerobraking} referenceText={atmosphericComparison} />
    : <Box sx={{ p: 1.5 }}>
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{itineraryIssue}</Typography>
        {needsLinkAllowances && <Button onClick={() => setShowAllowances(true)}>Link allowances</Button>}
      </Box>

  return (
    <>
      <WorkspaceLayout key={pack.id}
        resultsScrollRef={itineraryScroll}
        configuration={{ label: 'configuration', title: 'Configuration', compactTitle: 'Setup', placement: 'dock', pinOnDesktop: true, expandOnMobile: false, content: controls }}
        actions={compact ? missionActions : undefined}
        summary={compact && !isPhone && statusLine}
        collapsedSummary={budget && <Box component="output" aria-label="Delta-V budget" sx={{ fontVariantNumeric: 'tabular-nums', color: 'primary.light' }}>{budgetText} m/s</Box>}
        results={{
          label: 'breakdown', title: 'Maneuver itinerary', id: 'maneuver-breakdown-panel',
          header: <AttachmentEntry host="mission" issue={itineraryIssue} />,
          open: showBreakdown, onChange: setShowBreakdown, replaceConfigurationOnMobile: true, compactTitle: 'Maneuvers',
          content: showBreakdown ? breakdownContent : null, fitContentOnDesktop: true, triggerInDock: true,
          toolbar: showBreakdown && route?.status === 'success' && <MissionItineraryToolbar route={route} basisByEdge={basisByEdge}
            onSources={() => openInfo('sources')} onJump={direction => itineraryScroll.current
              ?.querySelector<HTMLElement>(`[data-itinerary-direction="${direction}"]`)?.focus()} />,
        }}>
        <Box component="main" ref={missionMounted} aria-label="Interactive Delta-V map" sx={{ minHeight: 0, minWidth: 0, overflow: 'hidden', position: 'relative' }}>
          <SpaceBackground />
          <DeltaVMap actions={showRelays || notice ? undefined : actions} key={pack.id} pack={displayPack} mapViewRef={mapViewRef} referencePack={pack} replacement={replacement} startId={startId} endId={endId} waypointIds={waypointIds} focusNodeId={mapFocusNodeId} route={route} adjustments={adjustments} enabledAerobraking={enabledAerobraking} appliedAerobraking={appliedAerobraking} relayPlannerOpen={showRelays} notice={mapNotice} onSelect={selectNode} />
        </Box>
      </WorkspaceLayout>

      <StopsDialog open={showStops} pack={pack} waypointIds={waypointIds} startId={startId} endId={endId} onChange={changeStops} onClose={() => setShowStops(false)} onSelectOnMap={selectStopOnMap} />

      <ConnectionAllowancesDialog open={showAllowances} pack={pack} plan={connectionPlan} onApply={options => { setConnectionPlan(options); setShowAllowances(false) }} onClose={() => setShowAllowances(false)} />

      <AtmosphereDialog open={showAtmosphere} pack={pack} plan={atmosphericPlan} isBuiltIn={!isCustomPack} initialBodyId={atmosphereBodyId} onApply={options => { setAtmosphericPlan(options); setShowAtmosphere(false); setAtmosphereBodyId(null) }} onClose={() => { setShowAtmosphere(false); setAtmosphereBodyId(null) }} />

      {/* Release the About modal before the legacy planner takes focus. */}
      {!showRelays && <EstimateInfoDialog onWelcome={onWelcome} legacyLink={legacyLink} open={showInfo || about} initialSection={about ? 'sources' : infoSection} pack={pack} customPack={isCustomPack} groups={basisGroups} budget={budget} notices={estimateNotices} warning={unavailableInterstellarNotice} defaultReentry={defaultReentry} atmosphericLanding={atmosphericLanding} idealCapture={idealCapture} onClose={() => { setShowInfo(false); closeAbout() }} onExited={onAboutExited} />}
    </>
  )
}
