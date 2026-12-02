import { Box, Link, Stack, Typography } from '@mui/material'
import type { DataSource } from '../types/planner'
import { signalDisclosure, signalGap, signalType } from './signalsStyles'

function Topic({ title, children }: { title: string; children: React.ReactNode }) {
  return <Stack component="section" spacing={1}>
    <Typography component="h4" sx={{ color: 'text.primary', ...signalType.heading }}>{title}</Typography>
    {children}
  </Stack>
}

export default function SignalAssumptions({ hasRelays, kerbalism, alignment, notes, orbitalSources, radioSources }: {
  hasRelays: boolean; kerbalism: boolean; alignment: string; notes: readonly string[]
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
  return <Box component="details" sx={{
    ...signalDisclosure, mt: signalGap.lg, color: 'text.secondary',
    '& > summary': { ...signalDisclosure['& > summary'], fontWeight: 500 },
  }}>
    <Box component="summary">Signal assumptions and sources</Box>
    <Stack spacing={1.5} sx={{ pt: signalGap.sm, pb: signalGap.md, '& p, & li': { ...signalType.body, fontWeight: 400 } }}>
      <Link href="https://github.com/AntonioToni/ksp-deltav/blob/main/docs/RELAYS.md" target="_blank" rel="noreferrer" sx={{ ...signalType.secondary, fontWeight: 400, alignSelf: 'start' }}>Relay guide</Link>
      <Topic title="Orbital geometry and sampling">
        <Typography>Actual orbits use pinned Keplerian elements, including eccentricity, inclination, orientation, and phase. The envelope varies sibling orbits independently and uses the same body positions for every hop and the direct link.</Typography>
        <Typography>Alignment is {alignment}. It is a signed difference in the source XY plane, wrapped to 0–360°. The projected directions agree at 0° and 360° and oppose each other at 180°. On a direct link, reversing the radio direction keeps the alignment between A and B.</Typography>
        <Typography>Distances and blockage use 3D positions. The envelope estimates extrema from samples and refinements. It describes possible alignments without predicting timing, duration, or probability.</Typography>
      </Topic>
      <Topic title="CommNet signal calculations">
        <Typography>Maximum range equals the square root of transmitter power times receiver power, multiplied by the range setting. Antenna ratings use metres. Raw signal falls with distance and becomes zero at the range limit or when a modeled body blocks the segment.</Typography>
        <Typography>Antennas combine on one craft. The transmitter uses its full available loadout, and receiving craft use relay-capable antennas. Custom receiver power assumes relay hardware. A DSN station serves as a final receiver on a relay path. End-to-end raw signal is the product of the hop strengths.</Typography>
      </Topic>
      {hasRelays && <Topic title="Path selection">
        <Typography><strong>Best available path</strong> compares the direct link and the complete configured chain at each sample. Potential results use the stronger range-only signal. Effective results check blockage and range first, then choose the strongest usable path. Direct wins ties.</Typography>
        <Typography><strong>Forced relay path</strong> evaluates the complete configured chain in order. The planner compares two alternatives and leaves other subsets and permutations to KSP’s automatic network routing.</Typography>
        {kerbalism && <Typography>Kerbalism science rates follow the signal-selected path. A weaker signal path can carry science faster.</Typography>}
      </Topic>}
      {kerbalism && <Topic title="Kerbalism transmission calculations">
        <Typography>Hop efficiency is raw hop strength raised to the damping exponent. For a relay path, the displayed efficiency is the weakest hop’s factor. The raw end-to-end strength remains the product of all hop strengths.</Typography>
        <Typography>Each transmitter’s base rate is the geometric mean of its active external antenna rates, weighted by antenna count. Multiply that rate by Antenna speed and the hop’s efficiency. The slowest directional hop limits a relay path. Full-strength sender rate includes Antenna speed before damping.</Typography>
        <Typography>The minimum rate raises positive rates only. Blocked and out-of-range links and internal-only antennas have zero throughput. Missing sender rate data remains unknown.</Typography>
      </Topic>}
      <Topic title="In-game date and orbital simulation">
        <Typography>In-game date uses universal time (UT) to propagate each body from its pinned epoch. The Kerbin calendar has 426 six-hour days per year. RSS uses the Gregorian calendar from 1951-01-01 TAI. Use UT if your installation changes the calendar.</Typography>
        <Typography>Relative phase holds {hasRelays ? 'the transmitter' : 'technical endpoint A'} at its reference true anomaly and advances {hasRelays ? 'the receiver' : 'endpoint B'} by the selected angle. Each true anomaly is measured from its own periapsis. Ancestors and intermediate relays stay at the reference UT. For cross-parent routes, choose the planet or moon to move and fix the remaining local orbits at the reference UT or at entered angles.</Typography>
        <Typography>The dated graph covers the stated window. Closest and farthest in the single-link graph refer to that window. Graph navigation keeps the window fixed, and entering a new date starts a new window.</Typography>
        <Typography>Circular reference orbits omit eccentricity and inclination. Manual orbits use coplanar radii. Manual link distance evaluates an entered separation. Missing orbital shapes can trigger a stated circular fallback. Dated positions require known phase and epoch.</Typography>
      </Topic>
      <Topic title="Model limitations">
        <Box component="ul" sx={{ my: 0, pl: signalGap.xl, '& li + li': { mt: signalGap.xs } }}>
          <li>Sampled orbital ranges check for obstruction by the common parent body. Actual-orbit simulations also check other bodies with known positions and radii. Circular and manual orbit simulations check the shared center.</li>
          <li>Body centers represent the endpoints. Local terrain, spacecraft altitudes and horizons are outside the model. A clear sample does not establish local visibility.</li>
          <li>Conservative bounds and manual link distance estimate potential signal without checking obstruction. Individual hop extrema may occur at different positions.</li>
          <li>Powered, deployed and working antennas are assumed. RealAntennas, RemoteTech, plasma blackouts, storms, and hardware failures are outside the model.</li>
          <li>Poor performance warnings use thresholds of 5% signal or 1 B/s of science data.</li>
        </Box>
        {notes.map(note => <Typography key={note}>{note}</Typography>)}
      </Topic>
      <Topic title="Data sources">
        <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
          {groups.filter(([, entries]) => entries.length > 0).map(([title, entries]) => <Stack key={title} spacing={.5}>
            <Typography component="h5" sx={{ ...signalType.secondary, fontWeight: 500 }}>{title}</Typography>
            {entries.map(source => <Link key={source.id} href={source.url} target="_blank" rel="noreferrer" sx={{ ...signalType.secondary, fontWeight: 400, overflowWrap: 'anywhere' }}>{source.title}</Link>)}
          </Stack>)}
        </Box>
      </Topic>
    </Stack>
  </Box>
}
