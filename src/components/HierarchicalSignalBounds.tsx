import { Alert, Box, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { boundHopPerformance, type SeparationBounds } from '../utils/hierarchicalSignals'
import { boundedPercent, pathRate } from '../utils/formatPathMetrics'
import { combineSignalPath, type HopPerformance, type PathHop, type PathRadio } from '../utils/signalPath'
import { SignalSection } from './SignalEnvelope'
import { signalComparisonPanel, signalComparisonTable, signalPanel } from './signalPanel'

interface Link { hop: PathHop; separation: SeparationBounds }
interface Bounds { lower: HopPerformance; upper: HopPerformance }

const smallText = { fontSize: 12, color: 'text.secondary', overflowWrap: 'anywhere' } as const
const rangeStatuses = {
  within: ['Within antenna range', 'The separation bound stays below the antenna limit before blockage.', 'success'],
  spans: ['Antenna range may be insufficient', 'The separation bounds include distances at or beyond the antenna limit.', 'warning'],
  outside: ['Beyond antenna range', 'The entire separation interval is at or beyond the antenna limit.', 'error'],
  unknown: ['Antenna range check unavailable', 'Separation data is incomplete.', 'info'],
} as const

function rangeStatus({ hop, separation }: Link) {
  if (separation.status === 'unavailable') return 'unknown'
  if (separation.min >= hop.maximumRangeM) return 'outside'
  return separation.max < hop.maximumRangeM ? 'within' : 'spans'
}

function intervalText(lower: string, upper: string) {
  return lower === upper ? lower : `${lower} – ${upper}`
}

function performanceText(bounds: Bounds | null, key: 'signal' | 'efficiency' | 'science') {
  const lower = bounds?.lower[key], upper = bounds?.upper[key]
  if (lower == null || upper == null) return 'Unknown'
  const format = key === 'science' ? pathRate : boundedPercent
  return intervalText(format(lower), format(upper))
}

function IntervalBar({ from, to, maximum = 1, threshold, label, compact = false }: {
  from: number; to: number; maximum?: number; threshold?: number; label: string; compact?: boolean
}) {
  const at = (value: number) => `${value / maximum * 100}%`
  return <Box role="img" aria-label={label} sx={{ position: 'relative', height: compact ? 4 : 8, overflow: 'hidden', borderRadius: 1, bgcolor: 'divider' }}>
    {threshold !== undefined && <Box sx={{ position: 'absolute', inset: 0, left: at(threshold), bgcolor: 'warning.dark', opacity: .45 }} />}
    <Box sx={{ position: 'absolute', top: 0, bottom: 0, left: `min(${at(from)}, calc(100% - 2px))`,
      width: at(to - from), minWidth: 2, borderRadius: 1, bgcolor: '#92d5c6' }} />
    {threshold !== undefined && <Box sx={{ position: 'absolute', top: 0, bottom: 0,
      left: `min(${at(threshold)}, calc(100% - 2px))`, width: 2, bgcolor: 'warning.light' }} />}
  </Box>
}

function PerformanceCards({ bounds, separation, kerbalism, formatDistance, limit }: {
  bounds: Bounds; separation?: Extract<SeparationBounds, { status: 'success' }>
  kerbalism: boolean; formatDistance: (value: number) => string; limit?: (end: 'lower' | 'upper') => string
}) {
  return <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: .75 }}>
    {(['lower', 'upper'] as const).map(end => {
      const data = bounds[end]
      return <Box key={end} sx={{ ...signalPanel, p: 1.05, borderTop: '2px solid', borderTopColor: end === 'upper' ? 'primary.main' : 'divider' }}>
        <Typography sx={smallText}>{end === 'lower' ? 'Lower signal bound' : 'Upper signal bound'}</Typography>
        <Typography component="output" data-testid={`hierarchy-signal-${end}`} sx={{ display: 'block', fontSize: { xs: 22, sm: 28 }, lineHeight: 1.25,
          fontWeight: 700, color: end === 'upper' ? 'primary.light' : 'text.primary', fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{boundedPercent(data.signal)}</Typography>
        {separation && <Typography sx={{ ...smallText, mt: .35 }}>
          {end === 'lower' ? 'Upper separation bound' : 'Lower separation bound'} · {formatDistance(end === 'lower' ? separation.max : separation.min)}
        </Typography>}
        {limit && <Typography sx={{ ...smallText, mt: .35 }}>{limit(end)}</Typography>}
        {kerbalism && <>
          <Typography sx={{ ...smallText, mt: .45 }}>Transmission efficiency · {data.efficiency === null ? 'Unknown' : boundedPercent(data.efficiency)}</Typography>
          <Typography sx={{ ...smallText, color: 'primary.light' }}>Science rate · {pathRate(data.science)}</Typography>
        </>}
      </Box>
    })}
  </Box>
}

export default function HierarchicalSignalBounds({ links, direct, kerbalism, formatDistance, onOpenAdvanced, unavailableRoute }: {
  links: readonly Link[]
  direct?: Link
  kerbalism: PathRadio['kerbalism']
  formatDistance: (value: number) => string
  onOpenAdvanced?: () => void
  unavailableRoute?: string
}) {
  const estimate = ({ hop, separation }: Link) => separation.status === 'success' ? boundHopPerformance(separation, hop, kerbalism) : null
  const bounds = links.map(estimate)
  const single = links.length === 1 ? links[0] : undefined
  const combined = !single && !unavailableRoute && bounds.every(bound => bound !== null)
    ? { lower: combineSignalPath(bounds.map(bound => bound!.lower)), upper: combineSignalPath(bounds.map(bound => bound!.upper)) }
    : null
  const performance = single ? bounds[0] : combined
  const directBounds = direct ? estimate(direct) : null
  const states = links.map(rangeStatus)
  const [title, detail, severity] = single ? rangeStatuses[states[0]!] : states.includes('outside')
    ? ['Relay hop beyond antenna range', 'At least one configured hop is outside range throughout its separation bounds.', 'error'] as const
    : states.includes('unknown') || unavailableRoute ? ['Relay range check unavailable', unavailableRoute ?? 'Separation data is missing for at least one hop.', 'info'] as const
    : states.includes('spans') ? ['Relay range may be insufficient', 'At least one hop could reach the antenna limit.', 'warning'] as const
    : ['Relay hops within antenna range', 'Every configured hop’s upper separation bound stays below its antenna limit before blockage.', 'success'] as const
  const active = single?.separation
  const signalBar = (value: Bounds, compact = false) => <IntervalBar from={value.lower.signal} to={value.upper.signal} compact={compact}
    label={`Raw CommNet signal interval on a 0–100% scale: ${performanceText(value, 'signal')}`} />
  const limit = (end: 'lower' | 'upper') => {
    const value = combined![end]
    return `Lowest hop signal bound · ${links[value.lowestHop]!.hop.name}`
  }

  return <Stack spacing={1} sx={{ minWidth: 0 }} data-testid="signal-hierarchical-bounds" aria-label="Conservative orbital bounds">
    <Alert severity={severity} role="status" sx={{ py: 0, alignItems: 'center', '& .MuiAlert-message': { minWidth: 0 } }}>
      <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{title}</Typography>
      <Typography sx={{ fontSize: 12 }}>{detail}</Typography>
      {single && <Typography sx={{ fontSize: 12, mt: .25 }}>Maximum antenna range <Box component="output" data-testid="signal-range" sx={{ fontWeight: 700 }}>{formatDistance(single.hop.maximumRangeM)}</Box></Typography>}
    </Alert>
    <Stack direction="row" sx={{ gap: .5, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
      <SignalSection number={2}>{single ? 'Link performance bounds' : 'Relay chain performance bounds'}</SignalSection>
      <Typography sx={smallText}>Conservative · Before blockage</Typography>
    </Stack>
    {performance ? <PerformanceCards bounds={performance} separation={active?.status === 'success' ? active : undefined}
      kerbalism={!!kerbalism} formatDistance={formatDistance} limit={combined ? limit : undefined} />
      : <Typography sx={smallText}>{active?.status === 'unavailable' ? active.reason : 'Combined relay bounds need separation estimates for every hop.'}</Typography>}
    {direct && <Box component="details" sx={signalComparisonPanel} data-testid="hierarchy-path-comparison">
      <Box component="summary">Compare connection paths <Box component="span" sx={{ color: 'text.secondary', ml: .75 }}>· Direct {performanceText(directBounds, 'signal')}</Box></Box>
      <Stack spacing={.5} sx={{ mt: .5 }}>
        <Table size="small" aria-label="Conservative performance before blockage" sx={signalComparisonTable}>
          <TableHead><TableRow><TableCell scope="col" sx={{ width: '32%' }}>Metric</TableCell><TableCell scope="col" align="right">Direct</TableCell><TableCell scope="col" align="right">Via relays</TableCell></TableRow></TableHead>
          <TableBody>{(['signal', ...(kerbalism ? ['efficiency', 'science'] as const : [])] as const).map(key =>
            <TableRow key={key}><TableCell component="th" scope="row">{{ signal: 'Signal strength', efficiency: 'Transmission efficiency', science: 'Science rate' }[key]}</TableCell>
              <TableCell align="right">{performanceText(directBounds, key)}</TableCell><TableCell align="right">{performanceText(combined, key)}</TableCell>
            </TableRow>)}</TableBody>
        </Table>
        <Typography sx={smallText}>{direct.hop.name} · Maximum antenna range {formatDistance(direct.hop.maximumRangeM)}
          {direct.separation.status === 'success' ? ` · Separation ${intervalText(formatDistance(direct.separation.min), formatDistance(direct.separation.max))}` : ` · ${direct.separation.reason}`}</Typography>
        <Typography sx={smallText}>Use Advanced simulation to compare both paths at shared positions.</Typography>
      </Stack>
    </Box>}
    <Stack spacing={.9} sx={signalPanel}>
      <SignalSection number={3}>{single ? 'Conservative orbital bounds' : 'Individual links'}</SignalSection>
      {single ? <>
        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{single.hop.name}</Typography>
        {active?.status === 'success' && performance && <>
          <Typography sx={smallText}>Separation {intervalText(formatDistance(active.min), formatDistance(active.max))}</Typography>
          <IntervalBar from={active.min} to={active.max} maximum={Math.max(active.max, single.hop.maximumRangeM)}
            threshold={single.hop.maximumRangeM} label="Separation interval relative to maximum antenna range" />
          <Stack direction="row" sx={{ ...smallText, justifyContent: 'space-between', flexWrap: 'wrap', gap: .5 }}>
            <span>0 m</span><span>{formatDistance(Math.max(active.max, single.hop.maximumRangeM))}</span>
          </Stack>
          <Typography sx={smallText}><Box component="span" sx={{ color: 'warning.light' }}>│</Box> Antenna limit {formatDistance(single.hop.maximumRangeM)}</Typography>
          <Typography sx={smallText}>Raw CommNet signal {performanceText(performance, 'signal')}</Typography>
          {signalBar(performance)}
          <Stack direction="row" sx={{ ...smallText, justifyContent: 'space-between' }}><span>0%</span><span>100%</span></Stack>
        </>}
      </> : <Stack component="ol" spacing={.85} sx={{ m: 0, pl: 0, listStyle: 'none' }}>
        {links.map((link, i) => {
          const separation = link.separation, value = bounds[i]
          const signalLimit = combined?.lower.lowestHop === i
          const rateLimit = combined?.lower.scienceHop === i
          return <Stack component="li" key={i} direction="row" spacing={.75} sx={{ alignItems: 'start' }}>
            <Box aria-hidden sx={{ px: .65, py: .2, borderRadius: .75, bgcolor: '#73c8fa22', color: 'primary.light', fontSize: 11 }}>{i + 1}</Box>
            <Stack spacing={.4} sx={{ minWidth: 0, flex: 1 }}>
              <Stack direction="row" sx={{ gap: .5, justifyContent: 'space-between', flexWrap: 'wrap', fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>
                <span>{link.hop.name}</span><Box component="span" sx={{ color: 'primary.light' }}>{performanceText(value ?? null, 'signal')}</Box>
              </Stack>
              {value && signalBar(value, true)}
              <Typography sx={smallText}>{separation.status === 'success' ? `Separation ${intervalText(formatDistance(separation.min), formatDistance(separation.max))} · ` : ''}
                Maximum antenna range {formatDistance(link.hop.maximumRangeM)}</Typography>
              {kerbalism && value && <Typography sx={smallText}>Transmission efficiency {performanceText(value, 'efficiency')} · Science rate {performanceText(value, 'science')}</Typography>}
              <Typography sx={smallText}>{separation.status === 'unavailable' ? separation.reason : rangeStatuses[states[i]!][0]}
                {separation.status === 'success' && ' · Visibility unknown'}
                {signalLimit && ' · Weakest lower signal bound'}{rateLimit && ' · Slowest lower science bound'}</Typography>
            </Stack>
          </Stack>
        })}
      </Stack>}
    </Stack>
    <Typography sx={smallText}>These body-centre bounds can be wider than the attainable intervals. Visibility and continuous connectivity are unknown.
      {!single && ' Hop extremes may occur in different configurations.'}</Typography>
    {onOpenAdvanced && <Button size="small" sx={{ alignSelf: 'start' }} onClick={onOpenAdvanced}>Open Advanced</Button>}
  </Stack>
}
