import { useId, useState, type Ref } from 'react'
import { Box, ButtonBase, Divider, Stack, Typography } from '@mui/material'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import { celestialBodyPortrait } from '../data/celestialBodyImages'
import { phoneSheet } from '../responsive'
import { surfaces } from '../theme'
import type { CelestialBody, PlanetPack } from '../types/planner'
import CelestialBodyImage from './CelestialBodyImage'
import { CommNetSection } from './CommNetSections'
import { commNetBodyNavigation, commNetGap, commNetPanel, commNetType } from './commNetStyles'

interface Props {
  body: CelestialBody
  pack: PlanetPack
  parent?: Pick<CelestialBody, 'id' | 'name' | 'color'>
  headingRef: Ref<HTMLHeadingElement>
  onSelectBody: (id: string) => void
  orbitingBodies: readonly Pick<CelestialBody, 'id' | 'name' | 'color'>[]
}

const navigationTile = {
  ...commNetBodyNavigation, color: 'text.primary', border: '1px solid', borderColor: 'divider',
  borderRadius: '8px', bgcolor: surfaces.panel,
  '&:hover, &.Mui-focusVisible': { bgcolor: surfaces.control, borderColor: surfaces.controlBorder },
  '&:active': { bgcolor: 'action.selected' },
} as const

export default function RelayBodyOverview({ body, pack, parent, orbitingBodies, headingRef, onSelectBody }: Props) {
  const titleId = useId()
  const orbitingHeading = body.kind === 'star' ? 'Orbiting bodies' : 'Natural satellites'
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
    {parent && <>
      <Divider />
      <ButtonBase type="button" aria-label={`View parent body: ${parent.name}`} onClick={() => onSelectBody(parent.id)}
        sx={{ ...navigationTile, px: commNetGap.md, py: commNetGap.sm, gap: commNetGap.sm }}>
        <Box component="span" sx={{ display: 'grid', placeItems: 'center', width: 28, height: 28, flexShrink: 0 }}>
          <CelestialBodyImage packId={pack.id} body={parent} size={28} />
        </Box>
        <Box component="span" sx={{ display: 'grid', flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
          <Box component="span" sx={{ ...commNetType.caption, color: 'text.secondary' }}>View parent body</Box>
          <Box component="span" sx={{ fontWeight: 500 }}>{parent.name}</Box>
        </Box>
        <ChevronRightRounded sx={{ flexShrink: 0, color: 'text.secondary', fontSize: 18 }} />
      </ButtonBase>
    </>}
    {orbitingBodies.length > 0 && <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: commNetGap.md }}>
      <CommNetSection level="h4">{orbitingHeading}</CommNetSection>
      <Box component="ul" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 112px), 1fr))',
        listStyle: 'none', p: 0, m: 0, mt: commNetGap.sm, gap: commNetGap.sm }}>
        {orbitingBodies.map(satellite => <Box component="li" key={satellite.id} sx={{ minWidth: 0 }}>
          <ButtonBase type="button" aria-label={`Select ${satellite.name}`} onClick={() => onSelectBody(satellite.id)}
            sx={{ ...navigationTile, width: '100%', height: '100%', gap: commNetGap.xs, overflowWrap: 'anywhere' }}>
            <Box component="span" sx={{ display: 'grid', placeItems: 'center', width: 28, height: 28, flexShrink: 0 }}>
              <CelestialBodyImage packId={pack.id} body={satellite} size={28} lazy />
            </Box>
            <Box component="span" sx={{ minWidth: 0 }}>{satellite.name}</Box>
            <ChevronRightRounded sx={{ ml: 'auto', flexShrink: 0, color: 'text.secondary', fontSize: 14 }} />
          </ButtonBase>
        </Box>)}
      </Box>
    </Box>}
  </Stack>
}
