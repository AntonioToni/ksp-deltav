import { useEffect, useState } from 'react'
import { Box, Button, Slider, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import type { OrbitalPositionMode, OrbitalSweepInterval } from '../../types/orbital'
import { signalAction, signalResultSurface, signalType } from '../signalsStyles'

interface Props {
  mode: OrbitalPositionMode
  setMode: (value: OrbitalPositionMode) => void
  parameter: number
  interval: OrbitalSweepInterval | undefined
  inspect: (value: number) => void
  formatTime: (value: number) => string
  session: string
  active: boolean
  dateUnavailable: boolean
}

export default function SignalInspectionBar({ mode, setMode, parameter, interval, inspect, formatTime, session, active, dateUnavailable }: Props) {
  const [playingSession, setPlayingSession] = useState<string>()
  const date = mode === 'date'
  const start = interval?.start ?? 0
  const end = interval?.end ?? 360
  const available = !!interval && Number.isFinite(parameter) && Number.isFinite(start) && Number.isFinite(end) && end > start
  const step = date ? Math.max(1, Math.round((end - start) / 120)) : 5
  const playing = date && active && available && parameter >= start && parameter < end && playingSession === session

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      const next = Math.min(end, parameter + step)
      if (next === end) setPlayingSession(undefined)
      inspect(next)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [playing, parameter, end, step, inspect])

  if (playingSession !== undefined && (!active || playingSession !== session)) setPlayingSession(undefined)

  function navigate(value: number) {
    setPlayingSession(undefined)
    inspect(Math.min(end, Math.max(start, value)))
  }

  return <Box sx={signalResultSurface} data-testid="signal-inspection" data-playing={playing} data-parameter={parameter}>
    <Stack spacing={.5} sx={{ maxWidth: 840 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: .5 }}>
        <ToggleButtonGroup aria-label="Inspection mode" exclusive size="small" value={mode}
          onChange={(_, value: OrbitalPositionMode | null) => { if (value) { setPlayingSession(undefined); setMode(value) } }}
          sx={{ '& button': { minHeight: 40 } }}>
          <ToggleButton value="phase">Orbital positions</ToggleButton>
          <ToggleButton value="date" disabled={dateUnavailable}>In-game date</ToggleButton>
        </ToggleButtonGroup>
        <Typography sx={{ ...signalType.body, fontVariantNumeric: 'tabular-nums' }}>{Number.isFinite(parameter)
          ? date ? formatTime(parameter) : Number(parameter.toFixed(2)) + '°' : 'Position unavailable'}</Typography>
      </Stack>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
        {date && <Button sx={signalAction} size="small" disabled={!available || parameter < start || parameter >= end}
          onClick={() => setPlayingSession(playing ? undefined : session)}>{playing ? 'Pause' : 'Play'}</Button>}
        <Button sx={{ ...signalAction, minWidth: 36 }} aria-label="Previous inspection step" disabled={!available || parameter <= start}
          onClick={() => navigate(parameter - step)}>−</Button>
        <Slider size="small" aria-label={date ? 'Inspection universal time' : 'Inspect orbital phase'} min={start} max={end}
          value={available ? Math.min(end, Math.max(start, parameter)) : start} step={1}
          disabled={!available} onChange={(_, value) => { if (typeof value === 'number') navigate(value) }}
          getAriaValueText={date ? formatTime : value => value + ' degrees'} />
        <Button sx={{ ...signalAction, minWidth: 36 }} aria-label="Next inspection step" disabled={!available || parameter >= end}
          onClick={() => navigate(parameter + step)}>+</Button>
      </Stack>
    </Stack>
  </Box>
}
