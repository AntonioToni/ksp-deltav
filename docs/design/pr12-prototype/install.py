"""Add the opt-in Signals review to a disposable copy of 35772bd."""
from pathlib import Path
import shutil
import sys

assets = Path(__file__).resolve().parent
root = Path(sys.argv[1]).resolve()
if root == assets.parents[2]:
    raise SystemExit('Install into a disposable checkout, not the design checkout.')
components = root / 'src/components'
file = components / 'InterplanetaryPlanner.tsx'
source = file.read_text()
if 'SignalsReviewLayout' in source:
    raise SystemExit('Start from a fresh checkout of the verified baseline.')

def part(begin, end, after=''):
    start = source.index(begin, source.index(after) if after else 0)
    return source[start:source.index(end, start)].rstrip()

# Keep all input handlers, calculations and effects in the real planner.
setup = part('          <TextField select fullWidth size="small" label="Radio setup"', '\n      </Stack>\n      <Stack component="section" ref={signalResults}', '  return <Box data-testid="interplanetary-planner"')
hop = part('            {pathEnvelope?.status', '\n          </Stack>}', '    {hasRelays && <Stack spacing={.5}')
setup = setup.replace(hop, '').replace('        </Stack>\n        {!advanced', '        </Stack>\n        {!advanced', 1)
setup = setup.replace("{summaryRow(`${relays.length + 1} hops`, <span data-testid=\"signal-direction\">{routeTitle}</span>)}", '')
envelopes = part('        {hasRelays ? pathError', '\n        {!hasRelays && manualLink', 'aria-label="Signal results"')
envelopes = envelopes.replace('<SignalPathEnvelope envelope=', '<SignalPathEnvelope reviewSummary={sampledSummary} envelope=').replace('<SignalEnvelope envelope=', '<SignalEnvelope reviewSummary={sampledSummary} envelope=')
envelopes = envelopes.replace('onClick={onOpenAdvanced}', 'onClick={editReviewSettings}').replace('onOpenAdvanced={boundsAction}', 'onOpenAdvanced={advanced ? undefined : editReviewSettings}')
advanced = part('          <Box component="details" open sx={signalDisclosurePanel}', '\n        </Stack>\n        {!manualLink && <Box', '      <SignalSection>Advanced setup and simulation')
simulation = part('        {!manualLink && <Box component="details"', '\n      </Box>\n    </Stack>}', '      <SignalSection>Advanced setup and simulation')
simulation = simulation.replace('<SignalPathSimulation input=', '<SignalPathSimulation reviewSummary={selectedSummary} input=')
simulation = simulation.replace('            {!firstMissing && !receiverNeedsRelay && specificPerformance}\n', '')
assumptions = part('    <SignalAssumptions hasRelays=', '\n    {customEdit &&', '      <SignalSection>Advanced setup and simulation')
dialogs = source[source.index('    {customEdit && <CustomAntennaDialog', source.index('      <SignalSection>Advanced setup and simulation')):source.rindex('  </Box>')]

block = '''
  if (reviewMode) {
    const sampledSummary = (children: ReactNode) => sampledHost ? createPortal(<Stack spacing={1}>{children}</Stack>, sampledHost) : null
    const selectedSummary = (children: ReactNode) => selectedHost ? createPortal(<Stack spacing={1}>{children}</Stack>, selectedHost) : null
    const route = hasRelays ? routeTitle : manualLink ? 'Manual distance'
      : `${names[transmittingEndpoint]} → ${names[receivingEndpoint]}`
    const selectedDirect = !hasRelays && (manualLink || showSimulation) && !firstMissing && !receiverNeedsRelay
    function editReviewSettings() {
      onOpenAdvanced()
      setReviewView('setup')
    }
    const needsCorrection = Boolean(hasRelays ? pathError : planningError || firstMissing || receiverNeedsRelay)
    const rightStatus = needsCorrection || selectedDirect && !success
      ? 'Check link setup' : selectedDirect && success ? status
        : hasRelays ? `${relays.length + 1} hops · ${simulate && advanced ? 'selected positions' : 'sampled analysis'}` : 'Orbital range · sampled analysis'
    const analysis = <>
      ENVELOPES
    </>
    return <><SignalsReviewLayout view={reviewView} onView={setReviewView} summary={rightStatus}
      setup={<Stack spacing={1.5}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: .75 }}>
          <SignalSection>Signal setup</SignalSection>{reviewMode}
        </Stack>
        <Stack spacing={1.5} sx={{ ...signalResultSurface, '& [data-testid="signal-relay-node"]': { borderTop: 0, borderLeft: '2px solid', borderColor: 'divider', pl: 1 } }}>
          SETUP
        {advanced && <Stack spacing={1.25}>ADVANCED</Stack>}
      </Stack>}
      analysis={<Stack spacing={1.5}>
        {manualLink ? <Box sx={signalResultSurface}><SignalSection>Manual link distance</SignalSection>
          <Typography sx={{ ...signalType.body, color: 'text.secondary', mt: 1 }}>This geometry has no orbital sweep. The result uses the entered separation and antenna settings.</Typography>
        </Box> : <>
          {needsCorrection ? <Box sx={signalResultSurface}>
            <SignalSection>Analysis unavailable</SignalSection>
            <Button size="small" sx={signalAction} onClick={() => setReviewView('results')}>View link diagnostics</Button>
          </Box> : analysis}
          {advanced ? SIMULATION : <Button size="small" sx={{ ...signalAction, alignSelf: 'start', minHeight: 44 }}
            onClick={() => { onOpenAdvanced(); setSimulate(true) }}>Inspect specific positions</Button>}
        </>}
      </Stack>}
      results={<Stack spacing={1.25}>
        <SignalSection>Signal results</SignalSection>
        <Typography data-testid="signal-direction" sx={{ ...signalType.body, color: 'primary.light', overflowWrap: 'anywhere' }}>{route}</Typography>
        {selectedDirect && <Stack spacing={1}>
          <SignalSection>{manualLink ? 'Distance estimate' : 'Selected positions'}</SignalSection>
          {specificPerformance}
          {manualLink && <Typography sx={signalType.caption}>Body blocking and orbital positions are unknown.</Typography>}
        </Stack>}
        <Stack ref={setSelectedHost} spacing={1} />
        <Stack ref={setSampledHost} spacing={1} />
        {needsCorrection && analysis}
        {hasRelays && <>HOP</>}
        {!hasRelays && (!showDirectBounds || showFullRate) && <Stack spacing={.5}>
          {!showDirectBounds && summaryRow('Maximum antenna range', maximumRangeM === null ? '—' : <output data-testid="signal-range">{distance(maximumRangeM)}</output>)}
          {showFullRate && summaryRow('Full-strength sender rate', <output data-testid="signal-full-strength-rate">{fullRate?.status === 'success' ? formatScienceRateBitsPerSecond(fullRate.fullStrengthBitsPerSecond) : ratePlaceholder}</output>)}
        </Stack>}
        ASSUMPTIONS
      </Stack>}
    />DIALOGS</>
  }

'''
# Maximum range lives with the other results in the review. The original component remains untouched below.
a = setup.index('          {!hasRelays && (!showDirectBounds')
b = setup.index('          {hasRelays && <Stack', a)
setup = setup[:a] + setup[b:]
setup = setup.replace("            {radio.kerbalism && fullRate?.status === 'success' && summaryRow('Full-strength sender rate', formatScienceRateBitsPerSecond(fullRate.fullStrengthBitsPerSecond))}", "")
# Include the original closing setup surface, plus any Basic-mode notices.
for key, value in {'SETUP': setup, 'ENVELOPES': envelopes, 'ADVANCED': advanced, 'SIMULATION': simulation,
                   'HOP': hop.replace('onScope={setScope}', 'onScope={value => { setScope(value); setReviewView("analysis") }}'), 'ASSUMPTIONS': assumptions, 'DIALOGS': dialogs}.items():
    block = block.replace(key, value)
block = block.replace('{advanced ?         {!manualLink &&', '{advanced ? (').replace('</Box>} : <Button size="small" sx={{ ...signalAction, alignSelf:', '</Box>) : <Button size="small" sx={{ ...signalAction, alignSelf:')
source = source.replace("import { useEffect", "import { createPortal } from 'react-dom'\nimport SignalsReviewLayout, { type ReviewView } from './SignalsReviewLayout'\nimport { useEffect", 1)
source = source.replace('  initialBodyId: string | null', '  initialBodyId: string | null\n  reviewMode?: ReactNode', 1)
source = source.replace('system, initialBodyId }: InterplanetaryPlannerProps)', 'system, initialBodyId, reviewMode }: InterplanetaryPlannerProps)', 1)
source = source.replace("  const advanced = mode", """  const [reviewView, setReviewView] = useState<ReviewView>('analysis')
  const [sampledHost, setSampledHost] = useState<HTMLDivElement | null>(null)
  const [selectedHost, setSelectedHost] = useState<HTMLDivElement | null>(null)
  const advanced = mode""", 1)
source = source.replace("gridTemplateColumns: reference ? 'minmax(0, 1fr) minmax(0, 1fr)'", "gridTemplateColumns: reference && !reviewMode ? 'minmax(0, 1fr) minmax(0, 1fr)'", 1)
source = source.replace("    '&::before, &::after':", "    ...(!reviewMode && { '&::before, &::after':", 1).replace("height: '1px', bgcolor: 'divider', flex: 1 },\n  } as const", "height: '1px', bgcolor: 'divider', flex: 1 } }),\n  } as const", 1)
anchor = source.index('  return <Box data-testid="interplanetary-planner"')
file.write_text(source[:anchor] + block + source[anchor:])
shutil.copyfile(assets / 'SignalsReviewLayout.tsx', components / 'SignalsReviewLayout.tsx')

def split_summary(filename, args_anchor, type_anchor, summary_start, summary_end, frame=False):
    path = components / filename
    data = path.read_text()
    i = data.index('export default')
    data = data[:i] + data[i:].replace(args_anchor, args_anchor.rstrip(' ') + ', reviewSummary ', 1)
    data = data.replace(type_anchor, type_anchor + '\n  reviewSummary?: (content: React.ReactNode) => React.ReactNode', 1)
    a = data.index(summary_start, data.index('export default'))
    b = data.index(summary_end, a)
    summary = data[a:b]
    if filename == 'SignalEnvelope.tsx':
        summary = summary.replace('<SignalSection>Signal strength</SignalSection>', '<SignalSection>{reviewSummary ? "Sampled signal strength" : "Signal strength"}</SignalSection>')
    if filename == 'SignalPathEnvelope.tsx':
        summary = summary.replace('<SignalSection>Route signal strength</SignalSection>', '<SignalSection>{reviewSummary ? "Sampled route strength" : "Route signal strength"}</SignalSection>')
    line = data.rfind('  return <', 0, a)
    front = data[line:a].rstrip()
    if frame:
        # Keep the original reserved-height frame on the ordinary route only.
        opening = front.split('><Stack', 1)[0].removeprefix('  return ') + '>'
        front = '  const content = <Stack' + front.split('><Stack', 1)[1]
        data = data.replace('</Stack></SignalEnvelopeFrame>\n}', '</Stack>\n  return reviewSummary ? content : ' + opening + '{content}</SignalEnvelopeFrame>\n}', 1)
    data = data[:line] + '  const summary = <>\n' + summary + '  </>\n' + front + '\n    {reviewSummary ? reviewSummary(summary) : summary}\n' + data[b:]
    path.write_text(data)

split_summary('SignalEnvelope.tsx', 'alignmentLabel ', '  onAlignmentChange: (angle: number) => void',
              '    <Alert severity={severity}', '    <Box sx={signalResultSurface} data-testid="alignment-graph-panel">', True)
split_summary('SignalPathEnvelope.tsx', 'onScope ', '  scope: number; onScope: (scope: number) => void',
              '    <Alert severity={full', '    <Box sx={signalResultSurface} data-testid="alignment-graph-panel">', True)
split_summary('SignalPathSimulation.tsx', 'calendar ', '  formatTime: (value: number) => string; onPosition: (value: number) => void; calendar: CalendarKind',
              '    <Typography role="status"', '    <Box sx={signalResultSurface}>\n      <Typography sx={signalType.heading}>')

file = root / 'src/workspaces/Signals.tsx'
data = file.read_text()
start = data.index('  return <CommunicationTheme>')
data = data[:start] + '''  if (new URLSearchParams(location.search).get('review') === 'signals') return <CommunicationTheme>
    <InterplanetaryPlanner store={store} system={system} mode={mode} initialBodyId={initialBodyId} active plannerOpen
      onOpenAdvanced={() => changeMode('advanced')} reviewMode={<ModeToggle mode={mode} onChange={changeMode} />} />
  </CommunicationTheme>
''' + data[start:]
file.write_text(data)
