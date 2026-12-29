import { useId } from 'react'
import { Box, Button, Tooltip, Typography } from '@mui/material'
import AirRounded from '@mui/icons-material/AirRounded'
import CelestialBodyImage from '../components/CelestialBodyImage'
import BodyInfoButton from '../components/BodyInfoButton'
import { basisColors } from '../components/estimatePresentation'
import { workspaceSheets } from '../responsive'
import { surfaces } from '../theme'
import type { CelestialBody, RouteNode } from '../types/planner'
import type { DeltaVBudget } from '../utils/budget'
import type { ManeuverBasis } from '../utils/estimateBasis'
import type { MissionRouteResult } from '../utils/mission'

interface Props {
  route: Extract<MissionRouteResult, { status: 'success' }>
  budget: DeltaVBudget
  packId: string
  nodes: ReadonlyMap<string, RouteNode>
  bodies: ReadonlyMap<string, CelestialBody>
  basisByEdge: ReadonlyMap<string, ManeuverBasis>
  appliedAerobraking: ReadonlySet<string>
  adjustments: ReadonlyMap<string, { originalDeltaV: number }>
  referenceText: string | null
}

const number = new Intl.NumberFormat('en-US')
const cost = (value: number) => `${number.format(value)} m/s`
const amount = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const
const ledger = { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1 } as const
const dot = { content: '""', position: 'absolute', top: 10, left: -15, width: 5, height: 5, borderRadius: '50%', bgcolor: 'text.secondary' } as const

export function MissionItineraryToolbar({ route, basisByEdge, onJump, onSources }: Pick<Props, 'route' | 'basisByEdge'> & {
  onJump: (direction: 'outbound' | 'return') => void
  onSources: () => void
}) {
  const jump = route.outbound && route.returnRoute && route.legs.length > 8
  const basis = new Set([...basisByEdge.values()].map(item => item.kind))
  const sources = [basis.has('reference') && 'Reference map', basis.has('model') && 'Calculated estimates', basis.has('imported') && 'Pack data']
    .filter(Boolean).join(' · ')
  return <Box sx={{ flexShrink: 0, px: 1.5, py: .375, borderBottom: '1px solid', borderColor: 'divider', bgcolor: surfaces.inset }}>
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: .5, flexWrap: 'wrap' }}>
      {jump ? <Box role="group" aria-label="Jump to trip direction" sx={{ display: 'flex', gap: .25 }}>
        {(['outbound', 'return'] as const).map(direction => <Button key={direction} size="small" aria-label={`Jump to ${direction}`}
          onClick={() => onJump(direction)}
          sx={{ minHeight: 30, minWidth: 44, px: .625, bgcolor: surfaces.control, fontSize: 12, [workspaceSheets]: { minHeight: 44 } }}>{direction === 'outbound' ? 'Outbound' : 'Return'}</Button>)}
      </Box> : <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{sources}</Typography>}
      <Button size="small" onClick={onSources} aria-haspopup="dialog"
        sx={{ minHeight: 30, px: .5, fontSize: 12, [workspaceSheets]: { minHeight: 44 } }}>Sources &amp; assumptions</Button>
    </Box>
  </Box>
}

export default function MissionItinerary({ route, budget, packId, nodes, bodies, basisByEdge, adjustments, appliedAerobraking, referenceText }: Props) {
  const id = useId()
  const directions = [
    ...(route.outbound ? [{ label: 'Outbound', trip: route.outbound, stages: route.outboundStages }] : []),
    ...(route.returnRoute ? [{ label: 'Return', trip: route.returnRoute, stages: route.returnStages }] : []),
  ]
  const checkpoint = (node: RouteNode | undefined, visit: number) => {
    const body = node && bodies.get(node.bodyId)
    return <Box aria-hidden="true" data-checkpoint={node?.id} data-visit-position={visit} sx={{
      position: 'absolute', top: '50%', transform: 'translateY(-50%)', left: -21, width: 17, height: 17,
      display: 'grid', placeItems: 'center', bgcolor: surfaces.panel, borderRadius: '50%', '--body-image-size': '17px',
    }}>
      {body && <CelestialBodyImage packId={packId} body={body} lazy />}
    </Box>
  }

  return <Box sx={{ bgcolor: surfaces.panel, overflowWrap: 'anywhere' }}>
    {directions.map(({ label, trip, stages }) => <Box component="section" key={label} aria-labelledby={id + label}
      sx={{ px: 1.5, py: 1, '& + &': { borderTop: '1px solid', borderColor: 'divider' } }}>
      <Box sx={ledger}>
        <Typography component="h3" id={id + label} tabIndex={-1}
          data-itinerary-direction={label.toLowerCase()}
          sx={{ fontSize: 15, fontWeight: 700 }}>{label}</Typography>
        <Typography data-testid="leg-total" sx={{ ...amount, fontSize: 13, fontWeight: 700 }}>{cost(trip.totalDeltaV)}</Typography>
      </Box>
      <Box sx={{ ml: .75, mt: .5, pl: 1.5, borderLeft: '1px solid', borderColor: 'controlBorder', borderLeftColor: surfaces.controlBorder }}>
        {stages.map((stage, index) => {
          const from = nodes.get(stage.nodeIds[0] ?? '')
          const to = nodes.get(stage.nodeIds.at(-1) ?? '')
          const firstDeparture = index === 0 && (label === 'Outbound' || !route.outbound)
          const leg = `Leg ${index + 1} of ${stages.length}`
          return <Box key={index} component="section" aria-label={leg} sx={{ '& + &': { mt: .5 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', position: 'relative', gap: .5 }}>
              {firstDeparture && checkpoint(from, 0)}
              <Typography aria-label={`Departure: ${from?.label}`} sx={{ fontSize: 12, color: 'text.secondary', py: .375 }}>
                {stages.length > 1 && <Box component="span" data-testid="stage-position">{leg}</Box>}{stages.length > 1 && ' · '}{from?.label}
              </Typography>
              {firstDeparture && from && <BodyInfoButton compact bodyId={from.bodyId} />}
            </Box>
            {stage.legs.length ? <Box component="ol" aria-label="Maneuver breakdown" sx={{ listStyle: 'none', p: 0, m: 0 }}>
              {stage.legs.map(({ edge }, step) => {
                const arrival = nodes.get(edge.to)?.label ?? ''
                const source = basisByEdge.get(edge.id)
                const original = adjustments.get(edge.id)?.originalDeltaV
                const reference = original !== undefined && original !== edge.deltaV ? `Reference: ${cost(original)}` : undefined
                const title = source?.kind === 'ideal' ? source.label : edge.label
                const context = source && source.kind !== 'ideal' && source.kind !== 'reference' && source.kind !== 'imported' ? source.label : undefined
                const description = [edge.label, source?.label, reference]
                  .filter(Boolean).join(' · ')
                return <Tooltip key={step} describeChild title={<span>{description}</span>} enterTouchDelay={350} disableInteractive>
                  <Box component="li" data-maneuver="" tabIndex={0} aria-description={description}
                    data-budget-basis={source?.kind} data-assisted={adjustments.has(edge.id) ? 'true' : undefined}
                    sx={{ ...ledger, position: 'relative', py: .375, scrollMarginBlock: '2px', '&::before': dot,
                      '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: 1 } }}>
                    <Typography component="span" sx={{ fontSize: 13, lineHeight: 1.35 }}>
                      {title}{appliedAerobraking.has(edge.id) && <AirRounded titleAccess="Atmospheric assistance applied" sx={{ ml: .5, fontSize: 13, verticalAlign: 'text-bottom', color: '#92d5c6' }} />}
                      {arrival && !title.includes(arrival) && <Box component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>{' · '}{arrival}</Box>}
                      {(context || reference) && <Box component="span" sx={{ display: 'block', fontSize: 12, color: source ? basisColors[source.kind] : 'text.secondary' }}>
                        {[context, reference].filter(Boolean).join(' · ')}
                      </Box>}
                    </Typography>
                    <Typography component="span" sx={{ ...amount, fontSize: 13 }}>{cost(edge.deltaV)}</Typography>
                  </Box>
                </Tooltip>
              })}
            </Box> : <Typography sx={{ py: .375, fontSize: 13, color: 'text.secondary' }}>No maneuvers required.</Typography>}
            <Box sx={{ display: 'flex', alignItems: 'center', position: 'relative', gap: .5 }}>
              {checkpoint(to, index + 1 + (label === 'Return' ? route.outboundStages.length : 0))}
              <Typography aria-label={`Arrival: ${to?.label}`} sx={{ fontSize: 13, fontWeight: 700, py: .375 }}>{to?.label}</Typography>
              {to && <BodyInfoButton compact bodyId={to.bodyId} />}
              {stages.length > 1 && <Typography data-testid="stage-total" sx={{ ...amount, ml: 'auto', fontSize: 13, fontWeight: 700 }}>{cost(stage.totalDeltaV)}</Typography>}
            </Box>
          </Box>
        })}
      </Box>
    </Box>)}
    <Box sx={{ px: 1.5, py: .75, borderTop: '1px solid', borderColor: 'divider', color: 'text.secondary', fontSize: 12 }}>
      <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', '& dd': { ...amount, m: 0, textAlign: 'right' } }}>
        <dt>Base Delta-V</dt><dd data-testid="itinerary-base">{cost(budget.baseDeltaV)}</dd>
        <dt>Reserve (+{budget.redundancyPercent}%) and rounding</dt><dd data-testid="itinerary-reserve">{cost(budget.extraDeltaV)}</dd>
      </Box>
      {referenceText && <Box sx={{ mt: .5 }}>{referenceText}</Box>}
    </Box>
  </Box>
}
