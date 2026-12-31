// The only entry in the disposable archive. No App, history, persistence or restore.
import { Box, Typography } from '@mui/material'
import SatelliteAlt from '@mui/icons-material/SatelliteAlt'
import { planetPacks } from '../data/planetPacks'
import { createPlanetarySystem } from '../data/planetarySystem'
import { defaultMission, defaultRadio, defaultSignalLoadout, defaultSignals } from '../planning/state'
import { createPlanningStore } from '../planning/store'
import { relayPlane, relayRegion } from '../utils/orbitalRelay'
import Signals from '../workspaces/Signals'
import { variant, params } from './Spatial'

const name = params.get('case')
const pack = planetPacks[name === 'dense' ? 1 : name === 'rss' ? 2 : name === 'outer' ? 4 : 0]!
const { signalBodies, catalog } = createPlanetarySystem(pack)
const plan = defaultSignals(signalBodies, pack.transferHubBodyId, name === 'local' ? 'stock:mun' : null,
  name === 'phase' ? 'phase' : 'date')
const region = relayRegion(catalog.bodies, [plan.aId, plan.bId])
if (name === 'rss') plan.ut = plan.windowUT = '-0.5'
if ((name === 'full' || name === 'one' || name === 'two' || name === 'overlap') && !('error' in region)) {
  const overlap = name === 'overlap'
  plan.relays = (name === 'one' ? [-90] : name === 'full' ? [-90, 85, 145] : overlap ? [-90, -89] : [-90, 85])
    .map((degrees, i) => ({ kind: 'orbit', id: i + 1,
      orbit: { systemId: pack.id, parentId: region.parent.id, plane: relayPlane,
        radiusM: (17 + (overlap ? 0 : 10 * i)) * 1e9, phaseRad: degrees * Math.PI / 180, epochS: 0 } }))
  if (name === 'two') plan.relays[1] = { id: 2, bodyId: 'stock:eve' }
  plan.pathMode = 'forced'
  plan.relayLoadouts = new Map(plan.relays.map(({ id }) => [id, { ...defaultSignalLoadout }]))
}
const store = createPlanningStore({ mission: defaultMission(pack, true), radio: defaultRadio(pack.id), signals: plan })
const publications: string[] = []
store.subscribe(kind => publications.push(kind))
Object.assign(window, { review: {
  inspect: () => ({ ...structuredClone(store.getState().signals), publications: [...publications] }),
  replace: () => store.replace(store.getState()),
} })

export default function Study() {
  return <Box sx={{ height: '100dvh', display: 'flex', flexDirection: 'column' }}>
    <Box component="header" sx={{ display: 'flex', alignItems: 'center', px: 1.5, gap: 1, minHeight: 46,
      bgcolor: '#0d131f', borderBottom: '1px solid', borderColor: 'divider' }}>
      <SatelliteAlt color="primary" fontSize="small" />
      <Typography sx={{ fontWeight: 600 }}>Signals</Typography>
      <Typography variant="body2" color="text.secondary">{pack.name}</Typography>
      <Typography variant="body2" color="primary" sx={{ ml: 'auto' }}>Study · {variant.toUpperCase()}</Typography>
    </Box>
    <Signals pack={pack} store={store} initialBodyId={null} actionsAvailable />
  </Box>
}
