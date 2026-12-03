import { Box } from '@mui/material'
import { surfaces } from '../theme'

export default function SpaceBackground() {
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'absolute', inset: 0, zIndex: 0, overflow: 'hidden',
        pointerEvents: 'none', userSelect: 'none', bgcolor: surfaces.map,
      }}
    />
  )
}
