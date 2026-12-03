import { useState } from 'react'
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider,
  Link, Stack, Tab, Tabs, Typography,
} from '@mui/material'
import { phoneStyles } from '../responsive'
import { surfaces } from '../theme'
import type { PlanetPack } from '../types/planner'
import type { DeltaVBudget } from '../utils/budget'
import type { BudgetBasisSummary } from '../utils/estimateBasis'
import { basisColors } from './estimatePresentation'

export type EstimateSection = 'mission' | 'sources'
const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })

interface Props {
  open: boolean
  initialSection: EstimateSection
  pack: PlanetPack
  customPack: boolean
  groups: readonly BudgetBasisSummary[]
  budget: DeltaVBudget | null
  notices: readonly string[]
  defaultReentry: boolean
  atmosphericLanding: boolean
  idealCapture: boolean
  onClose: () => void
}

const sectionHeading = { fontSize: 16, fontWeight: 700, mb: .75 } as const
const supportingText = { fontSize: 14, lineHeight: 1.5, color: 'text.secondary' } as const
const amount = { fontVariantNumeric: 'tabular-nums', textAlign: 'right', overflowWrap: 'anywhere' } as const

function Content({ initialSection, pack, customPack, groups, budget, notices, defaultReentry, atmosphericLanding, idealCapture }: Omit<Props, 'open' | 'onClose'>) {
  const [section, setSection] = useState<EstimateSection | 'privacy'>(initialSection)
  const reserve = budget ? budget.baseDeltaV * budget.redundancyPercent / 100 : 0
  const rounding = budget ? Math.max(0, budget.extraDeltaV - reserve) : 0
  const limitations = [
    ...(groups.some(group => group.kind === 'reference') ? ['Published map figures assume the orbits and conditions listed by their authors. Your flight may need different Delta-V.'] : []),
    ...(groups.some(group => group.kind === 'model') ? ['Calculated estimates use simplified orbits. They exclude craft-specific flight losses and do not predict exact flight dates.'] : []),
    ...(groups.some(group => group.kind === 'user') ? ['User allowances include any zeros you entered. Source links explain the route but do not verify your numbers.'] : []),
    ...(groups.some(group => group.kind === 'placeholder') ? ['The reference landing placeholder reuses the source’s launch Delta-V. It is not a verified landing cost or guaranteed maximum. Use Landing & Capture to choose atmospheric landing or a powered budget.'] : []),
    ...(defaultReentry ? ['Kerbin’s default landing assumes braking and parachutes replace the landing engine burn. Ascent and capture keep their own budgets.'] : []),
    ...(atmosphericLanding ? ['Selected atmospheric landings assume braking and parachutes replace the supported landing burns. Powered budgets, including zero, remain user allowances.'] : []),
    ...(idealCapture ? ['Selected captures assume atmospheric braking replaces the supported capture burns. A percentage reserve adds no Delta-V to a 0 m/s burn.'] : []),
    ...(defaultReentry || atmosphericLanding || idealCapture ? ['Safe entry, deorbit and correction burns are outside these atmospheric assumptions.'] : []),
    ...(groups.some(group => group.kind === 'imported') ? ['Imported budgets are supplied by the pack author. Their sources and methods have not been independently checked.'] : []),
    ...notices,
  ]
  return <>
    <Tabs value={section} onChange={(_, value: typeof section) => setSection(value)} variant="fullWidth" aria-label="Estimate information"
      sx={{ px: { xs: 1, sm: 2 }, flexShrink: 0, borderBottom: '1px solid', borderColor: 'divider',
        '& .MuiTab-root': { minWidth: 0, minHeight: 44, px: .5, py: .75, fontSize: { xs: 13, sm: 14 }, lineHeight: 1.2, textTransform: 'none' } }}>
      <Tab id="estimate-mission-tab" aria-controls="estimate-mission-panel" label="This mission" value="mission" />
      <Tab id="estimate-sources-tab" aria-controls="estimate-sources-panel" label="Sources & assumptions" value="sources" />
      <Tab id="estimate-privacy-tab" aria-controls="estimate-privacy-panel" label="Privacy" value="privacy" />
    </Tabs>
    <DialogContent key={section} sx={{ p: 2, minWidth: 0, minHeight: 0 }}>
      <Box role="tabpanel" id="estimate-mission-panel" aria-labelledby="estimate-mission-tab" tabIndex={0} hidden={section !== 'mission'}>
        {budget ? <Stack spacing={2}>
          <Box sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 1.25, bgcolor: surfaces.inset }}>
            <Typography component="h3" sx={{ fontSize: 14, fontWeight: 500 }}>Planning total</Typography>
            <Typography component="output" data-testid="estimate-planning-total" sx={{ display: 'block', fontSize: 28, lineHeight: 1.25, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'primary.light', overflowWrap: 'anywhere' }}>
              {format.format(budget.totalDeltaV)} <Box component="span" sx={{ fontSize: 14, color: 'text.secondary' }}>m/s</Box>
            </Typography>
            <Box component="dl" sx={{ m: 0, mt: 1, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, auto)', gap: .75, fontSize: 14, '& dt, & dd': { m: 0 }, '& dd': amount }}>
              <Box component="dt">Base Delta-V</Box><Box component="dd" data-testid="estimate-base">{format.format(budget.baseDeltaV)} m/s</Box>
              <Box component="dt">Reserve (+{budget.redundancyPercent}%)</Box><Box component="dd" data-testid="estimate-reserve">{format.format(reserve)} m/s</Box>
              {rounding > 1e-8 && <><Box component="dt">Rounding to whole m/s</Box><Box component="dd" data-testid="estimate-rounding">{format.format(rounding)} m/s</Box></>}
            </Box>
          </Box>
          <Box component="section" aria-labelledby="estimate-basis-heading">
            <Typography id="estimate-basis-heading" component="h3" sx={sectionHeading}>Budget basis</Typography>
            {groups.length > 0 ? <Stack component="ul" aria-label="Budget basis" divider={<Divider component="li" aria-hidden="true" />} sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {groups.map(group => <Box component="li" key={group.kind} data-budget-summary-kind={group.kind} sx={{ py: .75, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, auto)', alignItems: 'center', gap: 1 }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 500, color: basisColors[group.kind] }}>{group.label}</Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{group.maneuvers} {group.maneuvers === 1 ? 'maneuver' : 'maneuvers'}</Typography>
                </Box>
                <Typography sx={{ ...amount, fontSize: 14 }}>{format.format(group.deltaV)} m/s</Typography>
              </Box>)}
            </Stack> : <Typography sx={supportingText}>No maneuvers required.</Typography>}
          </Box>
          {limitations.length > 0 && <Box component="section" aria-labelledby="estimate-limits-heading">
            <Typography id="estimate-limits-heading" component="h3" sx={sectionHeading}>Estimate limitations</Typography>
            <Stack spacing={.75}>{limitations.map(text => <Typography key={text} sx={supportingText}>{text}</Typography>)}</Stack>
          </Box>}
        </Stack> : <Typography sx={supportingText}>Choose an origin and destination with a route between them to see the mission budget.</Typography>}
      </Box>
      <Box role="tabpanel" id="estimate-sources-panel" aria-labelledby="estimate-sources-tab" tabIndex={0} hidden={section !== 'sources'}>
        <Stack spacing={2} divider={<Divider />}>
          <Box component="section" aria-labelledby="estimate-system-heading">
            <Typography id="estimate-system-heading" component="h3" sx={sectionHeading}>Active planetary system</Typography>
            <Typography sx={{ fontSize: 14, fontWeight: 500, overflowWrap: 'anywhere' }}>{pack.name}</Typography>
            <Typography sx={supportingText}>{pack.description}</Typography>
            {pack.dataNotice && <Typography sx={{ ...supportingText, mt: .75, color: 'secondary.main', overflowWrap: 'anywhere' }}>{pack.dataNotice}</Typography>}
            {customPack && <Typography sx={{ ...supportingText, mt: .75, color: 'secondary.main' }}>Custom pack · Delta-V figures and sources come from the pack author.</Typography>}
          </Box>
          <Box component="section" aria-labelledby="estimate-data-heading">
            <Typography id="estimate-data-heading" component="h3" sx={sectionHeading}>Data sources</Typography>
            {pack.sources.length > 0 ? <Stack component="ul" spacing={1} sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {pack.sources.map(source => <Box component="li" key={source.id}>
                <Link href={source.url} target="_blank" rel="noreferrer" sx={{ fontSize: 14, lineHeight: 1.5, overflowWrap: 'anywhere' }}>{source.title}</Link>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{source.budgetType === 'reference' ? 'Published Delta-V map' : source.budgetType === 'model' ? 'Calculated estimate' : 'Settings or supporting source'}</Typography>
              </Box>)}
            </Stack> : <Typography sx={supportingText}>This pack lists no source links.</Typography>}
          </Box>
          {pack.assumptions.length > 0 && <Box component="section" aria-labelledby="estimate-pack-heading">
            <Typography id="estimate-pack-heading" component="h3" sx={sectionHeading}>Pack assumptions and limitations</Typography>
            <Stack component="ul" spacing={.75} sx={{ ...supportingText, pl: 2.5, m: 0, overflowWrap: 'anywhere' }}>
              {pack.assumptions.map((assumption, index) => <li key={index}>{assumption}</li>)}
            </Stack>
          </Box>}
          <Box component="section" aria-labelledby="estimate-planner-heading">
            <Typography id="estimate-planner-heading" component="h3" sx={sectionHeading}>About the planner</Typography>
            <Typography sx={supportingText}>Plan Delta-V missions and CommNet links without reading save files or routing in game. The relay planner supports antenna arrays, multi-hop paths, conservative signal bounds, and orbital simulations where data is available. Radio presets include Kerbalism and Probes Before Crew.</Typography>
          </Box>
        </Stack>
      </Box>
      <Box role="tabpanel" id="estimate-privacy-panel" aria-labelledby="estimate-privacy-tab" tabIndex={0} hidden={section !== 'privacy'}>
        <Typography component="h3" sx={sectionHeading}>Privacy</Typography>
        <Stack spacing={1.25} sx={{ '& .MuiTypography-root': supportingText }}>
          <Typography>Cloudflare processes request data such as IP addresses and requested URLs to deliver and protect the site and report aggregate traffic. Request counts include assets and bots and can differ from pageviews. See <Link href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noreferrer">Cloudflare’s privacy policy</Link>.</Typography>
          <Typography>On the public production site, Cloudflare Web Analytics may automatically load a browser beacon to report visits, referrers and performance metrics. Visitors estimated to be in the EEA, UK or Switzerland are excluded from this monitoring. The beacon does not use cookies or browser storage. See <Link href="https://developers.cloudflare.com/speed/observatory/rum-beacon/" target="_blank" rel="noreferrer">Cloudflare’s RUM documentation</Link>.</Typography>
          <Typography>The planner sends no custom analytics events. Mission inputs and imported packs are processed in your browser. Imported packs and the relay planner mode are saved in local storage for this site. Export packs before clearing site data or moving hosts.</Typography>
          <Typography>For questions about request data or applicable privacy rights, contact the <Link href="https://github.com/AntonioToni" target="_blank" rel="noreferrer">site maintainer</Link> without posting personal details publicly.</Typography>
        </Stack>
      </Box>
    </DialogContent>
  </>
}

export default function EstimateInfoDialog(props: Props) {
  return <Dialog open={props.open} onClose={props.onClose} maxWidth="sm" fullWidth aria-labelledby="model-info-heading" sx={{ '& .MuiDialog-paper': { m: 1, width: 'calc(100% - 16px)', maxHeight: 'calc(100dvh - 16px)' } }}>
    <DialogTitle id="model-info-heading" sx={{ px: 2, py: 1.5, fontSize: { xs: 18, sm: 20 }, fontWeight: 500 }}>About these estimates</DialogTitle>
    <Content key={`${props.pack.id}:${props.open}:${props.initialSection}`} {...props} />
    <DialogActions sx={{ px: 2, py: 1, flexShrink: 0, borderTop: '1px solid', borderColor: 'divider', bgcolor: surfaces.inset }}>
      <Button variant="contained" onClick={props.onClose} sx={{ minHeight: 36, px: 2, fontSize: 14, [phoneStyles]: { minHeight: 44 } }}>Close</Button>
    </DialogActions>
  </Dialog>
}
