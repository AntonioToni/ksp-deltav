import { useId } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import { planetPacks } from '../data/planetPacks'
import type { BodyKind, CelestialBody, PlanetPack } from '../types/planner'
import CelestialBodyImage from './CelestialBodyImage'
import { commNetGap, commNetPanel, commNetType } from './commNetStyles'

const bodyKinds: Record<BodyKind, string> = {
  star: 'Star', 'black-hole': 'Black hole', barycenter: 'Barycenter',
  wormhole: 'Wormhole', planet: 'Planet', moon: 'Moon',
}

// The orbital category in the pack does not always describe the body's composition.
const referenceTypes: Record<string, string | undefined> = {
  'stock:jool': 'Gas giant',
  'opm:sarnus': 'Gas giant',
  'rss:jupiter': 'Gas giant',
  'rss:saturn': 'Gas giant',
  'rss:uranus': 'Ice giant',
  'rss:neptune': 'Ice giant',
  'rss:ceres': 'Dwarf planet',
  'rss:pluto': 'Dwarf planet',
  'rss:vesta': 'Asteroid',
}

export default function RelayBodyOverview({ body, pack }: { body: CelestialBody; pack: PlanetPack }) {
  const titleId = useId()
  const parent = pack.bodies.find(candidate => candidate.id === body.parentId)
  const referenceType = planetPacks.some(candidate => candidate.id === pack.id) ? referenceTypes[body.id] : undefined
  const facts = [
    { label: 'Body type', value: referenceType ?? bodyKinds[body.kind] },
    ...(parent ? [{ label: 'Parent body', value: parent.name }] : []),
    { label: 'Atmosphere', value: body.hasAtmosphere ? 'Yes' : 'No' },
    { label: 'Landable surface', value: body.hasSurface ? 'Yes' : 'No' },
  ]

  return <Stack component="section" aria-labelledby={titleId} sx={{ ...commNetPanel, gap: commNetGap.md, p: commNetGap.lg }}>
    <Box sx={{ textAlign: 'center' }}>
      <Typography id={titleId} component="h3" sx={commNetType.title}>{body.name}</Typography>
      <Typography sx={{ ...commNetType.secondary, mt: commNetGap.xs, color: 'text.secondary' }}>{pack.shortName ?? pack.name}</Typography>
    </Box>
    <Box sx={{ width: 'clamp(132px, 30vw, 168px)', maxWidth: '100%', mx: 'auto', display: 'flex' }}>
      <CelestialBodyImage packId={pack.id} body={body} variant="portrait" />
    </Box>
    <Box component="dl" sx={{
      display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: commNetGap.md, m: 0,
      pt: commNetGap.md, borderTop: '1px solid', borderColor: 'divider',
    }}>
      {facts.map(({ label, value }) => <Box key={label} sx={{ minWidth: 0 }}>
        <Typography component="dt" sx={{ ...commNetType.secondary, color: 'text.secondary' }}>{label}</Typography>
        <Typography component="dd" sx={{ ...commNetType.body, fontWeight: 500, m: 0 }}>{value}</Typography>
      </Box>)}
    </Box>
  </Stack>
}
