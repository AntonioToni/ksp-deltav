import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Box, Button, Typography, useMediaQuery } from '@mui/material'
import { compactWorkspace, shortLandscape } from '../responsive'
import { surfaces } from '../theme'

const views = [['network', 'Network'], ['setup', 'Setup'], ['results', 'Results'], ['deployment', 'Deployment']] as const
export type NetworkView = typeof views[number][0]

interface Props {
  setup: ReactNode
  network: ReactNode
  results: ReactNode
  deployment: ReactNode
  summary: string
  view: NetworkView
  onView: (view: NetworkView) => void
  focusRequest: { view: NetworkView; selector: string; fallback?: string } | null
}

const scroll = { minWidth: 0, minHeight: 0, overflowY: 'auto', overscrollBehaviorY: 'contain', scrollPaddingBlock: 12 } as const
const side = { ...scroll, gridRow: 1, p: 1.5, bgcolor: surfaces.panel } as const

// This workspace needs two pinned desktop side panels and exclusive compact views.
// Keep each panel mounted so edits, disclosures and diagram state survive view changes.
export default function NetworkWorkspaceLayout({ setup, network, results, deployment, summary, view, onView, focusRequest }: Props) {
  const compact = useMediaQuery(compactWorkspace)
  const root = useRef<HTMLDivElement>(null)
  const center = useRef<HTMLElement>(null)
  const setupPanel = useRef<HTMLElement>(null)
  const resultsPanel = useRef<HTMLElement>(null)
  const panelScroll = useRef<Partial<Record<NetworkView, number>>>({})
  const last = useRef({ view, compact, request: focusRequest })
  const focusInWorkspace = useRef<HTMLElement | null>(null)
  const previousView = useRef<NetworkView>('network')
  const escapeFrom = useRef<NetworkView | null>(null)
  const prefix = useId()
  const networkId = prefix + '-network'
  const setupId = prefix + '-setup'
  const resultsId = prefix + '-results'
  const deploymentId = prefix + '-deployment'

  useLayoutEffect(() => {
    const previous = last.current
    last.current = { view, compact, request: focusRequest }
    const panel = view === 'setup' ? setupPanel.current : view === 'results' ? resultsPanel.current : center.current
    if (compact && (previous.view !== view || previous.compact !== compact)) {
      panel?.scrollTo(0, panelScroll.current[view] ?? 0)
    }
    const active = focusInWorkspace.current
    const focusTarget = view === 'deployment' ? document.getElementById(deploymentId) : panel
    if (focusRequest && focusRequest !== previous.request) {
      const field = root.current?.querySelector<HTMLElement>(focusRequest.selector)
      const fallback = focusRequest.fallback ? root.current?.querySelector<HTMLElement>(focusRequest.fallback) : undefined
      const requested = field?.getClientRects().length ? field : fallback
      if (requested) requested.focus()
      else focusTarget?.focus()
    } else if (escapeFrom.current) {
      root.current?.querySelector<HTMLElement>(`[data-network-view="${escapeFrom.current}"]`)?.focus({ preventScroll: true })
      escapeFrom.current = null
    } else if ((compact && previous.view !== view) ||
        (previous.compact !== compact && active && !active.getClientRects().length)) {
      focusTarget?.focus({ preventScroll: true })
    }
  }, [compact, deploymentId, focusRequest, view])

  useLayoutEffect(() => {
    function trackFocus(event: FocusEvent) {
      const element = event.target as HTMLElement
      focusInWorkspace.current = root.current?.contains(element) ? element : null
    }
    document.addEventListener('focusin', trackFocus)
    return () => document.removeEventListener('focusin', trackFocus)
  }, [])

  // The keyboard can shrink the shell without crossing a layout breakpoint.
  // Keep the focused editor inside its own scroll region after a resize.
  useLayoutEffect(() => {
    const element = root.current
    if (!compact || !element) return
    const resize = new ResizeObserver(() => {
      const active = document.activeElement
      const panel = active?.closest('section[tabindex="-1"]')
      if (!(active instanceof HTMLElement) || !panel || !element.contains(panel)) return
      const bounds = panel.getBoundingClientRect()
      const field = active.getBoundingClientRect()
      if (field.top < bounds.top || field.bottom > bounds.bottom) active.scrollIntoView({ block: 'nearest' })
    })
    resize.observe(element)
    return () => resize.disconnect()
  }, [compact])

  function select(next: NetworkView) {
    if (next === view) return
    const panel = view === 'setup' ? setupPanel.current : view === 'results' ? resultsPanel.current : center.current
    if (panel) panelScroll.current[view] = panel.scrollTop
    previousView.current = view
    onView(next)
  }

  return <Box ref={root} data-network-workspace sx={{ display: 'flex', flex: 1, minWidth: 0, minHeight: 0, flexDirection: 'column', bgcolor: surfaces.overlay }}
    onKeyDown={event => {
      if (!compact || view === 'network' || event.key !== 'Escape' || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return
      escapeFrom.current = view
      select(view === 'deployment' && previousView.current !== 'deployment' ? previousView.current : 'network')
    }}>
    <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateRows: 'minmax(0, 1fr)',
      gridTemplateColumns: compact ? 'minmax(0, 1fr)' : 'clamp(280px, 24%, 330px) minmax(0, 1fr) clamp(295px, 25%, 372px)' }}>
      <Box component="section" id={setupId} ref={setupPanel} aria-label="Network setup" tabIndex={-1}
        hidden={compact && view !== 'setup'} onScroll={event => { if (compact) panelScroll.current.setup = event.currentTarget.scrollTop }}
        sx={{ ...side, gridColumn: 1, borderRight: compact ? 0 : '1px solid', borderColor: 'divider',
          ...(compact && { '& .MuiInputBase-root': { minHeight: 44 } }) }}>
        {setup}
      </Box>
      <Box component="section" ref={center} id={networkId} data-network-center={compact ? 'compact' : 'stacked'}
        aria-label="Network and deployment geometry" tabIndex={-1} hidden={compact && view !== 'network' && view !== 'deployment'}
        onScroll={event => { if (compact && (view === 'network' || view === 'deployment')) panelScroll.current[view] = event.currentTarget.scrollTop }}
        sx={{ ...scroll, gridColumn: compact ? 1 : 2, gridRow: 1, containerType: compact ? 'normal' : 'size' }}>
        <Box sx={{ display: 'grid', alignItems: 'start', alignContent: compact && view === 'network' ? 'safe center' : 'start',
          minHeight: '100%', width: '100%', maxWidth: 1312, mx: 'auto', p: { xs: 1.25, sm: 2 }, gap: 2,
          [`@media ${shortLandscape}`]: { alignContent: 'start', py: .75 } }}>
          <Box hidden={compact && view !== 'network'} sx={{ minWidth: 0 }}>{network}</Box>
          <Box component="section" id={deploymentId} aria-label="Deployment plan and geometry" tabIndex={-1}
            hidden={compact && view !== 'deployment'} sx={{ minWidth: 0 }}>
            {deployment}
          </Box>
        </Box>
      </Box>
      <Box component="section" id={resultsId} ref={resultsPanel} aria-label="Network results" tabIndex={-1}
        hidden={compact && view !== 'results'} onScroll={event => { if (compact) panelScroll.current.results = event.currentTarget.scrollTop }}
        sx={{ ...side, gridColumn: compact ? 1 : 3, borderLeft: compact ? 0 : '1px solid', borderColor: 'divider' }}>
        {results}
      </Box>
    </Box>
    {compact && <Box sx={{ flexShrink: 0, px: .5, borderTop: '1px solid', borderColor: 'divider', bgcolor: surfaces.panel }}>
      <Typography role="status" sx={{ fontSize: 12, textAlign: 'center', color: 'primary.light', pt: .5 }}>{summary}</Typography>
      <Box role="group" aria-label="Network views" sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: .25 }}>
        {views.map(([key, label]) => <Button key={key} data-network-view={key}
          sx={{ minHeight: 44, minWidth: 0, px: .5, fontSize: 12, lineHeight: 1.15,
            '&[aria-pressed="true"]': { bgcolor: surfaces.selected, color: 'text.primary' },
            '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: -2 } }}
          aria-pressed={view === key} aria-controls={{ network: networkId, setup: setupId, results: resultsId, deployment: deploymentId }[key]}
          onClick={() => select(key)}>{label}</Button>)}
      </Box>
    </Box>}
  </Box>
}
