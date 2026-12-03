import { useState } from 'react'
import { Box } from '@mui/material'
import { celestialBodyImage } from '../data/celestialBodyImages'
import type { CelestialBody } from '../types/planner'

interface Props {
  packId: string
  body: Pick<CelestialBody, 'id' | 'color'>
  size?: 24 | 28
}

// Lift the darkest portraits against the planner's navy surfaces without changing the source PNGs.
const thumbnailBrightness: Readonly<Record<string, number | undefined>> = {
  'stock:kerbin': 1.12,
  'stock:mun': 1.15,
  'stock:duna': 1.12,
  'stock:jool': 1.12,
  'stock:laythe': 1.18,
}

/** Decorative next to the existing body label, with the body color as a fallback. */
export default function CelestialBodyImage({ packId, body, size = 24 }: Props) {
  const src = celestialBodyImage(packId, body.id)
  const brightness = thumbnailBrightness[body.id]
  const [failedSrc, setFailedSrc] = useState<string>()
  const showImage = src !== undefined && src !== failedSrc

  return <Box component="span" aria-hidden="true" sx={{
    width: src ? size : 7, height: src ? size : 7, flexShrink: 0,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
  }}>
    {showImage
      ? <img src={src} width={size} height={size} alt="" draggable={false} onError={() => setFailedSrc(src)}
        style={{ objectFit: 'contain', filter: brightness ? `brightness(${brightness})` : undefined }} />
      : <Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: body.color }} />}
  </Box>
}
