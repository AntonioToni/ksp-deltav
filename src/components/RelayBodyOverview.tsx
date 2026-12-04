import { useId, useState, type Ref } from 'react'
import { Box, ButtonBase, Stack, Typography } from '@mui/material'
import { celestialBodyPortrait } from '../data/celestialBodyImages'
import { phoneSheet } from '../responsive'
import type { CelestialBody, PlanetPack } from '../types/planner'
import CelestialBodyImage from './CelestialBodyImage'
import { CommNetSection } from './CommNetSections'
import { commNetBodyNavigation, commNetGap, commNetPanel, commNetType } from './commNetStyles'

interface Props {
  body: CelestialBody
  pack: PlanetPack
  headingRef: Ref<HTMLHeadingElement>
  onSelectBody: (id: string) => void
  satellites: readonly Pick<CelestialBody, 'id' | 'name' | 'color'>[]
}

export default function RelayBodyOverview({ body, pack, satellites, headingRef, onSelectBody }: Props) {
  const titleId = useId()
  const src = celestialBodyPortrait(pack.id, body.id)
  const [failedSrc, setFailedSrc] = useState<string>()
  const hasPortrait = src && src !== failedSrc

  return <Stack component="section" aria-labelledby={titleId} sx={{ ...commNetPanel, gap: commNetGap.lg, p: commNetGap.lg }}>
    <Box sx={{ textAlign: 'center' }}>
      <Typography id={titleId} ref={headingRef} component="h3" tabIndex={-1}
        sx={{ ...commNetType.title, display: 'inline-block', fontSize: 24, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.light', outlineOffset: 2, borderRadius: '4px' } }}>{body.name}</Typography>
      <Typography sx={{ ...commNetType.secondary, mt: commNetGap.xs, color: 'text.secondary' }}>{pack.shortName ?? pack.name}</Typography>
    </Box>
    {hasPortrait
      ? <Box component="img" src={src} alt="" draggable={false} onError={() => setFailedSrc(src)}
        sx={{ display: 'block', width: { xs: 192, sm: 240, md: 264 }, maxWidth: '100%', aspectRatio: '1', objectFit: 'contain', mx: 'auto',
          [phoneSheet]: { maxWidth: 'min(100%, 192px)' } }} />
      : <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'center', gap: commNetGap.sm }}>
        <Box component="span" aria-hidden="true" sx={{ width: 16, height: 16, borderRadius: '50%', bgcolor: body.color }} />
        <Typography sx={{ ...commNetType.secondary, color: 'text.secondary' }}>Portrait unavailable</Typography>
      </Stack>}
    {satellites.length > 0 && <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: commNetGap.md }}>
      <CommNetSection level="h4">Natural satellites ({satellites.length})</CommNetSection>
      <Box component="ul" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 112px), 1fr))',
        listStyle: 'none', p: 0, m: 0, mt: commNetGap.sm, gap: commNetGap.sm }}>
        {satellites.map(moon => <Box component="li" key={moon.id} sx={{ minWidth: 0 }}>
          <ButtonBase type="button" aria-label={`Select ${moon.name}`} onClick={() => onSelectBody(moon.id)}
            sx={{ ...commNetBodyNavigation, width: '100%', gap: commNetGap.sm, overflowWrap: 'anywhere' }}>
            <Box component="span" sx={{ display: 'grid', placeItems: 'center', width: 28, height: 28, flexShrink: 0 }}>
              <CelestialBodyImage packId={pack.id} body={moon} size={28} lazy />
            </Box>
            <Box component="span" sx={{ minWidth: 0 }}>{moon.name}</Box>
          </ButtonBase>
        </Box>)}
      </Box>
    </Box>}
  </Stack>
}
