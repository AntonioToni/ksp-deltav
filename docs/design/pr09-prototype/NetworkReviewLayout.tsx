import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Box, Button, Typography, useMediaQuery } from '@mui/material'
import { compactWorkspace } from '../responsive'
import { surfaces } from '../theme'

type View = 'network' | 'setup' | 'results' | 'deployment'

interface Props {
  setup: ReactNode
  network: ReactNode
  results: ReactNode
  deployment: ReactNode
  summary: string
  initialSetup: boolean
}

const scroll = { minWidth: 0, minHeight: 0, overflowY: 'auto', overscrollBehaviorY: 'contain', scrollPaddingBlock: 12 } as const
const action = { minHeight: 44, minWidth: 0, px: 1, whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.15,
  '&[aria-pressed="true"], &[aria-expanded="true"]': { bgcolor: surfaces.selected, color: 'text.primary' },
  '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: -2 },
} as const

export default function NetworkReviewLayout({ setup, network, results, deployment, summary, initialSetup }: Props) {
  const compact = useMediaQuery(compactWorkspace)
  const [view, setView] = useState<View>(initialSetup ? 'setup' : 'network')
  const [setupOpen, setSetupOpen] = useState(true)
  const [resultsOpen, setResultsOpen] = useState(true)
  const [deploymentChoice, setDeploymentChoice] = useState<boolean>()
  const [center, setCenter] = useState({ width: 0, height: 0 })
  const centerRef = useRef<HTMLElement>(null)
  const deploymentTrigger = useRef<HTMLButtonElement>(null)
  const scrollByView = useRef<Partial<Record<View, number>>>({})
  const layout = new URLSearchParams(location.search).get('layout')
  const deploymentOpen = deploymentChoice ?? (center.width >= 680 && center.height >= 730)
  const beside = !compact && deploymentOpen && (
    layout === 'beside' || (layout !== 'stacked' && center.width >= 1160 && center.height >= 740)
  )
  const centerLayout = compact ? 'compact' : beside ? 'beside' : deploymentOpen ? 'stacked' : 'network'
  useEffect(() => {
    const element = centerRef.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        const { width, height } = entry.contentRect
        setCenter({ width, height })
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const [priorCompact, setPriorCompact] = useState<View>('network')
  const bar = useRef<HTMLDivElement>(null)
  const id = useId()
  const region = (key: View) => `${id}-${key}`
  const views = [['network', 'Network'], ['setup', 'Setup'], ['results', 'Results'], ['deployment', 'Deployment']] as const

  function select(key: View, restoreTrigger?: View) {
    if (key === view) return
    const activeScroll = view === 'deployment' ? centerRef.current : document.getElementById(region(view))
    if (activeScroll) scrollByView.current[view] = activeScroll.scrollTop
    if (key === 'deployment') setPriorCompact(view)
    setView(key)
    requestAnimationFrame(() => {
      const target = document.getElementById(region(key))
      const scroller = key === 'deployment' ? centerRef.current : target
      scroller?.scrollTo(0, scrollByView.current[key] ?? 0)
      if (restoreTrigger) bar.current?.querySelector<HTMLButtonElement>(`[data-review-view="${restoreTrigger}"]`)?.focus()
      else target?.focus({ preventScroll: true })
    })
  }
  function toggleDeployment() {
    setDeploymentChoice(!deploymentOpen)
    if (deploymentOpen) {
      deploymentTrigger.current?.focus({ preventScroll: true })
      centerRef.current?.scrollTo(0, 0)
    }
  }

  return <Box data-network-review sx={{ width: '100%', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', bgcolor: surfaces.overlay }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return
      if (compact && view !== 'network') {
        select(view === 'deployment' ? priorCompact : 'network', view)
      } else if (!compact && deploymentOpen && (event.target as Element).closest('[data-review-deployment]')) toggleDeployment()
    }}>
    {!compact && <Box role="group" aria-label="Workspace panels" sx={{ display: 'flex', alignItems: 'center', gap: .75,
      flexShrink: 0, px: 1.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: surfaces.panel }}>
      <Button sx={{ ...action, mr: 'auto', minHeight: 34 }} aria-expanded={setupOpen} aria-controls={region('setup')} onClick={() => setSetupOpen(!setupOpen)}>{setupOpen ? 'Hide Setup' : 'Show Setup'}</Button>
      <Button sx={{ ...action, minHeight: 34 }} ref={deploymentTrigger} aria-expanded={deploymentOpen} aria-controls={region('deployment')} onClick={toggleDeployment}>{deploymentOpen ? 'Hide Deployment' : 'Show Deployment'}</Button>
      <Button sx={{ ...action, minHeight: 34 }} aria-expanded={resultsOpen} aria-controls={region('results')} onClick={() => setResultsOpen(!resultsOpen)}>{resultsOpen ? 'Hide Results' : 'Show Results'}</Button>
    </Box>}
    <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateRows: 'minmax(0, 1fr)', gridTemplateColumns: compact ? 'minmax(0, 1fr)' : `${setupOpen ? 'clamp(280px, 24%, 330px)' : '0px'} minmax(0, 1fr) ${resultsOpen ? 'clamp(295px, 25%, 372px)' : '0px'}` }}>
      <Box component="section" id={region('setup')} aria-label="Network setup" tabIndex={-1}
        hidden={compact ? view !== 'setup' : !setupOpen} sx={{ ...scroll, gridColumn: 1, gridRow: 1, p: 1.5, bgcolor: surfaces.panel, borderRight: !compact ? '1px solid' : 0, borderColor: 'divider' }}>
        {setup}
      </Box>
      <Box component="section" ref={centerRef} id={region('network')} data-center-layout={centerLayout}
        aria-label="Network geometry" tabIndex={-1} hidden={compact && view !== 'network' && view !== 'deployment'}
        sx={{ ...scroll, gridColumn: compact ? 1 : 2, gridRow: 1, containerType: compact ? 'normal' : 'inline-size' }}>
        <Box sx={{ display: 'grid', alignItems: 'start', alignContent: deploymentOpen && !compact ? 'start' : 'stretch', minHeight: '100%',
          gridTemplateColumns: beside ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)' }}>
          <Box hidden={compact && view !== 'network'} sx={{ minWidth: 0, p: { xs: 1.25, sm: 2 },
            alignSelf: deploymentOpen && !compact ? 'start' : 'center',
            '@media (orientation: landscape) and (max-height: 500px) and (max-width: 1279px)': { alignSelf: 'start', py: .75 } }}>
            <Box sx={{ mx: 'auto', width: '100%', maxWidth: beside ? 'none' : 1040 }}>{network}</Box>
          </Box>
          <Box component="section" data-review-deployment id={region('deployment')} aria-label="Deployment plan and geometry" tabIndex={-1}
            hidden={compact ? view !== 'deployment' : !deploymentOpen}
            sx={{ minWidth: 0, p: { xs: 1.25, sm: 2 }, borderColor: 'divider',
              borderLeft: beside ? '1px solid' : 0, borderTop: !beside && !compact ? '1px solid' : 0 }}>
            {compact && <Button sx={{ ...action, mb: .75 }} onClick={() => select(priorCompact, 'deployment')}>
              Back to {views.find(([key]) => key === priorCompact)?.[1]}
            </Button>}
            {deployment}
          </Box>
        </Box>
      </Box>
      <Box component="section" id={region('results')} aria-label="Network results" tabIndex={-1}
        hidden={compact ? view !== 'results' : !resultsOpen} sx={{ ...scroll, gridColumn: compact ? 1 : 3, gridRow: 1, p: 1.5, bgcolor: surfaces.panel, borderLeft: !compact ? '1px solid' : 0, borderColor: 'divider' }}>
        {results}
      </Box>
    </Box>
    {compact && <Box ref={bar} sx={{ flexShrink: 0, px: .5, borderTop: '1px solid', borderColor: 'divider', bgcolor: surfaces.panel }}>
      <Typography role="status" sx={{ fontSize: 12, textAlign: 'center', color: 'primary.light', pt: .5 }}>{summary}</Typography>
      <Box role="group" aria-label="Network views" sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: .25 }}>
        {views.map(([key, label]) => <Button key={key} data-review-view={key} sx={{ ...action, fontSize: 12 }} aria-pressed={view === key} aria-controls={region(key)} onClick={() => select(key)}>{label}</Button>)}
      </Box>
    </Box>}
  </Box>
}
