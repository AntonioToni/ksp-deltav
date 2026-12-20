import { Fragment } from 'react'
import { Alert, Box, Link, Stack, Typography } from '@mui/material'
import type { DataSource } from '../types/planner'
import type { RelayDeployment } from '../types/relay'
import { CommNetHelp, CommNetSection, CommNetTopic } from './CommNetSections'
import { commNetGap, commNetPanel, commNetType } from './commNetStyles'

const statusLabels = {
  clear: 'Orbit fits entered limits', blocked: 'Deployment blocked',
  marginal: 'Orbit at a limit', unchecked: 'Outer orbit limit not checked',
} as const

export function DeploymentValidity({ plan, clearance, compactSuccess }: { plan: RelayDeployment; clearance?: string; compactSuccess?: boolean }) {
  if (compactSuccess && plan.status === 'clear') return <Typography data-testid="relay-deployment-status"
    sx={{ ...commNetType.secondary, color: 'success.light' }}>{statusLabels.clear}</Typography>
  return <Alert severity={plan.status === 'clear' ? 'success' : plan.status === 'blocked' ? 'error' : 'warning'}
    sx={{ py: 0, alignItems: 'center', '& .MuiAlert-message': { minWidth: 0 } }}>
    <Typography data-testid="relay-deployment-status" sx={{ ...commNetType.body, fontWeight: 700 }}>{statusLabels[plan.status]}</Typography>
    {plan.issues.map(issue => <Typography key={issue} sx={commNetType.secondary}>{issue}</Typography>)}
    {clearance && plan.status !== 'clear' && <Typography sx={commNetType.secondary}>Using {clearance} clearance above the surface or atmosphere.</Typography>}
  </Alert>
}

const pair = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: commNetGap.sm } as const

function DeploymentMetric({ label, value, testId, primary }: { label: string; value: string; testId: string; primary?: boolean }) {
  // A duration can wrap between hour/minute/second groups. Keep each group and
  // each distance or speed unit intact, even with very large custom-body values.
  const tokens = value.match(/\S+ (?:km|m\/s)$|\S+/g) ?? []
  return <Box sx={{ ...commNetPanel, p: commNetGap.sm }}>
    <Typography sx={{ ...commNetType.caption, minHeight: primary ? { xs: '2.8em', sm: '1.4em' } : '2.8em', color: 'text.secondary' }}>{label}</Typography>
    <Typography component="output" data-testid={testId} sx={{ display: 'block', ...commNetType.result,
      ...(primary ? { minHeight: { xs: '2.4em', sm: '1.2em' }, color: 'primary.light' } : { fontSize: 16, minHeight: '1.2em' }) }}>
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

export interface DeploymentReadout {
  interval: string
  total: string
  periapsis: string
  apoapsis: string
  injection: string
  circularization: string
}

export function DeploymentPlan({ values }: { values: DeploymentReadout }) {
  return <Stack component="section" data-testid="deployment-plan" spacing={1} sx={commNetPanel}>
    <CommNetSection>Deployment plan</CommNetSection>
    <Box sx={pair}>
      <DeploymentMetric primary label="Release interval" value={values.interval} testId="relay-release-interval" />
      <DeploymentMetric primary label="Total deployment time" value={values.total} testId="relay-deployment-duration" />
    </Box>
    <Box sx={{ display: 'grid', gap: commNetGap.md, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
      <Box>
        <Typography component="h4" sx={{ ...commNetType.body, fontWeight: 700, mb: commNetGap.xs }}>Carrier orbit</Typography>
        <Box sx={pair}>
          <DeploymentMetric label="Periapsis altitude" value={values.periapsis} testId="relay-periapsis" />
          <DeploymentMetric label="Apoapsis altitude" value={values.apoapsis} testId="relay-apoapsis" />
        </Box>
      </Box>
      <Box>
        <Typography component="h4" sx={{ ...commNetType.body, fontWeight: 700, mb: commNetGap.xs }}>Required burns</Typography>
        <Box sx={pair}>
          <DeploymentMetric label="Carrier injection burn" value={values.injection} testId="relay-injection" />
          <DeploymentMetric label="Circularization per relay" value={values.circularization} testId="relay-circularization" />
        </Box>
      </Box>
    </Box>
  </Stack>
}

export function DeploymentInstructions({ plan, values, count, altitude }: {
  plan?: RelayDeployment; values: DeploymentReadout | null; count: number; altitude: string
}) {
  const lower = plan?.mode === 'lower'
  return <Stack component="section" spacing={1} sx={{ ...commNetPanel, gridArea: 'instructions' }}>
    <CommNetSection>Deployment instructions</CommNetSection>
    {plan?.status === 'clear' && values ? <Box component="ol" data-testid="deployment-steps"
      sx={{ m: 0, pl: 2.5, display: 'grid', gap: commNetGap.sm, ...commNetType.body, overflowWrap: 'anywhere', '& li::marker': { color: 'primary.light', fontWeight: 700 } }}>
      <li>Establish a circular orbit at <strong>{altitude}</strong>.</li>
      <li>Burn <strong>{values.injection} {lower ? 'retrograde' : 'prograde'}</strong> with the carrier to enter the resonant orbit.</li>
      <li>At the shared <strong>{lower ? 'apoapsis' : 'periapsis'}</strong>, release one relay and burn <strong>{values.circularization} {lower ? 'prograde' : 'retrograde'}</strong> with that relay to circularize.</li>
      <li>Repeat at the release point every <strong>{values.interval}</strong> until all <strong>{count} relays</strong> are deployed.</li>
    </Box> : <Typography sx={{ ...commNetType.body, color: 'text.secondary' }}>
      {plan?.status === 'unchecked' ? 'Enter a sphere of influence in Body data to check the carrier orbit and show the release sequence.'
        : plan?.status === 'marginal' ? 'Allow more clearance for the carrier to show the release sequence.'
          : 'Adjust the configuration until the orbit fits the entered limits to show the release sequence.'}
    </Typography>}
  </Stack>
}

export function DeploymentFieldGuide({ source }: { source?: DataSource }) {
  return <CommNetHelp title="Deployment field guide">
    <CommNetTopic title="Resonance and timing">
      <Typography>The lower carrier returns sooner than the target orbit and releases at apoapsis. The higher carrier returns later and releases at periapsis. This timing spaces the relays evenly. Release one per carrier orbit, starting at time zero. Total deployment time runs from the first release to the last.</Typography>
    </CommNetTopic>
    <CommNetTopic title="Apsides and clearance">
      <Typography>Periapsis is the carrier’s lowest altitude and apoapsis is its highest. The orbit must clear the surface or atmosphere by the chosen margin and stay within the sphere of influence. These checks use the entered body values.</Typography>
    </CommNetTopic>
    <CommNetTopic title="Burn estimates and limits">
      <Typography>Injection enters the carrier ellipse from the circular target. Each relay burns in the opposite direction at the shared apsis to circularize. The model assumes instantaneous burns and ideal equatorial orbits. Deployment burns are separate from the main mission budget, including launch, travel and arrival into the target orbit.</Typography>
    </CommNetTopic>
    <CommNetTopic title="Data sources">
      {source && <Link href={source.url} target="_blank" rel="noreferrer" sx={{ ...commNetType.secondary, overflowWrap: 'anywhere' }}>{source.title}</Link>}
      <Link href="https://github.com/AntonioToni/ksp-deltav/blob/main/docs/RELAYS.md#resonant-deployment" target="_blank" rel="noreferrer" sx={commNetType.secondary}>Resonant deployment methodology</Link>
    </CommNetTopic>
  </CommNetHelp>
}
