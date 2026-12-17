import { useMemo, useRef, useState } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import CommNetBodySelect from '../components/CommNetBodySelect'
import RelayBodyOverview from '../components/RelayBodyOverview'
import RelayBodyCharacteristics from '../components/RelayBodyCharacteristics'
import { createPlanetarySystem } from '../data/planetarySystem'
import type { PlanetPack } from '../types/planner'

export default function Bodies({ pack }: { pack: PlanetPack }) {
  const { references, catalog, browsableBodies, bodyDataSystems, stellarReferences } =
    useMemo(() => createPlanetarySystem(pack), [pack])
  const [id, setId] = useState(pack.transferHubBodyId)
  const heading = useRef<HTMLHeadingElement>(null)
  const body = browsableBodies.find(candidate => candidate.id === id) ?? browsableBodies[0]
  if (!body) return <Typography sx={{ p: 2 }}>This system has no browsable body data.</Typography>
  return <Stack spacing={2} sx={{ width: '100%', maxWidth: 1050, mx: 'auto', p: 2 }}>
    <Typography component="h2" sx={{ fontSize: 20, fontWeight: 500 }}>Body data</Typography>
    <Box sx={{ maxWidth: 400 }}>
      <CommNetBodySelect packId={pack.id} systems={bodyDataSystems} eligibleBodies={browsableBodies}
        label="Celestial body" value={body.id} onChange={setId} />
    </Box>
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
      <RelayBodyOverview body={body} pack={pack} headingRef={heading}
        parent={browsableBodies.find(candidate => candidate.id === body.parentId)}
        onSelectBody={next => { setId(next); requestAnimationFrame(() => heading.current?.focus()) }}
        orbitingBodies={bodyDataSystems.flatMap(({ options }) => options.map(option => option.body)
          .filter(candidate => candidate.parentBodyId === body.id && (candidate.kind === 'moon' ||
            body.kind === 'star' && (candidate.kind === 'planet' || stellarReferences.has(candidate.id)))))} />
      <RelayBodyCharacteristics body={body} pack={pack} catalog={catalog} references={references} />
    </Box>
  </Stack>
}
