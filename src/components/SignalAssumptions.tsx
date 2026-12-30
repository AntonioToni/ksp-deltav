import { Box, Link, Stack, Typography } from '@mui/material'
import type { DataSource } from '../types/planner'
import { CommNetHelp, CommNetTopic } from './CommNetSections'
import { signalGap, signalType } from './signalsStyles'

export default function SignalAssumptions({ hasRelays, hasOrbitalRelays, automatic, kerbalism, alignment, notes, radioDescription, orbitalSources, radioSources }: {
  hasRelays: boolean; hasOrbitalRelays?: boolean; automatic?: boolean; kerbalism: boolean; alignment: string; notes: readonly string[]; radioDescription: string
  orbitalSources: readonly DataSource[]; radioSources: readonly DataSource[]
}) {
  const orbitalIds = new Set(orbitalSources.map(source => source.id))
  const sources = [...new Map(radioSources.filter(source => !orbitalIds.has(source.id)).map(source => [source.id, source])).values()]
  const groups = [
    ['Orbital and planetary data', orbitalSources],
    ['Stock CommNet', sources.filter(source => !/^commnet-(pbc|kerbalism|rss)-/.test(source.id))],
    ['Probes Before Crew', sources.filter(source => source.id.startsWith('commnet-pbc-'))],
    ['Kerbalism', sources.filter(source => source.id.startsWith('commnet-kerbalism-'))],
    ['Real Solar System radio settings', sources.filter(source => source.id.startsWith('commnet-rss-'))],
  ] as const
  return <CommNetHelp title="Signal assumptions and sources" separated>
    <CommNetTopic title="Orbital geometry and sampling">
      <Typography>Actual orbits use pinned Keplerian elements for shape, orientation, and phase. The envelope samples sibling orbits independently. Each sample uses the same body positions for the direct link and every hop.</Typography>
      <Typography>Alignment is {alignment}. It wraps the signed angle in the source XY plane to 0–360°. The projected directions align at 0° and oppose each other at 180°. Reversing a direct link preserves the alignment between A and B.</Typography>
      <Typography>Distances and blockage use 3D positions. Sampled and refined extrema describe possible alignments. Timing, duration, and probability are outside the envelope model.</Typography>
      <Typography>The orbital diagram projects 3D positions onto a common 2D scale and enlarges small body and vessel markers. Circular reference orbits use a top-down view. Visual overlap alone cannot establish blockage.</Typography>
      {hasOrbitalRelays && <Typography>Orbital relays follow circular prograde orbits in the reference XY plane at the inspected UT. Placement checks planetary spheres of influence at the edit epoch. Future clearance, orbital stability and deployment feasibility are unverified. Time samples can miss brief interruptions.</Typography>}
      <Typography>Orbital overrides apply only to Signals and use the source reference plane. Mean anomaly is in degrees. Epochs and periods are in seconds. A blank source value means the element is unknown.</Typography>
    </CommNetTopic>
    <CommNetTopic title="CommNet signal calculations">
      <Typography>Maximum range equals the square root of transmitter power times receiver power, multiplied by the range setting. Antenna ratings use metres. Raw signal falls with distance and becomes zero at the range limit or when a modeled body blocks the segment.</Typography>
      <Typography>Antennas combine on one craft. The transmitter uses its full available loadout, and receiving craft use relay-capable antennas. Custom receiver power assumes relay hardware. A DSN station serves as a final receiver on a relay path. End-to-end raw signal is the product of the hop strengths.</Typography>
      <Typography>{radioDescription}</Typography>
      {kerbalism && <>
        <Typography><strong>Kerbalism transmission</strong></Typography>
        <Typography>Hop efficiency is raw hop strength raised to the damping exponent. Path efficiency is the weakest hop’s factor. Raw path strength is the product of all hop strengths.</Typography>
        <Typography>Each transmitter’s base rate is the geometric mean of its active external antenna rates, weighted by antenna count. Antenna speed scales that rate to the full-strength sender rate. Hop efficiency then reduces it. The slowest directional hop limits the relay path.</Typography>
        <Typography>Science rates are directional estimates for the modeled link. A relay’s next link can be slower. Relay-chain estimates use the slowest modeled hop and do not validate throughput along the complete path home.</Typography>
        <Typography>The minimum rate raises positive rates only. Blocked links, out-of-range links, and internal-only antennas have zero throughput. Missing sender rate data remains unknown.</Typography>
      </>}
    </CommNetTopic>
    {hasRelays && <CommNetTopic title="Path selection">
      {automatic ? <Typography><strong>Automatic routing</strong> compares the direct link and all simple paths through the configured relays. CommNet ranks usable paths by signal. Kerbalism ranks by directional bottleneck throughput when every usable candidate has a comparable rate. Otherwise it compares signal strength. Ties favor stronger signal, fewer hops and stable relay identities.</Typography> : <>
      <Typography><strong>Best available path</strong> compares the direct link and the complete configured chain at each sample. Potential results use the stronger range-only signal. Effective results check blockage and range first, then choose the strongest usable path. Direct wins ties.</Typography>
      <Typography><strong>Forced relay path</strong> evaluates the complete configured chain in order. The planner compares two alternatives and leaves other subsets and permutations to KSP’s automatic network routing.</Typography>
      {kerbalism && <Typography>Kerbalism science rates follow the signal-selected path. A weaker signal path can carry science faster.</Typography>}</>}
    </CommNetTopic>}
    <CommNetTopic title="In-game date and orbital simulation">
      <Typography>In-game date uses universal time (UT) in seconds to propagate bodies from their pinned epochs. The date fields and UT update together. Enter time as HH:mm. Add seconds or fractional seconds for precision. No save-file positions are imported.</Typography>
      <Typography>The Kerbin calendar has 426 six-hour days per year, with UT 0 at Year 1, Day 1, midnight. RSS uses 24-hour days and Gregorian leap years, with UT 0 at 1951-01-01 00:00:00 TAI. Use UT if your installation changes the calendar.</Typography>
      <Typography>For supported direct links around the same parent, each position slider sets true anomaly in degrees from that body’s periapsis, the closest point to its parent. Relative phase is the second angle minus the first, wrapped around 360°. The graph and Closest/Farthest sweep the second orbit at the selected first angle. Enter precise angles under Reference settings.</Typography>
      {hasRelays && <Typography>For a shared-parent relay sweep, the transmitter sets the reference angle and the receiver advances by relative phase.</Typography>}
      <Typography>During an orbital sweep, ancestor orbits and intermediate relays use the reference UT, which is separate from the selected in-game date. If you choose a planet or moon to sweep, its moons move with it. Other orbits use the fixed angles you enter, or the reference UT when left blank. Relative phase does not predict an in-game date.</Typography>
      <Typography>Closest and farthest refer to the selected sweep or displayed time window. Graph navigation keeps the dated window fixed, and entering a date starts a new window. Long time windows use coarse samples and can miss short-period extrema and eclipses. In those windows, the selected date is calculated separately.</Typography>
      <Typography>Circular reference orbits omit eccentricity and inclination. Manual orbits use coplanar radii. Manual link distance evaluates an entered separation. Missing orbital shapes can trigger a stated circular fallback. Dated positions require known phase and epoch.</Typography>
    </CommNetTopic>
    <CommNetTopic title="Model limitations">
      <Box component="ul" sx={{ my: 0, pl: signalGap.xl, '& li + li': { mt: signalGap.xs } }}>
        <li>Sampled orbital ranges check for obstruction by the common parent body. Actual-orbit simulations also check other bodies with known positions and radii. Circular and manual orbit simulations check the shared center.</li>
        <li>Body centers represent the endpoints. Local terrain, spacecraft altitudes and horizons are outside the model. A clear sample does not establish local visibility.</li>
        <li>Conservative bounds and manual link distance estimate potential signal without checking obstruction. Individual hop extrema may occur at different positions.</li>
        <li>Powered, deployed and working antennas are assumed. RealAntennas, RemoteTech, plasma blackouts, storms, and hardware failures are outside the model.</li>
        <li>Poor performance warnings use thresholds of 5% signal or 1 B/s of science data.</li>
      </Box>
      {notes.map(note => <Typography key={note}>{note}</Typography>)}
    </CommNetTopic>
    <CommNetTopic title="Data sources">
      <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
        {groups.filter(([, entries]) => entries.length > 0).map(([title, entries]) => <Stack key={title} spacing={.5}>
          <Typography component="h4" sx={{ ...signalType.secondary, fontWeight: 500 }}>{title}</Typography>
          {entries.map(source => <Link key={source.id} href={source.url} target="_blank" rel="noreferrer" sx={{ ...signalType.secondary, fontWeight: 400, overflowWrap: 'anywhere' }}>{source.title}</Link>)}
        </Stack>)}
      </Box>
    </CommNetTopic>
  </CommNetHelp>
}
