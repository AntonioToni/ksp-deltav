import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material'
import { MAX_KERBALISM_RATE_BITS_PER_SECOND } from '../utils/kerbalismBitrate'
import { shiftCommNetDecimal } from '../utils/commNetNumberInput'
import CommNetUnitField from './CommNetUnitField'
import { commNetAction, commNetEditorActions, commNetEditorContent, commNetEditorTitle, commNetType } from './commNetStyles'

const powerUnits = ['m', 'km', 'Mm', 'Gm', 'Tm']
const rateUnits = ['B/s', 'kB/s', 'MB/s', 'GB/s']

interface Props {
  name: string
  powerLabel: string
  power: string
  onPowerChange: (value: string) => void
  rate?: { bits: string; onChange: (value: string) => void }
  receiving?: boolean
  canApply: boolean
  onApply: () => void
  onClose: () => void
}

export default function CustomAntennaDialog({ name, powerLabel, power, onPowerChange, rate, receiving, canApply, onApply, onClose }: Props) {
  // The trusted preview smoke test on main uses this accessible name.
  return <Dialog open fullWidth maxWidth="xs" onClose={onClose}
    sx={{ '@media (max-width: 359px)': { '& .MuiDialog-paper': { mx: 2, width: 'calc(100% - 32px)' } } }}
    slotProps={{ paper: { 'aria-label': `Custom antenna · ${name}`, 'aria-labelledby': undefined } }}>
    <DialogTitle sx={commNetEditorTitle}>Custom antenna - {name}</DialogTitle>
    <DialogContent sx={commNetEditorContent}>
      <Stack spacing={1.5}>
        <CommNetUnitField label={powerLabel} unitLabel="Power unit" units={powerUnits} value={power} onChange={onPowerChange}
          fromBase={(value, places) => shiftCommNetDecimal(value, -places)} toBase={shiftCommNetDecimal}
          min={Number.MIN_VALUE} max={1e18} errorText="Enter a rating greater than 0 and up to 10¹⁸ m."
          readoutLabel="Equivalent antenna power in metres" />
        {receiving && <Typography sx={{ ...commNetType.caption, color: 'text.secondary' }}>This rating assumes a relay-capable receiver.</Typography>}
        {rate && <CommNetUnitField label="Science rate" unitLabel="Rate unit" units={rateUnits} value={rate.bits} onChange={rate.onChange}
          fromBase={(value, places) => shiftCommNetDecimal(value, -places - 3, 125)}
          toBase={(value, places) => shiftCommNetDecimal(value, places, 8)}
          min={0} max={MAX_KERBALISM_RATE_BITS_PER_SECOND} errorText="Enter 0–1.25 × 10¹⁷ B/s."
          hint="Optional. Full-strength rate before Antenna speed and damping." placeholder="Not supplied" />}
      </Stack>
    </DialogContent>
    <DialogActions sx={commNetEditorActions}>
      <Button onClick={onClose} sx={commNetAction}>Cancel</Button>
      <Button variant="contained" disabled={!canApply} onClick={onApply} sx={commNetAction}>Apply</Button>
    </DialogActions>
  </Dialog>
}
