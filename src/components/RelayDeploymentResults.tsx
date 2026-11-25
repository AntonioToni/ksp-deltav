import { Fragment } from 'react'
import { Alert, Box, Link, Stack, Typography } from '@mui/material'
import type { DataSource } from '../types/planner'
import type { RelayDeployment } from '../types/relay'
import { NetworkDetails } from './RelayNetworkAssumptions'
import { SignalSection } from './SignalEnvelope'
import { signalPanel } from './signalPanel'

const statusLabels = {
  clear: 'Orbit fits entered limits', blocked: 'Deployment blocked',
  marginal: 'Orbit at a limit', unchecked: 'Outer orbit limit not checked',
} as const

export function DeploymentValidity({ plan, clearance }: { plan: RelayDeployment; clearance?: string }) {
  return <Alert severity={plan.status === 'clear' ? 'success' : plan.status === 'blocked' ? 'error' : 'warning'}
    sx={{ py: 0, alignItems: 'center', '& .MuiAlert-message': { minWidth: 0 } }}>
    <Typography data-testid="relay-deployment-status" sx={{ fontSize: 14, fontWeight: 650 }}>{statusLabels[plan.status]}</Typography>
    {plan.issues.map(issue => <Typography key={issue} sx={{ fontSize: 12 }}>{issue}</Typography>)}
    {clearance && plan.status !== 'clear' && <Typography sx={{ fontSize: 12 }}>Using {clearance} clearance above the surface or atmosphere.</Typography>}
  </Alert>
}

const pair = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: .65 } as const

function DeploymentMetric({ label, value, testId, primary }: { label: string; value: string; testId: string; primary?: boolean }) {
  // A duration can wrap between hour/minute/second groups. Keep each group and
  // each distance or speed unit intact, even with very large custom-body values.
  const tokens = value.match(/\S+ (?:km|m\/s)$|\S+/g) ?? []
  return <Box sx={{ px: .85, py: .5, minWidth: 0, border: '1px solid', borderColor: 'divider', borderRadius: .75, bgcolor: '#73c8fa08' }}>
    <Typography sx={{ fontSize: 12, lineHeight: 1.3, minHeight: primary ? { xs: '2.6em', sm: '1.3em' } : '2.6em', color: 'text.secondary' }}>{label}</Typography>
    <Typography component="output" data-testid={testId} sx={{ display: 'block', mt: .25, fontSize: primary ? { xs: 19, sm: 23 } : { xs: 15, sm: 16 },
      lineHeight: 1.25, minHeight: { xs: '2.5em', sm: '1.25em' }, fontWeight: 650, fontVariantNumeric: 'tabular-nums', color: primary ? 'primary.light' : 'text.primary' }}>
      {tokens.map((token, index) => {
        const [amount, unit] = token.split(' ')
        return <Fragment key={index}>
          {index > 0 && ' '}
          <Box component="span" sx={{ display: 'inline-block', maxWidth: '100%', overflowWrap: 'anywhere' }}>
            {amount}{unit && <> <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{unit}</Box></>}
          </Box>
        </Fragment>
      })}
    </Typography>
  </Box>
}

interface DeploymentReadout {
  interval: string
  total: string
  periapsis: string
  apoapsis: string
  injection: string
  circularization: string
}

export function DeploymentPlan({ values }: { values: DeploymentReadout }) {
  return <Stack component="section" data-testid="deployment-plan" spacing={.7} sx={signalPanel}>
    <SignalSection number={2}>Deployment plan</SignalSection>
    <Box sx={pair}>
      <DeploymentMetric primary label="Release interval" value={values.interval} testId="relay-release-interval" />
      <DeploymentMetric primary label="Total deployment time" value={values.total} testId="relay-deployment-duration" />
    </Box>
    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>From the first relay release to the last.</Typography>
    <Box sx={{ display: 'grid', gap: .7, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
      <Box>
        <Typography component="h5" sx={{ fontSize: 13, fontWeight: 650, mb: .4 }}>Carrier orbit</Typography>
        <Box sx={pair}>
          <DeploymentMetric label="Carrier periapsis" value={values.periapsis} testId="relay-periapsis" />
          <DeploymentMetric label="Carrier apoapsis" value={values.apoapsis} testId="relay-apoapsis" />
        </Box>
      </Box>
      <Box>
        <Typography component="h5" sx={{ fontSize: 13, fontWeight: 650, mb: .4 }}>Required burns</Typography>
        <Box sx={pair}>
          <DeploymentMetric label="Carrier injection burn" value={values.injection} testId="relay-injection" />
          <DeploymentMetric label="Circularization per relay" value={values.circularization} testId="relay-circularization" />
        </Box>
      </Box>
    </Box>
    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>These burns are separate from the main Delta-V mission budget.</Typography>
  </Stack>
}

export function DeploymentInstructions({ plan, values, count, altitude }: {
  plan?: RelayDeployment; values: DeploymentReadout | null; count: number; altitude: string
}) {
  const lower = plan?.mode === 'lower'
  return <Stack component="section" spacing={.7} sx={{ ...signalPanel, gridArea: 'instructions' }}>
    <SignalSection number={3}>Deployment instructions</SignalSection>
    {plan?.status === 'clear' && values ? <Box component="ol" data-testid="deployment-steps"
      sx={{ m: 0, pl: 2.5, display: 'grid', gap: .65, fontSize: 13, lineHeight: 1.45, overflowWrap: 'anywhere', '& li::marker': { color: 'primary.light', fontWeight: 650 } }}>
      <li>Establish a circular orbit at <strong>{altitude}</strong>.</li>
      <li>Burn <strong>{values.injection} {lower ? 'retrograde' : 'prograde'}</strong> with the carrier to enter the resonant orbit.</li>
      <li>At the shared <strong>{lower ? 'apoapsis' : 'periapsis'}</strong>, release one relay and burn <strong>{values.circularization} {lower ? 'prograde' : 'retrograde'}</strong> with that relay to circularize.</li>
      <li>Repeat at the release point every <strong>{values.interval}</strong> until all <strong>{count} relays</strong> are deployed.</li>
    </Box> : <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
      {plan?.status === 'unchecked' ? 'Enter a sphere of influence in Body data to check the carrier orbit and show the release sequence.'
        : plan?.status === 'marginal' ? 'Allow more clearance for the carrier to show the release sequence.'
          : 'Adjust the configuration until the orbit fits the entered limits to show the release sequence.'}
    </Typography>}
  </Stack>
}

export function DeploymentFieldGuide({ source }: { source?: DataSource }) {
  return <NetworkDetails summary="Deployment field guide">
    <Stack spacing={1} sx={{ pt: .75, pb: 1, '& p': { fontSize: 13, lineHeight: 1.45 } }}>
      <Box component="section">
        <Typography component="h4" sx={{ fontSize: 14, fontWeight: 650 }}>Resonance and timing</Typography>
        <Typography>The lower carrier returns sooner than the target orbit and releases at apoapsis. The higher carrier returns later and releases at periapsis. That difference places the relays evenly around the target orbit. Release one relay per carrier orbit, starting with the first release at time zero.</Typography>
      </Box>
      <Box component="section">
        <Typography component="h4" sx={{ fontSize: 14, fontWeight: 650 }}>Apsides and clearance</Typography>
        <Typography>Periapsis is the carrier’s lowest altitude. Apoapsis is its highest. The orbit must clear the surface or atmosphere by the chosen margin and stay within the sphere of influence, where the body’s gravity governs the orbit. Entered body data are used for these checks.</Typography>
      </Box>
      <Box component="section">
        <Typography component="h4" sx={{ fontSize: 14, fontWeight: 650 }}>Burn estimates and limits</Typography>
        <Typography>Injection enters the carrier ellipse from the circular target. Each relay burns in the opposite direction to circularize at the shared apsis. The model uses instantaneous burns and ideal equatorial orbits. Launch, travel, and arrival into the target orbit are separate.</Typography>
      </Box>
      {source && <Link href={source.url} target="_blank" rel="noreferrer" sx={{ fontSize: 12, overflowWrap: 'anywhere' }}>{source.title}</Link>}
      <Link href="https://github.com/AntonioToni/ksp-deltav/blob/main/docs/RELAYS.md#resonant-deployment" target="_blank" rel="noreferrer" sx={{ fontSize: 12 }}>Resonant deployment methodology</Link>
    </Stack>
  </NetworkDetails>
}
