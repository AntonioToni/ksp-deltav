import type { OrbitalPositionMode } from '../types/orbital'
import { isUniversalTime } from '../utils/gameTime'
import { numericDraft, usesSignalDate, type SignalPlanning } from './state'

/** Hypothetical inspection only. Keep partial text in the draft and NaN in calculation inputs. */
export function signalInspectionTime({ geometry, positionMode, ut, referenceUT, windowUT }: SignalPlanning) {
  const date = usesSignalDate(geometry, positionMode)
  return {
    effectivePositionMode: date ? 'date' : 'phase',
    selectedUT: numericDraft(date ? ut : referenceUT),
    sweepUT: numericDraft(date ? windowUT : referenceUT),
  } as const
}

export function selectSignalTime(previous: SignalPlanning, ut: string, action: 'edit' | 'navigate'): SignalPlanning {
  const next = { ...previous, ut }
  if (action === 'edit' && isUniversalTime(numericDraft(ut))) next.windowUT = ut
  delete next.calendarDraft
  return next
}

export function selectPositionMode(previous: SignalPlanning, positionMode: OrbitalPositionMode): SignalPlanning {
  const next = { ...previous, positionMode }
  if (positionMode === 'date' && isUniversalTime(numericDraft(previous.ut))) next.windowUT = previous.ut
  return next
}
