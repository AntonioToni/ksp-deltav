import type { ReactNode } from 'react'
import { Box, Button, Stack } from '@mui/material'
import type { DataSource } from '../types/planner'
import type { SuccessfulRelayPlan } from '../types/relay'
import type { RelayNetworkInput } from '../utils/relay'
import { CommNetSection } from './CommNetSections'
import AttachmentEntry from '../attachments/Entry'
import DeploymentDiagram from './DeploymentDiagram'
import { DeploymentFieldGuide, DeploymentInstructions, DeploymentValidity, type DeploymentReadout } from './RelayDeploymentResults'
import { commNetAction, commNetPanel, commNetType } from './commNetStyles'

interface Props {
  copyIssue?: string
  result: SuccessfulRelayPlan | null
  input: RelayNetworkInput
  values: DeploymentReadout | null
  source?: DataSource
  bodyName: string
  bodyColor: string
  carrierDirection: ReactNode
  clearance: ReactNode
  advancedNotice: ReactNode
  error: ReactNode
  duration: (seconds: number) => string
  distance: (metres: number) => string
  onEditTarget: () => void
  onEditBody: () => void
  onEditClearance: () => void
}

const readout = {
  m: 0, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.25,
  fontVariantNumeric: 'tabular-nums',
  '& dt': { ...commNetType.caption, color: 'text.secondary' },
  '& dd': { m: 0, color: 'primary.light', fontWeight: 700, overflowWrap: 'anywhere' },
  '& dd span': { display: 'block', ...commNetType.caption, color: 'text.secondary' },
} as const

function Metric({ label, value, testId, direction }: { label: string; value: string; testId?: string; direction?: string }) {
  return <Box sx={{ minWidth: 0 }}>
    <dt>{label}</dt>
    <dd><output data-testid={testId}>{value}</output>{direction && <span>{direction}</span>}</dd>
  </Box>
}

const ratio = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 })

export default function NetworkDeploymentCard({
  result, input, values, source, bodyName, bodyColor, carrierDirection, clearance, advancedNotice, error, copyIssue,
  duration, distance, onEditTarget, onEditBody, onEditClearance,
}: Props) {
  const carrier = result?.deployment
  const clear = carrier?.status === 'clear'
  const lower = carrier?.mode === 'lower'
  const outerLimit = input.body.sphereOfInfluenceM
  return <Stack component="article" data-network-card="deployment" spacing={1.25} sx={{ ...commNetPanel, containerType: 'inline-size' }}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: .75 }}>
      <CommNetSection>Deployment</CommNetSection>
      <AttachmentEntry host="relay" issue={copyIssue ?? (!result ? 'Resolve the network errors before copying.' : undefined)} />
    </Stack>
    <Box data-deployment-overview sx={{ display: 'grid', gap: 1.5, alignItems: 'center', minWidth: 0, gridTemplateColumns: 'minmax(0, 1fr)',
      '@container (min-width: 550px)': {
        gridTemplateColumns: 'minmax(0, 1.5fr) minmax(0, 1fr)',
        '& figure > svg': { height: 'clamp(205px, 29cqh, 415px)', maxHeight: 'none' },
      },
    }}>
      {result ? <DeploymentDiagram input={input} result={result} bodyName={bodyName} bodyColor={bodyColor} /> : <Box aria-hidden />}
      <Stack spacing={1.25} sx={{ minWidth: 0 }}>
        {advancedNotice}
        {carrierDirection}
        {clearance}
        {carrier && values ? <>
          <DeploymentValidity plan={carrier} clearance={distance(input.safetyMarginM)} compactSuccess />
          {clear ? <Box component="dl" sx={readout}>
            <Metric label="Release interval" value={values.interval} testId="relay-release-interval" />
            <Metric label="Total deployment time" value={values.total} testId="relay-deployment-duration" />
            <Metric label="Carrier injection" value={values.injection} testId="relay-injection" direction={lower ? 'Retrograde' : 'Prograde'} />
            <Metric label="Circularization per relay" value={values.circularization} testId="relay-circularization" direction={lower ? 'Prograde' : 'Retrograde'} />
          </Box> : <Stack direction="row" sx={{ flexWrap: 'wrap', gap: .5 }}>
            <Button size="small" sx={commNetAction} onClick={onEditTarget}>Edit target orbit</Button>
            {carrier.status === 'unchecked'
              ? <Button size="small" sx={commNetAction} onClick={onEditBody}>Edit body data</Button>
              : <Button size="small" sx={commNetAction} onClick={onEditClearance}>Edit clearance</Button>}
          </Stack>}
        </> : error}
      </Stack>
    </Box>
    <Box component="details" data-deployment-details sx={{ minWidth: 0,
      '& > summary': { cursor: 'pointer', minHeight: 44, alignContent: 'center', color: 'primary.light', fontWeight: 700 },
      '& > summary:focus-visible': { outline: '2px solid', outlineColor: 'primary.light', outlineOffset: 2 },
      '&[open] > summary': { mb: 1 },
    }}>
      <summary>Deployment details</summary>
      <Stack spacing={1.5}>
        {result && carrier && values && <Box component="dl" sx={{ ...readout,
          '@container (max-width: 245px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
          '@container (min-width: 680px)': { gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' },
        }}>
          <Metric label="Target period" value={duration(result.orbitalPeriodS)} />
          <Metric label="Carrier period" value={duration(carrier.carrierPeriodS)} />
          <Metric label="Periapsis altitude" value={values.periapsis} testId="relay-periapsis" />
          <Metric label="Apoapsis altitude" value={values.apoapsis} testId="relay-apoapsis" />
          <Metric label="Carrier semi-major axis" value={distance(carrier.semiMajorAxisM)} />
          <Metric label="Carrier / target period ratio" value={ratio.format(carrier.carrierPeriodS / result.orbitalPeriodS)} />
          <Metric label="Clearance margin" value={distance(input.safetyMarginM)} />
          <Metric label="Sphere of influence" value={outerLimit === undefined ? 'Unchecked' : distance(outerLimit)} />
        </Box>}
        <Box sx={{ '& ol': { maxWidth: '75ch' } }}>
          <DeploymentInstructions plan={carrier} values={values} count={input.satelliteCount} altitude={distance(input.altitudeM)} />
        </Box>
        <Box sx={{ '& p': { maxWidth: '75ch' } }}><DeploymentFieldGuide source={source} /></Box>
      </Stack>
    </Box>
  </Stack>
}
