import { useEffect, useEffectEvent, useId, useState } from 'react'
import { Box, Button, MenuItem, Slider, Stack, Tab, Tabs, TextField, Typography } from '@mui/material'
import type { OrbitalSweepInterval } from '../../types/orbital'
import { gameDateToUT, parseCalendarDateDraft, utToGameDate, type CalendarDateDraft, type CalendarKind } from '../../utils/gameTime'
import { signalAction, signalField, signalResultSurface, signalType } from '../signalsStyles'
import { signalWindowOptions, type SignalWindowSize } from './signalDateWindow'

interface Props {
  parameter: number
  interval: OrbitalSweepInterval
  inspect: (value: number) => void
  calendar: CalendarKind
  calendarDraft?: CalendarDateDraft
  savedUT: string
  saveDate: (value: number, draft: string) => void
  formatTime: (value: number) => string
  session: string
  active: boolean
  ready: boolean
  size: SignalWindowSize
  hasOuterPeriod: boolean
  hasLocalPeriod: boolean
  changeSize: (value: SignalWindowSize) => void
}

const readout = { ...signalType.caption, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' } as const

function calendarFields(ut: number, calendar: CalendarKind): CalendarDateDraft {
  const date = utToGameDate(ut, calendar)
  if (!date) return { year: '', day: '', time: '' }
  const pad = (value: string | number) => String(value).padStart(2, '0')
  const minuteStart = gameDateToUT({ ...date, second: 0 }, calendar)
  const preciseSeconds = minuteStart.status === 'success' ? ut - minuteStart.utS : date.second
  const seconds = preciseSeconds >= 0 && preciseSeconds < 60 ? preciseSeconds : date.second
  const whole = Math.floor(seconds)
  const fraction = Math.min(.999999999, seconds - whole).toFixed(9).replace(/^0|0+$/g, '').replace(/^\.$/, '')
  return { year: String(date.year), day: String(date.day),
    time: `${pad(date.hour)}:${pad(date.minute)}:${pad(whole)}${seconds === whole ? '' : fraction}` }
}

function DateEntry({ parameter, calendar, calendarDraft, savedUT, saveDate }: Pick<Props, 'parameter' | 'calendar' | 'calendarDraft' | 'savedUT' | 'saveDate'>) {
  const [entry, setEntry] = useState<{ fields: CalendarDateDraft; ut: string; source: 'calendar' | 'ut' }>()
  const fields = entry?.fields ?? calendarDraft ?? calendarFields(parameter, calendar)
  const ut = entry?.ut ?? (Number.isFinite(parameter) && Number(savedUT) !== parameter ? String(parameter) : savedUT)
  const parsed = entry?.source !== 'ut' ? parseCalendarDateDraft(fields, calendar) : undefined
  const value = !entry && !calendarDraft ? parameter
    : parsed?.status === 'success' ? parsed.utS
      : entry?.source === 'ut' && ut.trim() ? Number(ut) : NaN
  const valid = utToGameDate(value, calendar) !== null
  const error = !valid && (entry || calendarDraft)
    ? parsed?.status === 'invalid' ? parsed.errors[0] : 'Enter a finite UT within calendar years 1–9,999.' : undefined

  function editCalendar(field: keyof CalendarDateDraft, text: string) {
    const next = { ...fields, [field]: text }
    const result = parseCalendarDateDraft(next, calendar)
    setEntry({ fields: next, ut: result.status === 'success' ? String(result.utS) : '', source: 'calendar' })
  }

  return <Stack component="form" spacing={.75} sx={{ pt: 1 }} onSubmit={event => {
    event.preventDefault()
    if (valid) {
      saveDate(value, entry?.source === 'ut' || !entry && !calendarDraft ? ut : String(value))
      setEntry(undefined)
    }
  }}>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, .8fr) minmax(0, .7fr) minmax(0, 1.5fr)', gap: .75 }}>
      <TextField size="small" label="Year" value={fields.year} onChange={event => editCalendar('year', event.target.value)}
        slotProps={{ htmlInput: { 'aria-label': 'In-game year', inputMode: 'numeric' } }} sx={signalField} />
      <TextField size="small" label="Day" value={fields.day} onChange={event => editCalendar('day', event.target.value)}
        slotProps={{ htmlInput: { 'aria-label': 'In-game day', inputMode: 'numeric' } }} sx={signalField} />
      <TextField size="small" label="Time" value={fields.time} onChange={event => editCalendar('time', event.target.value)}
        placeholder="HH:MM:SS" slotProps={{ htmlInput: { 'aria-label': 'In-game time' } }} sx={signalField} />
    </Box>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
      <TextField size="small" label="Universal time" value={ut} onChange={event => {
        const text = event.target.value
        setEntry({ fields: calendarFields(text.trim() ? Number(text) : NaN, calendar), ut: text, source: 'ut' })
      }} slotProps={{ htmlInput: { 'aria-label': 'Universal time', inputMode: 'decimal' } }} sx={{ ...signalField, flex: 1, maxWidth: 250 }} />
      <Button type="submit" disabled={!valid} sx={{ ...signalAction, flexShrink: 0 }}>Apply date</Button>
    </Stack>
    {error && <Typography role="alert" sx={{ ...readout, color: 'error.light' }}>{error}</Typography>}
  </Stack>
}

export default function SignalInspectionBar({ parameter, interval, inspect, calendar, calendarDraft, savedUT, saveDate, formatTime,
  session, active, ready, size, hasOuterPeriod, hasLocalPeriod, changeSize }: Props) {
  const [tab, setTab] = useState<'timeline' | 'date'>('timeline')
  const [playingSession, setPlayingSession] = useState<string>()
  const id = useId()
  const { start, end } = interval
  const available = ready && Number.isFinite(parameter) && end > start
  const step = Math.max(1, Math.ceil((end - start) / 120))
  const canPlay = tab === 'timeline' && active && available && parameter >= start && parameter < end
  const playing = canPlay && playingSession === session
  const tick = useEffectEvent((next: number, startedSession: string) => {
    if (!playing || startedSession !== session) return
    if (next === end) setPlayingSession(undefined)
    inspect(next)
  })
  if (playingSession !== undefined && !playing) setPlayingSession(undefined)

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      tick(Math.min(end, parameter + step), session)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [playing, parameter, end, step, session])

  function navigate(value: number) {
    setPlayingSession(undefined)
    inspect(Math.min(end, Math.max(start, value)))
  }

  return <Box sx={signalResultSurface} data-testid="signal-inspection" data-playing={playing} data-parameter={parameter}
    data-window-start={start} data-window-end={end} data-window-overview={!!interval.overview}>
    <Stack sx={{ maxWidth: 840 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: .5 }}>
        <Tabs value={tab} onChange={(_, value: typeof tab) => { setTab(value); setPlayingSession(undefined) }}
          aria-label="In-game date controls" sx={{ minHeight: 40, '& .MuiTabs-indicator': { display: 'none' },
            '& .MuiTab-root': { ...signalAction, minHeight: { xs: 44, sm: 40 }, borderRadius: 1 },
            '& .Mui-selected': { bgcolor: 'action.selected' } }}>
          <Tab value="timeline" label="Timeline" id={id + '-timeline'} aria-controls={id + '-timeline-panel'} />
          <Tab value="date" label="Enter date" id={id + '-date'} aria-controls={id + '-date-panel'} />
        </Tabs>
        <Typography sx={{ ...readout, fontSize: 13, color: 'text.primary' }}>{Number.isFinite(parameter) ? formatTime(parameter) : 'Date unavailable'}</Typography>
      </Stack>
      <Box role="tabpanel" hidden={tab !== 'timeline'} id={id + '-timeline-panel'} aria-labelledby={id + '-timeline'}>
        <Stack spacing={.25} sx={{ pt: .5 }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
            <Button sx={{ ...signalAction, minWidth: 57 }} size="small" disabled={!canPlay}
              onClick={() => setPlayingSession(playing ? undefined : session)}>{playing ? 'Pause' : 'Play'}</Button>
            <Button sx={{ ...signalAction, minWidth: 34 }} aria-label="Previous inspection step" disabled={!available || parameter <= start}
              onClick={() => navigate(parameter - step)}>−</Button>
            <Slider size="small" aria-label="Inspection universal time" min={start} max={end}
              value={available ? Math.min(end, Math.max(start, parameter)) : start} step={1}
              disabled={!available} onChange={(_, value) => { if (typeof value === 'number') navigate(value) }}
              getAriaValueText={formatTime} />
            <Button sx={{ ...signalAction, minWidth: 34 }} aria-label="Next inspection step" disabled={!available || parameter >= end}
              onClick={() => navigate(parameter + step)}>+</Button>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, mb: .5 }}>
            <Typography sx={readout}>Start · {formatTime(start)}</Typography>
            <Typography sx={{ ...readout, textAlign: 'right' }}>End · {formatTime(end)}</Typography>
          </Stack>
          <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: .75 }}>
            <TextField select size="small" label="Time window" value={size} onChange={event => {
              setPlayingSession(undefined)
              changeSize(event.target.value as SignalWindowSize)
            }} sx={{ ...signalField, minWidth: 205 }}>
              {signalWindowOptions.filter(({ value }) => value === 'local-orbit' ? hasLocalPeriod
                : value === 'orbit' || value === 'two-orbits' ? hasOuterPeriod : true)
                .map(option => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
            </TextField>
            {interval.overview && <Typography sx={readout}>Coarse samples may miss brief interruptions.</Typography>}
          </Stack>
        </Stack>
      </Box>
      <Box role="tabpanel" hidden={tab !== 'date'} id={id + '-date-panel'} aria-labelledby={id + '-date'}>
        <DateEntry parameter={parameter} calendar={calendar} calendarDraft={calendarDraft} savedUT={savedUT} saveDate={saveDate} />
      </Box>
    </Stack>
  </Box>
}
