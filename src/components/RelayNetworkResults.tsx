import type { ReactNode } from 'react'
import { Alert, Box, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material'
import type { SuccessfulRelayPlan } from '../types/relay'
import { SignalSection } from './SignalEnvelope'
import { signalPanel } from './signalPanel'

const coverageLabels = {
  full: 'Full equatorial coverage', partial: 'Partial equatorial coverage',
  marginal: 'Coverage at boundary', none: 'No surface links',
} as const
const ringLabels = {
  available: 'Available', marginal: 'At limit', blocked: 'Body blocks links', 'out-of-range': 'Out of range',
} as const
export const relayStatusColor = {
  available: 'success.main', marginal: 'warning.main', blocked: 'error.main', 'out-of-range': 'error.main',
} as const
const efficiencyHelp = 'Kerbalism transmission efficiency is S^k. It scales science rate without changing raw CommNet signal strength.'
const scienceHelp = 'Science transmitted per second on this hop after transmission efficiency, Antenna speed and any minimum. Expressed in decimal bytes per second.'

function MetricText({ value }: { value: string }) {
  const unit = /^(.*) (\S+\/s|[GTM]?m|km)$/.exec(value)
  return unit ? <>{unit[1]} <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{unit[2]}</Box></> : value
}

function OverviewRow({ label, value, testId, color, reserveRate, compact, help }: {
  label: string; value: string; testId: string; color?: string; reserveRate?: boolean; compact?: boolean; help?: string
}) {
  const metric = <Box component="dd" data-testid={testId} aria-description={help} sx={{ m: 0, fontWeight: 600, textAlign: 'right',
    minWidth: 0, minHeight: reserveRate ? '3em' : undefined, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums', color }}>
    <MetricText value={value} />
  </Box>
  return <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: .75, fontSize: compact ? 12 : 13 }}>
    <Box component="dt" sx={{ color: 'text.secondary' }}>{label}</Box>
    {help ? <Tooltip describeChild title={<span>{help}</span>}>{metric}</Tooltip> : metric}
  </Stack>
}

export function NetworkOverview({ result, coverage, distance, period, dsn, home }: {
  result: SuccessfulRelayPlan | null; coverage: string; distance: string; period: string; dsn?: string; home: string
}) {
  return <Box sx={signalPanel}>
    <Typography component="h4" sx={{ fontSize: 14, fontWeight: 600 }}>Network overview</Typography>
    {result && <Stack component="dl" spacing={.65} sx={{ mt: 1, mb: 1 }}>
      <OverviewRow label="Equatorial coverage" value={coverage} testId="relay-coverage" color={result.coverageStatus === 'full' ? 'success.main' : undefined} />
      <OverviewRow label="Neighbor links" value={ringLabels[result.ringLinkStatus]} testId="relay-ring-status" color={relayStatusColor[result.ringLinkStatus]} />
      <OverviewRow label="Neighbor distance" value={distance} testId="relay-neighbor-distance" />
      <OverviewRow label="Orbital period" value={period} testId="relay-period" />
      {dsn !== undefined && <OverviewRow label="Maximum relay-to-DSN range" value={dsn} testId="relay-dsn-range" />}
    </Stack>}
    <Typography sx={{ mt: .75, color: 'text.secondary', fontSize: 12, lineHeight: 1.45 }}>
      A working local constellation still needs a separate connection back to {home}.
    </Typography>
  </Box>
}

export function NetworkStatus({ result }: { result: SuccessfulRelayPlan }) {
  const ring = result.ringLinkStatus
  const coverage = result.coverageStatus
  return <Alert role="status" severity={ring !== 'available' || coverage !== null && coverage !== 'full' ? 'warning' : 'success'}
    sx={{ py: 0, alignItems: 'center', '& .MuiAlert-message': { minWidth: 0 } }}>
    <Typography data-testid="relay-coverage-status" sx={{ fontSize: 14, fontWeight: 650 }}>
      {coverage === null ? 'No landable surface' : coverageLabels[coverage]}
    </Typography>
    <Typography sx={{ fontSize: 12 }}>
      {ring === 'available' ? 'Neighboring relays can communicate.' : ring === 'marginal' ? 'Neighbor links sit at a range or visibility limit.'
        : ring === 'blocked' ? 'The body blocks neighboring relay links.' : 'Neighboring relays are outside antenna range.'}
      {coverage === null && ' Orbital links are still modeled.'}
    </Typography>
  </Alert>
}

interface LinkPerformance {
  signal: string
  signalColor: string
  efficiency?: string
  rate?: string
}

function LinkMetric({ label, value, testId, description, kind, signalColor }: {
  label: string; value: string; testId: string; description: string; kind: 'signal' | 'stock' | 'efficiency' | 'rate'; signalColor?: string
}) {
  const fontSize = kind === 'stock' ? 28 : kind === 'signal' ? 24 : 20
  const longRate = kind === 'rate' && value.length > 13
  return <Tooltip describeChild title={<span>{description}</span>}>
    <Box sx={{ minWidth: 0, ...(kind === 'rate' ? { '@container (max-width: 270px)': { gridColumn: '1 / -1' } } : {}) }}>
      <Typography sx={{ fontSize: 11, lineHeight: 1.3, color: 'text.secondary', minHeight: kind === 'stock' ? undefined : '2.6em',
        ...(kind === 'rate' ? { '@container (max-width: 270px)': { minHeight: 0 } } : {}) }}>{label}</Typography>
      <Typography component="output" data-testid={testId} aria-description={description}
        sx={{ display: 'block', fontSize: longRate ? 16 : fontSize, fontWeight: 650, lineHeight: kind === 'stock' ? '32px' : kind === 'signal' ? '28px' : '24px',
          '@container (270px < width <= 320px)': { fontSize: kind === 'stock' ? 28 : kind === 'signal' ? 21 : longRate ? 15 : 18 },
          fontVariantNumeric: 'tabular-nums', minHeight: kind === 'rate' ? 48 : undefined, overflowWrap: 'anywhere',
          ...(kind === 'rate' ? { '@container (200px <= width <= 270px)': { minHeight: 24 } } : {}),
          color: kind === 'rate' ? 'primary.main' : kind === 'efficiency' ? 'text.primary' : signalColor }}>
        <MetricText value={value} />
      </Typography>
    </Box>
  </Tooltip>
}

function NeighborLinkCard({ values }: { values: LinkPerformance }) {
  return <Box sx={{ ...signalPanel, p: 1.1, containerType: 'inline-size' }}>
    <Typography component="h5" sx={{ fontSize: 13, fontWeight: 650 }}>Relay-to-relay link</Typography>
    <Box sx={{ mt: .65, display: 'grid', gap: .75, alignItems: 'start',
      gridTemplateColumns: values.efficiency === undefined ? '1fr' : 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.35fr)',
      '@container (max-width: 270px)': { gridTemplateColumns: values.efficiency === undefined ? '1fr' : 'repeat(2, minmax(0, 1fr))' } }}>
      <LinkMetric kind={values.efficiency === undefined ? 'stock' : 'signal'} label="Signal strength" value={values.signal} testId="relay-neighbor-signal" signalColor={values.signalColor}
        description="Raw CommNet signal strength between neighboring relays. Kerbalism damping changes transmission efficiency, not this signal strength." />
      {values.efficiency !== undefined && <LinkMetric kind="efficiency" label="Transmission efficiency" value={values.efficiency}
        testId="relay-neighbor-transmission-efficiency" description={efficiencyHelp} />}
      {values.rate !== undefined && <LinkMetric kind="rate" label="Science rate" value={values.rate} testId="relay-neighbor-rate" description={scienceHelp} />}
    </Box>
  </Box>
}

export function NetworkSurfaceAtRotation({ values }: { values: LinkPerformance }) {
  return <Stack component="dl" spacing={.3} sx={{ m: 0, mt: .55 }} data-testid="relay-current-surface">
    <OverviewRow compact label="Signal strength" value={values.signal} testId="relay-station-signal" color={values.signalColor}
      help="Raw CommNet signal strength of the strongest link from the blue surface point at the selected relay positions." />
    {values.efficiency !== undefined && <OverviewRow compact label="Transmission efficiency" value={values.efficiency}
      testId="relay-station-transmission-efficiency" help={efficiencyHelp} />}
    {values.rate !== undefined && <OverviewRow compact reserveRate label="Science rate" value={values.rate}
      testId="relay-station-rate" color="primary.main" help={scienceHelp} />}
  </Stack>
}

interface SurfacePerformance {
  worst: LinkPerformance
  best: LinkPerformance
  warning?: string
  rateUnavailable: boolean
}

function SurfaceRotationCard({ surface }: { surface: SurfacePerformance | null }) {
  return <Box component="section" sx={{ ...signalPanel, p: 1.1 }} data-testid="relay-surface-extrema">
    <Typography component="h5" sx={{ fontSize: 13, fontWeight: 650 }}>Surface-to-relay performance</Typography>
    {surface ? <>
      <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>Across the full rotation</Typography>
      <Table size="small" aria-label="Surface-to-relay performance across the full rotation" sx={{ mt: .3, tableLayout: 'fixed',
        '& .MuiTableCell-root': { borderColor: 'divider', px: .5, py: .38, fontSize: 12, lineHeight: 1.35, overflowWrap: 'anywhere' },
        '& .MuiTableBody-root tr:last-child > *': { borderBottom: 0 } }}>
        <TableHead>
          <TableRow>
            <TableCell scope="col" sx={{ width: '35%' }}>Metric</TableCell>
            <TableCell scope="col" align="right">Worst case</TableCell>
            <TableCell scope="col" align="right">Best case</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {([
            ['signal', 'Signal strength', 'Raw CommNet strength of the strongest surface hop at each extreme.'],
            ['efficiency', 'Transmission efficiency', efficiencyHelp],
            ['rate', 'Science rate', scienceHelp],
          ] as const).map(([key, label, help]) => surface.worst[key] === undefined ? null : <TableRow key={key}>
            <TableCell component="th" scope="row" sx={{ color: 'text.secondary' }}>
              <Tooltip describeChild title={<span>{help}</span>}><Box component="span">{label}</Box></Tooltip>
            </TableCell>
            {(['worst', 'best'] as const).map(extreme => <TableCell key={extreme} align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
              <Box component="output" data-testid={`relay-surface-${extreme}-${key}`} sx={{ fontWeight: key === 'signal' ? 700 : 550,
                fontSize: key === 'signal' ? 16 : undefined,
                color: key === 'signal' ? surface[extreme].signalColor : key === 'rate' ? 'primary.main' : undefined }}>
                <MetricText value={surface[extreme][key]!} />
              </Box>
            </TableCell>)}
          </TableRow>)}
        </TableBody>
      </Table>
      {surface.warning && <Typography data-testid="relay-surface-warning" sx={{ mt: .5, fontSize: 12, color: 'warning.light' }}>{surface.warning}</Typography>}
      {surface.rateUnavailable && <Typography data-testid="relay-surface-rate-unavailable" sx={{ mt: .5, fontSize: 12, color: 'warning.light' }}>
        Science rate is unavailable for this setup.
      </Typography>}
    </> : <Typography sx={{ mt: .5, fontSize: 12, color: 'text.secondary' }}>This body has no modeled surface link.</Typography>}
  </Box>
}

export function NetworkLinkPerformance({ relay, surface, note }: { relay: LinkPerformance; surface: SurfacePerformance | null; note?: ReactNode }) {
  return <Stack component="section" spacing={.75} data-testid="network-link-performance" sx={{ containerType: 'inline-size' }}>
    <SignalSection number={2}>Link performance</SignalSection>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: .75,
      '@container (min-width: 520px)': { gridTemplateColumns: 'minmax(0, .85fr) minmax(0, 1.15fr)' } }}>
      <NeighborLinkCard values={relay} />
      <SurfaceRotationCard surface={surface} />
    </Box>
    {note}
  </Stack>
}
