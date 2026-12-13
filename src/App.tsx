import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Menu, MenuItem, Paper, Popper, Slider, Stack, Tab, Tabs,
  ToggleButton, ToggleButtonGroup, Tooltip, Typography, useMediaQuery,
} from '@mui/material'
import { flushSync } from 'react-dom'
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded'
import RestartAltRounded from '@mui/icons-material/RestartAltRounded'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import CloseRounded from '@mui/icons-material/CloseRounded'
import AltRouteRounded from '@mui/icons-material/AltRouteRounded'
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import ExtensionOutlined from '@mui/icons-material/ExtensionOutlined'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import AirRounded from '@mui/icons-material/AirRounded'
import ParaglidingRounded from '@mui/icons-material/ParaglidingRounded'
import EditOutlined from '@mui/icons-material/EditOutlined'
import SatelliteAltRounded from '@mui/icons-material/SatelliteAltRounded'
import FolderOutlined from '@mui/icons-material/FolderOutlined'
import { paper as planPaper, planAction } from './components/planPresentation'
import SavedPlansDialog from './components/SavedPlansDialog'
import MoreVertRounded from '@mui/icons-material/MoreVertRounded'
import GitHub from '@mui/icons-material/GitHub'
import { defaultMission } from './planning/state'
import { createPlanningStore, type PlanningStore } from './planning/store'
import { useIncomingPlan, type Incoming } from './planning/useIncomingPlan'
import { usePlanningSlice } from './planning/usePlanningSlice'
import { observeWorkingPlan, readInstalledPacks } from './planning/browserWorkingPlan'
import { openWorkingPlanDatabase } from './planning/workingPlanDatabase'
import { createWorkingPlanPersistence, type WorkingPersistence, type WorkingStatus } from './planning/workingPlanPersistence'
import WorkingPlanNotice from './components/WorkingPlanNotice'
import { stockPack } from './data/stock'
import { builtInConfigurations, changeBaseConfiguration, getBasePackId, planetPacks, primaryPlanetPacks } from './data/planetPacks'
import type { PlanetPack } from './types/planner'
import DeltaVMap from './components/DeltaVMap'
import SpaceBackground from './components/SpaceBackground'
import StopsDialog from './components/StopsDialog'
import PlanetPacksDialog from './components/PlanetPacksDialog'
import AtmosphereDialog from './components/AtmosphereDialog'
import RelayPlannerDialog from './components/RelayPlannerDialog'
import ConnectionAllowancesDialog from './components/ConnectionAllowancesDialog'
import EstimateInfoDialog, { type EstimateSection } from './components/EstimateInfoDialog'
import CelestialBodyImage from './components/CelestialBodyImage'
import { atmosphericArrowColors, atmosphericArrowIcon, atmosphericArrowPath } from './components/atmosphericArrowStyle'
import { basisColors, basisShortNames } from './components/estimatePresentation'
import { buildGraph } from './utils/buildGraph'
import { findMissionRoute, type MissionMode } from './utils/mission'
import { calculateBudget } from './utils/budget'
import { saveCustomPacks, validateCustomPackAddition } from './utils/customPacks'
import { applyAtmosphericAssistance, getEnabledAerobraking, reconcileAtmosphericPlan } from './utils/atmosphericAssistance'
import { applyConnectionAllowances } from './utils/connectionAllowances'
import { hasPotentialConnectionRoute } from './utils/connectionAvailability'
import { describeManeuverBasis, summarizeBudgetBasis } from './utils/estimateBasis'
import { referenceParkingStops } from './utils/referenceParking'
import { atmosphericRouteContexts } from './utils/atmosphericContext'
import { deployment } from './build/runtime'
import { COMMNET_PATH, isCommnetPath } from './build/plannerRoutes'
import { syncPlannerMetadata } from './build/syncPlannerMetadata'
import { surfaces } from './theme'
import { phone, phoneStyles, shortLandscape } from './responsive'

const format = new Intl.NumberFormat('en-US')
const breakdownGap = 8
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
const compactHeader = '@media (min-width: 600px) and (max-width: 749px)'
const headerButton = {
  minWidth: 36, minHeight: 38, px: { xs: .5, sm: 1.25 }, gap: .75, fontSize: { xs: 12, sm: 14 }, lineHeight: 1.2, borderRadius: '999px', whiteSpace: 'nowrap',
  color: 'text.secondary', border: '1px solid', borderColor: 'divider',
  '&:hover': { color: 'text.primary', bgcolor: surfaces.control, borderColor: surfaces.controlBorder },
  [phoneStyles]: {
    minWidth: 44, minHeight: 44, borderColor: 'transparent', bgcolor: 'transparent', px: .65, isolation: 'isolate',
    '&::before': { content: '""', position: 'absolute', inset: '5px 0', border: '1px solid', borderColor: 'divider', borderRadius: '999px', pointerEvents: 'none' },
    '&:hover': { borderColor: 'transparent', bgcolor: 'transparent', '&::before': { borderColor: surfaces.controlBorder } },
    '&[data-assistance-state="custom"]::before': { bgcolor: surfaces.selected, zIndex: -1 },
  },
  '@media (max-height: 500px) and (min-width: 600px)': { minHeight: 36 },
  [compactHeader]: { px: .5, gap: .5 },
  [narrowDock]: { px: .375, gap: .25 },
} as const

const routeStatusText = {
  fontSize: 13, lineHeight: 1.3, overflowWrap: 'anywhere',
  [phoneStyles]: { fontSize: 12 },
  '@media (max-height: 500px)': { fontSize: 12, lineHeight: 1.2 },
} as const

const breakdownNavigation = {
  width: 36, height: 36, p: 0, flexShrink: 0,
  [phoneStyles]: { width: 44, height: 44 },
} as const

const routeAction = {
  minWidth: 104, minHeight: 38, px: 1, py: .25, fontSize: 14, fontWeight: 500,
  letterSpacing: 0, borderRadius: 1, whiteSpace: 'nowrap',
  '& .MuiButton-startIcon': { ml: 0, mr: .5, '& > svg': { fontSize: '16px !important' } },
  [landscapeStyles]: { minHeight: 44 },
} as const

export default function App({ planningStore }: { planningStore?: PlanningStore }) {
  const [store] = useState(() => planningStore ?? createPlanningStore({ mission: defaultMission(stockPack, true) }))
  const replacement = useSyncExternalStore(store.subscribe, store.getReplacement)
  const [customPackState, setCustomPackState] = useState(readInstalledPacks)
  const [workingStatus, setWorkingStatus] = useState<WorkingStatus>(planningStore ? { kind: 'ready' } : { kind: 'loading' })
  const packsRef = useRef(customPackState)
  const persistenceRef = useRef<ReturnType<typeof createWorkingPlanPersistence> | null>(null)

  const { incoming, begin, pending, unsaved, acknowledge } = useIncomingPlan(store, persistenceRef, packsRef)

  const changeCustomPacks = useCallback((value: ReturnType<typeof readInstalledPacks>) => {
    packsRef.current = value
    setCustomPackState(value)
    persistenceRef.current?.packsChanged()
  }, [])

  useEffect(() => {
    if (planningStore) return
    const persistence = createWorkingPlanPersistence({
      store,
      open: () => openWorkingPlanDatabase(window.indexedDB),
      activePack: id => packsRef.current.packs.find(pack => pack.id === id),
      installedPack: id => readInstalledPacks().packs.find(pack => pack.id === id),
      apply: (state, pack) => {
        const { packs, warning } = packsRef.current
        if (!pack || packs.includes(pack)) {
          store.replace(state)
          return
        }
        const next = { packs: [...packs.filter(existing => existing.id !== pack.id), pack], warning }
        packsRef.current = next
        flushSync(() => {
          setCustomPackState(next)
          store.replace(state)
        })
      },
      onStatus: status => setWorkingStatus(previous => previous.kind === 'saved' && status.kind === 'saved' ? previous : status),
      onSaved: revision => observer.notify(revision),
    })
    const observer = observeWorkingPlan(persistence)
    persistenceRef.current = persistence
    persistence.preview(!!pending.current.input)
    void persistence.start()
    return () => {
      persistenceRef.current = null
      observer.close()
      persistence.close()
    }
  }, [store, planningStore, pending])

  if (workingStatus.kind === 'loading') {
    return <Typography role="status" sx={{ p: 2, color: 'text.secondary' }}>Opening the planner…</Typography>
  }
  const notice = !incoming && (workingStatus.kind === 'warning' || workingStatus.kind === 'recovery' || workingStatus.kind === 'conflict')
    ? <WorkingPlanNotice status={workingStatus}
      onLoad={() => { void persistenceRef.current?.load() }}
      onKeep={() => persistenceRef.current?.keep()}
      onRetry={() => { void persistenceRef.current?.retry() }} />
    : undefined
  return <>
    <PlanningWorkspace key={replacement} incoming={incoming} onImport={begin} getPersistence={() => persistenceRef.current} store={store} customPackState={customPackState} setCustomPackState={changeCustomPacks} notice={notice} />
    {unsaved && <Dialog open maxWidth="xs" sx={planPaper} aria-labelledby="unsaved-plan">
      <DialogTitle id="unsaved-plan">Loaded in this tab only</DialogTitle>
      <DialogContent>Local saving did not complete. Keep {typeof unsaved === 'string' ? 'a copy of the address before closing this message' : 'the JSON file'} for recovery. Review the local save warning before refreshing.</DialogContent>
      <DialogActions><Button size="small" sx={planAction} onClick={acknowledge}>Continue in this tab</Button></DialogActions>
    </Dialog>}
  </>
}

function PlanningWorkspace({ incoming, onImport, getPersistence, store, customPackState, setCustomPackState, notice }: {
  incoming?: Incoming
  onImport: (file: File) => void
  getPersistence: () => WorkingPersistence | null
  store: PlanningStore
  customPackState: ReturnType<typeof readInstalledPacks>
  setCustomPackState: (value: ReturnType<typeof readInstalledPacks>) => void
  notice?: ReactNode
}) {
  const [mission, fields, updateMission] = usePlanningSlice(store, 'mission', () => defaultMission(stockPack, true))
  const { packId, connectionPlan, atmosphericPlan, startId, endId, waypointIds, redundancy, missionMode } = mission
  const { connectionPlan: setConnectionPlan, atmosphericPlan: setAtmosphericPlan,
    startId: setStartId, endId: setEndId, waypointIds: setWaypointIds, redundancy: setRedundancy, missionMode: setMissionMode } = fields
  const compactDetails = useMediaQuery('(max-width: 699px), (max-height: 750px)')
  const phoneBreakdown = useMediaQuery(phone)
  const shortBreakdown = useMediaQuery('(min-width: 600px) and (max-height: 500px)')
  const customPacks = customPackState.packs
  const availablePacks = useMemo(() => [...planetPacks, ...customPacks], [customPacks])
  const pack = availablePacks.find(candidate => candidate.id === packId) ?? stockPack
  const isCustomPack = customPacks.some(candidate => candidate.id === pack.id)
  const activeConfiguration = builtInConfigurations.find(configuration => configuration.pack.id === pack.id)
  const activeAddons = activeConfiguration?.addons ?? []
  const [plans, setPlans] = useState<WorkingPersistence | null>(null)
  const openPlans = () => setPlans(getPersistence())
  const [showPacks, setShowPacks] = useState(false)
  const [showAtmosphere, setShowAtmosphere] = useState(false)
  const [atmosphereBodyId, setAtmosphereBodyId] = useState<string | null>(null)
  const [showRelays, setShowRelays] = useState(() => isCommnetPath(window.location.pathname))
  const tabHint = showRelays ? history.state?.kspRelayTab : undefined
  const initialRelayTab = tabHint === 'network' || tabHint === 'signals' ? tabHint : undefined
  const [deferRelay, setDeferRelay] = useState(!!incoming)
  if (deferRelay && !incoming) setDeferRelay(false)
  const planController = plans ?? (incoming && getPersistence())
  const relayClosing = useRef(false)
  const relayLauncher = useRef<HTMLAnchorElement>(null)
  const [showAllowances, setShowAllowances] = useState(false)
  const [mapFocusNodeId, setMapFocusNodeId] = useState<string | null>(null)
  const hasAtmosphericOptions = atmosphericPlan.some(option => option.capture || option.landing)
  const kerbinReentryEnabled = atmosphericPlan.some(option => option.landing && option.landingPreset === 'kerbin-reentry')
  const assistanceState = !hasAtmosphericOptions ? 'off' : atmosphericPlan.some(option => option.capture || option.landing && !option.landingPreset) ? 'custom' : 'default'
  const referenceGraph = useMemo(() => buildGraph(pack), [pack])
  const { graph: allowanceGraph, edges: allowanceEdges } = useMemo(() => applyConnectionAllowances(referenceGraph, pack, connectionPlan), [referenceGraph, pack, connectionPlan])
  const displayPack = useMemo(() => allowanceEdges.length ? { ...pack, maneuvers: [...pack.maneuvers, ...allowanceEdges] } : pack, [pack, allowanceEdges])
  const { graph, adjustments } = useMemo(() => applyAtmosphericAssistance(allowanceGraph, pack, atmosphericPlan), [allowanceGraph, pack, atmosphericPlan])
  const nodesById = useMemo(() => new Map(pack.nodes.map(node => [node.id, node])), [pack])
  const bodiesById = useMemo(() => new Map(pack.bodies.map(body => [body.id, body])), [pack])
  const [selection, setSelection] = useState<'start' | 'end' | 'stop'>(() => startId !== null && endId === null ? 'end' : 'start')
  const previousSelection = useRef<'start' | 'end'>('start')
  const [showStops, setShowStops] = useState(false)
  const roundTrip = missionMode === 'round-trip'
  const returnOnly = missionMode === 'return-only'
  const [breakdownLeg, setBreakdownLeg] = useState<'outbound' | 'return'>('outbound')
  const [breakdownStage, setBreakdownStage] = useState(0)
  const [breakdownPage, setBreakdownPage] = useState(0)
  const [breakdown, setBreakdown] = useState<'closed' | 'open' | 'selecting-endpoint'>('closed')
  const showBreakdown = breakdown === 'open'
  const [more, setMore] = useState<HTMLElement | null>(null)
  const [showInfo, setShowInfo] = useState(false)
  const [infoSection, setInfoSection] = useState<EstimateSection>('sources')
  const header = useRef<HTMLElement>(null)
  const [breakdownAnchor, setBreakdownAnchor] = useState<HTMLDivElement | null>(null)
  const breakdownToggle = useRef<HTMLButtonElement>(null)
  const [breakdownPanel, setBreakdownPanel] = useState<HTMLDivElement | null>(null)
  const maneuverList = useRef<HTMLOListElement>(null)
  const maneuverPager = useRef<HTMLDivElement>(null)
  const [fittedManeuvers, setFittedManeuvers] = useState(Infinity)
  const breakdownPosition = useMemo(() => breakdownAnchor ? {
    contextElement: breakdownAnchor,
    getBoundingClientRect: () => {
      const dock = breakdownAnchor.getBoundingClientRect()
      const toggle = breakdownToggle.current?.getBoundingClientRect()
      return new DOMRect(toggle?.x ?? dock.x, dock.y, toggle?.width ?? dock.width, 0)
    },
  } : null, [breakdownAnchor])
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
    ? `${atmosphericDifference > 0 ? '+' : ''}${format.format(atmosphericDifference)} m/s vs reference · ${format.format(referenceRoute.totalDeltaV)} m/s reference budget, before reserve.` : null
  const showingReturn = returnOnly || roundTrip && breakdownLeg === 'return'
  const activeJourney = route?.status === 'success'
    ? showingReturn ? route.returnRoute : route.outbound
    : null
  const stages = route?.status === 'success' ? showingReturn ? route.returnStages : route.outboundStages : []
  const stageIndex = Math.min(breakdownStage, Math.max(0, stages.length - 1))
  const activeLeg = stages[stageIndex] ?? activeJourney
  const maneuverCount = activeLeg?.legs.length ?? 0
  const pageLimit = compactDetails || isCustomPack || maneuverCount > 17 ? 8 : maneuverCount || 1
  const pagerHeight = phoneBreakdown ? 45 : 37
  const pageSize = Math.min(pageLimit, fittedManeuvers)
  const pageCount = Math.ceil(maneuverCount / pageSize)
  useLayoutEffect(() => {
    const panel = breakdownPanel
    const list = maneuverList.current
    if (!showBreakdown || !panel || !list || !breakdownAnchor) return
    const fitPage = () => {
      const rowHeight = list.firstElementChild?.getBoundingClientRect().height
      if (!rowHeight) return
      const headerBottom = header.current?.getBoundingClientRect().bottom ?? 0
      const available = breakdownAnchor.getBoundingClientRect().top - headerBottom - 2 * breakdownGap
      const columns = getComputedStyle(list).display === 'grid' ? 2 : 1
      const panelBorder = panel.offsetHeight - panel.clientHeight
      const chromeHeight = panel.scrollHeight + panelBorder - list.offsetHeight - (maneuverPager.current?.offsetHeight ?? 0)
      const listRoom = available - chromeHeight
      // Account for the pager only if the complete journey cannot fit on one page.
      const needsPager = maneuverCount > pageLimit || Math.ceil(maneuverCount / columns) * rowHeight > listRoom
      const fittedRows = Math.floor((listRoom - (needsPager ? pagerHeight : 0) - 1) / rowHeight)
      setFittedManeuvers(Math.max(1, fittedRows * columns))
    }
    const observer = new ResizeObserver(fitPage)
    observer.observe(panel)
    observer.observe(list)
    observer.observe(breakdownAnchor)
    window.addEventListener('resize', fitPage)
    fitPage()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fitPage)
    }
  }, [showBreakdown, breakdownPanel, breakdownAnchor, activeLeg, maneuverCount, pageLimit, pagerHeight])
  const pageIndex = Math.min(breakdownPage, Math.max(0, pageCount - 1))
  const pageStart = pageIndex * pageSize
  const visibleManeuvers = activeLeg?.legs.slice(pageStart, pageStart + pageSize) ?? []
  const activeStart = activeLeg?.nodeIds[0]
  const activeEnd = activeLeg?.nodeIds.at(-1)
  const startColor = activeStart === endId ? 'secondary.main' : activeStart === startId ? 'primary.main' : '#92d5c6'
  const endColor = activeEnd === endId ? 'secondary.main' : activeEnd === startId ? 'primary.main' : '#92d5c6'
  const budget = route?.status === 'success' ? calculateBudget(route.totalDeltaV, redundancy) : null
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

  const prepareRelays = useCallback(() => {
    if (selection === 'stop') setSelection(previousSelection.current)
    setShowStops(false)
    setShowPacks(false)
    setBreakdown('closed')
    setShowAtmosphere(false)
    setShowInfo(false)
    setShowAllowances(false)
  }, [selection, setShowStops, setShowPacks, setShowAtmosphere, setShowInfo, setShowAllowances])

  useEffect(() => {
    const onPopState = () => {
      relayClosing.current = false
      setPlans(null)
      const open = isCommnetPath(window.location.pathname)
      if (open) prepareRelays()
      setShowRelays(open)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [prepareRelays])

  useEffect(() => {
    syncPlannerMetadata(document, showRelays, deployment.isPreview)
  }, [showRelays])

  function openRelays() {
    if (relayClosing.current) return
    prepareRelays()
    if (!isCommnetPath(window.location.pathname)) {
      window.history.pushState({ kspCommnetEntry: true }, '', COMMNET_PATH + location.search + location.hash)
    }
    setShowRelays(true)
  }

  function closeRelays() {
    if (relayClosing.current) return
    if (isCommnetPath(window.location.pathname)) {
      if (window.history.state?.kspCommnetEntry === true && window.history.length > 1) {
        // This entry was opened from the map: go back rather than create a history loop.
        relayClosing.current = true
        window.history.back()
        return
      }
      // A direct link has no known previous map entry; never navigate off-site on close.
      window.history.replaceState(history.state, '', '/' + location.search + location.hash)
    }
    setShowRelays(false)
  }

  function restoreRelayFocus() {
    // MUI restores the opener normally. After the exit transition, provide a
    // target for direct entry or when a departing overlay owned the focus.
    queueMicrotask(() => {
      const launcher = relayLauncher.current
      const focused = document.activeElement
      if (isCommnetPath(window.location.pathname) || !launcher || launcher.closest('[aria-hidden="true"]')) return
      if (!focused || focused === document.body || focused.closest('[aria-hidden="true"]')) launcher.focus()
    })
  }

  function openInfo(section: EstimateSection) {
    setInfoSection(section)
    setBreakdown('closed')
    setShowInfo(true)
  }

  function openAtmosphere(bodyId: string | null = primaryAtmosphericContext?.body.id ?? null) {
    if (selection === 'stop') setSelection(previousSelection.current)
    setAtmosphereBodyId(bodyId)
    setShowStops(false)
    setShowPacks(false)
    setBreakdown('closed')
    setShowInfo(false)
    setShowAtmosphere(true)
  }

  useEffect(() => {
    if (breakdown === 'closed' && selection !== 'stop') return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (selection === 'stop') {
          setSelection(previousSelection.current)
          setShowStops(true)
        } else {
          setBreakdown(breakdown === 'selecting-endpoint' ? 'open' : 'closed')
          breakdownToggle.current?.focus()
        }
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [breakdown, selection])

  function resetDetails() {
    setBreakdownLeg('outbound')
    setBreakdownStage(0)
    setBreakdownPage(0)
  }

  function changeStops(ids: string[]) {
    if (ids.length > waypointIds.length) setMapFocusNodeId(ids.at(-1) ?? null)
    setWaypointIds(ids)
    resetDetails()
  }

  function selectStopOnMap() {
    if (waypointIds.length >= 4) return
    if (selection !== 'stop') previousSelection.current = selection
    setSelection('stop')
    setShowStops(false)
    setBreakdown('closed')
  }

  function selectNode(id: string) {
    setMapFocusNodeId(id)
    resetDetails()
    if (selection === 'stop') {
      setWaypointIds(ids => ids.length < 4 ? [...ids, id] : ids)
      setSelection(previousSelection.current)
      setShowStops(true)
      return
    }
    if (breakdown === 'selecting-endpoint') setBreakdown('open')
    if (selection === 'start') {
      setStartId(id)
      setSelection('end')
    } else setEndId(id)
  }

  function changePack(id: string) {
    const nextPack = availablePacks.find(candidate => candidate.id === id)
    if (!nextPack || id === packId) return
    const available = new Set(nextPack.nodes.map(node => node.id))
    const nextStart = startId !== null && available.has(startId) ? startId : null
    const nextEnd = endId !== null && available.has(endId) ? endId : null
    setMapFocusNodeId(nextEnd ?? nextStart)
    const currentConnections = new Map((pack.unpricedConnections ?? []).map(connection => [connection.id, connection]))
    const compatibleConnections = new Set((nextPack.unpricedConnections ?? []).filter(connection => {
      const previous = currentConnections.get(connection.id)
      return previous?.from === connection.from && previous.to === connection.to
        && previous.forwardKind === connection.forwardKind && previous.reverseKind === connection.reverseKind
    }).map(connection => connection.id))
    store.switchPack({
      ...mission, packId: id, startId: nextStart, endId: nextEnd,
      waypointIds: waypointIds.filter(nodeId => available.has(nodeId)),
      connectionPlan: connectionPlan.filter(option => compatibleConnections.has(option.connectionId)),
      atmosphericPlan: reconcileAtmosphericPlan(nextPack, atmosphericPlan, !customPacks.some(candidate => candidate.id === nextPack.id)),
    })
    setSelection(nextStart === null ? 'start' : nextEnd === null || selection === 'stop' ? 'end' : selection)
    setShowStops(false)
    setBreakdown('closed')
    setShowAtmosphere(false)
    closeRelays()
    setShowAllowances(false)
    resetDetails()
  }

  function storeCustomPacks(packs: PlanetPack[]) {
    let warning: string | null
    try { warning = saveCustomPacks(window.localStorage, packs) }
    catch { warning = 'Browser storage is unavailable. Imported packs will work for this session; export a copy to keep them.' }
    setCustomPackState(warning ? { packs, warning } : readInstalledPacks())
  }

  function importPack(candidate: PlanetPack): string | null {
    const error = validateCustomPackAddition(candidate, customPacks)
    if (error) return error
    storeCustomPacks([...customPacks, candidate])
    return null
  }

  function removePack(id: string) {
    if (id === pack.id) changePack(stockPack.id)
    storeCustomPacks(customPacks.filter(candidate => candidate.id !== id))
  }

  function clearRoute() {
    updateMission(previous => ({ ...previous, startId: null, endId: null, waypointIds: [] }))
    setMapFocusNodeId(null)
    setSelection('start')
    setShowStops(false)
    resetDetails()
    setBreakdown('closed')
  }

  const routeFeatures = [
    ...(hasLayover ? [layoverSummary]
      : directTransferCount > 0 ? [`${directTransferCount} ${isCustomPack ? 'pack-supplied' : 'calculated'} direct transfer${directTransferCount === 1 ? '' : 's'}`] : []),
    ...(usesLinkAllowances ? ['Includes your link allowances'] : []),
  ]
  const status = selection === 'stop' ? `Select stop ${waypointIds.length + 1} on the map. Escape cancels.`
    : unavailableInterstellarNotice ?? (needsLinkAllowances ? 'Some connections need a Delta-V estimate.'
      : route?.status === 'invalid' || route?.status === 'unreachable' ? route.message
        : route?.status === 'success' && route.legs.length === 0 ? 'No maneuvers required.'
          : route?.status === 'success'
            ? routeFeatures.join(' · ')
            : '')

  const legNavigation = activeLeg && stages.length > 1 && <Stack direction="row" sx={{ alignItems: 'center', px: shortBreakdown ? 0 : 1.5, gap: .5, borderBottom: shortBreakdown ? 0 : '1px solid', borderColor: 'divider' }}>
    <IconButton aria-label="Previous stage" disabled={stageIndex === 0} onClick={() => { setBreakdownStage(stageIndex - 1); setBreakdownPage(0) }} sx={breakdownNavigation}><ChevronLeftRounded sx={{ fontSize: 22 }} /></IconButton>
    <Typography component="output" data-testid="stage-position" aria-live="polite" sx={{ fontSize: 13, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>Leg {stageIndex + 1} of {stages.length}</Typography>
    <IconButton aria-label="Next stage" disabled={stageIndex === stages.length - 1} onClick={() => { setBreakdownStage(stageIndex + 1); setBreakdownPage(0) }} sx={breakdownNavigation}><ChevronRightRounded sx={{ fontSize: 22 }} /></IconButton>
    <Typography component="output" data-testid="stage-total" sx={{ ml: 'auto', color: 'text.secondary', fontSize: 13, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{format.format(activeLeg.totalDeltaV)} m/s</Typography>
  </Stack>

  const tripTabsInHeader = shortBreakdown && stages.length === 1
  const tripTabs = roundTrip && <Box sx={{ display: 'flex', alignItems: 'center', borderBottom: tripTabsInHeader ? 0 : '1px solid', borderColor: 'divider' }}>
    <Tabs aria-label="Trip leg" value={breakdownLeg} onChange={(_, value: 'outbound' | 'return') => { setBreakdownLeg(value); setBreakdownStage(0); setBreakdownPage(0) }} sx={{ minHeight: 36, flex: 1, '& .MuiTab-root': { minHeight: 36, minWidth: 72, py: .25, px: 1.25, fontSize: 13, textTransform: 'none', [phoneStyles]: { minHeight: 44 } } }}>
      <Tab id="outbound-trip-tab" aria-controls="trip-breakdown-panel" value="outbound" label="Outbound" />
      <Tab id="return-trip-tab" aria-controls="trip-breakdown-panel" value="return" label="Return" />
    </Tabs>
    <Typography data-testid="leg-total" sx={{ px: 1.5, fontSize: 13, whiteSpace: 'nowrap', color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{format.format(activeJourney?.totalDeltaV ?? 0)} m/s</Typography>
  </Box>

  const mapNotice = !showRelays && notice
  const mapRows = `${mapNotice ? 'auto ' : ''}minmax(0, 1fr) auto`
  return (
    <Box sx={{ width: '100%', height: '100dvh', display: 'grid', gridTemplateRows: `52px ${mapRows}`, overflow: 'hidden', '@media (max-height: 500px)': { gridTemplateRows: `42px ${mapRows}` },
      [phoneStyles]: { gridTemplateRows: `48px ${mapRows}` },
      [landscapeStyles]: { gridTemplateRows: `40px ${mapRows}` },
      pt: 'env(safe-area-inset-top)', pb: 'env(safe-area-inset-bottom)',
      pl: 'env(safe-area-inset-left)', pr: 'env(safe-area-inset-right)' }}>
      <Box component="header" ref={header} sx={{ minWidth: 0, borderBottom: '1px solid', borderColor: 'divider', bgcolor: surfaces.header }}>
        <Box sx={{ width: '100%', maxWidth: 1800, height: '100%', mx: 'auto', minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: { xs: 1.25, sm: 2.5 }, gap: 1, [compactHeader]: { px: 1 }, [phoneStyles]: { px: .75, gap: .5 } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: { xs: 0, sm: 'max-content' }, flex: '1 1 auto',
          [phoneStyles]: { '& > :not(style) ~ :not(style)': { ml: 0 } },
        }}>
          <Box component="img" src="/favicon.svg" alt="" width={21} height={21} sx={{ flexShrink: 0, [phoneStyles]: { display: 'none' } }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h1" sx={{ minWidth: 0, fontWeight: 700, fontSize: { xs: 14, sm: 18 }, letterSpacing: '-.015em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              [landscapeStyles]: { fontSize: 15 }, [phoneStyles]: { whiteSpace: 'normal', lineHeight: 1.15, fontSize: 13 } }}><Box component="span" sx={{ whiteSpace: 'nowrap' }}>KSP DeltaV</Box> Planner</Typography>
            {deployment.isPreview && <Typography component="span" data-testid="preview-build-badge" sx={{ display: 'block', fontSize: 10, lineHeight: 1.1, color: '#e7bd7b', whiteSpace: 'nowrap' }}>Preview · PR #{deployment.previewPRNumber}</Typography>}
          </Box>
        </Stack>
        <Stack direction="row" spacing={{ xs: .5, sm: 1 }} sx={{
          alignItems: 'center', minWidth: 0, '& > :not(.MuiTypography-root)': { flexShrink: 0 },
          [compactHeader]: { '& > :not(style) ~ :not(style)': { ml: .5 } },
          [phoneStyles]: { flexShrink: 0, '& > :not(style) ~ :not(style)': { ml: .25 } },
        }}>
          <Box role="note" aria-label="Aerobraking legend" aria-description="White arrows mark available atmospheric braking. Neon green arrows mark assistance enabled in Landing & Capture. The maneuver breakdown identifies assistance used by the mission.">
            <Tooltip describeChild title={
              <Box>
                Configure landing and atmospheric capture.
                <Stack direction="row" useFlexGap sx={{ gap: 1.5, flexWrap: 'wrap', mt: .5 }}>
                  {(['available', 'enabled'] as const).map(state => <Box key={state} component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: .5 }}>
                    <svg {...atmosphericArrowIcon} role="img" aria-label={state === 'available' ? 'White arrow' : 'Neon green arrow'}>
                      <path d={atmosphericArrowPath()} fill={atmosphericArrowColors[state]} />
                    </svg>
                    <span>{state === 'available' ? 'Available' : 'Enabled'}</span>
                  </Box>)}
                </Stack>
              </Box>
            }>
              <Button aria-label="Landing & Capture" aria-description="Configure landing and atmospheric capture. White arrows mark available assistance. Neon green arrows mark enabled assistance." aria-haspopup="dialog" aria-expanded={showAtmosphere} data-assistance-state={assistanceState} onClick={() => openAtmosphere()} sx={{ ...headerButton, color: assistanceState === 'custom' ? 'primary.light' : 'text.primary', bgcolor: assistanceState === 'custom' ? surfaces.selected : undefined }}>
                <ParaglidingRounded sx={{ fontSize: 18 }} />
                <Box component="span">
                  <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>Landing &amp; Capture</Box>
                  <Box component="span" sx={{ display: 'inline', '@media (max-width: 389px)': { display: 'none' }, '@media (min-width: 900px)': { display: 'none' } }}>Landing</Box>
                </Box>
                <Box component="span" sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: assistanceState === 'custom' ? '#73c8fa' : assistanceState === 'default' ? '#92d5c6' : '#7c899f', flexShrink: 0, [phoneStyles]: { width: 4, height: 4 } }} />
                <Box component="span" sx={{ display: 'none', '@media (min-width: 1100px)': { display: 'inline' }, fontSize: 12, color: 'text.secondary' }}>{assistanceState === 'default' ? 'Default' : assistanceState === 'custom' ? 'Custom' : 'Reference'}</Box>
                <ExpandMoreRounded sx={{ fontSize: 14, [compactHeader]: { display: 'none' }, [phoneStyles]: { display: 'none' } }} />
              </Button>
            </Tooltip>
          </Box>
          <Tooltip disableInteractive title="Manage &amp; Share plans">
            <Button id="map-plans" aria-label="Plans" aria-haspopup="dialog" onClick={openPlans} sx={headerButton}>
              <FolderOutlined sx={{ fontSize: 18 }} />
              <Box component="span" sx={{ display: { xs: 'none', md: 'inline' }, '@media (min-width: 360px) and (max-width: 599px)': { display: 'inline' } }}>Plans</Box>
            </Button>
          </Tooltip>
          <Tooltip disableInteractive title="Plan relay networks and CommNet links">
            <Button component="a" ref={relayLauncher} href={COMMNET_PATH} role="button" aria-label="CommNet relay planner" aria-haspopup="dialog" aria-expanded={showRelays}
              onClick={event => {
                if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                event.preventDefault()
                openRelays()
              }}
              onKeyDown={event => { if (event.key === ' ') event.preventDefault() }}
              onKeyUp={event => { if (event.key === ' ') { event.preventDefault(); openRelays() } }}
              sx={{ ...headerButton, color: 'primary.main' }}>
              <SatelliteAltRounded sx={{ fontSize: 18 }} />
              <Box component="span" sx={{ '@media (max-width: 389px)': { display: 'none' } }}>Relays</Box>
            </Button>
          </Tooltip>
          {phoneBreakdown ? <>
            <IconButton aria-label="More options" aria-haspopup="menu" aria-expanded={!!more} aria-controls={more ? 'header-options' : undefined}
              onClick={event => setMore(event.currentTarget)} sx={{ width: 44, height: 44 }}><MoreVertRounded /></IconButton>
            <Menu anchorEl={more} open={!!more} onClose={() => setMore(null)}
              slotProps={{ list: { id: 'header-options', 'aria-label': 'More options', sx: { '& .MuiMenuItem-root': { minHeight: 44, gap: 1.25, fontSize: 14 } } } }}>
              <MenuItem onClick={() => { setMore(null); openInfo('sources') }}><InfoOutlined fontSize="small" />About</MenuItem>
              <MenuItem component="a" href="https://github.com/AntonioToni/ksp-deltav" target="_blank" rel="noopener noreferrer"
                aria-label="GitHub project (opens in a new tab)" onClick={() => setMore(null)}><GitHub fontSize="small" />GitHub</MenuItem>
            </Menu>
          </> : <>
            <Tooltip disableInteractive title="GitHub project (opens in a new tab)">
              <Button component="a" href="https://github.com/AntonioToni/ksp-deltav" target="_blank" rel="noopener noreferrer" aria-label="GitHub project (opens in a new tab)" sx={{ ...headerButton }}>
                <GitHub sx={{ fontSize: 18 }} />
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>GitHub</Box>
              </Button>
            </Tooltip>
            <Typography variant="caption" color="text.secondary" aria-description={pack.name} title={pack.name} sx={{
              display: { xs: 'none', sm: 'block' }, flexShrink: 1, minWidth: 0,
              fontSize: { sm: 13, md: 14 }, fontWeight: 500, maxWidth: { sm: 140, md: 210 },
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>{pack.shortName ?? pack.name} - KSP 1</Typography>
            <Tooltip disableInteractive title="About these estimates"><IconButton aria-label="Model assumptions and data sources" size="small" sx={{ width: 38, height: 38, [phoneStyles]: { width: 44, height: 44 } }} onClick={() => openInfo('sources')}><InfoOutlined sx={{ fontSize: 21, [landscapeStyles]: { fontSize: 20 } }} /></IconButton></Tooltip>
          </>}
        </Stack>
        </Box>
      </Box>

      {mapNotice && <Box sx={{ maxHeight: '30dvh', overflow: 'auto', mx: 'auto', width: 'min(100%, 640px)' }}>{mapNotice}</Box>}
      <Box component="main" aria-label="Interactive Delta-V map" sx={{ minHeight: 0, minWidth: 0, overflow: 'hidden', position: 'relative' }}>
        <SpaceBackground />
        <DeltaVMap key={pack.id} pack={displayPack} startId={startId} endId={endId} waypointIds={waypointIds} focusNodeId={mapFocusNodeId} route={route} adjustments={adjustments} enabledAerobraking={enabledAerobraking} appliedAerobraking={appliedAerobraking} relayPlannerOpen={showRelays} onSelect={selectNode} />
      </Box>

      <Box component="footer" sx={{ bgcolor: 'background.paper', borderTop: '1px solid', borderColor: 'divider', minWidth: 0 }}>
        <Box ref={setBreakdownAnchor} sx={{ width: '100%', maxWidth: 1800, minWidth: 0, mx: 'auto' }}>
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
            px: desktopDockInset, pb: .125,
          },
          [compactBreakdown]: { pt: .25, pb: .125, rowGap: .5 },
          '@media (max-height: 500px)': { pt: .25, columnGap: 1.5 },
          [portraitDock]: { rowGap: .625, pt: .25, pb: .375, gridTemplateRows: 'auto auto auto',
            gridTemplateAreas: '"selectors selectors" "mission mission" "options budget"' },
        }}>
          <Box sx={{ gridArea: 'selectors', display: 'grid', gridTemplateColumns: 'minmax(0, .78fr) minmax(0, 1fr)', gap: { xs: .75, sm: 1.5 }, width: '100%', maxWidth: 560, minWidth: 0, [phoneStyles]: { gridTemplateColumns: 'minmax(144px, .9fr) minmax(0, 1fr)' }, [desktopDock]: { alignSelf: 'end' } }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography aria-description={pack.name} sx={{ mb: .375, fontSize: 12, lineHeight: 1.15, color: 'text.secondary', letterSpacing: '.06em', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', '@media (max-height: 500px)': { display: 'none' } }}>{isCustomPack ? `System · ${pack.shortName ?? pack.name}` : activeAddons.length ? `System · + ${activeAddons.join(', ')}` : 'System'}</Typography>
              <ToggleButtonGroup exclusive aria-label="Planet pack" value={isCustomPack ? 'custom' : getBasePackId(pack.id)} onChange={(_, value: string | null) => { if (value !== null && value !== 'custom') changePack(changeBaseConfiguration(pack.id, value)) }} sx={selectorGroupStyles}>
                {primaryPlanetPacks.map(candidate => <Tooltip key={candidate.id} describeChild placement="top" disableInteractive title={<span>{candidate.name}</span>}>
                  <ToggleButton value={candidate.id}>{candidate.shortName ?? candidate.name}</ToggleButton>
                </Tooltip>)}
                <Tooltip describeChild placement="top" disableInteractive title={<span>Custom planet packs & add-ons</span>}>
                  <ToggleButton value="custom" aria-label="Custom planet packs & add-ons" aria-haspopup="dialog" aria-expanded={showPacks} onClick={() => {
                    if (selection === 'stop') setSelection(previousSelection.current)
                    setShowStops(false)
                    setBreakdown('closed')
                    setShowPacks(true)
                  }} sx={{ flex: '0 0 36px !important', [phoneStyles]: { flex: '0 0 44px !important' } }}><ExtensionOutlined sx={{ fontSize: 17 }} /></ToggleButton>
                </Tooltip>
              </ToggleButtonGroup>
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ mb: .375, fontSize: 12, lineHeight: 1.15, color: 'text.secondary', letterSpacing: '.06em', textTransform: 'uppercase', '@media (max-height: 500px)': { display: 'none' } }}>Trip</Typography>
              <ToggleButtonGroup exclusive fullWidth aria-label="Mission mode" value={missionMode} onChange={(_, value: MissionMode | null) => { if (value !== null) { setMissionMode(value); resetDetails() } }} sx={{ ...selectorGroupStyles, '@media (max-width: 1199px)': { '& [aria-hidden]': { display: 'none' }, '& .MuiToggleButton-root': { gap: 0 } }, '@media (max-width: 359px)': { '& .MuiToggleButton-root': { fontSize: 12 } } }}>
              <ToggleButton value="one-way"><Box component="span" aria-hidden="true" sx={{ fontSize: 17, lineHeight: 1 }}>→</Box>One way</ToggleButton>
              <ToggleButton value="round-trip"><Box component="span" aria-hidden="true" sx={{ fontSize: 17, lineHeight: 1 }}>⇄</Box>Round trip</ToggleButton>
              <ToggleButton value="return-only"><Box component="span" aria-hidden="true" sx={{ fontSize: 17, lineHeight: 1 }}>←</Box>Return only</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          </Box>
          <Box sx={{ gridArea: 'mission', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 30px minmax(0, 1fr)', gap: .5, alignItems: 'center', minWidth: 0, [phoneStyles]: { gridTemplateColumns: 'minmax(0, 1fr) 44px minmax(0, 1fr)' } }}>
            {(['start', 'end'] as const).map((endpoint, index) => {
              const nodeId = endpoint === 'start' ? startId : endId
              const node = nodeId ? nodesById.get(nodeId) : undefined
              const body = node ? bodiesById.get(node.bodyId) : undefined
              const color = endpoint === 'start' ? 'primary' : 'secondary'
              const label = endpoint === 'start' ? 'Origin' : 'Destination'
              const active = selection === endpoint
              return <Box key={endpoint} sx={{ gridColumn: index === 0 ? 1 : 3, gridRow: 1, minWidth: 0 }}>
                <Tooltip describeChild placement="top" disableInteractive title={node ? <span>{node.label}</span> : ''}>
                  <Button fullWidth variant="outlined" color={color} aria-label={`Choose ${label.toLowerCase()}`} aria-describedby={`${endpoint}-state`} aria-pressed={selection === endpoint} onClick={() => {
                    setSelection(endpoint)
                    // On phones the open panel can cover the endpoint the user needs to pick.
                    if (phoneBreakdown && showBreakdown) setBreakdown('selecting-endpoint')
                  }} sx={{
                    px: 1, py: .75, gap: .75, minHeight: 44, justifyContent: 'flex-start', textAlign: 'left', borderRadius: 1.25, overflow: 'hidden',
                    [portraitDock]: { py: .5 },
                    [tightEndpoint]: { px: .5 },
                    [compactDesktopDock]: { gap: .5, pr: .75 },
                    borderColor: active ? `${color}.main` : 'divider',
                    bgcolor: active ? surfaces.selected : surfaces.inset,
                  }}>
                    {body && <Box component="span" sx={{
                      display: 'inline-flex', flexShrink: 0,
                      [desktopDock]: { '--body-image-size': '36px' },
                      [compactDesktopDock]: { '--body-image-size': '28px' },
                      [tightEndpoint]: {
                        position: 'absolute', left: 4, bottom: 2, width: 24, height: 24,
                        alignItems: 'center', justifyContent: 'center',
                      },
                    }}><CelestialBodyImage packId={pack.id} body={body} /></Box>}
                    <Box component="span" sx={{ minWidth: 0, flex: 1 }}>
                      <Typography component="span" sx={{ display: 'block', fontSize: 12, letterSpacing: '.045em', textTransform: 'uppercase', lineHeight: 1.2, opacity: .9, whiteSpace: 'nowrap', '@media (min-width: 700px) and (max-width: 899px), (max-height: 500px) and (max-width: 699px)': { fontSize: 11, letterSpacing: '.035em' } }}>{endpoint === 'start' ? 'A' : 'B'} · {label}</Typography>
                      <Typography component="span" id={`${endpoint}-state`} sx={{
                        display: 'block', fontSize: 14, fontWeight: 700, overflow: 'hidden',
                        textOverflow: 'ellipsis', whiteSpace: 'nowrap', mt: .25,
                        [narrowDock]: { fontSize: 13 },
                        [tightEndpoint]: { pl: body ? '27px' : 0 },
                      }}>{node?.label ?? `Select ${label.toLowerCase()}`}</Typography>
                    </Box>
                  </Button>
                </Tooltip>
              </Box>
            })}
            <Tooltip disableInteractive title={!startId || !endId ? 'Select both endpoints to swap' : 'Swap endpoints and reverse stops'}><span style={{ gridColumn: 2, gridRow: 1 }}><IconButton aria-label="Swap origin and destination" disabled={!startId || !endId} onClick={() => { updateMission(previous => ({ ...previous, startId: previous.endId, endId: previous.startId, waypointIds: previous.waypointIds.toReversed() })); resetDetails() }} size="small" sx={{ color: startId && endId ? 'primary.main' : 'text.disabled', '&.Mui-disabled': { color: 'text.disabled' }, [phoneStyles]: { width: 44, height: 44 } }}><SwapHorizRounded sx={{ fontSize: 20 }} /></IconButton></span></Tooltip>
          </Box>

          <Box sx={{ display: 'contents', [portraitDock]: { display: 'grid', gridArea: 'options', gridTemplateAreas: '"reserve" "actions"', gridTemplateRows: '1fr 44px', rowGap: .75, pt: .25, minWidth: 0 } }}>
            <Box sx={{ gridArea: 'reserve', minWidth: 0, px: .5, [phoneStyles]: { alignSelf: 'end' }, [portraitDock]: { alignSelf: 'start', pt: .5 }, [narrowDock]: { px: 0 } }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography component="label" htmlFor="delta-v-reserve-slider" sx={{ fontSize: 14, color: 'text.secondary', [narrowDock]: { fontSize: 13, whiteSpace: 'nowrap' } }}>Delta-V reserve</Typography>
                <Typography sx={{ fontSize: 12, fontWeight: 500, color: 'primary.main', fontVariantNumeric: 'tabular-nums' }}>+{redundancy}%</Typography>
              </Stack>
              <Slider id="delta-v-reserve-slider" aria-label="Delta-V reserve" min={0} max={100} step={5} value={redundancy} onChange={(_, value) => { if (typeof value === 'number') setRedundancy(value) }} getAriaValueText={value => `${value}% reserve`} valueLabelDisplay="auto" valueLabelFormat={value => `+${value}%`} size="small" sx={{ display: 'block', width: 'calc(100% - 12px)', mx: '6px', py: 1.5, [portraitDock]: { py: 1 }, '& .MuiSlider-thumb': { width: 13, height: 13 } }} />
            </Box>

            <Stack sx={{ gridArea: 'actions', gap: .5, alignItems: { xs: 'flex-start', sm: 'stretch' }, justifyContent: 'center',
              [desktopDock]: { flexDirection: 'row', alignSelf: 'end', '& > button': { flex: 1, minHeight: 38 } },
              [phoneStyles]: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', alignItems: 'stretch',
                '& > button': { minWidth: 0, minHeight: 44, px: .5, fontSize: 13, whiteSpace: 'normal' },
                '& .MuiButton-startIcon': { display: 'none' },
              },
            }}>
              <Button variant="outlined" aria-label={selection === 'stop' ? 'Cancel stop selection' : `Stops (${waypointIds.length})`} aria-haspopup="dialog" aria-expanded={showStops}
                startIcon={<AltRouteRounded />} onClick={() => {
                  if (selection === 'stop') setSelection(previousSelection.current)
                  setBreakdown('closed')
                  setShowStops(true)
                }} sx={{ ...routeAction, color: waypointIds.length ? 'success.main' : 'text.secondary', borderColor: 'divider' }}>
                {selection === 'stop' ? 'Cancel' : <>Stops (<Box component="span" data-testid={waypointIds.length > 0 ? 'stop-count' : undefined}>{waypointIds.length}</Box>)</>}
              </Button>
              <Button variant="outlined" startIcon={<RestartAltRounded />} onClick={clearRoute}
                sx={{ ...routeAction, color: 'error.main', borderColor: '#ee9a9260', '&:hover': { bgcolor: '#ee9a9214', borderColor: 'error.main' } }}>Clear route</Button>
            </Stack>
          </Box>

          <Box sx={{ gridArea: 'budget', minWidth: 0, containerType: 'inline-size', alignSelf: 'center', textAlign: 'center',
            [portraitDock]: { display: 'grid', justifyItems: 'center' },
          }}>
            <Button aria-label="Budget assumptions" aria-haspopup="dialog" onClick={() => openInfo('mission')} sx={{ minHeight: 22, minWidth: 0, maxWidth: '100%', p: 0, gap: .5, color: 'text.secondary', fontSize: 12, letterSpacing: '.035em', textTransform: 'uppercase', [narrowDock]: { fontSize: 10 }, [portraitDock]: { minHeight: 20 } }}>
              <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{roundTrip ? 'Round-trip budget' : returnOnly ? 'Return-only budget' : 'Delta-V budget'}</Box><InfoOutlined sx={{ fontSize: 13, flexShrink: 0 }} />
            </Button>
            <Typography component={budget ? 'output' : 'div'} data-testid={budget ? 'route-total' : undefined} sx={{
              display: 'block', minHeight: 35.2, fontSize: budget ? `min(28px, ${100 / budgetTextWidth}cqi)` : 28,
              color: budget ? 'primary.main' : 'text.secondary', lineHeight: '35.2px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontWeight: 700, letterSpacing: '-.025em',
              [phoneStyles]: { minHeight: 30, lineHeight: '30px' },
              [portraitDock]: { width: '100%' },
              '@container (max-width: 170px)': { fontSize: budget ? `min(27px, ${100 / budgetTextWidth}cqi)` : 27 },
              [compactBreakdown]: { minHeight: 28, lineHeight: '28px' },
            }}>
              {budget ? budgetText : '—'} <Box component="span" sx={{ fontSize: '.55em', color: 'text.secondary', [portraitDock]: { lineHeight: 1 } }}>m/s</Box>
            </Typography>
            <Typography sx={{ minHeight: '2lh', fontSize: 12, lineHeight: 1.25, color: 'text.secondary', fontVariantNumeric: 'tabular-nums', [wideDock]: { minHeight: '1lh' }, '@container (max-width: 180px)': { minHeight: '2lh' }, [portraitDock]: { minHeight: '1lh', lineHeight: 1.15, width: '100%', alignContent: 'center', '@container (max-width: 150px)': { minHeight: '2lh' } } }}>
              {budget ? <><Box component="span" data-testid="route-base" sx={{ whiteSpace: 'nowrap' }}>{format.format(budget.baseDeltaV)} base</Box>{' '}<Box component="span" data-testid="route-margin" sx={{ whiteSpace: 'nowrap' }}>+ {format.format(budget.extraDeltaV)} reserve</Box></> : null}
            </Typography>
            <Button ref={breakdownToggle} size="small" aria-expanded={showBreakdown} aria-controls="maneuver-breakdown-panel"
              endIcon={<ExpandMoreRounded sx={{ fontSize: '16px !important', transform: showBreakdown ? 'rotate(180deg)' : undefined }} />}
              onClick={() => setBreakdown(showBreakdown ? 'closed' : 'open')}
              sx={{ minHeight: 28, px: .5, py: 0, fontSize: 12, whiteSpace: 'nowrap', [phoneStyles]: { minHeight: 44 }, '& .MuiButton-endIcon': { ml: .25, mr: 0 } }}>
              {showBreakdown ? 'Hide breakdown' : 'Show breakdown'}
            </Button>
          </Box>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: { xs: 1.25, sm: 2.5 }, minHeight: 22,
          [desktopDock]: { px: desktopDockInset }, [narrowDock]: { gap: .5 },
        }}>
          <Typography role={route?.status === 'invalid' || route?.status === 'unreachable' ? 'alert' : 'status'}
            data-testid="route-status" sx={{ ...routeStatusText, flex: 1, minWidth: 0, minHeight: '1lh', color: selection === 'stop' ? '#92d5c6' : 'text.secondary' }}>
            {status}
          </Typography>
          {needsLinkAllowances ? <Button size="small" color="secondary" onClick={() => setShowAllowances(true)} sx={{ minHeight: 28, minWidth: 0, p: 0, fontSize: 12, whiteSpace: 'nowrap' }}>Link allowances</Button>
            : pack.dataNotice && <Button size="small" color="secondary" onClick={() => openInfo('sources')} aria-description={pack.dataNotice} sx={{ minHeight: 18, minWidth: 0, maxWidth: isCustomPack ? '40%' : pack.mapRegions ? '45%' : undefined, flexShrink: 0, p: 0, fontSize: 10, lineHeight: 1.5, [phoneStyles]: { display: isCustomPack ? undefined : 'none' } }}><Box component="span" sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{pack.dataNotice}</Box></Button>}
          {primaryAtmosphericContext && atmosphericDifference !== null && referenceRoute?.status === 'success' && selection !== 'stop' && <Box role="group" aria-label="Landing and capture budget" sx={{ display: 'flex', flexShrink: 0, maxWidth: '100%', color: '#92d5c6' }}>
            <Tooltip describeChild title={atmosphericContexts.map(context => context.label).join('. ')}>
              <Button aria-label={`Edit landing and capture at ${primaryAtmosphericContext.body.name}`}
                aria-description={`${atmosphericContexts.map(context => context.label).join('. ')}. ${atmosphericComparison}`}
                onClick={() => openAtmosphere(primaryAtmosphericContext.body.id)}
                sx={{ minWidth: 0, minHeight: 22, p: 0, gap: .5, color: 'inherit', fontSize: 12, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2, '&:hover': { color: 'text.primary' } }}>
                <Box component="span">
                  <Box component="span" data-testid="atmospheric-change" sx={{ whiteSpace: 'nowrap' }}>{atmosphericDifference > 0 ? '+' : ''}{format.format(atmosphericDifference)} m/s</Box> vs <Box component="span" data-testid="atmospheric-reference" sx={{ whiteSpace: 'nowrap' }}>{format.format(referenceRoute.totalDeltaV)} m/s</Box> reference
                </Box>
                <EditOutlined sx={{ fontSize: 15 }} />
              </Button>
            </Tooltip>
          </Box>}
        </Box>
        </Box>
      </Box>

      <Popper role="presentation" open={showBreakdown} anchorEl={breakdownPosition} placement="top-end" popperOptions={{ strategy: 'fixed' }} modifiers={[
        { name: 'offset', options: { offset: [0, breakdownGap] } },
        { name: 'preventOverflow', options: { padding: 8 } },
        { name: 'flip', enabled: !phoneBreakdown },
        {
          name: 'sizeAboveDock', enabled: true, phase: 'beforeRead',
          fn: ({ state }) => {
            // Keep the header and dock reachable when the maneuver list scrolls.
            const headerBottom = header.current?.getBoundingClientRect().bottom ?? 0
            const availableHeight = state.rects.reference.y - headerBottom - 2 * breakdownGap
            state.elements.popper.style.setProperty('--breakdown-height', `${Math.max(0, availableHeight)}px`)
            state.rects.popper.height = state.elements.popper.offsetHeight
          },
        },
      ]} sx={{ zIndex: 1200 }}>
        <Paper ref={setBreakdownPanel} id="maneuver-breakdown-panel" role="region" aria-label="Maneuver breakdown panel" sx={{ width: 'min(420px, calc(100vw - 16px))', borderRadius: 1.5, overflowY: 'auto', maxHeight: 'var(--breakdown-height)', overscrollBehaviorY: 'contain', border: '1px solid', borderColor: 'divider', boxShadow: '0 6px 18px #0005', bgcolor: surfaces.overlay,
          '@media (max-height: 500px)': { width: 'min(520px, calc(100vw - 16px))' },
        }}>
          <Box sx={{ px: 1.5, py: .5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', bgcolor: surfaces.panel, borderBottom: '1px solid', borderColor: 'divider', position: 'sticky', top: 0, zIndex: 1, [compactBreakdown]: { py: 0 },
          }}>
            <Typography sx={{ fontSize: 16, fontWeight: 700 }}>Maneuver breakdown</Typography>
            {shortBreakdown && legNavigation}
            {tripTabsInHeader && route?.status === 'success' && tripTabs}
            <IconButton aria-label="Close breakdown" onClick={() => { setBreakdown('closed'); breakdownToggle.current?.focus() }} sx={breakdownNavigation}><CloseRounded sx={{ fontSize: 20 }} /></IconButton>
          </Box>
          {route?.status === 'success' && activeLeg && budget ? <>
            {!tripTabsInHeader && tripTabs}
            <Box role={roundTrip ? 'tabpanel' : undefined} id="trip-breakdown-panel" aria-labelledby={roundTrip ? `${breakdownLeg}-trip-tab` : undefined}>
            {!shortBreakdown && legNavigation}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', px: 1.5, py: .75, gap: 1,
              [compactBreakdown]: { py: .375 }, [narrowDock]: { gap: .5 },
              '& .MuiTypography-root': { fontSize: 13, fontWeight: 500, overflowWrap: 'anywhere' },
            }}>
              <Typography sx={{ color: startColor }}>Start · {nodesById.get(activeStart ?? '')?.label}</Typography>
              <Typography sx={{ color: endColor }}>End · {nodesById.get(activeEnd ?? '')?.label}</Typography>
            </Box>
            <Box ref={maneuverList} component="ol" aria-label="Maneuver breakdown" sx={{ listStyle: 'none', m: 0, p: 0, '@media (max-height: 500px)': { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } }}>
              {visibleManeuvers.map(({ edge }, index) => {
                const reference = adjustments.get(edge.id)?.originalDeltaV
                const description = [edge.label, basisByEdge.get(edge.id)?.label,
                  reference !== undefined && reference !== edge.deltaV ? `Reference: ${format.format(reference)} m/s` : undefined,
                ].filter(Boolean).join(' · ')
                return <Tooltip key={`${edge.id}:${pageStart + index}`} describeChild disableInteractive enterTouchDelay={350} leaveTouchDelay={3000} title={<span>{description}</span>}>
                  <Box component="li" tabIndex={0} aria-description={description} data-budget-basis={basisByEdge.get(edge.id)?.kind} data-assisted={adjustments.has(edge.id) ? 'true' : undefined} sx={{ display: 'flex', alignItems: 'center', gap: .75, px: 1.5, py: .75, bgcolor: index % 2 === 0 ? '#ffffff05' : undefined, minWidth: 0, '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: -2 }, [compactBreakdown]: { py: .25, '& .MuiTypography-root': { fontSize: 12, lineHeight: 1.3 } } }}>
                    <Box component="span" sx={{ width: 5, height: 5, flexShrink: 0, borderRadius: '50%', bgcolor: bodiesById.get(nodesById.get(edge.to)?.bodyId ?? '')?.color ?? 'primary.main' }} />
                    <Typography sx={{ flex: 1, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nodesById.get(edge.to)?.label}</Typography>
                    {basisByEdge.get(edge.id) && <Box component="span" aria-label={`${basisByEdge.get(edge.id)!.label}: ${basisByEdge.get(edge.id)!.description}`} sx={{ flexShrink: 0, fontSize: 12, lineHeight: 1.3, color: basisColors[basisByEdge.get(edge.id)!.kind], bgcolor: '#ffffff06', borderRadius: .5, px: .5 }}>{basisShortNames[basisByEdge.get(edge.id)!.kind]}</Box>}
                    {appliedAerobraking.has(edge.id) && <AirRounded titleAccess="Atmospheric assistance applied" sx={{ fontSize: 14, color: '#92d5c6', flexShrink: 0 }} />}
                    <Typography sx={{ fontSize: 14, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{format.format(edge.deltaV)} m/s</Typography>
                  </Box>
                </Tooltip>
              })}
            </Box>
            {pageCount > 1 && <Stack ref={maneuverPager} direction="row" sx={{ height: pagerHeight, px: 1.5, gap: .75, alignItems: 'center', justifyContent: 'flex-end', borderTop: '1px solid', borderColor: 'divider' }}>
              <Typography component="output" data-testid="maneuver-position" aria-live="polite" sx={{ mr: 'auto', fontSize: 12, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{pageStart + 1}–{pageStart + visibleManeuvers.length} of {activeLeg.legs.length}</Typography>
              <IconButton aria-label="Previous maneuvers" disabled={pageIndex === 0} onClick={() => setBreakdownPage(pageIndex - 1)} sx={breakdownNavigation}><ChevronLeftRounded sx={{ fontSize: 20 }} /></IconButton>
              <IconButton aria-label="Next maneuvers" disabled={pageIndex === pageCount - 1} onClick={() => setBreakdownPage(pageIndex + 1)} sx={breakdownNavigation}><ChevronRightRounded sx={{ fontSize: 20 }} /></IconButton>
            </Stack>}
            {activeLeg.legs.length === 0 && <Typography sx={{ px: 1.5, py: 1, fontSize: 12 }}>No maneuvers required.</Typography>}
            </Box>
            {redundancy > 0 && <Typography sx={{ px: 1.5, py: .75, borderTop: '1px solid', borderColor: 'divider', fontSize: 12, fontVariantNumeric: 'tabular-nums', [phoneStyles]: { display: 'none' }, [compactBreakdown]: { display: 'none' } }}>+{redundancy}% reserve · {format.format(budget.extraDeltaV)} m/s reserve + rounding</Typography>}
          </> : <Typography sx={{ p: 1.5, fontSize: 12, color: 'text.secondary' }}>Select an origin and destination to see the maneuvers.</Typography>}
        </Paper>
      </Popper>

      <StopsDialog open={showStops} pack={pack} waypointIds={waypointIds} startId={startId} endId={endId} onChange={changeStops} onClose={() => setShowStops(false)} onSelectOnMap={selectStopOnMap} />

      <PlanetPacksDialog open={showPacks} currentPack={pack} customPacks={customPacks} storageWarning={customPackState.warning} onImport={importPack} onSelect={id => { changePack(id); setShowPacks(false) }} onRemove={removePack} onEditAllowances={() => { setShowPacks(false); setShowAllowances(true) }} onClose={() => setShowPacks(false)} />

      <ConnectionAllowancesDialog open={showAllowances} pack={pack} plan={connectionPlan} onApply={options => { setConnectionPlan(options); setShowAllowances(false); resetDetails() }} onClose={() => setShowAllowances(false)} />

      <AtmosphereDialog open={showAtmosphere} pack={pack} plan={atmosphericPlan} isBuiltIn={!isCustomPack} initialBodyId={atmosphereBodyId} onApply={options => { setAtmosphericPlan(options); setShowAtmosphere(false); resetDetails() }} onClose={() => setShowAtmosphere(false)} />

      <RelayPlannerDialog initialTab={initialRelayTab} onPlans={openPlans} key={pack.id} store={store} open={showRelays && !deferRelay} pack={pack} initialBodyId={nodesById.get(endId ?? '')?.bodyId ?? pack.transferHubBodyId ?? null} onClose={closeRelays} onExited={restoreRelayFocus} notice={showRelays ? notice : undefined} />

      {planController && <SavedPlansDialog key={incoming?.key ?? 'local'} local={customPackState} incoming={incoming} onImport={onImport}
        store={store} pack={pack} persistence={planController} onClose={() => setPlans(null)} />}

      <EstimateInfoDialog open={showInfo} initialSection={infoSection} pack={pack} customPack={isCustomPack} groups={basisGroups} budget={budget} notices={estimateNotices} warning={unavailableInterstellarNotice} defaultReentry={defaultReentry} atmosphericLanding={atmosphericLanding} idealCapture={idealCapture} onClose={() => setShowInfo(false)} />
    </Box>
  )
}
