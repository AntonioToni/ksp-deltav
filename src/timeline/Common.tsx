import { Dialog } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { useId, useState, type ReactNode } from 'react'
import { dateIssue } from './drafts'
import type { CalendarKind, CalendarDateDraft } from '../utils/gameTime'

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const id = useId()
  return <Dialog open onClose={close} aria-labelledby={id} transitionDuration={0} slotProps={{ paper: {
    className: 'tl modal', sx: { width: '31rem', m: 1, maxWidth: 'calc(100% - 16px)', maxHeight: 'calc(100dvh - 16px)' },
  } }}>
    <div className="flex"><h2 id={id}>{title}</h2><button className="end" aria-label="Close dialog" onClick={close}><CloseRounded /></button></div>
    {children}
  </Dialog>
}

export function DateFields({ value, change, calendar, submitted, required = true, externalError }: {
  value: CalendarDateDraft; change: (v: CalendarDateDraft) => void; calendar: CalendarKind; submitted?: boolean; required?: boolean
  externalError?: { field: keyof CalendarDateDraft; describedBy: string }
}) {
  const id = useId()
  const [visited, touch] = useState<Partial<Record<keyof CalendarDateDraft, boolean>>>({})
  const issue = required && !externalError ? dateIssue(value, calendar) : undefined
  const error = issue && (submitted || visited[issue.field]) ? issue : undefined
  return <>
    <div className="fields">{(['year', 'day', 'time'] as const).map(field => {
      const invalid = (externalError ?? error)?.field === field
      return <label key={field}>{field[0]!.toUpperCase() + field.slice(1)}
        <input inputMode={field === 'time' ? 'text' : 'numeric'} value={value[field]}
          placeholder={field === 'time' ? 'HH:mm' : undefined}
          aria-invalid={invalid || undefined} aria-describedby={invalid ? externalError?.describedBy ?? id : field === 'time' ? id + '-hint' : undefined}
          onBlur={() => touch(old => ({ ...old, [field]: true }))}
          onChange={e => {
            touch(old => ({ ...old, [field]: true }))
            change({ ...value, [field]: e.target.value })
          }} />
      </label>
    })}</div>
    <small id={id + '-hint'} className={value.time.split(':').length > 2 ? 'exact' : 'sr'}>
      {value.time.split(':').length > 2 ? 'Exact time · ' + value.time : 'Use HH:mm. Seconds and fractional seconds are optional.'}
    </small>
    {error && <small className="warn" role="alert" id={id}>{error.message}</small>}
  </>
}
