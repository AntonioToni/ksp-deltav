import { useState } from 'react'
import { Box, Button, InputAdornment, MenuItem, Slider, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { signalAction, signalDisclosure, signalField, signalGap, signalToggle, signalType } from './signalsStyles'
import type { OrbitalPositionMode, OrbitalSignalSweep } from '../types/orbital'
import { parseCalendarDateDraft, utToGameDate, type CalendarDateDraft, type CalendarKind, type GameDateResult } from '../utils/gameTime'
import { normalizeDegrees } from '../utils/orbitalGeometry'
import CommNetNumberField from './CommNetNumberField'

interface Props {
  mode: OrbitalPositionMode
  hideModeSwitch?: boolean
  onModeChange: (mode: OrbitalPositionMode) => void
  phase: number
  onPhaseChange: (phase: number) => void
  ut: string
  onUTChange: (ut: string) => void
  onNavigateUT: (ut: string) => void
  calendar: CalendarKind
  calendarDraft?: CalendarDateDraft
  onCalendarChange: (draft: CalendarDateDraft, result: GameDateResult) => void
  referenceUT: string
  onReferenceUTChange: (ut: string) => void
  referenceAngle: string
  onReferenceAngleChange: (angle: string) => void
  sweep: OrbitalSignalSweep | null
  orbitalPositions?: {
    nameA: string
    nameB: string
    positionB: string
    onChange: (endpoint: 'a' | 'b', value: string) => void
  }
  circular: boolean
  manualOrbits: boolean
  path?: boolean
  pathReferenceName?: string
  hierarchy?: {
    options: readonly { id: string; label: string }[]
    selected: string
    onSelect: (id: string) => void
    angles: ReadonlyMap<string, string>
    onAngle: (id: string, value: string) => void
  }
}

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const sliderStyle = { display: 'block', width: 'calc(100% - 16px)', mx: '8px', py: 1.5, '& input': { scrollMarginBlockStart: '40px' } } as const
const validNumber = (value: string) => value.trim() !== '' && Number.isFinite(Number(value))

function OrbitPositionSlider({ name, angle, onChange }: { name: string; angle: string; onChange: (angle: string) => void }) {
  const numeric = Number(angle)
  const value = Number.isFinite(numeric) ? numeric === 360 ? 360 : normalizeDegrees(numeric) : 0
  const label = `${name} position`
  return <Box sx={{ minWidth: 0 }}>
    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: signalGap.sm, ...signalType.body }}>
      <span>{label}</span>
      <Box component="span" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{validNumber(angle) ? `${number.format(value)}°` : '—'}</Box>
    </Stack>
    <Slider aria-label={label} value={value} min={0} max={360} step={1}
      onChange={(_, next) => { if (typeof next === 'number') onChange(String(next)) }}
      getAriaValueText={next => `${number.format(next)} degrees from periapsis`} sx={sliderStyle} />
  </Box>
}

function AngleField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (angle: string) => void; placeholder?: string }) {
  return <TextField fullWidth size="small" type="number" label={label} value={value} placeholder={placeholder}
    onChange={event => onChange(event.target.value)} error={!validNumber(value) && (!placeholder || value.trim() !== '')}
    slotProps={{ htmlInput: { 'aria-label': label, step: 'any' }, input: { endAdornment: <InputAdornment position="end">°</InputAdornment> } }} sx={signalField} />
}

function dateDraft(ut: string, calendar: CalendarKind) {
  const date = ut.trim() === '' ? null : utToGameDate(Math.round(Number(ut) * 1000) / 1000, calendar)
  if (!date) return { year: '', day: '', time: '' }
  const seconds = date.second.toFixed(3).replace(/\.?0+$/, '')
  return {
    year: String(date.year), day: String(date.day),
    time: `${String(date.hour).padStart(2, '0')}:${String(date.minute).padStart(2, '0')}:${Number(seconds) < 10 ? '0' : ''}${seconds}`,
  }
}

export default function SignalPositionControls({ mode, hideModeSwitch, onModeChange, phase, onPhaseChange, ut, onUTChange, onNavigateUT, calendar, calendarDraft, onCalendarChange, referenceUT, onReferenceUTChange, referenceAngle, onReferenceAngleChange, sweep, orbitalPositions, circular, manualOrbits, path = false, pathReferenceName, hierarchy }: Props) {
  // Keep the clock's spelling while editing these fields so formatting a
  // valid HH:MM prefix does not interrupt typing or round entered seconds.
  const [clockEntry, setClockEntry] = useState<{ ut: string; calendar: CalendarKind; text: string } | null>(null)
  const draft = calendarDraft ?? dateDraft(ut, calendar)
  const clock = !calendarDraft && clockEntry?.ut === ut && clockEntry.calendar === calendar ? clockEntry.text : draft.time
  const parsedDraft = calendarDraft && parseCalendarDateDraft(calendarDraft, calendar)
  const error = parsedDraft?.status === 'invalid' ? parsedDraft.errors[0] : undefined

  function changeDate(field: keyof CalendarDateDraft, value: string) {
    const next = { ...draft, time: clock, [field]: value }
    const result = parseCalendarDateDraft(next, calendar)
    setClockEntry(result.status === 'success' ? { ut: String(result.utS), calendar, text: next.time } : null)
    onCalendarChange(next, result)
  }

  function navigate(which: 'closest' | 'farthest') {
    if (!sweep) return
    if (mode === 'date') onNavigateUT(String(sweep[which].parameter))
    else onPhaseChange(sweep[which].parameter)
  }

  const phaseLabel = hierarchy ? 'Position in selected orbit' : 'Planet positions'
  const isDate = mode === 'date'
  const timeControl = <CommNetNumberField grouped label={isDate ? 'Universal time' : 'Reference time (UT)'} value={isDate ? ut : referenceUT}
    onChange={isDate ? onUTChange : onReferenceUTChange} error={!validNumber(isDate ? ut : referenceUT)} unit="s" unitSize={16} />

  return <Stack sx={{ minWidth: 0, gap: isDate ? signalGap.sm : '.375rem' }}>
    {!hideModeSwitch && <ToggleButtonGroup exclusive fullWidth size="small" value={mode} aria-label="Planet position mode"
      onChange={(_, value: OrbitalPositionMode | null) => { if (value) onModeChange(value) }}
      sx={signalToggle}>
      <ToggleButton value="phase">{orbitalPositions ? 'Orbital positions' : 'Relative phase'}</ToggleButton>
      <ToggleButton value="date" disabled={manualOrbits}>In-game date</ToggleButton>
    </ToggleButtonGroup>}
    {manualOrbits && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Manual radii support relative phase only. Use Actual orbits for date predictions.</Typography>}
    {mode === 'phase' && hierarchy && <TextField select fullWidth size="small" label="Orbit to sweep" value={hierarchy.selected}
      onChange={event => hierarchy.onSelect(event.target.value)} sx={signalField}>
      {hierarchy.options.map(orbit => <MenuItem key={orbit.id} value={orbit.id}>{orbit.label}</MenuItem>)}
    </TextField>}
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: .5 }}>
      <Typography component="span" sx={{ minWidth: 0, ...signalType.secondary }}>
        {isDate ? 'In-game date' : orbitalPositions ? 'Relative phase' : phaseLabel}
        {!isDate && <Box component="span" sx={{ display: 'inline-block', ...signalType.caption, color: 'text.secondary' }}>
          {' · '}{orbitalPositions && !(validNumber(referenceAngle) && validNumber(orbitalPositions.positionB)) ? '—' : `${number.format(orbitalPositions ? normalizeDegrees(phase) : phase)}°`}
          {!orbitalPositions && (hierarchy ? ' from periapsis' : ' relative phase')}
        </Box>}
      </Typography>
      {!path && <Stack direction="row" spacing={.25} sx={{ flexShrink: 0 }}>
        <Button size="small" disabled={!sweep} onClick={() => navigate('closest')} sx={{ ...signalAction, minWidth: 0, fontSize: 13 }}>Closest</Button>
        <Button size="small" disabled={!sweep} onClick={() => navigate('farthest')} sx={{ ...signalAction, minWidth: 0, fontSize: 13 }}>{circular ? 'Opposite' : 'Farthest'}</Button>
      </Stack>}
    </Stack>
    {isDate ? <Stack sx={{ gap: signalGap.md, pt: signalGap.xs }}>
      <Box onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setClockEntry(null) }}
        sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, .8fr) minmax(0, .75fr) minmax(0, 1.3fr)', gap: signalGap.sm }}>
        <TextField size="small" type="number" label="Year" value={draft.year} onChange={event => changeDate('year', event.target.value)} error={Boolean(error)}
          slotProps={{ htmlInput: { 'aria-label': 'In-game year', min: 1, max: 9999, step: 1 } }} sx={signalField} />
        <TextField size="small" type="number" label="Day" value={draft.day} onChange={event => changeDate('day', event.target.value)} error={Boolean(error)}
          slotProps={{ htmlInput: { 'aria-label': 'In-game day', min: 1, max: calendar === 'kerbin' ? 426 : 366, step: 1 } }} sx={signalField} />
        <TextField size="small" label="Time" value={clock} onChange={event => changeDate('time', event.target.value)} error={Boolean(error)}
          placeholder="HH:MM:SS" slotProps={{ htmlInput: { 'aria-label': 'In-game time' } }} sx={signalField} />
      </Box>
      {error && <Typography role="alert" sx={{ ...signalType.caption, color: 'error.main' }}>{error}</Typography>}
      {timeControl}
    </Stack> : orbitalPositions ? <Stack sx={{ gap: signalGap.sm }}>
      <OrbitPositionSlider name={orbitalPositions.nameA} angle={referenceAngle} onChange={value => orbitalPositions.onChange('a', value)} />
      <OrbitPositionSlider name={orbitalPositions.nameB} angle={orbitalPositions.positionB} onChange={value => orbitalPositions.onChange('b', value)} />
    </Stack> : <>
      <Slider aria-label={phaseLabel} value={phase} min={0} max={360} step={1}
        onChange={(_, value) => { if (typeof value === 'number') onPhaseChange(value) }}
        getAriaValueText={value => `${number.format(value)} degrees ${hierarchy ? 'from periapsis' : 'relative phase'}`} valueLabelDisplay="auto" valueLabelFormat={value => `${number.format(value)}°`}
        // Leave room for the preceding signal/distance feedback when browsers
        // scroll the focused thumb into a short dialog's visible content area.
        sx={sliderStyle} />
      {(hierarchy || circular) && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>
        {hierarchy ? 'The selected body and its moons move together. Other orbital angles stay fixed.' : 'Circular reference positions; no in-game date is implied.'}
      </Typography>}
      {!circular && !hierarchy && <AngleField label={pathReferenceName ? `${pathReferenceName} reference angle` : 'Planet A reference angle'} value={referenceAngle} onChange={onReferenceAngleChange} />}
    </>}
    {mode === 'phase' && hierarchy && hierarchy.options.length > 1 && <Box component="details" sx={signalDisclosure}>
      <Box component="summary">Set fixed orbital angles</Box>
      <Stack spacing={.75} sx={{ mt: 1 }}>
        {hierarchy.options.filter(orbit => orbit.id !== hierarchy.selected).map(({ id, label }) =>
          <AngleField key={id} label={label} value={hierarchy.angles.get(id) ?? ''} onChange={value => hierarchy.onAngle(id, value)} placeholder="Use reference UT" />)}
      </Stack>
    </Box>}
    {!isDate && <Box component="details" sx={signalDisclosure}>
      <Box component="summary">Reference settings{!validNumber(referenceUT) ? ' · Check time' : Number(referenceUT) !== 0 ? ' · Modified time' : ''}</Box>
      <Stack sx={{ gap: signalGap.md, pt: signalGap.xs }}>
        {timeControl}
        {orbitalPositions && <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: signalGap.sm }}>
          <AngleField label={`${orbitalPositions.nameA} angle`} value={referenceAngle} onChange={value => orbitalPositions.onChange('a', value)} />
          <AngleField label={`${orbitalPositions.nameB} angle`} value={orbitalPositions.positionB} onChange={value => orbitalPositions.onChange('b', value)} />
        </Box>}
      </Stack>
    </Box>}
  </Stack>
}
