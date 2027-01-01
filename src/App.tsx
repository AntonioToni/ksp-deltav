import { lazy, useCallback, useLayoutEffect, useMemo, useSyncExternalStore, useEffect, useRef, useState } from 'react'
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Menu, MenuItem, Stack, Tooltip, Typography, useMediaQuery } from '@mui/material'
import { deferWelcome } from './welcome/startup'
import { beginWelcome, installWelcomeHistory, showWelcome } from './welcome/owner'
import AttachmentHost from './attachments/Host'
import PlanningLifecycle, { type PlanningWorkspaceProps } from './app/PlanningLifecycle'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import FolderOutlined from '@mui/icons-material/FolderOutlined'
import MoreVertRounded from '@mui/icons-material/MoreVertRounded'
import GitHub from '@mui/icons-material/GitHub'
import { defaultMission } from './planning/state'
import type { PlanningStore } from './planning/store'
import { usePlanningSlice } from './planning/usePlanningSlice'
import { stockPack } from './data/stock'
import PlanetPacksDialog from './components/PlanetPacksDialog'
import ConnectionAllowancesDialog from './components/ConnectionAllowancesDialog'
import { deployment } from './build/runtime'
import { surfaces } from './theme'
import { compactWorkspace, workspaceSheets } from './responsive'
import { preparePackSwitch } from './planning/packSwitch'
import type { PlanningState } from './planning/state'
import { paper as planPaper, planAction } from './components/planPresentation'
import { productName, resolveRoute, routes } from './build/plannerRoutes'
import { closeCommnet, routeLink, useNavigation } from './app/navigation'
import { BodyNavigationContext, createBodyNavigation } from './app/bodyNavigation'
import { useVisualViewport } from './app/useVisualViewport'
import PlanetarySystemMenu from './app/PlanetarySystemMenu'
import WorkspaceNavigation from './app/WorkspaceNavigation'
import WorkspaceBoundary from './app/WorkspaceBoundary'
import EstimateInfoDialog from './components/EstimateInfoDialog'

const Mission = lazy(() => import('./workspaces/Mission'))
const RelayPlannerDialog = lazy(() => import('./components/RelayPlannerDialog'))
const Network = lazy(() => import('./workspaces/Network'))
const Signals = lazy(() => import('./workspaces/Signals'))
const Timeline = lazy(() => import('./workspaces/Timeline'))
const Bodies = lazy(() => import('./workspaces/Bodies'))

const projectUrl = 'https://github.com/AntonioToni/ksp-deltav'
const projectLabel = 'GitHub project (opens in a new tab)'
const infoAction = { width: 44, height: 44 } as const

const headerAction = {
  minWidth: 44, minHeight: 44, px: { xs: .75, sm: 1.25 }, gap: .75, fontSize: { xs: 13, sm: 14 },
  lineHeight: 1.2, whiteSpace: 'nowrap', borderRadius: 1, color: 'text.secondary',
  '&:hover': { bgcolor: surfaces.selected, color: 'text.primary' },
} as const

interface PackChange {
  id: string
  remove?: string
  closeManager?: boolean
}

export default function App({ planningStore }: { planningStore?: PlanningStore }) {
  useLayoutEffect(installWelcomeHistory, [])
  return <PlanningLifecycle planningStore={planningStore} workspace={ApplicationShell} />
}

function ApplicationShell({ store, pack, availablePacks, customPackState, importPack, removePack,
  openPlans, closePlans, previewing, notice, mapViewRef, replacement, workingBlocked, verifyWorking }: PlanningWorkspaceProps) {
  const { route, suffix } = useNavigation()
  const session = useSyncExternalStore(store.subscribe, store.getSession)
  const bodies = useMemo(() => createBodyNavigation(pack, store, session), [pack, store, session])
  const inspection = useSyncExternalStore(bodies.subscribe, bodies.getTarget)
  useLayoutEffect(() => bodies.listen(), [bodies])
  const showRelays = route === 'commnet'
  const map = route === 'mission' || showRelays
  useEffect(() => { if (!map) mapViewRef.current = null }, [map, mapViewRef])
  const [mission, { connectionPlan: setConnectionPlan }] = usePlanningSlice(store, 'mission', () => defaultMission(stockPack, true))
  const { connectionPlan, endId } = mission
  const initialBodyId = pack.nodes.find(node => node.id === endId)?.bodyId ?? pack.transferHubBodyId ?? null
  const customPacks = customPackState.packs
  const isCustomPack = customPacks.some(candidate => candidate.id === pack.id)
  const [showPacks, setShowPacks] = useState(false)
  const [packChange, setPackChange] = useState<{
    request: PackChange
    source: PlanningState
    name: string
    affected: string[]
  } | null>(null)
  const [showAtmosphere, setShowAtmosphere] = useState(false)
  const relayClosing = useRef(false)
  const aboutEntry = useRef<HTMLButtonElement>(null)
  const replay = useRef<{ attempt: AbortController, news: boolean } | null>(null)
  const [unavailableTour, setUnavailableTour] = useState(false)
  useEffect(() => () => replay.current?.attempt.abort(), [])
  const restoreAboutEntry = useRef(false)
  const [showAllowances, setShowAllowances] = useState(false)
  const [more, setMore] = useState<HTMLElement | null>(null)
  const shell = useVisualViewport()
  const compact = useMediaQuery(compactWorkspace)
  const wideActions = useMediaQuery('(min-width: 1536px)')
  const aboutLabel = wideActions ? 'About' : 'More options'
  const navElement = useRef<HTMLElement | null>(null)
  const focusedHref = useRef<string | null>(null)
  const navigationRef = useCallback((element: HTMLElement | null) => {
    if (!element) {
      // Capture focus before the old breakpoint's navigation is removed.
      const active = document.activeElement
      focusedHref.current = active instanceof HTMLAnchorElement && navElement.current?.contains(active) ? active.href : null
    } else if (focusedHref.current) {
      const match = Array.from(element.querySelectorAll('a')).find(link => link.href === focusedHref.current)
      focusedHref.current = null
      if (document.activeElement === document.body && !element.closest('[aria-hidden="true"]')) match?.focus({ preventScroll: true })
    }
    navElement.current = element
  }, [])
  const navigation = <WorkspaceNavigation route={route} suffix={suffix} navigationRef={navigationRef} />
  const [about, setAbout] = useState(false)
  const legacyLink = about ? routeLink('commnet', suffix) : undefined
  const [visitedCommnet, setVisitedCommnet] = useState(false)
  const [previous, setPrevious] = useState(route)
  // Hold a cold communication workspace until an incoming plan is resolved.
  // An already mounted planner stays in place under a later preview.
  const [deferred, setDeferred] = useState(previewing)
  if (previous !== route) {
    setPrevious(route)
    setMore(null)
    setShowPacks(false)
    setPackChange(null)
    setShowAtmosphere(false)
    setShowAllowances(false)
    setAbout(false)
    setDeferred(previewing)
    if (!map) setVisitedCommnet(false)
  } else if (previewing && packChange) setPackChange(null)
  else if (wideActions && more) setMore(null)
  else if (deferred && !previewing) setDeferred(false)
  else if (showRelays && !deferred && !visitedCommnet) setVisitedCommnet(true)

  useEffect(() => {
    const onPopState = () => {
      relayClosing.current = false
      closePlans()
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [closePlans])

  useLayoutEffect(() => {
    if (!map || showRelays || about || showPacks || more || packChange || showAtmosphere || showAllowances || inspection) deferWelcome()
  }, [map, showRelays, about, showPacks, more, packChange, showAtmosphere, showAllowances, inspection])

  function closeRelays() {
    if (relayClosing.current) return
    relayClosing.current = true
    closeCommnet()
  }

  function restoreRelayFocus() {
    // MUI restores the opener normally. After the exit transition, provide a
    // target for direct entry or when a departing overlay owned the focus.
    queueMicrotask(() => {
      const entry = aboutEntry.current
      const focused = document.activeElement
      relayClosing.current = false
      if (resolveRoute(location.pathname) === 'commnet' || !entry || entry.closest('[aria-hidden="true"]')) return
      if (!focused || focused === document.body || focused.closest('[aria-hidden="true"]')) entry.focus({ preventScroll: true })
    })
  }

  function closeAbout() {
    if (about) restoreAboutEntry.current = true
    setAbout(false)
  }

  function requestWelcome(news: boolean) {
    replay.current = { attempt: beginWelcome(), news }
    closeAbout()
  }

  function restoreAboutFocus() {
    if (!restoreAboutEntry.current) return
    restoreAboutEntry.current = false
    const request = replay.current
    replay.current = null
    // MUI may already have restored focus, and the user may have moved on
    // during the fade. Only repair lost focus after the modal releases the header.
    queueMicrotask(() => {
      const entry = aboutEntry.current
      const unavailable = '[aria-hidden="true"], [inert], [hidden]'
      if (showRelays || resolveRoute(location.pathname) !== route || !entry?.isConnected || entry.closest(unavailable)) {
        request?.attempt.abort()
        return
      }
      const focused = document.activeElement
      if (!focused?.isConnected || focused === document.body || focused.closest(unavailable)) entry.focus({ preventScroll: true })
      if (request) {
        const ready = () => entry.isConnected && !entry.closest(unavailable)
        const { attempt, news } = request
        if (document.activeElement !== entry) return attempt.abort()
        void showWelcome(attempt, ready, news, entry, () => setUnavailableTour(true))
      }
    })
  }

  function changePack(request: PackChange, confirmedSource?: PlanningState) {
    const nextPack = availablePacks.find(candidate => candidate.id === request.id)
    const source = store.getState()
    if (!nextPack || nextPack.id === source.mission.packId) return
    const next = preparePackSwitch(source, pack, nextPack)
    if (next.affected.length && confirmedSource !== source) {
      setPackChange({ request, source, name: nextPack.name, affected: next.affected })
      return
    }
    store.switchPack(next.mission)
    if (request.remove) removePack(request.remove)
    setPackChange(null)
    if (request.closeManager) setShowPacks(false)
    setShowAtmosphere(false)
    setShowAllowances(false)
  }

  const workspace = { pack, store, initialBodyId }
  return (
    <AttachmentHost {...{ store, pack, suffix, workingBlocked, verifyWorking }}>
    <BodyNavigationContext.Provider value={bodies}>
    <Box ref={shell} inert={!!inspection && !previewing} sx={{ position: 'relative', width: '100%', height: '100dvh', display: 'grid', gridTemplateRows: compact ? 'auto minmax(0, 1fr) auto' : 'auto minmax(0, 1fr)',
      gridTemplateColumns: 'minmax(0, 1fr)', overflow: 'hidden',
      pt: 'env(safe-area-inset-top)', pb: 'env(safe-area-inset-bottom)',
      pl: 'env(safe-area-inset-left)', pr: 'env(safe-area-inset-right)' }}>
      {unavailableTour && <Box role="alert" sx={{ position: 'absolute', top: '12%', left: '5%', maxWidth: '90%',
        zIndex: 'snackbar', borderRadius: 2, px: 2, bgcolor: surfaces.header, boxShadow: 6 }}>
        Welcome tour unavailable. You can keep planning. <Button sx={headerAction} onClick={() => setUnavailableTour(false)}>Dismiss</Button>
      </Box>}
      <Box component="header" sx={{ minWidth: 0, borderBottom: '1px solid', borderColor: 'divider', bgcolor: surfaces.header }}>
        <Box sx={{
          width: '100%', maxWidth: 1800, mx: 'auto', minWidth: 0, display: 'flex', flexWrap: 'wrap',
          alignItems: 'center', justifyContent: 'space-between', px: { xs: .5, sm: 1.5, lg: 2.5 },
          columnGap: { xs: .25, sm: 1.5 }, minHeight: 51, py: .375,
          [workspaceSheets]: { flexWrap: 'nowrap', minHeight: 45, py: 0 },
        }}>
          <Stack direction="row" spacing={.75} sx={{ flex: '0 1 auto', alignItems: 'center', minWidth: 0 }}>
            <Box component="img" src="/favicon.svg" alt="" width={22} height={22}
              sx={{ flexShrink: 0, display: { xs: 'none', sm: 'block' } }} />
            <Box sx={{ minWidth: 0 }}>
              <Typography component="h1" sx={{
                fontWeight: 700, fontSize: { xs: 13, sm: 16, lg: 17 }, letterSpacing: '-.015em', lineHeight: 1.15,
                '@media (max-width: 359px)': { maxWidth: 100 },
              }}>{productName}</Typography>
              {deployment.isPreview && <Typography component="span" data-testid="preview-build-badge"
                sx={{ display: 'block', fontSize: 10, lineHeight: 1.2, color: 'warning.main', whiteSpace: 'nowrap' }}>
                Preview · PR #{deployment.previewPRNumber}
              </Typography>}
            </Box>
          </Stack>
          {!compact && navigation}
          <Stack direction="row" useFlexGap sx={{ alignItems: 'center', gap: { xs: .25, sm: .75 }, minWidth: 0, flexShrink: 0 }}>
            <PlanetarySystemMenu key={route} pack={pack} availablePacks={availablePacks} onSelect={id => changePack({ id })}
              onManage={() => setShowPacks(true)} />
            <Tooltip disableInteractive title="Manage &amp; Share plans">
              <Button id="map-plans" aria-label="Plans" aria-description="Manage &amp; Share plans" aria-haspopup="dialog"
                onClick={openPlans} sx={{ ...headerAction, color: 'primary.light', bgcolor: surfaces.control }}>
                <FolderOutlined sx={{ fontSize: 18 }} />Plans
              </Button>
            </Tooltip>
            {wideActions && <Tooltip disableInteractive title="GitHub">
              <IconButton component="a" href={projectUrl} target="_blank" rel="noopener noreferrer"
                aria-label={projectLabel} sx={infoAction}><GitHub sx={{ fontSize: 20 }} /></IconButton>
            </Tooltip>}
            {/* Keep the focused launcher mounted when its action changes at the breakpoint. */}
            <Tooltip disableInteractive title={aboutLabel}>
              <IconButton ref={aboutEntry} aria-label={aboutLabel} aria-haspopup={wideActions ? 'dialog' : 'menu'}
                aria-expanded={wideActions ? undefined : !!more} aria-controls={more ? 'header-options' : undefined}
                onClick={event => wideActions ? setAbout(true) : setMore(event.currentTarget)} sx={infoAction}>
                {wideActions ? <InfoOutlined sx={{ fontSize: 20 }} /> : <MoreVertRounded sx={{ fontSize: 20 }} />}
              </IconButton>
            </Tooltip>
            {!wideActions && (
              <Menu anchorEl={more} open={!!more} onClose={() => setMore(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{ list: { id: 'header-options', 'aria-label': 'More options', sx: { '& .MuiMenuItem-root': { minHeight: 44, gap: 1.25, fontSize: 14 } } } }}>
                <MenuItem onClick={() => { setMore(null); setAbout(true) }}><InfoOutlined fontSize="small" />About</MenuItem>
                <MenuItem component="a" href={projectUrl} target="_blank" rel="noopener noreferrer"
                  aria-label={projectLabel} onClick={() => setMore(null)}><GitHub fontSize="small" />GitHub</MenuItem>
              </Menu>
            )}
          </Stack>
        </Box>
      </Box>

      {map ? <>
        <WorkspaceBoundary>
          <Mission store={store} pack={pack} mapViewRef={mapViewRef} replacement={replacement} notice={notice} showRelays={showRelays}
            isCustomPack={isCustomPack} showPacks={showPacks}
            showAllowances={showAllowances} setShowAllowances={setShowAllowances}
            showAtmosphere={showAtmosphere} setShowAtmosphere={setShowAtmosphere}
            about={about} legacyLink={legacyLink} onWelcome={requestWelcome} closeAbout={closeAbout} onAboutExited={restoreAboutFocus} />
        </WorkspaceBoundary>
        {visitedCommnet && <WorkspaceBoundary>
          <RelayPlannerDialog key={pack.id} {...workspace} suffix={suffix} open={showRelays} onPlans={openPlans}
            onClose={closeRelays} onExited={restoreRelayFocus} notice={showRelays ? notice : undefined} />
        </WorkspaceBoundary>}
      </> : <Box component="main" key={route} aria-label={route && routes[route].label}
        sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflowY: 'auto' }}>
        {notice}
        <WorkspaceBoundary key={route === 'timeline' ? 'timeline' : pack.id}>
          {route === 'network' && !deferred && <Network {...workspace} />}
          {route === 'signals' && !deferred && <Signals {...workspace} actionsAvailable={!notice} />}
          {route === 'bodies' && <Bodies pack={pack} store={store} />}
          {route === 'timeline' && !deferred && <Timeline pack={pack} availablePacks={availablePacks} suffix={suffix} />}
          {!route && <Typography sx={{ p: 2 }}>Workspace not found.</Typography>}
        </WorkspaceBoundary>
        <EstimateInfoDialog open={about} initialSection="sources" pack={pack} customPack={isCustomPack}
          groups={[]} budget={null} notices={[]} warning={null} defaultReentry={false} atmosphericLanding={false}
          idealCapture={false} sourcesOnly legacyLink={legacyLink} onWelcome={requestWelcome} onClose={closeAbout} onExited={restoreAboutFocus} />
        <ConnectionAllowancesDialog open={showAllowances} pack={pack} plan={connectionPlan}
          onApply={options => { setConnectionPlan(options); setShowAllowances(false) }} onClose={() => setShowAllowances(false)} />
      </Box>}

      {compact && navigation}
      <PlanetPacksDialog open={showPacks} currentPack={pack} customPacks={customPacks} storageWarning={customPackState.warning}
        onImport={importPack} onSelect={id => changePack({ id, closeManager: true })}
        onRemove={id => {
          if (id === pack.id) changePack({ id: stockPack.id, remove: id })
          else removePack(id)
        }}
        onEditAllowances={() => { setShowPacks(false); setShowAllowances(true) }} onClose={() => setShowPacks(false)} />
      {packChange && <Dialog open fullWidth maxWidth="xs" sx={planPaper} role="alertdialog"
        aria-labelledby="switch-system-heading" aria-describedby="switch-system-impact" onClose={() => setPackChange(null)}>
        <DialogTitle id="switch-system-heading" sx={{ px: 2, py: 1.25, overflowWrap: 'anywhere' }}>
          Switch to {packChange.name}?
        </DialogTitle>
        <DialogContent id="switch-system-impact" sx={{ px: 2, overflowWrap: 'anywhere' }}>
          <Typography variant="body2">{packChange.request.remove
            ? 'Removing the active pack switches your system and clears these working inputs.'
            : 'Switching planetary systems clears these working inputs.'}</Typography>
          <Box component="ul" sx={{ pl: 2.5, mb: 0, typography: 'body2' }}>
            {packChange.affected.map(item => <li key={item}>{item}</li>)}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 2, py: 1, gap: .75 }}>
          <Button autoFocus size="small" sx={planAction} onClick={() => setPackChange(null)}>Cancel</Button>
          <Button size="small" color="error" variant="contained" sx={planAction}
            onClick={() => changePack(packChange.request, packChange.source)}>
            {packChange.request.remove ? 'Remove and switch' : 'Switch system'}
          </Button>
        </DialogActions>
      </Dialog>}
    </Box>
    {inspection && !previewing && <WorkspaceBoundary onReturn={bodies.close}>
      <Bodies pack={pack} store={store} />
    </WorkspaceBoundary>}
    </BodyNavigationContext.Provider>
    </AttachmentHost>
  )
}
