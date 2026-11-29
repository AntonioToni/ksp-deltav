import { Box } from '@mui/material'
import type { RefObject } from 'react'
import { surfaces } from '../theme'

const warmColors = { yellow: '#f4d88a', orange: '#e9aa78', red: '#d99088' } as const

// Fixed positions and pixel sizes keep the sky quiet and stable at every render.
const stars = [
  [3.6, 12.4, 1, .28], [8.2, 67.3, 1.5, .3], [14.7, 35.6, 1, .22],
  [19.3, 85.1, 1, .35], [23.8, 7.5, 1.5, .34],
  [34.1, 24.7, 1, .25], [39.8, 77.6, 1.5, .3], [45.2, 43.8, 1, .2],
  [49.3, 14.6, 2, .38], [54.7, 91.2, 1, .22], [59.4, 63.1, 1, .24],
  [64.8, 33.9, 1.5, .28], [70.5, 5.8, 1, .3], [74.2, 80.3, 1, .25],
  [79.6, 49.5, 1, .22], [84.3, 20.7, 1.5, .32], [89.1, 69.8, 2, .34],
  [94.5, 40.2, 1, .28], [97.2, 92.4, 1, .24],
  [2.1, 45.8, 1, .3], [5.4, 88.6, 1.5, .33],
  [12.3, 52.7, 1, .32], [16.8, 73.4, 1.5, .36], [21.5, 31.9, 1, .24],
  [25.7, 95.3, 1, .3], [27.2, 17.6, 1.5, .35], [31.9, 68.8, 1, .27],
  [35.6, 41.2, 2, .42], [37.3, 9.1, 1, .29], [41.7, 88.2, 1.5, .34],
  [47.6, 60.5, 1, .31], [51.8, 78.9, 1.5, .33],
  [55.3, 5.2, 1, .28], [57.9, 37.4, 1.5, .36], [61.6, 85.7, 1, .26],
  [65.9, 56.2, 1, .31], [68.3, 17.8, 2, .43], [72.7, 43.1, 1, .27],
  [76.1, 93.5, 1.5, .35], [78.4, 27.6, 1, .29], [82.6, 62.4, 1, .3],
  [86.8, 8.9, 1.5, .37], [88.2, 86.3, 1, .25], [91.7, 32.6, 1, .3],
  [93.4, 57.1, 2, .4], [96.1, 15.3, 1, .27], [98.4, 75.6, 1.5, .34],
  [6.8, 33.4, 1, .24], [11.9, 91.6, 1, .28], [18.1, 15.7, 1.5, .3],
  [24.2, 64.8, 1, .27], [32.7, 91.1, 1, .23], [42.6, 48.5, 1.5, .28],
  [50.5, 31.7, 1, .25], [60.8, 12.6, 1, .3],
  [73.9, 57.2, 1, .24], [87.6, 45.7, 1, .25], [95.8, 83.1, 1.5, .29],
  [10.4, 8.7, 2, .55, warmColors.yellow], [22.8, 78.2, 1.5, .52, warmColors.orange],
  [43.3, 18.5, 2, .48, warmColors.red], [58.6, 54.9, 1.5, .5, warmColors.yellow],
  [75.3, 70.4, 2, .52, warmColors.red], [91.2, 11.8, 1.5, .54, warmColors.orange],
] as const

export default function SpaceBackground({ starfield }: { starfield: RefObject<HTMLDivElement | null> }) {
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'absolute', inset: 0, zIndex: 0, overflow: 'hidden',
        pointerEvents: 'none', userSelect: 'none', bgcolor: 'background.default',
        backgroundImage: `radial-gradient(ellipse at 22% 12%, ${surfaces.sky}, transparent 75%)`,
      }}
    >
      {/* Bleed beyond the clipped sky so bounded pans keep its edges covered. */}
      <Box ref={starfield} data-map-starfield sx={{ position: 'absolute', inset: '-12%' }}>
        {stars.map(([left, top, size, opacity, color = '#d6e6ff']) => (
          <Box
            key={`${left}-${top}`}
            component="span"
            sx={{ position: 'absolute', borderRadius: '50%', bgcolor: color }}
            style={{ left: `${left}%`, top: `${top}%`, width: Math.min(size, 1.5), height: Math.min(size, 1.5), opacity: opacity * .8 }}
          />
        ))}
      </Box>
    </Box>
  )
}
