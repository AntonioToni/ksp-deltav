import { useId, useRef, useState, type ReactNode } from 'react'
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
  const [deploymentOpen, setDeploymentOpen] = useState(false)
  const [priorCompact, setPriorCompact] = useState<View>('network')
  const bar = useRef<HTMLDivElement>(null)
  const id = useId()
  const region = (key: View) => `${id}-${key}`
  const views = [['network', 'Network'], ['setup', 'Setup'], ['results', 'Results'], ['deployment', 'Deployment']] as const

  function select(key: View) {
    if (key === 'deployment' && view !== 'deployment') setPriorCompact(view)
    setView(key)
    requestAnimationFrame(() => document.getElementById(region(key))?.focus({ preventScroll: true }))
  }
  function toggleDeployment() {
    setDeploymentOpen(!deploymentOpen)
    requestAnimationFrame(() => {
      if (deploymentOpen) {
        document.getElementById(region('network'))?.scrollTo(0, 0)
        bar.current?.querySelector<HTMLButtonElement>('[data-deployment-control]')?.focus()
      } else {
        const panel = document.getElementById(region('deployment'))
        panel?.focus({ preventScroll: true })
        panel?.scrollIntoView({ block: 'nearest' })
      }
    })
  }

  return <Box data-network-review sx={{ width: '100%', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', bgcolor: surfaces.overlay }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return
      if (compact && view !== 'network') {
        const back = view === 'deployment' ? priorCompact : 'network'
        const trigger = view
        setView(back)
        bar.current?.querySelector<HTMLButtonElement>(`[data-review-view="${trigger}"]`)?.focus()
      } else if (!compact && deploymentOpen && (event.target as Element).closest('[data-review-deployment]')) toggleDeployment()
    }}>
    {!compact && <Box ref={bar} sx={{ display: 'flex', alignItems: 'center', gap: .75, flexShrink: 0, px: 1.5, py: .5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: surfaces.panel }}>
      <Typography component="h2" sx={{ fontSize: 16, fontWeight: 700, mr: 'auto' }}>Network &amp; Deployment</Typography>
      <Button sx={action} aria-expanded={setupOpen} aria-controls={region('setup')} onClick={() => setSetupOpen(!setupOpen)}>Setup</Button>
      <Button sx={action} aria-expanded={resultsOpen} aria-controls={region('results')} onClick={() => setResultsOpen(!resultsOpen)}>Results</Button>
      <Button sx={action} data-deployment-control aria-expanded={deploymentOpen} aria-controls={region('deployment')} onClick={toggleDeployment}>Deployment</Button>
    </Box>}
    <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateRows: 'minmax(0, 1fr)', gridTemplateColumns: compact ? 'minmax(0, 1fr)' : `${setupOpen ? 'clamp(280px, 24%, 330px)' : '0px'} minmax(0, 1fr) ${resultsOpen ? 'clamp(295px, 25%, 372px)' : '0px'}` }}>
      <Box component="section" id={region('setup')} aria-label="Network setup" tabIndex={-1}
        hidden={compact ? view !== 'setup' : !setupOpen} sx={{ ...scroll, gridColumn: 1, gridRow: 1, p: 1.5, bgcolor: surfaces.panel, borderRight: !compact ? '1px solid' : 0, borderColor: 'divider' }}>
        {setup}
      </Box>
      <Box component="section" id={region('network')} aria-label="Network geometry" tabIndex={-1}
        hidden={compact && view !== 'network' && view !== 'deployment'} sx={{ ...scroll, gridColumn: compact ? 1 : 2, gridRow: 1 }}>
        <Box hidden={compact && view !== 'network'} sx={{ display: compact && view !== 'network' ? 'none' : 'flex', flexDirection: 'column', justifyContent: 'center',
          minHeight: compact ? '100%' : deploymentOpen ? 'min(345px, 100%)' : '100%', boxSizing: 'border-box', p: { xs: 1.25, sm: 2 }, borderBottom: deploymentOpen ? '1px solid' : 0, borderColor: 'divider',
          '@media (orientation: landscape) and (max-height: 500px) and (max-width: 1279px)': { justifyContent: 'flex-start', py: .75 } }}>
          <Box sx={{ mx: 'auto', width: '100%', maxWidth: 780 }}>{network}</Box>
        </Box>
        <Box component="section" data-review-deployment id={region('deployment')} aria-label="Deployment plan and geometry" tabIndex={-1}
          hidden={compact ? view !== 'deployment' : !deploymentOpen} sx={{ p: { xs: 1.25, sm: 2 }, bgcolor: surfaces.panel }}>
          {compact && <Button sx={{ ...action, mb: .75 }} onClick={() => {
            setView(priorCompact)
            bar.current?.querySelector<HTMLButtonElement>('[data-review-view="deployment"]')?.focus()
          }}>Back to {views.find(([key]) => key === priorCompact)?.[1]}</Button>}
          {deployment}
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
