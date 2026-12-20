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
# Central sizing uses the available scroll panel, independent of plan data.
diagram_sx = """{{...commNetPanel,
  '[data-center-layout="stacked"] &': {
    minBlockSize: 'calc(clamp(185px, 25cqh, 355px) + 52px)',
    '& figure > svg': { height: 'clamp(185px, 25cqh, 355px)', maxHeight: 'none' },
  },
  '@media (orientation: landscape) and (max-height: 500px) and (max-width: 1279px)': {
    p: 1, '& figure': { alignItems: 'start' },
    '& figure > svg': { height: 'clamp(100px, 29dvh, 150px)' },
    '& figure > figcaption > .MuiStack-root': { flexDirection: 'row', flexWrap: 'wrap', gap: .75 },
  },
}}"""
deployment_sx = """{{display:'grid', gap: 1.5, alignItems:'center',
  gridTemplateColumns:'minmax(0, 1fr)',
  '&:has(details[open])': { alignItems:'start' },
  '@container review-center (min-width: 620px)': {
    gridTemplateColumns:'minmax(0, 1.5fr) minmax(0, 1fr)',
    '& figure > svg': { height:'clamp(205px, 29cqh, 415px)', maxHeight:'none' },
  },
}}"""
readout_sx = """{{m:0, display:'grid', gridTemplateColumns:'repeat(2,minmax(0,1fr))', gap:1,
  fontVariantNumeric:'tabular-nums',
  '& dt':{...commNetType.caption,color:'text.secondary'},
  '& dd':{m:0,color:'primary.light',fontWeight:700,overflowWrap:'anywhere'},
  '& dd span':{display:'block',...commNetType.caption,color:'text.secondary'},
}}"""
# Keep the existing picker and description, giving long selected names more horizontal room.
setup = setup.replace('min(100%, 136px)', 'min(100%, 154px)')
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
      network={{<Box data-review-card="relay" sx={diagram_sx}>
        {{success ? {diagram} : <Stack spacing={{1}}><CommNetSection>Relay geometry</CommNetSection>{{networkError}}</Stack>}}
      </Box>}}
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
      deployment={{<Stack data-review-card="deployment" spacing={{1}} sx={{commNetPanel}}>
        <CommNetSection>Deployment</CommNetSection>
        <Box sx={deployment_sx}>
          <Box sx={{{{minWidth:0}}}}>
            {{success && deploymentValues && <DeploymentDiagram input={{input}} result={{success}} bodyName={{body.name}} bodyColor={{body.color}} />}}
          </Box>
          <Stack spacing={{1.25}} sx={{{{minWidth:0}}}}>
            {carrier}
            {{advanced && {clearance}}}
            {{success && deploymentValues ? success.deployment.status === 'clear' ? <>
              <Typography data-testid="relay-deployment-status" sx={{{{...commNetType.secondary,color:'success.light'}}}}>Orbit fits entered limits</Typography>
              <Box component="dl" sx={readout_sx}>
                <Box><dt>Release interval</dt><dd data-testid="relay-release-interval">{{deploymentValues.interval}}</dd></Box>
                <Box><dt>Total deployment time</dt><dd data-testid="relay-deployment-duration">{{deploymentValues.total}}</dd></Box>
                <Box><dt>Carrier injection</dt><dd><output data-testid="relay-injection">{{deploymentValues.injection}}</output><span>{{deploymentMode === 'lower' ? 'Retrograde' : 'Prograde'}}</span></dd></Box>
                <Box><dt>Circularization per relay</dt><dd><output data-testid="relay-circularization">{{deploymentValues.circularization}}</output><span>{{deploymentMode === 'lower' ? 'Prograde' : 'Retrograde'}}</span></dd></Box>
              </Box>
            </> : <DeploymentValidity plan={{success.deployment}} clearance={{distance(input.safetyMarginM)}} /> : {blocked}}}
            <Box component="details" sx={{{{minWidth:0,'& > summary':{{cursor:'pointer',minHeight:44,alignContent:'center',color:'primary.light',fontWeight:700}},'&[open] > summary':{{mb:1}}}}}}>
              <summary>Deployment details</summary>
              <Stack spacing={{1.25}}>
                {{success && deploymentValues && <Box component="dl" sx={readout_sx}>
                  <Box><dt>Target period</dt><dd>{{duration(success.orbitalPeriodS)}}</dd></Box>
                  <Box><dt>Carrier period</dt><dd>{{duration(success.deployment.carrierPeriodS)}}</dd></Box>
                  <Box><dt>Periapsis altitude</dt><dd data-testid="relay-periapsis">{{deploymentValues.periapsis}}</dd></Box>
                  <Box><dt>Apoapsis altitude</dt><dd data-testid="relay-apoapsis">{{deploymentValues.apoapsis}}</dd></Box>
                  <Box><dt>Carrier semi-major axis</dt><dd>{{distance(success.deployment.semiMajorAxisM)}}</dd></Box>
                  <Box><dt>Carrier / target period ratio</dt><dd>{{(success.deployment.carrierPeriodS / success.orbitalPeriodS).toLocaleString(undefined, {{maximumFractionDigits:4}})}}</dd></Box>
                  <Box><dt>Clearance margin</dt><dd>{{distance(input.safetyMarginM)}}</dd></Box>
                  <Box><dt>Sphere of influence</dt><dd>{{input.body.sphereOfInfluenceM === undefined ? 'Unchecked' : distance(input.body.sphereOfInfluenceM)}}</dd></Box>
                </Box>}}
                {release}
                <DeploymentFieldGuide source={{source}} />
              </Stack>
            </Box>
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
source = source.replace(
    '<Box component="span" aria-description={selectedName}>{compactName}</Box>',
    '<Box component="span" aria-description={selectedName} sx={designReview ? {whiteSpace:"normal",overflowWrap:"anywhere"} : undefined}>{compactName}</Box>',
    1,
)
path.write_text(source)
shutil.copyfile(assets / 'NetworkReviewLayout.tsx', root / 'src/components/NetworkReviewLayout.tsx')
path = root / 'src/workspaces/Network.tsx'
path.write_text(path.read_text().replace('maxWidth: 1200', "maxWidth: new URLSearchParams(location.search).get('review') === 'combined' ? 'none' : 1200"))
