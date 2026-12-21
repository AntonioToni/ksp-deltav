import type { ReactNode } from 'react'
import { Alert, Box, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { RelayTooltip as Tooltip } from './RelayOverlays'
import { relayStatusColor } from '../theme'
import type { SuccessfulRelayPlan } from '../types/relay'
import { CommNetSection } from './CommNetSections'
import { commNetGap, commNetPanel, commNetType } from './commNetStyles'

const coverageLabels = {
  full: 'Full equatorial coverage', partial: 'Partial equatorial coverage',
  marginal: 'Coverage at boundary', none: 'No surface links',
} as const
const ringLabels = {
  available: 'Available', marginal: 'At limit', blocked: 'Body blocks links', 'out-of-range': 'Out of range',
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
  const metric = <Box component="dd" data-testid={testId} aria-description={help} sx={{ m: 0, fontWeight: 500, textAlign: 'right',
    minWidth: 0, minHeight: reserveRate ? '3em' : undefined, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums', color }}>
    <MetricText value={value} />
  </Box>
  return <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: commNetGap.sm, ...(compact ? commNetType.caption : commNetType.body) }}>
    <Box component="dt" sx={{ color: 'text.secondary' }}>{label}</Box>
    {help ? <Tooltip describeChild title={<span>{help}</span>}>{metric}</Tooltip> : metric}
  </Stack>
}

export function NetworkOverview({ result, coverage, distance, period, dsn, spacing }: {
  result: SuccessfulRelayPlan; coverage: string; distance: string; period: string; dsn?: string; spacing?: string
}) {
  return <Box component="section" sx={commNetPanel}>
    <CommNetSection>Network overview</CommNetSection>
    <Stack component="dl" spacing={.75} sx={{ mt: commNetGap.sm, mb: 0 }}>
      <OverviewRow label="Equatorial coverage" value={coverage} testId="relay-coverage" color={result.coverageStatus === 'full' ? 'success.main' : undefined} />
      <OverviewRow label="Neighbor links" value={ringLabels[result.ringLinkStatus]} testId="relay-ring-status" color={relayStatusColor[result.ringLinkStatus]} />
      <OverviewRow label="Neighbor distance" value={distance} testId="relay-neighbor-distance" />
      {spacing && <OverviewRow label="Relay spacing" value={spacing} testId="relay-neighbor-spacing" />}
      <OverviewRow label="Orbital period" value={period} testId="relay-period" />
      {dsn !== undefined && <OverviewRow label="Maximum relay-to-DSN range" value={dsn} testId="relay-dsn-range" />}
    </Stack>
  </Box>
}

export function NetworkStatus({ result, compactSuccess }: { result: SuccessfulRelayPlan; compactSuccess?: boolean }) {
  const ring = result.ringLinkStatus
  const coverage = result.coverageStatus
  if (compactSuccess && coverage === 'full' && ring === 'available') return <Typography data-testid="relay-coverage-status"
    sx={{ ...commNetType.secondary, color: 'success.light' }}>{coverageLabels.full}</Typography>
  return <Alert role="status" severity={ring !== 'available' || coverage !== null && coverage !== 'full' ? 'warning' : 'success'}
    sx={{ py: 0, alignItems: 'center', '& .MuiAlert-message': { minWidth: 0 } }}>
    <Typography data-testid="relay-coverage-status" sx={{ ...commNetType.body, fontWeight: 700 }}>
      {coverage === null ? 'No landable surface' : coverageLabels[coverage]}
    </Typography>
    {ring !== 'available' && <Typography sx={commNetType.secondary}>
      {ring === 'marginal' ? 'Neighbor links sit at a range or visibility limit.'
        : ring === 'blocked' ? 'The body blocks neighboring relay links.' : 'Neighboring relays are outside antenna range.'}
    </Typography>}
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
  const fontSize = kind === 'signal' ? 24 : 20
  const longRate = kind === 'rate' && value.length > 13
  return <Tooltip describeChild title={<span>{description}</span>}>
    <Box sx={{ minWidth: 0, ...(kind === 'rate' ? { '@container (max-width: 270px)': { gridColumn: '1 / -1' } } : {}) }}>
      <Typography sx={{ ...commNetType.caption, color: 'text.secondary', minHeight: kind === 'stock' ? undefined : '2.8em',
        ...(kind === 'rate' ? { '@container (max-width: 270px)': { minHeight: 0 } } : {}) }}>{label}</Typography>
      <Typography component="output" data-testid={testId} aria-description={description}
        sx={{ display: 'block', ...commNetType.result,
          ...(kind !== 'stock' && { fontSize: longRate ? 16 : fontSize,
            '@container (270px < width <= 320px)': { fontSize: kind === 'signal' ? 21 : longRate ? 15 : 18 } }),
          fontVariantNumeric: 'tabular-nums', minHeight: kind === 'rate' ? 48 : undefined, overflowWrap: 'anywhere',
          ...(kind === 'rate' ? { '@container (200px <= width <= 270px)': { minHeight: 24 } } : {}),
          color: kind === 'rate' ? 'primary.main' : kind === 'efficiency' ? 'text.primary' : signalColor }}>
        <MetricText value={value} />
      </Typography>
    </Box>
  </Tooltip>
}

function NeighborLinkCard({ values }: { values: LinkPerformance }) {
  return <Box sx={{ ...commNetPanel, containerType: 'inline-size' }}>
    <Typography component="h4" sx={{ ...commNetType.body, fontWeight: 700 }}>Relay-to-relay link</Typography>
    <Box sx={{ mt: commNetGap.sm, display: 'grid', gap: commNetGap.sm, alignItems: 'start',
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
  return <Box component="section" sx={commNetPanel} data-testid="relay-surface-extrema">
    <Typography component="h4" sx={{ ...commNetType.body, fontWeight: 700 }}>Surface-to-relay performance</Typography>
    {surface ? <>
      {surface.worst.efficiency === undefined ? <Box sx={{ mt: commNetGap.sm, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: commNetGap.sm }}>
        <LinkMetric kind="stock" label="Worst-case signal" value={surface.worst.signal} testId="relay-surface-worst-signal" signalColor={surface.worst.signalColor}
          description="Lowest raw CommNet strength of the strongest surface hop across a full rotation, midway between relays." />
        <LinkMetric kind="stock" label="Best-case signal" value={surface.best.signal} testId="relay-surface-best-signal" signalColor={surface.best.signalColor}
          description="Highest raw CommNet strength of the strongest surface hop across a full rotation, directly below a relay." />
      </Box> : <Table size="small" aria-label="Surface-to-relay performance across the full rotation" sx={{ mt: commNetGap.xs, tableLayout: 'fixed',
        '& .MuiTableCell-root': { borderColor: 'divider', px: commNetGap.xs, py: commNetGap.xs, ...commNetType.caption, overflowWrap: 'anywhere' },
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
              <Box component="output" data-testid={`relay-surface-${extreme}-${key}`} sx={{ fontWeight: key === 'signal' ? 700 : 500,
                fontSize: key === 'signal' ? 16 : undefined,
                color: key === 'signal' ? surface[extreme].signalColor : key === 'rate' ? 'primary.main' : undefined }}>
                <MetricText value={surface[extreme][key]!} />
              </Box>
            </TableCell>)}
          </TableRow>)}
        </TableBody>
      </Table>}
      {surface.warning && <Typography data-testid="relay-surface-warning" sx={{ mt: .5, fontSize: 12, color: 'warning.light' }}>{surface.warning}</Typography>}
      {surface.rateUnavailable && <Typography data-testid="relay-surface-rate-unavailable" sx={{ mt: .5, fontSize: 12, color: 'warning.light' }}>
        Science rate is unavailable for this setup.
      </Typography>}
    </> : <Typography sx={{ mt: .5, fontSize: 12, color: 'text.secondary' }}>This body has no modeled surface link.</Typography>}
  </Box>
}

export function NetworkLinkPerformance({ relay, surface, note }: { relay: LinkPerformance; surface: SurfacePerformance | null; note?: ReactNode }) {
  return <Stack component="section" spacing={1} data-testid="network-link-performance" sx={{ containerType: 'inline-size' }}>
    <CommNetSection>Link performance</CommNetSection>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: commNetGap.md,
      '@container (min-width: 520px)': { gridTemplateColumns: 'minmax(0, .85fr) minmax(0, 1.15fr)' } }}>
      <NeighborLinkCard values={relay} />
      <SurfaceRotationCard surface={surface} />
    </Box>
    {note}
  </Stack>
}
