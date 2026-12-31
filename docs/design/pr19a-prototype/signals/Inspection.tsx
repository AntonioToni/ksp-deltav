import { useEffect, useState } from 'react'
import { Alert, Box, Stack, Typography } from '@mui/material'
import { BodyNavigationContext } from '../../../../src/app/bodyNavigation'
import type { CampaignSystem } from '../../../../src/campaign/system'
import { signalType } from '../../../../src/components/signalsStyles'
import SignalOrbitMap from '../../../../src/components/signals/SignalOrbitMap'
import type { PortablePlanningPlan } from '../../../../src/planning/snapshots'
import { boundedPercent } from '../../../../src/utils/formatPathMetrics'
import { cases, simulate, type Scenario } from './inspect'

type Outcome = Awaited<ReturnType<typeof simulate>>
type Props = {
  ut: number | null
  plan?: PortablePlanningPlan
  system?: CampaignSystem
  source?: string
  event?: string
  stale?: boolean
}

function Result({ data }: { data: Extract<Outcome, { status: 'ready' }> }) {
  const { result, when, scene, direction, overrides, profile } = data
  const [picked, pick] = useState<string | null>(null)
  return <>
    <Typography sx={signalType.body}>{when.date} {when.time} · UT {result.utS} s</Typography>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
      <Box sx={{ flex: '1 1 173px' }}>
        <Typography sx={{ ...signalType.heading, textWrap: 'balance' }}>{direction}</Typography>
        <Typography sx={signalType.secondary} color="text.secondary">
          {(result.distanceM / 1e9).toFixed(3)} Gm · {scene.circular ? 'Circular reference' : 'Actual orbits'}
          {overrides > 0 && ' · Overrides applied'}
        </Typography>
      </Box>
      <Box>
        <Typography sx={{ ...signalType.result, color: 'primary.main' }}>{boundedPercent(result.signalStrength)}</Typography>
        <Typography sx={signalType.caption} color="text.secondary">Raw signal</Typography>
      </Box>
    </Stack>
    <Box sx={{
      '& [data-testid="signal-orbit-map"]': { height: 'clamp(170px, 28dvh, 272px)' },
      '@media(max-width:599px)': {
        '& button': { minWidth: 44 },
        '& [aria-label="Map camera controls"]': { position: 'static', justifyContent: 'space-evenly' },
      },
    }}>
      <BodyNavigationContext.Provider value={null}>
        <SignalOrbitMap scene={scene} unavailable="" selection={picked} onSelect={pick} scopeHop={-1}
          directSelected={picked === 'direct'} onHop={() => pick(picked === 'direct' ? null : 'direct')} />
      </BodyNavigationContext.Provider>
    </Box>
    <Typography color="text.secondary" sx={signalType.secondary}>
      {profile} · Direct link between bodies. No released satellites are added to this model.
      {result.uncheckedBodyIds.length > 0 && ' Some potential blockers could not be checked.'}
    </Typography>
  </>
}

/** Async checks are scoped to one request. Never paint a prior event under a new title. */
export function Inspection({ ut, plan, system, source = 'Mission copy', event = 'Relay release', stale }: Props) {
  const [scenario, choose] = useState<Scenario>('Selected event')
  const [done, finish] = useState<Pick<Props, 'ut' | 'plan' | 'system'> & { scenario: Scenario; data: Outcome }>()
  const sample = scenario !== 'Selected event'
  useEffect(() => {
    if (stale) return
    let cancelled = false
    const publish = (data: Outcome) => {
      if (!cancelled) finish({ ut, plan, system, scenario, data })
    }
    void simulate(scenario, ut, plan, system).then(publish, () => publish({
      status: 'blocked', message: 'Could not verify the selected plan. Return to Timeline and try again.',
    }))
    return () => { cancelled = true }
  }, [ut, plan, system, scenario, stale])
  const data = done?.ut === ut && done.plan === plan && done.system === system && done.scenario === scenario
    ? done.data : undefined

  if (stale) return <Alert severity="warning">The event changed. Return to Timeline and review the new time.</Alert>
  return <Stack sx={{ gap: 1, overflowWrap: 'anywhere' }}>
    <Typography sx={signalType.secondary} color="text.secondary">
      {sample ? 'Example only · ' + scenario : event + ' · ' + source}
      {data?.status === 'ready' && ' · ' + data.systemName}
    </Typography>
    {!data ? <Typography role="status">Checking the plan…</Typography>
      : data.status === 'blocked' ? <Alert severity="warning">{data.message}</Alert>
        : <Result key={scenario} data={data} />}
    <details>
      <summary>Try other conditions</summary>
      <label>Study example
        <select value={scenario} onChange={e => choose(e.target.value as Scenario)}>
          {cases.map(label => <option key={label} value={label}>{label}</option>)}
        </select>
      </label>
    </details>
  </Stack>
}
