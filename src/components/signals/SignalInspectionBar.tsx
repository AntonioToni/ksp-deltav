import { useEffect, useEffectEvent, useId, useState } from 'react'
import { Box, Button, MenuItem, Slider, Stack, Tab, Tabs, TextField, Typography } from '@mui/material'
import type { OrbitalSweepInterval } from '../../types/orbital'
import { useBodyContextOpen } from '../../app/bodyNavigation'
import { gameDateToUT, parseCalendarDateDraft, utToGameDate, type CalendarDateDraft, type CalendarKind } from '../../utils/gameTime'
import { signalAction, signalField, signalResultSurface, signalType } from '../signalsStyles'
import type { SignalWindowPreset } from './signalDateWindow'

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
  size: SignalWindowPreset
  outerBody?: string
  changeSize: (value: SignalWindowPreset) => void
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

  return <Stack component="form" sx={{ gap: 1.75, pt: .5,
    '@container signals-time (min-width: 610px)': { flexDirection: 'row', alignItems: 'start' },
  }} onSubmit={event => {
    event.preventDefault()
    if (valid) {
      saveDate(value, entry?.source === 'ut' || !entry && !calendarDraft ? ut : String(value))
      setEntry(undefined)
    }
  }}>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, .8fr) minmax(0, .7fr) minmax(0, 1.5fr)', gap: 1, flex: 1.4 }}>
      <TextField size="small" label="Year" value={fields.year} onChange={event => editCalendar('year', event.target.value)}
        slotProps={{ htmlInput: { 'aria-label': 'In-game year', inputMode: 'numeric' } }} sx={signalField} />
      <TextField size="small" label="Day" value={fields.day} onChange={event => editCalendar('day', event.target.value)}
        slotProps={{ htmlInput: { 'aria-label': 'In-game day', inputMode: 'numeric' } }} sx={signalField} />
      <TextField size="small" label="Time" value={fields.time} onChange={event => editCalendar('time', event.target.value)}
        placeholder="HH:MM:SS" slotProps={{ htmlInput: { 'aria-label': 'In-game time' } }} sx={signalField} />
    </Box>
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flex: 1 }}>
      <TextField size="small" label="Universal time" value={ut} onChange={event => {
        const text = event.target.value
        setEntry({ fields: calendarFields(text.trim() ? Number(text) : NaN, calendar), ut: text, source: 'ut' })
      }} slotProps={{ htmlInput: { 'aria-label': 'Universal time', inputMode: 'decimal' } }} sx={{ ...signalField, flex: 1 }} />
      <Button type="submit" disabled={!valid} sx={{ ...signalAction, flexShrink: 0 }}>Apply date</Button>
    </Stack>
    {error && <Typography role="alert" sx={{ ...readout, color: 'error.light' }}>{error}</Typography>}
  </Stack>
}

export default function SignalInspectionBar({ parameter, interval, inspect, calendar, calendarDraft, savedUT, saveDate, formatTime,
  session, active, ready, size, outerBody, changeSize }: Props) {
  const [tab, setTab] = useState<'timeline' | 'date'>('timeline')
  const [playingSession, setPlayingSession] = useState<string>()
  const id = useId()
  const { start, end } = interval
  const available = ready && Number.isFinite(parameter) && end > start
  const step = Math.max(1, Math.ceil((end - start) / 120))
  const inspectingBody = useBodyContextOpen()
  const canPlay = tab === 'timeline' && active && !inspectingBody && available && parameter >= start && parameter < end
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

  const panel = { gridArea: '1 / 1', minWidth: 0, '&[aria-hidden="true"]': { visibility: 'hidden' } } as const
  const stepButton = { ...signalAction, minWidth: { xs: 44, sm: 36 }, px: 0 } as const
  const orbitLabel = outerBody ? `1 ${outerBody} orbit` : undefined

  return <Box sx={{ ...signalResultSurface, position: 'relative', containerType: 'inline-size', containerName: 'signals-time' }}
    data-testid="signal-inspection" data-playing={playing} data-parameter={parameter}
    data-window-start={start} data-window-end={end} data-window-overview={!!interval.overview}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 1, rowGap: .25, mb: 1.25 }}>
      <Tabs value={tab} onChange={(_, value: typeof tab) => { setTab(value); setPlayingSession(undefined) }}
        aria-label="In-game date controls" sx={{ minHeight: 40, '& .MuiTabs-indicator': { display: 'none' },
          '& .MuiTab-root': { ...signalAction, minHeight: { xs: 44, sm: 40 }, minWidth: 0, borderRadius: 1 },
          '& .Mui-selected': { bgcolor: 'action.selected' } }}>
        <Tab value="timeline" label="Timeline" id={id + '-timeline'} aria-controls={id + '-timeline-panel'} />
        <Tab value="date" label="Enter date" id={id + '-date'} aria-controls={id + '-date-panel'} />
      </Tabs>
      <Typography data-testid="signal-current-date" sx={{ ...readout, fontSize: { xs: 16, sm: 18 }, fontWeight: 700, color: 'text.primary' }}>
        {Number.isFinite(parameter) ? formatTime(parameter) : 'Date unavailable'}
      </Typography>
    </Stack>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Box role="tabpanel" aria-hidden={tab !== 'timeline'} inert={tab !== 'timeline'} id={id + '-timeline-panel'} aria-labelledby={id + '-timeline'}
        sx={{ ...panel, display: 'grid', alignItems: 'start', rowGap: 1.75 }}>
        <Box sx={{ display: 'grid', alignItems: 'center', gridTemplateColumns: 'auto auto minmax(0, 1fr) auto', columnGap: .75 }}>
          <Button sx={{ ...signalAction, minWidth: 60 }} size="small" disabled={!canPlay}
            onClick={() => setPlayingSession(playing ? undefined : session)}>{playing ? 'Pause' : 'Play'}</Button>
          <Button sx={stepButton} aria-label="Previous inspection step" disabled={!available || parameter <= start}
            onClick={() => navigate(parameter - step)}>−</Button>
          <Slider size="small" aria-label="Inspection universal time" min={start} max={end}
            value={available ? Math.min(end, Math.max(start, parameter)) : start} step={1}
            disabled={!available} onChange={(_, value) => { if (typeof value === 'number') navigate(value) }}
            getAriaValueText={formatTime} />
          <Button sx={stepButton} aria-label="Next inspection step" disabled={!available || parameter >= end}
            onClick={() => navigate(parameter + step)}>+</Button>
          <Stack direction="row" data-testid="signal-window-bounds" sx={{ justifyContent: 'space-between', gap: 1, gridColumn: '1 / -1',
            '@container signals-time (min-width: 440px)': { gridColumn: '3' },
          }}>
            <Typography sx={readout}>Start · {formatTime(start)}</Typography>
            <Typography sx={{ ...readout, textAlign: 'right' }}>End · {formatTime(end)}</Typography>
          </Stack>
        </Box>
        <TextField select id={id + '-window'} size="small" label="Time window" value={size} onChange={event => {
          setPlayingSession(undefined)
          changeSize(event.target.value as SignalWindowPreset)
        }} sx={{ ...signalField, justifySelf: 'start', width: 'min(100%, 215px)',
          '@container signals-time (min-width: 610px)': {
            position: 'absolute', top: signalResultSurface.p, left: '50%', transform: 'translateX(-50%)',
            width: 'clamp(150px, 22cqi, 215px)',
          },
        }}>
          <MenuItem value="month">30 days</MenuItem>
          <MenuItem value="year">1 year</MenuItem>
          {orbitLabel && <MenuItem value="orbit" sx={{ whiteSpace: 'normal' }}>{orbitLabel}</MenuItem>}
        </TextField>
      </Box>
      <Box role="tabpanel" aria-hidden={tab !== 'date'} inert={tab !== 'date'} id={id + '-date-panel'} aria-labelledby={id + '-date'} sx={panel}>
        <DateEntry parameter={parameter} calendar={calendar} calendarDraft={calendarDraft} savedUT={savedUT} saveDate={saveDate} />
      </Box>
    </Box>
  </Box>
}
