"""Install the review renderer in a disposable checkout of 95fd2f1."""
from pathlib import Path
import shutil
import sys

root = Path(sys.argv[1]).resolve()
assets = Path(__file__).resolve().parent
if root == assets.parents[2]:
    raise SystemExit('Install into a disposable checkout, not the design checkout.')
path = root / 'src/components/RelayPlannerDialog.tsx'
source = path.read_text()
assert 'import NetworkReviewLayout' not in source, 'Use a fresh disposable checkout.'


def between(start, end, after=0):
    first = source.index(start, after)
    last = source.index(end, first + len(start))
    return source[first:last].strip()


network = source.index("{tab === 'network' && body")
deployment = source.index("{tab === 'deployment' && body")
body = source.index("{viewedBody && tab === 'body'")
setup = between('{bodyField}', '            </Stack>\n            {success', network)
advanced = between("<CommNetTopic open title=\"Radio and DSN settings\">", '          </Box>\n        </Stack>}', source.index('Advanced configuration', network))
performance = between('<NetworkLinkPerformance', '<Box sx={commNetPanel}>\n                <RelayDiagram', network)
diagram = between('<RelayDiagram showSurfaceStatus', '{success.warnings.map', network)
warnings = between('{success.warnings.map', '              </Box>', network)
assumptions = between('<RelayNetworkAssumptions', '      </Stack>}', network)
carrier = between('<ToggleButtonGroup exclusive fullWidth aria-label="Carrier orbit"', '<Box sx={{ display:', deployment)
clearance = between('<CommNetNumberField label="Clearance margin"', '} />}', deployment) + '} />'
blocked = between('<Alert severity="error"', '</Alert>', deployment) + '</Alert>'
release = between('<DeploymentInstructions', '        </Box>', deployment)
fieldset = between('<Stack spacing={1.5} sx={{ minWidth: 0, containerType:', '\n        <Box sx={{ gridArea:', body)
# Radio controls have one authoritative place in Advanced setup.
fieldset = fieldset.replace(' "occlusion multiplier"', '')
fieldset = fieldset.replace("""gridTemplateAreas: '"radius atmosphere" "mu mu" "soi soi"' }""",
                            """gridTemplateAreas: '"radius atmosphere" "mu mu" "soi soi"' },
              '@container (max-width: 304px)': { gridTemplateColumns: 'minmax(0, 1fr)', gridTemplateAreas: '"radius" "atmosphere" "mu" "soi"' }""")
cut = fieldset.index('              <TextField select fullWidth size="small" label="Occlusion"')
fieldset = fieldset[:cut] + fieldset[fieldset.index('            </Box>', cut):]
body_reference = between('<RelayBodyOverview', '        </Box>', body)
body_characteristics = between('<RelayBodyCharacteristics', '        </Box>', body)
body_help = between('<RelayBodyHelp', '        </Box>', body)
modals = between('{customEdit && <CustomAntennaDialog', '  </>', body)
diagram_sx = """{{...commNetPanel, '& figure > svg': {
  '[data-center-layout="network"] &': { height: 'clamp(245px, 33dvh, 360px)', maxHeight: 'none' },
  '[data-center-layout="stacked"] &': { height: 205 },
  '[data-center-layout="beside"] &': { height: 'clamp(240px, 32dvh, 355px)', maxHeight: 'none' },
}, '@media (orientation: landscape) and (max-height: 500px) and (max-width: 1279px)': {
  p: 1, '& figure': { alignItems: 'start' },
  '& figure > svg': { height: 'clamp(100px, 29dvh, 150px)' },
  '& figure > figcaption > .MuiStack-root': { flexDirection: 'row', flexWrap: 'wrap', gap: .75 },
}}}"""
carrier_diagram_sx = """{{...commNetPanel, '[data-center-layout="beside"] & svg': {
  height: 'clamp(265px, 31dvh, 400px)', maxHeight: 'none',
}}}"""
burn_preview_sx = """{{display:'none', '[data-center-layout="beside"] &': { display:'grid',
  gridTemplateColumns:'repeat(2,minmax(0,1fr))', gap:1, fontVariantNumeric:'tabular-nums',
  '& dt':{...commNetType.caption,color:'text.secondary'}, '& dd':{m:0,overflowWrap:'anywhere'},
}, m:0}}"""
deployment_sx = """{{display:'grid', gap: 1.25, alignItems:'start',
  gridTemplateColumns:'minmax(0, 1fr)',
  '[data-center-layout="stacked"] &': {
    '@container (min-width: 660px)': { gridTemplateColumns:'minmax(0, 1.45fr) minmax(0, 1fr)' },
  },
}}"""
block = f'''  if (designReview && body) return <>
    <NetworkReviewLayout initialSetup={{tab === 'body'}} summary={{success ? (input.hasSurface ? `Local equatorial coverage · ${{coverage}}` : 'Surface coverage unavailable') : 'Network needs valid inputs'}}
      setup={{<Stack spacing={{1.5}} data-review-setup>
        <Stack direction="row" sx={{{{alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:.5}}}}>
          <CommNetSection>{{tab === 'body' ? 'Body data' : 'Constellation setup'}}</CommNetSection><ModeToggle mode={{mode}} onChange={{changeMode}} />
        </Stack>
        {{tab === 'body' && viewedBody ? <>
          <Button size="small" onClick={{() => {{setViewedStarId(undefined); setTab('network')}}}}>Back to constellation setup</Button>
          <Box sx={{{{containerType:'inline-size', '& .MuiInputBase-root': {{minWidth:0}}}}}}>{fieldset}</Box>
          {body_reference}
          {body_characteristics}
          {body_help}
        </> : <>
          {setup}
          <Button size="small" onClick={{() => setTab('body')}}>Body data</Button>
          {{advanced && <Stack spacing={{1}} sx={{{{'& .MuiOutlinedInput-root': {{minWidth:0}}, '& .MuiBox-root > .MuiFormControl-root': {{minWidth:0}}}}}}>{advanced}</Stack>}}
        </>}}
      </Stack>}}
      network={{<Stack spacing={{1}} sx={{{{minWidth:0}}}}>
        <Typography sx={{{{fontSize:18,fontWeight:700}}}}>{{body.name}}</Typography>
        {{success ? <Box sx={diagram_sx}>{diagram}</Box> : networkError}}
      </Stack>}}
      results={{<Stack spacing={{1.25}}>
        <Typography component="h3" sx={{{{fontSize:16,fontWeight:700}}}}>Network results</Typography>
        {{!dsnSettingsValid && <DsnModifierWarning onEdit={{!advanced ? () => openAdvanced('network') : undefined}} />}}
        {{success ? <>
          <NetworkOverview result={{success}} coverage={{coverage}} distance={{distance(success.neighborDistanceM)}} period={{duration(success.orbitalPeriodS)}} dsn={{advanced ? range(success.dsnRangeM) : undefined}} />
          <Typography sx={{{{...commNetType.caption,color:'text.secondary'}}}}>Local equatorial coverage and relay links. End-to-end DSN connectivity and global coverage are outside this model.</Typography>
          <NetworkStatus result={{success}} />
          {performance}
          {warnings}
        </> : networkError}}
        {assumptions}
      </Stack>}}
      deployment={{<Stack spacing={{1.25}}>
        <Typography component="h3" sx={{{{fontSize:16,fontWeight:700}}}}>Deployment</Typography>
        <Box sx={deployment_sx}>
          <Box sx={{{{minWidth:0}}}}>
            {{success && deploymentValues && <Box sx={carrier_diagram_sx}><DeploymentDiagram input={{input}} result={{success}} bodyName={{body.name}} bodyColor={{body.color}} /></Box>}}
          </Box>
          <Stack spacing={{1.25}} sx={{{{minWidth:0}}}}>
            {carrier}
            {{advanced && {clearance}}}
            {{success && deploymentValues ? <>
              <DeploymentValidity plan={{success.deployment}} clearance={{!advanced ? distance(input.safetyMarginM) : undefined}} />
              {{success.deployment.status === 'clear' && <Box component="dl" sx={{{{m:0,display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:1,fontVariantNumeric:'tabular-nums','& dt':{{...commNetType.caption,color:'text.secondary'}},'& dd':{{m:0,color:'primary.light',fontWeight:700,overflowWrap:'anywhere'}}}}}}>
                <Box><dt>Release interval</dt><dd data-testid="relay-release-interval">{{deploymentValues.interval}}</dd></Box>
                <Box><dt>Total deployment time</dt><dd data-testid="relay-deployment-duration">{{deploymentValues.total}}</dd></Box>
              </Box>}}
              {{success.deployment.status === 'clear' && <Box component="dl" sx={burn_preview_sx}>
                <Box><dt>Carrier injection</dt><dd>{{deploymentValues.injection}}</dd></Box>
                <Box><dt>Circularization per relay</dt><dd>{{deploymentValues.circularization}}</dd></Box>
              </Box>}}
            </> : {blocked}}}
          </Stack>
        </Box>
        <Box component="details" sx={{{{minWidth:0,'& > summary':{{cursor:'pointer',minHeight:44,alignContent:'center',color:'primary.light',fontWeight:700}},'&[open] > summary':{{mb:1}}}}}}>
          <summary>Deployment details</summary>
          <Stack spacing={{1.25}}>
            {{success && deploymentValues && <DeploymentPlan values={{deploymentValues}} includeTiming={{false}} />}}
            {release}
            <DeploymentFieldGuide source={{source}} />
          </Stack>
        </Box>
      </Stack>}}
    />
    {modals}
  </>

'''
source = source.replace("import { routeLink }", "import NetworkReviewLayout from './NetworkReviewLayout'\nimport { routeLink }", 1)
source = source.replace('  const deploymentValues = tab', "  const designReview = !onClose && new URLSearchParams(location.search).get('review') === 'combined'\n  const deploymentValues = (tab", 1).replace("=== 'deployment' && success ? {", "=== 'deployment' || designReview) && success ? {", 1)
insert = source.index("  if (!body && !onClose)")
source = source[:insert] + block + source[insert:]
path.write_text(source)
shutil.copyfile(assets / 'NetworkReviewLayout.tsx', root / 'src/components/NetworkReviewLayout.tsx')
path = root / 'src/workspaces/Network.tsx'
path.write_text(path.read_text().replace('maxWidth: 1200', "maxWidth: new URLSearchParams(location.search).get('review') === 'combined' ? 'none' : 1200"))

# Keep timing prominent once, while reusing the application readout for orbital and burn details.
path = root / 'src/components/RelayDeploymentResults.tsx'
readout = path.read_text().replace(
    'DeploymentPlan({ values }: { values: DeploymentReadout })',
    'DeploymentPlan({ values, includeTiming = true }: { values: DeploymentReadout; includeTiming?: boolean })',
)
timing = readout.index('    <Box sx={pair}>', readout.index('export function DeploymentPlan'))
end = readout.index('    </Box>', timing) + len('    </Box>')
path.write_text(readout[:timing] + '    {includeTiming && ' + readout[timing:end].lstrip() + '}' + readout[end:])
