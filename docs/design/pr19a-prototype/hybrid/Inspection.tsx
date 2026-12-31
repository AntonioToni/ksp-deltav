import { useEffect, useState } from 'react'
import { Alert, Box, Stack, Typography } from '@mui/material'
import { BodyNavigationContext } from '../../../../src/app/bodyNavigation'
import type { CampaignSystem } from '../../../../src/campaign/system'
import { signalType } from '../../../../src/components/signalsStyles'
import SignalOrbitMap from '../../../../src/components/signals/SignalOrbitMap'
import type { PortablePlanningPlan } from '../../../../src/planning/snapshots'
import { boundedPercent } from '../../../../src/utils/formatPathMetrics'
import { inspectEvent } from './eve'

type Outcome = Awaited<ReturnType<typeof inspectEvent>>
type Props = {
  ut: number | null
  plan?: PortablePlanningPlan
  system?: CampaignSystem
  source?: string
  event?: string
  stale?: boolean
}

function Reading({ data, ut }: { data: Extract<Outcome, { status: 'ready' }>; ut: number }) {
  const { when, scene, direction, overrides, profile } = data
  const [picked, pick] = useState<string | null>(null)
  const [hop, focus] = useState<number>()
  const link = scene.links.find(item => item.scope === hop)
  const body = (id: string) => scene.chain.find(node => node.id === id)?.label
  const distance = (m: number) => (m / 1e9).toFixed(3) + ' Gm'
  return <>
    <Typography sx={{ ...signalType.body, fontVariantNumeric: 'tabular-nums' }}>
      {when.date} {when.time} · UT {ut} s
    </Typography>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
      <Box sx={{ flex: '1 1 173px' }}>
        <Typography sx={{ ...signalType.heading, textWrap: 'balance' }}>{direction}</Typography>
        {data.loadouts && <Typography sx={signalType.secondary}>{data.loadouts}</Typography>}
        <Typography sx={{ ...signalType.secondary, color: 'text.secondary' }}>
          {data.label} · {data.direct === undefined ? distance(scene.links[0]!.distanceM)
            : 'Direct comparison ' + boundedPercent(data.direct)}
        </Typography>
      </Box>
      <Box>
        <Typography sx={{ ...signalType.result, color: 'primary.main' }}>{boundedPercent(data.signal)}</Typography>
        <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Raw signal</Typography>
      </Box>
    </Stack>
    <Box sx={{
      '& [data-testid="signal-orbit-map"]': { height: 'clamp(170px, 30dvh, 286px)' },
      '@media(max-width:599px)': {
        '& button': { minWidth: 44 },
        '& [aria-label="Map camera controls"]': { position: 'static', justifyContent: 'space-evenly' },
      },
    }}>
      <BodyNavigationContext.Provider value={null}>
        <SignalOrbitMap scene={scene} unavailable="" selection={picked}
          onSelect={id => { focus(undefined); pick(picked === id ? null : id) }}
          scopeHop={hop ?? -1} directSelected={hop === -1}
          onHop={i => { pick(null); focus(hop === i ? undefined : i) }} />
      </BodyNavigationContext.Provider>
    </Box>
    {link && <Typography role="status" sx={signalType.body}>
      {body(link.from)} → {body(link.to)} · {distance(link.distanceM)} · {boundedPercent(link.strength)}
      {link.alternative && ' · Comparison'}
    </Typography>}
    <Typography sx={{ ...signalType.secondary, color: 'text.secondary' }}>
      {profile} · {scene.circular ? 'Circular reference' : 'Actual orbits'}{overrides > 0 && ' with overrides'}.
      {' '}Scheduling a release does not add a relay to this plan.
      {data.unchecked && ' Some potential blockers could not be checked.'}
    </Typography>
  </>
}

/** Hide a previous observation immediately when any reviewed input changes. */
export function Inspection({ ut, plan, system, source = 'Mission copy', event = 'Relay release', stale }: Props) {
  const [done, finish] = useState<Pick<Props, 'ut' | 'plan' | 'system'> & { data: Outcome }>()
  useEffect(() => {
    if (stale) return
    let cancelled = false
    const publish = (data: Outcome) => {
      if (!cancelled) finish({ ut, plan, system, data })
    }
    void inspectEvent(ut, plan, system).then(publish, () => publish({
      status: 'blocked', message: 'Could not verify the selected plan. Return to Timeline and try again.',
    }))
    return () => { cancelled = true }
  }, [ut, plan, system, stale])
  const data = done?.ut === ut && done.plan === plan && done.system === system ? done.data : undefined
  if (stale) return <Alert severity="warning">The event changed. Return to Timeline and review the new time.</Alert>
  return <Stack sx={{ gap: 1, overflowWrap: 'anywhere' }}>
    <Box>
      <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Typography sx={signalType.heading}>{event}</Typography>
        <Typography sx={{ ...signalType.secondary, color: 'primary.main' }}>Read only</Typography>
      </Stack>
      <Typography sx={{ ...signalType.secondary, color: 'text.secondary' }}>
        {source}{data?.status === 'ready' && ' · ' + data.systemName}
      </Typography>
    </Box>
    {!data ? <Typography role="status">Checking the plan…</Typography>
      : data.status === 'blocked' ? <Alert severity="warning">{data.message}</Alert>
        : <Reading ut={ut!} data={data} />}
  </Stack>
}
