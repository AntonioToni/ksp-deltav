import { useState } from 'react'
import { Box } from '@mui/material'
import { celestialBodyImage } from '../data/celestialBodyImages'
import type { CelestialBody } from '../types/planner'

interface Props {
  packId: string
  body: Pick<CelestialBody, 'id' | 'color'>
  size?: 24 | 28
  lazy?: boolean
  variant?: 'portrait'
}

// Lift the darkest portraits against the planner's navy surfaces without changing the source PNGs.
const thumbnailBrightness: Readonly<Record<string, number | undefined>> = {
  'stock:kerbin': 1.12,
  'stock:mun': 1.15,
  'stock:duna': 1.12,
  'stock:laythe': 1.10,
}

/** Decorative next to the existing body label, with the body color as a fallback. */
export default function CelestialBodyImage({ packId, body, size = 24, lazy, variant }: Props) {
  const portrait = variant === 'portrait'
  const src = celestialBodyImage(packId, body.id)
  const brightness = thumbnailBrightness[body.id]
  const [failedSrc, setFailedSrc] = useState<string>()
  const showImage = src !== undefined && src !== failedSrc
  const displaySize = src ? `var(--body-image-size, ${size}px)` : 7
  const dimensions = portrait ? { width: '100%', aspectRatio: '1' } : { width: displaySize, height: displaySize }

  const markerSize = portrait ? 56 : 7
  const marker = <Box component="span" sx={{ width: markerSize, height: markerSize, borderRadius: '50%', bgcolor: body.color }} />

  return <Box component="span" aria-hidden="true" sx={{
    ...dimensions, flexShrink: 0,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
  }}>
    {showImage
      ? <img src={src} width={portrait ? 56 : size} height={portrait ? 56 : size} alt="" loading={lazy ? 'lazy' : undefined} draggable={false} onError={() => setFailedSrc(src)}
        style={{ width: '100%', height: '100%', objectFit: 'contain', filter: brightness ? `brightness(${brightness})` : undefined }} />
      : portrait
        ? <Box component="span" sx={{ display: 'grid', justifyItems: 'center', gap: 1 }}>
          {marker}
          <Box component="span" sx={{ fontSize: 13, color: 'text.secondary' }}>Portrait unavailable</Box>
        </Box>
        : marker}
  </Box>
}
