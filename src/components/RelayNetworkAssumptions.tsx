import { Link, Typography } from '@mui/material'
import type { DataSource } from '../types/planner'
import { CommNetHelp, CommNetTopic } from './CommNetSections'
import { commNetType } from './commNetStyles'

export default function RelayNetworkAssumptions({ profile, bodySource, radioSources, kerbalism, pbc, home }: {
  profile: string; bodySource?: DataSource; radioSources: readonly DataSource[]; kerbalism?: boolean; pbc?: boolean; home: string
}) {
  const sources = [...new Map(radioSources.filter(source => source.id !== bodySource?.id).map(source => [source.id, source])).values()]
  return <CommNetHelp title="Assumptions & limitations">
    <CommNetTopic title="Constellation geometry and coverage">
      <Typography>Coverage and relay links are modeled locally along the equator. Global coverage and end-to-end DSN connectivity are outside this model.</Typography>
      <Typography>The diagram looks down on a circular equatorial orbit with evenly spaced relays. Coverage is the share of equatorial longitudes with a relay in range and above the horizon. Polar coverage, neighbor links and science throughput are separate.</Typography>
      <Typography>The blue point shows the strongest surface hop at the current rotation. Over a full rotation the hop is best directly below a relay and worst midway between relays. A zero worst case means the surface link can drop out. Bodies without a landable surface have no surface link.</Typography>
    </CommNetTopic>
    <CommNetTopic title="CommNet and antenna configuration">
      <Typography>Every relay uses the chosen loadout. Antenna arrays combine on one craft. Building the ring requires relay-capable antennas. Signal falls with distance, and a link can fail at the selected blocking radius or antenna range.</Typography>
      <Typography>DSN is the Tracking Station ground network. DSN level changes the maximum relay-to-DSN range independently of local links. A complete radio path back to {home} still needs a separate interplanetary connection.</Typography>
      <Typography>{profile}</Typography>
      <Typography>Custom effective powers stay as entered. {pbc && 'The DSN modifier scales ground-station presets independently of Range multiplier. At 1×, preset ground-station powers stay stock.'}</Typography>
    </CommNetTopic>
    {kerbalism && <CommNetTopic title="Kerbalism transmission">
      <Typography>Transmission efficiency (S^k), Antenna speed and the sender’s loadout determine the local science rate. The minimum raises positive rates only. Blocked hops and internal-only antennas have zero throughput. Missing antenna rate data is unknown. A relay’s next hop can be slower.</Typography>
    </CommNetTopic>}
    <CommNetTopic title="Model limitations">
      <Typography>Terrain, power and antenna deployment state are outside the model. RealAntennas and RemoteTech use different radio systems. Custom powers cannot reproduce their behavior.</Typography>
    </CommNetTopic>
    <CommNetTopic title="Data sources">
      {bodySource ? <Link href={bodySource.url} target="_blank" rel="noreferrer" sx={{ ...commNetType.secondary, overflowWrap: 'anywhere' }}>{bodySource.title}</Link>
        : <Typography>Body values are supplied by you.</Typography>}
      {sources.map(source => <Link key={source.id} href={source.url} target="_blank" rel="noreferrer" sx={{ ...commNetType.secondary, overflowWrap: 'anywhere' }}>{source.title}</Link>)}
    </CommNetTopic>
  </CommNetHelp>
}
