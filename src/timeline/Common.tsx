import { Dialog } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { useId, type ReactNode } from 'react'
import type { CalendarDateDraft } from '../utils/gameTime'

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const id = useId()
  return <Dialog open onClose={close} aria-labelledby={id} transitionDuration={0} slotProps={{ paper: {
    className: 'tl modal', sx: { width: '31rem', m: 1, maxWidth: 'calc(100% - 16px)', maxHeight: 'calc(100dvh - 16px)' },
  } }}>
    <div className="flex"><h2 id={id}>{title}</h2><button className="end" aria-label="Close dialog" onClick={close}><CloseRounded /></button></div>
    {children}
  </Dialog>
}

export function DateFields({ value, change }: { value: CalendarDateDraft; change: (v: CalendarDateDraft) => void }) {
  return <div className="fields">{(['year', 'day', 'time'] as const).map(field =>
    <label key={field}>{field[0]!.toUpperCase() + field.slice(1)}
      <input inputMode={field === 'time' ? 'text' : 'numeric'} value={value[field]} placeholder={field === 'time' ? 'hh:mm:ss' : undefined}
        onChange={e => change({ ...value, [field]: e.target.value })} />
    </label>)}</div>
}
