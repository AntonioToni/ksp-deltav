import type { ReactNode } from 'react'
import { Alert, Box, Stack, Tooltip, Typography } from '@mui/material'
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
const efficiencyHelp = 'Kerbalism transmission efficiency is S^k. It scales science rate without changing raw CommNet signal strength.'
const scienceHelp = 'Science transmitted per second on this hop after transmission efficiency, Antenna speed and any minimum. Expressed in decimal bytes per second.'

function MetricText({ value }: { value: string }) {
  const unit = /^(.*) (\S+\/s|[GTM]?m|km)$/.exec(value)
  return unit ? <>{unit[1]} <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{unit[2]}</Box></> : value
}

function OverviewRow({ label, value, testId, color }: { label: string; value: string; testId: string; color?: string }) {
  return <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1, fontSize: 13 }}>
    <Box component="dt" sx={{ color: 'text.secondary' }}>{label}</Box>
    <Box component="dd" data-testid={testId} sx={{ m: 0, fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums', color }}>
      <MetricText value={value} />
    </Box>
  </Stack>
}

export function NetworkOverview({ result, coverage, distance, period, dsn, home }: {
  result: SuccessfulRelayPlan | null; coverage: string; distance: string; period: string; dsn?: string; home: string
}) {
  return <Box sx={signalPanel}>
    <Typography component="h4" sx={{ fontSize: 14, fontWeight: 600 }}>Network overview</Typography>
    {result && <Stack component="dl" spacing={.65} sx={{ mt: 1, mb: 1 }}>
      <OverviewRow label="Equatorial coverage" value={coverage} testId="relay-coverage" color={result.coverageStatus === 'full' ? 'success.light' : undefined} />
      <OverviewRow label="Neighbor links" value={ringLabels[result.ringLinkStatus]} testId="relay-ring-status" color={result.ringLinkStatus === 'available' ? 'success.light' : 'warning.light'} />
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
  efficiency?: string
  rate?: string
}

function LinkMetric({ label, value, testId, description, kind }: {
  label: string; value: string; testId: string; description: string; kind: 'signal' | 'stock' | 'efficiency' | 'rate'
}) {
  return <Tooltip describeChild title={<span>{description}</span>}>
    <Box sx={{ minWidth: 0, ...(kind === 'rate' ? { '@container (max-width: 270px)': { gridColumn: '1 / -1' } } : {}) }}>
      <Typography sx={{ fontSize: 11, lineHeight: 1.3, color: 'text.secondary', minHeight: kind === 'stock' ? undefined : '2.6em' }}>{label}</Typography>
      <Typography component="output" data-testid={testId} aria-description={description}
        sx={{ display: 'block', fontSize: kind === 'stock' ? 23 : kind === 'rate' ? 13 : 16, fontWeight: 650, lineHeight: 1.4,
          fontVariantNumeric: 'tabular-nums', minHeight: kind === 'rate' ? '2.8em' : undefined, overflowWrap: 'anywhere',
          color: kind === 'rate' ? 'primary.light' : kind === 'efficiency' ? 'text.primary' : 'success.light' }}>
        <MetricText value={value} />
      </Typography>
    </Box>
  </Tooltip>
}

function LinkCard({ direction, values, surface }: { direction: string; values: LinkPerformance; surface?: boolean }) {
  const prefix = surface ? 'relay-station' : 'relay-neighbor'
  return <Box sx={{ ...signalPanel, p: 1.1, containerType: 'inline-size' }}>
    <Typography component="h5" sx={{ fontSize: 13, fontWeight: 650 }}>{direction}</Typography>
    {surface && <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>At the selected rotation</Typography>}
    <Box sx={{ mt: .65, display: 'grid', gap: .75, alignItems: 'start',
      gridTemplateColumns: values.efficiency === undefined ? '1fr' : 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.35fr)',
      '@container (max-width: 270px)': { gridTemplateColumns: values.efficiency === undefined ? '1fr' : 'repeat(2, minmax(0, 1fr))' } }}>
      <LinkMetric kind={values.efficiency === undefined ? 'stock' : 'signal'} label="Signal strength" value={values.signal} testId={`${prefix}-signal`}
        description={surface ? 'Raw CommNet signal strength of the strongest link from the blue surface point at the selected relay positions.'
          : 'Raw CommNet signal strength between neighboring relays. Kerbalism damping changes transmission efficiency, not this signal strength.'} />
      {values.efficiency !== undefined && <LinkMetric kind="efficiency" label="Transmission efficiency" value={values.efficiency}
        testId={`${prefix}-transmission-efficiency`} description={efficiencyHelp} />}
      {values.rate !== undefined && <LinkMetric kind="rate" label="Science rate" value={values.rate} testId={`${prefix}-rate`} description={scienceHelp} />}
    </Box>
  </Box>
}

export function NetworkLinkPerformance({ relay, surface, note }: { relay: LinkPerformance; surface: LinkPerformance; note?: ReactNode }) {
  return <Stack component="section" spacing={.75} data-testid="network-link-performance">
    <SignalSection number={2}>Link performance</SignalSection>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 245px), 1fr))', gap: .75 }}>
      <LinkCard direction="Relay-to-relay link" values={relay} />
      <LinkCard direction="Best surface-to-relay link" values={surface} surface />
    </Box>
    {note}
  </Stack>
}
