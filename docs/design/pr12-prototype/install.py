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
envelopes = envelopes.replace('<SignalPathEnvelope envelope=', '<SignalPathEnvelope reviewPolish={reviewOrbits} reviewSummary={sampledSummary} envelope=').replace('<SignalEnvelope envelope=', '<SignalEnvelope reviewPolish={reviewOrbits} reviewSummary={sampledSummary} envelope=')
envelopes = envelopes.replace('onClick={onOpenAdvanced}', 'onClick={editReviewSettings}').replace('onOpenAdvanced={boundsAction}', 'onOpenAdvanced={advanced ? undefined : editReviewSettings}')
advanced = part('          <Box component="details" open sx={signalDisclosurePanel}', '\n        </Stack>\n        {!manualLink && <Box', '      <SignalSection>Advanced setup and simulation')
simulation = part('        {!manualLink && <Box component="details"', '\n      </Box>\n    </Stack>}', '      <SignalSection>Advanced setup and simulation')
simulation = simulation.replace('<SignalPathSimulation input=', '<SignalPathSimulation reviewSummary={selectedSummary} input=')
simulation = simulation.replace('            {!firstMissing && !receiverNeedsRelay && specificPerformance}\n', '')
direct_charts = part('            {success && success.fallbackReasons.length', '\n          </Stack>}\n        </Box>}', '        {!manualLink && <Box component="details"')
direct_charts = direct_charts.replace('            {phaseControl}\n', '').replace('<OrbitalSignalDiagram input=', '<OrbitalSignalDiagram reviewWide={reviewOrbits} reviewChartOnly input=')
path_simulation = part('            {pathRadio?.status', '\n          </Stack>}', '        {!manualLink && <Box component="details"')
path_simulation = path_simulation.replace('<SignalPathSimulation input=', '<SignalPathSimulation reviewOptions={relayReview} reviewSummary={selectedSummary} reviewMap={putMap} reviewHideChart={reviewPlot !== "positions"} reviewScope={scope} onReviewHop={setScope} input=')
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
        : hasRelays ? `${relays.length + 1} hops · ${reviewMapFirst || simulate && advanced ? 'selected positions' : 'sampled analysis'}` : 'Orbital range · sampled analysis'
    const inspect = (parameter: number) => effectivePositionMode === 'date' ? navigateTime(String(parameter)) : choosePhase(parameter)
    const parameter = effectivePositionMode === 'date' ? selectedUT : phase
    const before = sweep?.samples.slice().reverse().find(sample => sample.parameter < parameter - .001)
    const after = sweep?.samples.find(sample => sample.parameter > parameter + .001)
    const firstBlockage = sweep?.samples.find(sample => sample.occluded)
    const movingId = input.sweepBodyId ?? input.bodyBId
    const moving = effectivePositionMode === 'phase' && sweep ? {
      id: movingId, select: choosePhase,
      samples: sweep.samples.flatMap(sample => {
        const point = input.sweepBodyId ? sample.bodyPositions[input.sweepBodyId] : sample.pointB
        return point ? [{ point, parameter: sample.parameter }] : []
      }),
    } : undefined
    const changeReviewMode = (mode: 'phase' | 'date') => {
      setReviewCursor(null)
      setPositionMode(mode)
    }
    const seekReviewTime = (utS: number) => setReviewCursor({ system: pack.id, draftUT, utS })
    const stars = pack.bodies.filter(body => body.kind === 'star')
    const verifiedRoot = stars.length === 1 && stars[0]?.parentId === null &&
      system.references.resolve(stars[0].id).status === 'available' ? stars[0].id : null
    const relayReview = reviewOrbits ? {
      systemId: pack.id, relayDraft: reviewRelayDraft, setRelayDraft: setReviewRelayDraft, nextRelayId: () => reviewRelayId.current++,
      dated: effectivePositionMode === 'date', utS: selectedUT, radio,
      verifiedRoot, soi: Object.fromEntries(bodies.flatMap(body => {
        const preset = system.references.relayPreset(body.id)
        return preset ? [[body.id, preset.sphereOfInfluenceM]] : []
      })),
      renderChain: (content: ReactNode) => chainHost && content ? createPortal(content, chainHost) : null,
      setDate: () => changeReviewMode('date'), setTime: seekReviewTime, notify: setReviewContext, holdTime: setReviewHold,
    } : undefined
    const timedWindow = effectivePositionMode === 'date' ? sweep?.interval : undefined
    const day = catalog.calendar === 'kerbin' ? 21600 : 86400
    const windowStart = timedWindow?.start ?? (Number.isFinite(sweepUT) ? sweepUT : 0)
    const windowEnd = Math.max(windowStart + 1, timedWindow?.end ?? (windowStart + 90 * day))
    const directMap = !needsCorrection && success?.pointA && success.pointB && <SignalsReviewMap
      review={relayReview} key={reviewOrbits ? pack.id : undefined} bodies={bodies} positions={{ ...success.bodyPositions, [input.bodyAId]: success.pointA, [input.bodyBId]: success.pointB }}
      tracks={success.orbitPaths} focusCenter={success.centerId} ordered={[senderId, receiverId]}
      title={effectivePositionMode === 'date' ? formatGameTime(selectedUT) : 'Hypothetical positions'}
      circular={success.geometryUsed === 'circular'} actualTracks={success.geometryUsed === 'actual'} moving={moving}
      links={[{ from: senderId, to: receiverId, distanceM: success.distanceM, strength: success.signalStrength,
        state: success.localVisibilityUnknown && !success.occluded && success.linkStatus !== 'out-of-range'
          ? 'unknown' : success.linkStatus, blockers: success.blockingBodyIds }]} />
    const putMap = (children: ReactNode) => mapHost ? createPortal(children, mapHost) : null
    const plots = <ToggleButtonGroup aria-label="Analysis scope" value={reviewPlot} exclusive size="small"
      onChange={(_, value: typeof reviewPlot | null) => { if (value) setReviewPlot(value) }}
      sx={{ alignSelf: 'start', '& button': { minHeight: 40 } }}>
      <ToggleButton value="positions">Selected sweep</ToggleButton><ToggleButton value="range">Alignment range</ToggleButton>
    </ToggleButtonGroup>
    const analysis = <>
      ENVELOPES
    </>
    return <><SignalsReviewLayout view={reviewView} onView={setReviewView} summary={reviewOrbits && reviewContext ? reviewContext : rightStatus}
      setup={<Stack spacing={1.5}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: .75 }}>
          <SignalSection>Signal setup</SignalSection>{reviewMode}
        </Stack>
        <Stack spacing={1.5} sx={{ ...signalResultSurface, '& [data-testid="signal-relay-node"]': { borderTop: 0, borderLeft: '2px solid', borderColor: 'divider', pl: 1 } }}>
          SETUP
        {advanced && <Stack spacing={1.25}>ADVANCED</Stack>}
      </Stack>}
      analysis={<Stack spacing={reviewOrbits ? 1 : 1.5}>
        {manualLink ? <Box sx={signalResultSurface}><SignalSection>Manual link distance</SignalSection>
          <Typography sx={{ ...signalType.body, color: 'text.secondary', mt: 1 }}>This geometry has no orbital sweep. The result uses the entered separation and antenna settings.</Typography>
        </Box> : <>
          {reviewMapFirst ? <>
            {(!hasRelays || needsCorrection) && (directMap || <Box sx={signalResultSurface}>
              <SignalSection>Orbital positions unavailable</SignalSection>
              <Typography sx={{ ...signalType.caption, color: 'text.secondary', mt: .5 }}>
                {result?.status === 'invalid' ? result.errors[0] : pathError ?? planningError ?? 'Complete the link setup to inspect orbital positions.'}
              </Typography>
              <Button size="small" sx={signalAction} onClick={() => setReviewView('setup')}>Review setup</Button>
            </Box>)}
            {hasRelays && !needsCorrection && <Box ref={setMapHost} sx={{ '&:empty': { display: 'none' } }} />}
            {!needsCorrection && <>
              {reviewOrbits && <SignalsReviewTime mode={effectivePositionMode} changeMode={changeReviewMode}
                phase={phase} choosePhase={choosePhase} currentUT={selectedUT} start={windowStart} end={windowEnd}
                setTime={seekReviewTime} formatTime={formatGameTime} paused={reviewHold || reviewView !== 'analysis'}
                playKey={[pack.id, senderId, receiverId, geometry, effectivePositionMode, draftUT, reviewView].join('/')}
                dateUnavailable={geometry === 'manual'} />}
              <Box component="details" sx={signalDisclosurePanel}>
                <Box component="summary" data-testid="review-position-details">{reviewOrbits ? "Calendar, precise positions and reference settings" : "Position and time"}</Box>
                <Box sx={signalDisclosureContent}>{phaseControl}</Box>
              </Box>
              {directMap && !reviewOrbits && <Stack direction="row" sx={{ flexWrap: 'wrap', gap: .5 }}>
                <Button sx={signalAction} size="small" disabled={!before} onClick={() => before && inspect(before.parameter)}>Previous sample</Button>
                <Button sx={signalAction} size="small" disabled={!after} onClick={() => after && inspect(after.parameter)}>Next sample</Button>
                {firstBlockage && <Button sx={signalAction} size="small" onClick={() => inspect(firstBlockage.parameter)}>Inspect sampled blockage</Button>}
              </Stack>}
              {reviewOrbits && firstBlockage && <Button sx={{ ...signalAction, alignSelf: 'start' }} size="small"
                onClick={() => inspect(firstBlockage.parameter)}>Inspect sampled blockage</Button>}
              {reviewOrbits && reviewContext && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Body-path comparison · excludes preview vessels</Typography>}
              {plots}
              <Box hidden={reviewPlot !== 'range'}>{analysis}</Box>
              {hasRelays ? <>PATH_SIMULATION</> : <Box hidden={reviewPlot !== 'positions'}>DIRECT_CHARTS</Box>}
            </>}
          </> : <>
          {needsCorrection ? <Box sx={signalResultSurface}>
            <SignalSection>Analysis unavailable</SignalSection>
            <Button size="small" sx={signalAction} onClick={() => setReviewView('results')}>View link diagnostics</Button>
          </Box> : analysis}
          {advanced ? SIMULATION : <Button size="small" sx={{ ...signalAction, alignSelf: 'start', minHeight: 44 }}
            onClick={() => { onOpenAdvanced(); setSimulate(true) }}>Inspect specific positions</Button>}
          </>}
        </>}
      </Stack>}
      results={<Stack spacing={1.25} sx={reviewOrbits ? { '& [data-testid="signal-distance"]': {
        fontSize: { xs: 24, lg: 26 }, overflowWrap: 'normal', wordBreak: 'normal',
      } } : undefined}>
        <SignalSection>Signal results</SignalSection>
        <Typography data-testid="signal-direction" sx={{ ...signalType.body, color: 'primary.light', overflowWrap: 'anywhere' }}>{route}</Typography>
        {reviewOrbits && reviewContext ? <Box sx={signalResultSurface}>
          <Typography role="status" sx={{ ...signalType.heading, color: 'warning.light' }}>{reviewContext}</Typography>
          <Typography sx={{ ...signalType.body, color: 'text.secondary', mt: .5 }}>Strength, availability and science rate require validated positioned endpoints.</Typography>
        </Box> : <>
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
        </>}
        {reviewOrbits && reviewContext && <Box ref={setChainHost} />}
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
for key, value in {'SETUP': setup, 'ENVELOPES': envelopes, 'ADVANCED': advanced, 'PATH_SIMULATION': path_simulation,
                   'DIRECT_CHARTS': direct_charts, 'SIMULATION': simulation,
                   'HOP': hop.replace('onScope={setScope}', 'onScope={value => { setScope(value); if (reviewMapFirst) setReviewPlot("range"); setReviewView("analysis") }}'), 'ASSUMPTIONS': assumptions, 'DIALOGS': dialogs}.items():
    block = block.replace(key, value)
block = block.replace('{advanced ?         {!manualLink &&', '{advanced ? (').replace('</Box>} : <Button size="small" sx={{ ...signalAction, alignSelf:', '</Box>) : <Button size="small" sx={{ ...signalAction, alignSelf:')
source = source.replace("import { useEffect", "import { createPortal } from 'react-dom'\nimport SignalsReviewLayout, { type ReviewView } from './SignalsReviewLayout'\nimport SignalsReviewMap, { type ReviewRelay } from './SignalsReviewMap'\nimport SignalsReviewTime from './SignalsReviewTime'\nimport { useEffect", 1)
source = source.replace('  initialBodyId: string | null', '  initialBodyId: string | null\n  reviewMode?: ReactNode\n  reviewMapFirst?: boolean\n  reviewOrbits?: boolean', 1)
source = source.replace('system, initialBodyId }: InterplanetaryPlannerProps)', 'system, initialBodyId, reviewMode, reviewMapFirst, reviewOrbits }: InterplanetaryPlannerProps)', 1)
source = source.replace("  const advanced = mode", """  const [reviewView, setReviewView] = useState<ReviewView>('analysis')
  const [sampledHost, setSampledHost] = useState<HTMLDivElement | null>(null)
  const [chainHost, setChainHost] = useState<HTMLDivElement | null>(null)
  const [selectedHost, setSelectedHost] = useState<HTMLDivElement | null>(null)
  const [reviewRelayDraft, setReviewRelayDraft] = useState<ReviewRelay[]>([])
  const reviewRelayId = useRef(1)
  const [reviewContext, setReviewContext] = useState('')
  const [reviewHold, setReviewHold] = useState(false)
  const [reviewCursor, setReviewCursor] = useState<{ system: string; draftUT: number; utS: number } | null>(null)
  const [mapHost, setMapHost] = useState<HTMLDivElement | null>(null)
  const [reviewPlot, setReviewPlot] = useState<'positions' | 'range'>('positions')
  const advanced = mode""", 1)
source = source.replace('const { effectivePositionMode, selectedUT, sweepUT }', 'const { effectivePositionMode, selectedUT: draftUT, sweepUT }', 1)
source = source.replace('  const arrayA =', """  const selectedUT = reviewOrbits && effectivePositionMode === 'date' && reviewCursor?.system === pack.id &&
    reviewCursor.draftUT === draftUT ? reviewCursor.utS : draftUT
  const arrayA =""", 1)
source = source.replace("const changeTime = (ut: string) => updateSignals(previous => selectSignalTime(previous, ut, 'edit'))",
                        "const changeTime = (ut: string) => { if (reviewOrbits) setReviewCursor(null); updateSignals(previous => selectSignalTime(previous, ut, 'edit')) }", 1)
source = source.replace("const navigateTime = (ut: string) => updateSignals(previous => selectSignalTime(previous, ut, 'navigate'))",
                        "const navigateTime = (ut: string) => { if (reviewOrbits) setReviewCursor({ system: pack.id, draftUT, utS: Number(ut) }); else updateSignals(previous => selectSignalTime(previous, ut, 'navigate')) }", 1)
source = source.replace('  const hasRelays =', "  const reviewRelayCount = reviewOrbits ? reviewRelayDraft.filter(item => item.systemId === pack.id).length : 0\n  const hasRelays =", 1)
source = source.replace('relays.length >= MAX_SIGNAL_RELAYS', 'relays.length + reviewRelayCount >= MAX_SIGNAL_RELAYS')
source = source.replace('active && advanced && simulate && !manualLink && !hasRelays',
                        'active && (reviewMapFirst || advanced && simulate) && !manualLink && !hasRelays', 1)
a = source.index('  const specificPerformance = success')
b = source.index('  return <Box data-testid="interplanetary-planner"', a)
source = source[:a] + source[a:b].replace(
    "gridTemplateColumns: 'repeat(2, minmax(0, 1fr))'",
    "gridTemplateColumns: reviewMapFirst ? 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))' : 'repeat(2, minmax(0, 1fr))'",
) + source[b:]
source = source.replace("gridTemplateColumns: reference ? 'minmax(0, 1fr) minmax(0, 1fr)'", "gridTemplateColumns: reference && !reviewMode ? 'minmax(0, 1fr) minmax(0, 1fr)'", 1)
source = source.replace("    '&::before, &::after':", "    ...(!reviewMode && { '&::before, &::after':", 1).replace("height: '1px', bgcolor: 'divider', flex: 1 },\n  } as const", "height: '1px', bgcolor: 'divider', flex: 1 } }),\n  } as const", 1)
anchor = source.index('  return <Box data-testid="interplanetary-planner"')
file.write_text(source[:anchor] + block + source[anchor:])
for name in ('SignalsReviewLayout.tsx', 'SignalsReviewMap.tsx', 'SignalsReviewTime.tsx', 'reviewRelayGeometry.ts'):
    shutil.copyfile(assets / name, components / name)

def split_summary(filename, args_anchor, type_anchor, summary_start, summary_end, frame=False):
    path = components / filename
    data = path.read_text()
    i = data.index('export default')
    data = data[:i] + data[i:].replace(args_anchor, args_anchor.rstrip(' ') + ', reviewSummary ', 1)
    data = data.replace(type_anchor, type_anchor + '\n  reviewSummary?: (content: React.ReactNode) => React.ReactNode', 1)
    if frame:
        data = data.replace(', reviewSummary ', ', reviewSummary, reviewPolish ', 1).replace(
            '  reviewSummary?:', '  reviewPolish?: boolean\n  reviewSummary?:', 1)
    a = data.index(summary_start, data.index('export default'))
    b = data.index(summary_end, a)
    summary = data[a:b]
    if filename == 'SignalEnvelope.tsx':
        summary = summary.replace("key === 'best' ? 'success.main'", "key === 'best' && (!reviewPolish || data.signal > 0) ? 'success.main'")
        summary = summary.replace('severity={severity}', "severity={reviewPolish && severity === 'success' ? 'info' : severity}", 1)
        summary = summary.replace('{title}', "{reviewPolish && severity === 'success' ? 'Within range in sampled model' : title}", 1)
        summary = summary.replace('<SignalSection>Signal strength</SignalSection>', '<SignalSection>{reviewSummary ? "Sampled signal strength" : "Signal strength"}</SignalSection>')
    if filename == 'SignalPathEnvelope.tsx':
        summary = summary.replace("index ? 'success.main'", "index && (!reviewPolish || route.signal[kind].value > 0) ? 'success.main'")
        summary = summary.replace("full ? 'success' : insufficient", "full ? (reviewPolish ? 'info' : 'success') : insufficient")
        summary = summary.replace("full ? 'Full orbital range'", "full ? (reviewPolish ? 'Within range in sampled model' : 'Full orbital range')")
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

# Project only the positions returned by the existing path sampler, and
# navigate with the same handler as the path's existing date slider.
file = components / 'SignalPathSimulation.tsx'
data = file.read_text()
data = "import SignalsReviewMap, { type ReviewMapLink, type RelayReviewOptions } from './SignalsReviewMap'\n" + data
data = data.replace(', reviewSummary }: {', ', reviewSummary, reviewMap, reviewHideChart, reviewScope, onReviewHop, reviewOptions }: {')
data = data.replace('  reviewSummary?:', """  reviewOptions?: RelayReviewOptions
  reviewMap?: (content: React.ReactNode) => React.ReactNode
  reviewHideChart?: boolean
  reviewScope?: number
  onReviewHop?: (index: number) => void
  reviewSummary?:""", 1)
anchor = data.index('  return <Stack', data.index('  const summary ='))
data = data[:anchor] + """  function reviewLink(from: string, to: string, segment: Extract<DatedPathSample, { status: 'success' }>['direct'], strength: number, inRange: boolean, alternative: boolean): ReviewMapLink {
    return { from, to, strength, distanceM: segment.distanceM, blockers: segment.blockers,
      alternative, state: segment.blockers.length ? 'blocked' : !inRange ? 'out-of-range'
        : segment.localVisibilityUnknown ? 'unknown' : 'available' }
  }
  const moving = !isDate && sweepBodyId && selected.positions[sweepBodyId] ? {
    id: sweepBodyId, select: onPosition, samples: samples.flatMap((sample, index) => {
      const point = sample.status === 'success' ? sample.positions[sweepBodyId] : undefined
      return point ? [{ point, parameter: start + index / 240 * (end - start) }] : []
    }),
  } : undefined
""" + data[anchor:]
data = data.replace('    {reviewSummary ? reviewSummary(summary) : summary}', """    {reviewMap?.(<SignalsReviewMap review={reviewOptions} key={reviewOptions?.systemId}
      focusCenter={reviewOptions?.verifiedRoot} actualTracks={Boolean(reviewOptions) && geometry === 'actual'} bodies={bodies} positions={selected.positions} ordered={pathIds}
      title={isDate ? formatTime(parameter) : 'Hypothetical positions'} circular={geometry === 'circular'} moving={moving}
      focusedHop={reviewScope} onHop={index => onReviewHop?.(index === links.length ? -1 : index)}
      links={(selected.links.map((link, index) => reviewLink(pathIds[index]!, pathIds[index + 1]!, link, links[index]!.signal, links[index]!.inRange, choice === 'direct')))
        .concat(reviewLink(pathIds[0]!, pathIds.at(-1)!, selected.direct, direct.signal, direct.inRange, !best || choice === 'relay'))} />)}
    {reviewSummary ? reviewSummary(summary) : summary}""", 1)
data = data.replace('          <span>{radio.hops[index]!.name} · {(segment.distanceM / 1e9).toPrecision(4)} Gm</span>', """          {reviewOptions ? <Stack sx={{ minWidth: 0 }}>
            <Typography sx={{ ...signalType.body, fontWeight: 600 }}>{radio.hops[index]!.name}</Typography>
            <Typography sx={{ ...signalType.caption, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{(segment.distanceM / 1e9).toPrecision(4)} Gm</Typography>
          </Stack> : <span>{radio.hops[index]!.name} · {(segment.distanceM / 1e9).toPrecision(4)} Gm</span>}""", 1)
data = data.replace("{radio.kerbalism && ` · ${pathRate(hop.science)}`}",
                    "{radio.kerbalism && (reviewOptions ? <Box sx={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{pathRate(hop.science)}</Box> : ` · ${pathRate(hop.science)}`)}", 1)
data = data.replace('data-distance-m={segment.distanceM} sx={{ display:', 'data-distance-m={segment.distanceM} data-review-focused={reviewMap && reviewScope === index ? true : undefined} sx={{ bgcolor: reviewMap && reviewScope === index ? "action.selected" : undefined, display:', 1)
data = data.replace('const path = (directOnly: boolean) =>', 'const path = (directOnly: boolean, hopIndex?: number) =>')
data = data.replace("const value = directOnly || best && chooseBestPath(sample.direct, sample.route) !== 'relay' ? sample.direct : sample.route",
                    "const value = hopIndex === undefined ? (directOnly || best && chooseBestPath(sample.direct, sample.route) !== 'relay' ? sample.direct : sample.route) : sample.links[hopIndex]!")
data = data.replace('  const blockerNames =', '  const focused = reviewMap && reviewScope !== undefined && reviewScope >= 0 && reviewScope < links.length ? reviewScope : undefined\n  const blockerNames =', 1)
data = data.replace('        {parameter >= start', """        {focused !== undefined && <path d={path(false, focused)} fill="none" stroke="#e9c381" strokeWidth={2} data-testid="review-hop-trace" />}
        {parameter >= start""", 1)
data = data.replace(" · dashed direct link</Typography>", " · dashed direct link{focused !== undefined && (' · Focused hop: ' + radio.hops[focused]!.name)}</Typography>", 1)
data = data.replace('    <Box sx={signalResultSurface}>\n      <Typography sx={signalType.heading}>', '    <Box sx={signalResultSurface} hidden={reviewHideChart}>\n      <Typography sx={signalType.heading}>', 1)
data = data.replace('data-testid="signal-path-simulation-chart" sx=', """data-testid="signal-path-simulation-chart" tabIndex={reviewMap ? 0 : undefined}
        onClick={reviewMap ? event => {
          const transform = event.currentTarget.getScreenCTM()
          if (!transform) return
          const coordinate = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse())
          const value = start + Math.max(0, Math.min(1, (coordinate.x - x(0)) / (x(240) - x(0)))) * (end - start)
          onPosition(isDate ? Math.round(value) : value)
        } : undefined}
        onKeyDown={reviewMap ? event => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          const delta = event.key === 'ArrowLeft' ? -1 : 1
          const value = Math.max(start, Math.min(end, parameter + delta * (isDate ? Math.max(1, Math.round((end - start) / 240)) : 1)))
          onPosition(value)
        } : undefined} sx=""", 1)
file.write_text(data)

file = components / 'OrbitalSignalDiagram.tsx'
data = file.read_text().replace('  input: OrbitalSignalInput', '  reviewWide?: boolean\n  reviewChartOnly?: boolean\n  input: OrbitalSignalInput', 1)
data = data.replace('({ input, sweep,', '({ reviewWide, reviewChartOnly, input, sweep,', 1)
data = data.replace('const width = compact ? 320 : 480', 'const width = reviewWide && containerWidth > 0 ? Math.max(280, Math.floor(containerWidth - 2)) : compact ? 320 : 480', 1)
first = data.index('    <Box component="figure"')
second = data.index('    <Box component="figure"', first + 1)
data = data[:first] + data[first:second].strip('\n').replace('    <Box component="figure"', '    {!reviewChartOnly && <Box component="figure"', 1) + '}\n\n' + data[second:]
file.write_text(data)

file = root / 'src/workspaces/Signals.tsx'
data = file.read_text()
start = data.index('  return <CommunicationTheme>')
data = data[:start] + '''  const review = new URLSearchParams(location.search).get('review')
  if (review === 'signals' || review === 'signals-map' || review === 'signals-graph') return <CommunicationTheme>
    <InterplanetaryPlanner store={store} system={system} mode={mode} initialBodyId={initialBodyId} active plannerOpen
      onOpenAdvanced={() => changeMode('advanced')} reviewMapFirst={review !== 'signals-graph'} reviewOrbits={review === 'signals'} reviewMode={<ModeToggle mode={mode} onChange={changeMode} />} />
  </CommunicationTheme>
''' + data[start:]
file.write_text(data)
