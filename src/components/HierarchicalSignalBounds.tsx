import { Box, Button, Stack, Typography } from '@mui/material'
import { boundHopPerformance, type SeparationBounds } from '../utils/hierarchicalSignals'
import { pathPercent, pathRate } from '../utils/formatPathMetrics'
import { combineSignalPath, type HopPerformance, type PathHop, type PathRadio } from '../utils/signalPath'
import { signalPanel } from './signalPanel'

interface Link { hop: PathHop; separation: SeparationBounds }

export default function HierarchicalSignalBounds({ links, direct, kerbalism, formatDistance, onOpenAdvanced, unavailableRoute }: {
  links: readonly Link[]
  direct?: Link
  kerbalism: PathRadio['kerbalism']
  formatDistance: (value: number) => string
  onOpenAdvanced?: () => void
  unavailableRoute?: string
}) {
  const bounds = links.map(({ hop, separation }) => separation.status === 'success' ? boundHopPerformance(separation, hop, kerbalism) : null)
  const combined = links.length > 1 && !unavailableRoute && bounds.every(bound => bound !== null)
    ? { lower: combineSignalPath(bounds.map(bound => bound!.lower)), upper: combineSignalPath(bounds.map(bound => bound!.upper)) }
    : null
  const metrics = ({ lower, upper }: { lower: HopPerformance; upper: HopPerformance }) => <>
    <Typography sx={{ fontSize: 13 }}>Raw CommNet signal {pathPercent(lower.signal)} – {pathPercent(upper.signal)}</Typography>
    {kerbalism && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
      Transmission efficiency {lower.efficiency === null || upper.efficiency === null ? 'Unknown' : `${pathPercent(lower.efficiency)} – ${pathPercent(upper.efficiency)}`}
      {' · '}Science rate {lower.science === null || upper.science === null ? 'Unknown' : `${pathRate(lower.science)} – ${pathRate(upper.science)}`}
    </Typography>}
  </>
  function linkResult({ hop, separation }: Link, estimate: ReturnType<typeof boundHopPerformance> | null) {
    return <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: .75, overflowWrap: 'anywhere' }}>
      <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{hop.name}</Typography>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Maximum antenna range {formatDistance(hop.maximumRangeM)}</Typography>
      {separation.status === 'success' && estimate ? <>
        <Typography sx={{ fontSize: 13 }}>Separation {formatDistance(separation.min)} – {formatDistance(separation.max)}</Typography>
        {metrics(estimate)}
        {separation.min > hop.maximumRangeM && <Typography sx={{ fontSize: 12, color: 'warning.light' }}>Beyond antenna range throughout these bounds.</Typography>}
      </> : separation.status === 'unavailable' && <Typography sx={{ fontSize: 12 }}>{separation.reason}</Typography>}
    </Box>
  }

  return <Stack spacing={.75} sx={signalPanel} data-testid="signal-hierarchical-bounds" aria-label="Conservative orbital bounds">
    <Typography component="h4" sx={{ fontSize: 14, fontWeight: 600 }}>Conservative orbital bounds</Typography>
    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Body-centre estimates before blockage. The bounds may be wider than the attainable distances. Visibility and continuous connectivity are unknown.</Typography>
    {unavailableRoute && <Typography sx={{ fontSize: 12 }}>{unavailableRoute}</Typography>}
    {links.map((link, i) => <Box key={i}>{linkResult(link, bounds[i]!)}</Box>)}
    {links.length > 1 && !combined && !unavailableRoute && <Typography sx={{ fontSize: 12 }}>Combined relay bounds need separation estimates for every hop.</Typography>}
    {combined && <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: .75 }}>
      <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Relay chain · combined conservative bounds</Typography>
      {metrics(combined)}
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Hop extremes may occur in different configurations. Use simulation to compare both paths at shared positions.</Typography>
    </Box>}
    {direct && linkResult(direct, direct.separation.status === 'success' ? boundHopPerformance(direct.separation, direct.hop, kerbalism) : null)}
    {onOpenAdvanced && <Button size="small" sx={{ alignSelf: 'start' }} onClick={onOpenAdvanced}>Open Advanced</Button>}
  </Stack>
}
