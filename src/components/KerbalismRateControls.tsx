import { Box, InputAdornment, Stack, TextField, Typography } from '@mui/material'
import { MAX_KERBALISM_ANTENNA_SPEED, MAX_KERBALISM_RATE_BITS_PER_SECOND } from '../utils/kerbalismBitrate'
import { formatBitrate } from '../utils/formatBitrate'
import { commNetDisclosureContent, commNetDisclosurePanel, commNetField, commNetTouchField, commNetType } from './commNetStyles'

interface KerbalismRateControlsProps {
  antennaSpeed: string
  minimumBitsPerSecond: string
  onSpeedChange: (value: string) => void
  onMinimumChange: (value: string) => void
  networkStyle?: boolean
}

const numeric = (value: string) => value.trim() === '' ? NaN : Number(value)
const fieldStyles = {
  ...commNetTouchField,
  minWidth: 0,
  '& .MuiInputBase-root': { fontSize: 13, minHeight: 40 },
  '& .MuiInputLabel-root': { fontSize: 16 },
  '& .MuiOutlinedInput-notchedOutline legend': { fontSize: 12 },
  '& .MuiFormHelperText-root': { mx: 0, fontSize: 12, lineHeight: 1.4 },
} as const

export default function KerbalismRateControls({ antennaSpeed, minimumBitsPerSecond, onSpeedChange, onMinimumChange, networkStyle }: KerbalismRateControlsProps) {
  const speed = numeric(antennaSpeed)
  const minimum = numeric(minimumBitsPerSecond)
  const validSpeed = Number.isFinite(speed) && speed >= 0 && speed <= MAX_KERBALISM_ANTENNA_SPEED
  const validMinimum = Number.isFinite(minimum) && minimum >= 0 && minimum <= MAX_KERBALISM_RATE_BITS_PER_SECOND
  const networkPanel = validSpeed && validMinimum ? commNetDisclosurePanel : {
    ...commNetDisclosurePanel, '& > summary': { ...commNetDisclosurePanel['& > summary'], color: 'warning.light' },
  }
  return <Box component="details" sx={networkStyle ? networkPanel : { minWidth: 0, border: '1px solid', borderColor: 'divider', borderRadius: 1, px: 1, py: .75, bgcolor: '#080f2125' }}>
    <Box component="summary" sx={networkStyle ? undefined
      : { cursor: 'pointer', minHeight: 28, fontSize: 12, lineHeight: 1.5, color: validSpeed && validMinimum ? 'primary.light' : 'secondary.main', overflowWrap: 'anywhere' }}>
      Science rate settings · {validSpeed && validMinimum ? `${speed}× · min ${formatBitrate(minimum)}` : 'check inputs'}
    </Box>
    <Stack spacing={1} sx={networkStyle ? { ...commNetDisclosureContent, '& p': commNetType.secondary } : { pt: 1.25, minWidth: 0 }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: 1.5 }}>
        <TextField fullWidth size="small" type="number" label="Antenna speed" value={antennaSpeed} error={!validSpeed}
          onChange={event => onSpeedChange(event.target.value)} sx={networkStyle ? commNetField : fieldStyles}
          helperText={!validSpeed ? 'Enter 0–1,000.' : undefined}
          slotProps={{ htmlInput: { 'aria-label': 'Antenna speed', min: 0, max: MAX_KERBALISM_ANTENNA_SPEED, step: 'any' }, input: { endAdornment: <InputAdornment position="end"><Typography sx={{ fontSize: 13 }}>×</Typography></InputAdornment> } }} />
        <TextField fullWidth size="small" type="number" label="Minimum science rate" value={minimumBitsPerSecond} error={!validMinimum}
          onChange={event => onMinimumChange(event.target.value)} sx={networkStyle ? commNetField : fieldStyles}
          helperText={!validMinimum ? 'Enter 0–10¹⁸ bit/s.' : 'Kerbalism config uses bit/s.'}
          slotProps={{ htmlInput: { 'aria-label': 'Minimum science rate', min: 0, max: MAX_KERBALISM_RATE_BITS_PER_SECOND, step: 'any' }, input: { endAdornment: <InputAdornment position="end"><Typography sx={{ fontSize: 13 }}>bit/s</Typography></InputAdornment> } }} />
      </Box>
      <Typography sx={{ fontSize: 12, lineHeight: 1.45, color: 'text.secondary' }}>
        Antenna speed multiplies the full-strength science rate. Match your save's Antenna Speed setting: Normal 1.5× (the default here), Easy 2×, Moderate 1.2× or Hard 1×.
      </Typography>
      <Typography sx={{ fontSize: 12, lineHeight: 1.45, color: 'text.secondary' }}>
        Minimum science rate uses bit/s to match Kerbalism's MinimumScienceRate configuration. It raises a positive estimate to at least this value; the default 1 bit/s is 0.125 B/s in science-rate results. Set 0 to remove the minimum. Blocked, out-of-range and zero rates stay zero. Network and Signals share these settings.
      </Typography>
    </Stack>
  </Box>
}
