import type { ReactNode } from 'react'
import { Box, Link, Stack, Typography } from '@mui/material'
import type { DataSource } from '../types/planner'
import { signalPanel } from './signalPanel'

const networkDetails = {
  ...signalPanel, py: 0, fontSize: 13, color: 'text.secondary',
  '& summary': { cursor: 'pointer', py: .625, color: 'primary.light' },
} as const

export function NetworkDetails({ summary, open, children }: { summary: string; open?: boolean; children: ReactNode }) {
  return <Box component="details" open={open} sx={networkDetails}>
    <Box component="summary">{summary}</Box>
    {children}
  </Box>
}

export default function RelayNetworkAssumptions({ profile, bodySource, radioSources, kerbalism }: {
  profile: string; bodySource?: DataSource; radioSources: readonly DataSource[]; kerbalism?: boolean
}) {
  const sources = [...new Map(radioSources.filter(source => source.id !== bodySource?.id).map(source => [source.id, source])).values()]
  return <NetworkDetails summary="Assumptions & limitations">
    <Stack spacing={1.15} sx={{ pt: .75, pb: 1, '& p': { fontSize: 13, lineHeight: 1.45 } }}>
      <Box component="section">
        <Typography component="h4" sx={{ fontSize: 14, fontWeight: 650 }}>Constellation geometry and coverage</Typography>
        <Typography>Relays are equally spaced on one circular equatorial orbit. Coverage measures the equatorial longitudes that can reach a relay by range and line of sight. It excludes the poles and says nothing about neighbor links or science throughput.</Typography>
        <Typography>The blue surface point samples the strongest hop at the selected rotation. Bodies without a landable surface have no surface link.</Typography>
        <Typography>Over a full rotation the strongest hop is best directly under a relay and worst midway between relays. Both cases include the range and horizon limits. A zero worst case means the surface link can drop out.</Typography>
      </Box>
      <Box component="section">
        <Typography component="h4" sx={{ fontSize: 14, fontWeight: 650 }}>CommNet and antenna configuration</Typography>
        <Typography>Every relay uses the chosen relay loadout. Arrays combine antennas on one craft. Only relay-capable antennas can form the ring. Raw signal falls with distance. A link can be blocked by the selected occlusion radius, out of range, or at either limit.</Typography>
        <Typography>DSN is the Tracking Station ground network. DSN level changes the maximum relay-to-DSN range estimate, independently of the local links. A complete radio path home is outside this model.</Typography>
        <Typography>{profile}</Typography>
      </Box>
      {kerbalism && <Box component="section">
        <Typography component="h4" sx={{ fontSize: 14, fontWeight: 650 }}>Kerbalism transmission</Typography>
        <Typography>Transmission efficiency (S^k), Antenna speed, and the sending loadout determine the local science rate. The configured minimum raises positive rates only. Blocked hops and internal-only antennas have zero throughput. Missing antenna rate data is unknown. A relay's next hop can be slower.</Typography>
      </Box>}
      <Box component="section">
        <Typography component="h4" sx={{ fontSize: 14, fontWeight: 650 }}>Model limitations</Typography>
        <Typography>Terrain, power and antenna deployment state are outside the model. RealAntennas and RemoteTech use different radio systems. Custom powers cannot reproduce their behavior.</Typography>
      </Box>
      <Stack component="section" spacing={.4}>
        <Typography component="h4" sx={{ fontSize: 14, fontWeight: 650 }}>Data sources</Typography>
        <Typography>Body data</Typography>
        {bodySource ? <Link href={bodySource.url} target="_blank" rel="noreferrer">{bodySource.title}</Link> : <Typography>Body values are supplied by you.</Typography>}
        <Typography>Radio setup</Typography>
        {sources.map(source => <Link key={source.id} href={source.url} target="_blank" rel="noreferrer" sx={{ fontSize: 12, overflowWrap: 'anywhere' }}>{source.title}</Link>)}
      </Stack>
    </Stack>
  </NetworkDetails>
}
