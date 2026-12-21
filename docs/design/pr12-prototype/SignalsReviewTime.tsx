import { useEffect, useState } from 'react'
import { Box, Button, Slider, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { signalAction, signalResultSurface, signalType } from './signalsStyles'

interface Props {
  mode: 'phase' | 'date'
  changeMode: (value: 'phase' | 'date') => void
  phase: number
  choosePhase: (value: number) => void
  currentUT: number
  start: number
  end: number
  setTime: (value: number) => void
  formatTime: (value: number) => string
  playKey: string
  paused: boolean
  dateUnavailable: boolean
}

export default function SignalsReviewTime({ mode, changeMode, phase, choosePhase, currentUT, start, end,
  setTime, formatTime, playKey, paused, dateUnavailable }: Props) {
  const [playingKey, setPlayingKey] = useState<string>()
  const date = mode === 'date'
  const inWindow = Number.isFinite(currentUT) && currentUT >= start && currentUT < end
  const playing = date && !paused && inWindow && playingKey === playKey
  const step = date ? Math.max(1, Math.round((end - start) / 120)) : 5
  const [min, max, current] = date ? [start, end, Number.isFinite(currentUT) ? currentUT : start] : [0, 360, phase]
  const select = date ? setTime : choosePhase
  useEffect(() => {
    if (!playing) {
      if (playingKey !== undefined) setPlayingKey(undefined)
      return
    }
    const timer = setTimeout(() => {
      const next = Math.min(end, currentUT + step)
      if (next === end) setPlayingKey(undefined)
      setTime(next)
    }, 250)
    return () => clearTimeout(timer)
  }, [playing, playingKey, currentUT, end, step, setTime])

  function navigate(value: number) {
    setPlayingKey(undefined)
    select(Math.min(max, Math.max(min, value)))
  }

  return <Stack sx={{ ...signalResultSurface, gap: .25 }} data-testid="review-time-controls">
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: .5 }}>
      <ToggleButtonGroup aria-label="Inspection mode" exclusive size="small" value={mode}
        onChange={(_, value: Props['mode'] | null) => { if (value) { setPlayingKey(undefined); changeMode(value) } }}
        sx={{ '& button': { minHeight: 40 } }}>
        <ToggleButton value="phase">Orbital positions</ToggleButton><ToggleButton value="date" disabled={dateUnavailable}>In-game date</ToggleButton>
      </ToggleButtonGroup>
      <Typography sx={{ ...signalType.body, fontVariantNumeric: 'tabular-nums' }} data-testid="review-time-value" data-ut={date ? currentUT : undefined}>
        {date ? Number.isFinite(currentUT) ? formatTime(currentUT) : 'UT unavailable' : phase.toFixed(1) + '°'}
      </Typography>
    </Stack>
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
      {date && <Button sx={signalAction} size="small" disabled={paused || !inWindow}
        onClick={() => setPlayingKey(playing ? undefined : playKey)}>{playing ? 'Pause' : 'Play'}</Button>}
      <Button sx={signalAction} aria-label="Previous inspection step" disabled={paused || current <= min} onClick={() => navigate(current - step)}>−</Button>
      <Slider size="small" aria-label={date ? 'Inspection universal time' : 'Inspect orbital phase'} min={min} max={max}
        value={Math.min(max, Math.max(min, current))} step={date ? 1 : .1} disabled={paused}
        onChange={(_, value) => { if (typeof value === 'number') navigate(value) }}
        getAriaValueText={date ? formatTime : value => value.toFixed(1) + ' degrees'} />
      <Button sx={signalAction} aria-label="Next inspection step" disabled={paused || current >= max} onClick={() => navigate(current + step)}>+</Button>
    </Stack>
    {date && <Box sx={{ ...signalType.caption, color: 'text.secondary' }}>Hypothetical time · {formatTime(start)} to {formatTime(end)}</Box>}
  </Stack>
}
