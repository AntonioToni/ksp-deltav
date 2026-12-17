import { lazy, useEffect, useRef, useState } from 'react'
import { Box, Button, IconButton, Menu, MenuItem, Stack, Tooltip, Typography, useMediaQuery } from '@mui/material'
import PlanningLifecycle, { type PlanningWorkspaceProps } from './app/PlanningLifecycle'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import ExtensionOutlined from '@mui/icons-material/ExtensionOutlined'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import ParaglidingRounded from '@mui/icons-material/ParaglidingRounded'
import SatelliteAltRounded from '@mui/icons-material/SatelliteAltRounded'
import FolderOutlined from '@mui/icons-material/FolderOutlined'
import MoreVertRounded from '@mui/icons-material/MoreVertRounded'
import GitHub from '@mui/icons-material/GitHub'
import { defaultMission } from './planning/state'
import type { PlanningStore } from './planning/store'
import { usePlanningSlice } from './planning/usePlanningSlice'
import { stockPack } from './data/stock'
import PlanetPacksDialog from './components/PlanetPacksDialog'
import ConnectionAllowancesDialog from './components/ConnectionAllowancesDialog'
import { atmosphericArrowColors, atmosphericArrowIcon, atmosphericArrowPath } from './components/atmosphericArrowStyle'
import { deployment } from './build/runtime'
import { surfaces } from './theme'
import { compactWorkspace, phone, phoneStyles, shortLandscape, workspaceSheets } from './responsive'
import { reconcileAtmosphericPlan } from './utils/atmosphericAssistance'
import { productName, resolveRoute, routes } from './build/plannerRoutes'
import { closeCommnet, routeLink, useNavigation } from './app/navigation'
import { useVisualViewport } from './app/useVisualViewport'
import WorkspaceNavigation from './app/WorkspaceNavigation'
import WorkspaceBoundary from './app/WorkspaceBoundary'
import EstimateInfoDialog from './components/EstimateInfoDialog'

const Mission = lazy(() => import('./workspaces/Mission'))
const RelayPlannerDialog = lazy(() => import('./components/RelayPlannerDialog'))
const Network = lazy(() => import('./workspaces/Network'))
const Signals = lazy(() => import('./workspaces/Signals'))
const Timeline = lazy(() => import('./workspaces/Timeline'))
const Bodies = lazy(() => import('./workspaces/Bodies'))

const landscapeStyles = `@media ${shortLandscape}`
const narrowDock = '@media (max-width: 359px)'
const compactHeader = '@media (min-width: 600px) and (max-width: 749px)'
const smallPhone = '@media (max-width: 399px)'
const shortViewport = '@media (min-width: 600px) and (max-height: 500px)'
const shortHeader = '@media (min-width: 600px) and (max-width: 899px) and (max-height: 500px)'
const shortTablet = '@media (min-width: 900px) and (max-width: 999px) and (max-height: 500px)'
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
  '@media (min-width: 1200px) and (max-width: 1479px)': { px: .75, gap: .5 },
  [workspaceSheets]: { minWidth: 44, minHeight: 44 },
  [compactHeader]: { px: .5, gap: .5 },
  [narrowDock]: { px: .375, gap: .25 },
} as const

export default function App({ planningStore }: { planningStore?: PlanningStore }) {
  return <PlanningLifecycle planningStore={planningStore} workspace={ApplicationShell} />
}

function ApplicationShell({ store, pack, availablePacks, customPackState, importPack, removePack,
  openPlans, closePlans, previewing, notice }: PlanningWorkspaceProps) {
  const { route, suffix } = useNavigation()
  const showRelays = route === 'commnet'
  const map = route === 'mission' || showRelays
  const isPhone = useMediaQuery(phone)
  const [mission, { connectionPlan: setConnectionPlan }] = usePlanningSlice(store, 'mission', () => defaultMission(stockPack, true))
  const { packId, connectionPlan, atmosphericPlan, startId, endId, waypointIds } = mission
  const initialBodyId = pack.nodes.find(node => node.id === endId)?.bodyId ?? pack.transferHubBodyId ?? null
  const customPacks = customPackState.packs
  const isCustomPack = customPacks.some(candidate => candidate.id === pack.id)
  const [showPacks, setShowPacks] = useState(false)
  const [showAtmosphere, setShowAtmosphere] = useState(false)
  const relayClosing = useRef(false)
  const relayLauncher = useRef<HTMLAnchorElement>(null)
  const [showAllowances, setShowAllowances] = useState(false)
  const hasAtmosphericOptions = atmosphericPlan.some(option => option.capture || option.landing)
  const assistanceState = !hasAtmosphericOptions ? 'off' : atmosphericPlan.some(option => option.capture || option.landing && !option.landingPreset) ? 'custom' : 'default'
  const [more, setMore] = useState<HTMLElement | null>(null)
  const shell = useVisualViewport()
  const compact = useMediaQuery(compactWorkspace)
  if (!isPhone && more) setMore(null)
  const navigation = <WorkspaceNavigation route={route} suffix={suffix} />
  const [about, setAbout] = useState(false)
  const [visitedCommnet, setVisitedCommnet] = useState(false)
  const [previous, setPrevious] = useState(route)
  // Hold a cold communication workspace until an incoming plan is resolved.
  // An already mounted planner stays in place under a later preview.
  const [deferred, setDeferred] = useState(previewing)
  if (previous !== route) {
    setPrevious(route)
    setMore(null)
    setShowPacks(false)
    setShowAtmosphere(false)
    setShowAllowances(false)
    setAbout(false)
    setDeferred(previewing)
    if (!map) setVisitedCommnet(false)
  } else if (deferred && !previewing) setDeferred(false)
  else if (showRelays && !deferred && !visitedCommnet) setVisitedCommnet(true)

  useEffect(() => {
    const onPopState = () => {
      relayClosing.current = false
      closePlans()
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [closePlans])

  function closeRelays() {
    if (relayClosing.current) return
    relayClosing.current = true
    closeCommnet()
  }

  function restoreRelayFocus() {
    // MUI restores the opener normally. After the exit transition, provide a
    // target for direct entry or when a departing overlay owned the focus.
    queueMicrotask(() => {
      const launcher = relayLauncher.current
      const focused = document.activeElement
      relayClosing.current = false
      if (resolveRoute(location.pathname) === 'commnet' || !launcher || launcher.closest('[aria-hidden="true"]')) return
      if (!focused || focused === document.body || focused.closest('[aria-hidden="true"]')) launcher.focus()
    })
  }

  function changePack(id: string) {
    const nextPack = availablePacks.find(candidate => candidate.id === id)
    if (!nextPack || id === packId) return
    const available = new Set(nextPack.nodes.map(node => node.id))
    const nextStart = startId !== null && available.has(startId) ? startId : null
    const nextEnd = endId !== null && available.has(endId) ? endId : null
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
    setShowAtmosphere(false)
    setShowAllowances(false)
  }

  const workspace = { pack, store, initialBodyId }
  return (
    <Box ref={shell} sx={{ position: 'relative', width: '100%', height: '100dvh', display: 'grid', gridTemplateRows: compact ? 'auto minmax(0, 1fr) auto' : 'auto minmax(0, 1fr)',
      gridTemplateColumns: 'minmax(0, 1fr)', overflow: 'hidden',
      pt: 'env(safe-area-inset-top)', pb: 'env(safe-area-inset-bottom)',
      pl: 'env(safe-area-inset-left)', pr: 'env(safe-area-inset-right)' }}>
      <Box component="header" sx={{ minWidth: 0, borderBottom: '1px solid', borderColor: 'divider', bgcolor: surfaces.header }}>
        <Box sx={{ width: '100%', maxWidth: 1800, mx: 'auto', minWidth: 0, display: 'flex', alignItems: 'center',
          flexWrap: 'wrap', '@media (min-width: 1280px), (max-height: 500px), (max-width: 399px)': { flexWrap: 'nowrap' },
          px: { xs: .75, sm: 1.25, lg: 2.5 }, columnGap: { xs: .5, sm: 1 }, minHeight: 51, py: .375,
          [smallPhone]: { minHeight: 47, py: 0, px: .25, columnGap: .25 },
          [shortViewport]: { minHeight: 39, py: 0 } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: { xs: 0, sm: 'max-content' }, flex: '1 1 auto',
          // Keep the workspace links stationary when Mission actions disappear.
          '@media (min-width: 1280px)': { flex: '0 0 clamp(204px, 30vw - 180px, 360px)' },
          '@media (max-width: 1279px) and (max-height: 500px)': { flex: '0 0 auto' },
          [phoneStyles]: { flex: '1 1 86px', '& > :not(style) ~ :not(style)': { ml: 0 } },
        }}>
          <Box component="img" src="/favicon.svg" alt="" width={21} height={21} sx={{ flexShrink: 0, [phoneStyles]: { display: 'none' } }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h1" sx={{ fontWeight: 700, fontSize: { xs: 13, sm: 16, md: 18 }, letterSpacing: '-.015em',
              lineHeight: 1.15, [compactHeader]: { width: 100, fontSize: 14 }, [shortHeader]: { fontSize: 12 },
              [phoneStyles]: { width: 86 }, [smallPhone]: { width: 78, fontSize: 12 } }}>{productName}</Typography>
            {deployment.isPreview && <Typography component="span" data-testid="preview-build-badge" sx={{ display: 'block', fontSize: 10, [smallPhone]: { fontSize: 9 }, lineHeight: 1.1, color: '#e7bd7b', whiteSpace: 'nowrap' }}>Preview · PR #{deployment.previewPRNumber}</Typography>}
          </Box>
        </Stack>
        {!compact && navigation}
        <Stack direction="row" spacing={{ xs: .5, sm: 1 }} sx={{
          alignItems: 'center', minWidth: 0, ml: 'auto', '@media (min-height: 501px)': { minHeight: 44 },
          '& > :not(.MuiTypography-root)': { flexShrink: 0 },
          [compactHeader]: { '& > :not(style) ~ :not(style)': { ml: .5 } },
          [phoneStyles]: { flexShrink: 0, '& > :not(style) ~ :not(style)': { ml: .25 } },
        }}>
          {isPhone && <Button aria-label="Planetary system, planet packs & add-ons" aria-haspopup="dialog"
            aria-description={pack.name} title={pack.name} onClick={() => setShowPacks(true)}
            sx={{ ...headerButton, maxWidth: map ? 'clamp(44px, 100vw - 290px, 104px)' : '32vw', px: .25 }}>
            <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{pack.shortName ?? pack.name}</Box>
          </Button>}
          {map ? <Box role="note" aria-label="Aerobraking legend" aria-description="White arrows mark available atmospheric braking. Neon green arrows mark assistance enabled in Landing & Capture. The maneuver breakdown identifies assistance used by the mission.">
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
              <Button aria-label="Landing & Capture" aria-description="Configure landing and atmospheric capture. White arrows mark available assistance. Neon green arrows mark enabled assistance." aria-haspopup="dialog" aria-expanded={showAtmosphere} data-assistance-state={assistanceState} onClick={() => setShowAtmosphere(true)} sx={{ ...headerButton, color: assistanceState === 'custom' ? 'primary.light' : 'text.primary', bgcolor: assistanceState === 'custom' ? surfaces.selected : undefined }}>
                <ParaglidingRounded sx={{ fontSize: 18 }} />
                <Box component="span">
                  <Box component="span" sx={{ display: { xs: 'none', md: 'inline' }, [shortTablet]: { display: 'none' } }}>Landing &amp; Capture</Box>
                  <Box component="span" sx={{ display: 'inline', '@media (min-width: 900px)': { display: 'none' }, [shortTablet]: { display: 'inline' }, [shortHeader]: { display: 'none' }, [phoneStyles]: { display: 'none' } }}>Landing</Box>
                </Box>
                <Box component="span" sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: assistanceState === 'custom' ? '#73c8fa' : assistanceState === 'default' ? '#92d5c6' : '#7c899f', flexShrink: 0, [phoneStyles]: { width: 4, height: 4 } }} />
                <Box component="span" sx={{ display: 'none', '@media (min-width: 1480px)': { display: 'inline' }, fontSize: 12, color: 'text.secondary' }}>{assistanceState === 'default' ? 'Default' : assistanceState === 'custom' ? 'Custom' : 'Reference'}</Box>
                <ExpandMoreRounded sx={{ fontSize: 14, [compactHeader]: { display: 'none' }, [phoneStyles]: { display: 'none' } }} />
              </Button>
            </Tooltip>
          </Box>
          : !isPhone && <Button aria-label="Planetary system, planet packs & add-ons" aria-haspopup="dialog" onClick={() => setShowPacks(true)}
            sx={{ ...headerButton, maxWidth: { xs: 108, md: 210 }, [smallPhone]: { maxWidth: 84, '& .MuiSvgIcon-root': { display: 'none' } } }}>
            <ExtensionOutlined sx={{ fontSize: 18 }} />
            <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{pack.shortName ?? pack.name}</Box>
            <ExpandMoreRounded sx={{ fontSize: 16 }} />
          </Button>}
          <Tooltip disableInteractive title="Manage &amp; Share plans">
            <Button id="map-plans" aria-label="Plans" aria-description="Manage &amp; Share plans" aria-haspopup="dialog" onClick={openPlans} sx={headerButton}>
              <FolderOutlined sx={{ fontSize: 18 }} />
              <Box component="span" sx={{ display: { xs: 'none', md: 'inline' }, '@media (min-width: 360px) and (max-width: 599px)': { display: 'inline' } }}>Plans</Box>
            </Button>
          </Tooltip>
          {map && <Tooltip disableInteractive title="CommNet relay planner">
            <Button component="a" ref={relayLauncher} {...routeLink('commnet', suffix)} role="button" aria-label="CommNet relay planner" aria-haspopup="dialog" aria-expanded={showRelays}
              onKeyDown={event => { if (event.key === ' ') event.preventDefault() }}
              onKeyUp={event => { if (event.key === ' ') { event.preventDefault(); event.currentTarget.click() } }}
              sx={{ ...headerButton, color: 'primary.main' }}>
              <SatelliteAltRounded sx={{ fontSize: 18 }} />
              <Box component="span" sx={{ [shortHeader]: { display: 'none' }, [phoneStyles]: { display: 'none' } }}>Relays</Box>
            </Button>
          </Tooltip>}
          {isPhone ? <>
            <IconButton aria-label="More options" aria-haspopup="menu" aria-expanded={!!more} aria-controls={more ? 'header-options' : undefined}
              onClick={event => setMore(event.currentTarget)} sx={{ width: 44, height: 44 }}><MoreVertRounded /></IconButton>
            <Menu anchorEl={more} open={!!more} onClose={() => setMore(null)}
              slotProps={{ list: { id: 'header-options', 'aria-label': 'More options', sx: { '& .MuiMenuItem-root': { minHeight: 44, gap: 1.25, fontSize: 14 } } } }}>
              <MenuItem onClick={() => { setMore(null); setAbout(true) }}><InfoOutlined fontSize="small" />About</MenuItem>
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
            {map && <Button onClick={() => setShowPacks(true)} aria-label="Planetary system, planet packs & add-ons" aria-haspopup="dialog" aria-description={pack.name} title={pack.name} sx={{
              display: { xs: 'none', sm: 'block' }, color: 'text.secondary', '&&': { flexShrink: 1 }, minWidth: 48, px: .5, [workspaceSheets]: { minHeight: 44 },
              fontSize: { sm: 13, md: 14 }, fontWeight: 500, maxWidth: { sm: 140, md: 210 },
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>{pack.shortName ?? pack.name} - KSP 1</Button>}
            <Tooltip disableInteractive title="About these estimates"><IconButton aria-label="Model assumptions and data sources" size="small" sx={{ width: 38, height: 38, [workspaceSheets]: { width: 44, height: 44 } }} onClick={() => setAbout(true)}><InfoOutlined sx={{ fontSize: 21, [landscapeStyles]: { fontSize: 20 } }} /></IconButton></Tooltip>
          </>}
        </Stack>
        </Box>
      </Box>

      {map ? <>
        <WorkspaceBoundary>
          <Mission store={store} pack={pack} notice={notice} showRelays={showRelays}
            isCustomPack={isCustomPack} changePack={changePack} showPacks={showPacks} setShowPacks={setShowPacks}
            showAllowances={showAllowances} setShowAllowances={setShowAllowances}
            showAtmosphere={showAtmosphere} setShowAtmosphere={setShowAtmosphere}
            about={about} closeAbout={() => setAbout(false)} />
        </WorkspaceBoundary>
        {visitedCommnet && <WorkspaceBoundary>
          <RelayPlannerDialog key={pack.id} {...workspace} suffix={suffix} open={showRelays} onPlans={openPlans}
            onClose={closeRelays} onExited={restoreRelayFocus} notice={showRelays ? notice : undefined} />
        </WorkspaceBoundary>}
      </> : <Box component="main" key={route} aria-label={route && routes[route].label}
        sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflowY: 'auto' }}>
        {notice}
        <WorkspaceBoundary key={pack.id}>
          {route === 'network' && !deferred && <Network {...workspace} />}
          {route === 'signals' && !deferred && <Signals {...workspace} />}
          {route === 'bodies' && <Bodies pack={pack} />}
          {route === 'timeline' && <Timeline suffix={suffix} />}
          {!route && <Typography sx={{ p: 2 }}>Workspace not found.</Typography>}
        </WorkspaceBoundary>
        <EstimateInfoDialog open={about} initialSection="sources" pack={pack} customPack={isCustomPack}
          groups={[]} budget={null} notices={[]} warning={null} defaultReentry={false} atmosphericLanding={false}
          idealCapture={false} sourcesOnly onClose={() => setAbout(false)} />
        <ConnectionAllowancesDialog open={showAllowances} pack={pack} plan={connectionPlan}
          onApply={options => { setConnectionPlan(options); setShowAllowances(false) }} onClose={() => setShowAllowances(false)} />
      </Box>}

      {compact && navigation}
      <PlanetPacksDialog open={showPacks} currentPack={pack} customPacks={customPacks} storageWarning={customPackState.warning}
        onImport={importPack} onSelect={id => { changePack(id); setShowPacks(false) }}
        onRemove={id => {
          if (id === pack.id) changePack(stockPack.id)
          removePack(id)
        }}
        onEditAllowances={() => { setShowPacks(false); setShowAllowances(true) }} onClose={() => setShowPacks(false)} />
    </Box>
  )
}
