import { campaignLimits, type Campaign, type CampaignChange, type CampaignEvent, type Mission } from '../campaign'
import { calendarDays, type CalendarDateDraft, type CalendarKind, utToGameDate } from '../utils/gameTime'
import { addSeconds, parseTimelineDate, durationFields, parseDuration, stamp } from './clock'
import type { EventDraft, Item } from './types'

type MissionDraft = { kind: 'mission'; id?: string; title: string; timed: boolean; start: CalendarDateDraft; end: CalendarDateDraft }
export type EditingEvent = EventDraft & { kind: 'event'; missionId: string }
export type Draft = MissionDraft | EditingEvent | { kind: 'rename'; title: string }
type Result = { change: CampaignChange; preview?: Item } | { error: string; field?: 'date' | 'title' }

export const missionTarget = (m: Mission) => ({ missionId: m.id, missionRevision: m.revision })
export const eventTarget = (e: CampaignEvent) => ({ eventId: e.id, eventRevision: e.revision })
export const blankDate = (): CalendarDateDraft => ({ year: '', day: '', time: '00:00' })
export function dateFields(ut: number | undefined, calendar: CalendarKind) {
  if (ut === undefined) return blankDate()
  const { year, day, time } = stamp(ut, calendar)
  return { year, day, time }
}
export function eventDraft(missionId: string, calendar: CalendarKind, source?: CampaignEvent): EditingEvent {
  const event: CampaignEvent = source ? structuredClone(source) : {
    id: '', revision: '', title: '', notes: '', status: 'planned', priority: 'normal',
    intervention: false, provenance: { kind: 'manual' },
  }
  return { kind: 'event', missionId, event, scheduled: event.utS !== undefined, known: event.durationS !== undefined,
    when: dateFields(event.utS, calendar), duration: durationFields(event.durationS ?? 0, calendar) }
}

export function missionDraft(calendar: CalendarKind, mission?: Mission): MissionDraft {
  return { kind: 'mission', id: mission?.id, title: mission?.title ?? '', timed: !!mission?.span,
    start: dateFields(mission?.span?.startUT, calendar), end: dateFields(mission?.span?.endUT, calendar) }
}

function same(a: unknown, b: unknown) { return JSON.stringify(a) === JSON.stringify(b) }
export function dateIssue(value: CalendarDateDraft, calendar: CalendarKind): { field: keyof CalendarDateDraft; message: string } | undefined {
  const year = Number(value.year)
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    return { field: 'year', message: 'Enter a year from 1 to 9999.' }
  }
  const days = calendarDays(year, calendar)
  const day = Number(value.day)
  if (!Number.isInteger(day) || day < 1 || day > days) {
    return { field: 'day', message: 'Enter a day from 1 to ' + days + '.' }
  }
  if (parseTimelineDate(value, calendar).status === 'invalid') {
    return { field: 'time', message: 'Use HH:mm between 00:00 and ' + (calendar === 'kerbin' ? '05' : '23') + ':59.' }
  }
}
export function parseDate(fields: CalendarDateDraft, original: number | undefined, calendar: CalendarKind) {
  if (original !== undefined && same(fields, dateFields(original, calendar))) return original
  const result = parseTimelineDate(fields, calendar)
  return result.status === 'success' ? result.utS : dateIssue(fields, calendar)?.message ?? result.errors[0]!
}

// The repository accepts replacement commands. Only these whitelisted fields leave a draft.
// Owner revisions always come from the same loaded aggregate as the write token.
export function command(draft: Draft, base: Campaign, prep = 0): Result {
  const calendar = base.system.calendar
  const title = draft.kind === 'event' ? draft.event.title : draft.title
  if (!title.trim() || title.length > campaignLimits.title || /\p{Cc}/u.test(title)) return { field: 'title', error: 'Enter a name of 1–120 characters without control characters.' }
  if (draft.kind === 'rename') return { change: { type: 'rename', name: title } }
  if (draft.kind === 'mission') {
    const m = base.missions.find(m => m.id === draft.id)
    if (draft.id && !m) return { error: 'This mission no longer exists.' }
    let span: Mission['span']
    if (draft.timed) {
      const startUT = parseDate(draft.start, m?.span?.startUT, calendar)
      const endUT = parseDate(draft.end, m?.span?.endUT, calendar)
      if (typeof startUT === 'string') return { field: 'date', error: startUT }
      if (typeof endUT === 'string') return { field: 'date', error: endUT }
      if (startUT > endUT) return { error: 'End must be at or after start.' }
      span = { startUT, endUT }
    }
    const fields = { title, ...(span && { span }) }
    return { change: m ? { type: 'edit-mission', ...missionTarget(m), ...fields } : { type: 'add-mission', ...fields } }
  }
  const m = base.missions.find(m => m.id === draft.missionId)
  const { id, status, priority, notes, provenance, intervention } = draft.event
  const original = m?.events.find(e => e.id === id)
  if (!m || (id && !original)) return { error: 'The event or mission no longer exists.' }
  if (notes.length > campaignLimits.notes || (provenance.kind === 'source' && (!provenance.text.trim() || provenance.text.length > campaignLimits.source))) {
    return { error: 'Use up to 4096 characters for notes and 1–512 for a source.' }
  }
  const utS = draft.scheduled ? parseDate(draft.when, draft.event.utS, calendar) : undefined
  if (typeof utS === 'string') return { field: 'date', error: utS }
  if (utS !== undefined && intervention && (status === 'planned' || status === 'active') && !utToGameDate(addSeconds(utS, -prep), calendar)) {
    return { error: 'Preparation would start outside the calendar.' }
  }
  let durationS
  if (draft.known) {
    const old = draft.event.durationS
    durationS = old !== undefined && same(draft.duration, durationFields(old, calendar))
      ? old : parseDuration(draft.duration, calendar, utS)
    if (typeof durationS === 'string') return { error: durationS }
    if (utS !== undefined && !utToGameDate(addSeconds(utS, durationS), calendar)) return { error: 'End exceeds the calendar.' }
  }
  const event = { title, status, priority, notes, intervention, provenance: { ...provenance },
    ...(utS !== undefined && { utS }), ...(durationS !== undefined && { durationS }) }
  return {
    change: original ? { type: 'edit-event', ...missionTarget(m), ...eventTarget(original), event }
      : { type: 'add-event', ...missionTarget(m), event },
    preview: { id: id || 'preview', missionId: m.id, revision: original?.revision ?? '', ...event },
  }
}

export function storedDraft(d: Draft, base: Campaign): Draft | undefined {
  const calendar = base.system.calendar
  if (d.kind === 'rename') return { kind: 'rename', title: base.name }
  if (d.kind === 'mission') {
    const m = base.missions.find(m => m.id === d.id)
    return d.id && !m ? undefined : missionDraft(calendar, m)
  }
  const owner = base.missions.find(m => m.id === d.missionId)
  const event = owner?.events.find(e => e.id === d.event.id)
  return !owner || (d.event.id && !event) ? undefined : eventDraft(owner.id, calendar, event)
}

// Timing and its retain/clear switch are indivisible. A reapplication starts with
// the fresh entity, including its original numeric values for untouched fields.
function editable(d: Draft): Record<string, unknown> {
  if (d.kind === 'rename') return { title: d.title }
  if (d.kind === 'mission') return { title: d.title, span: d.timed ? [d.start, d.end] : null }
  const { title, status, priority, notes, provenance, intervention } = d.event
  return { title, status, priority, notes, provenance, intervention,
    start: d.scheduled ? [d.when, d.event.utS] : null, duration: d.known ? [d.duration, d.event.durationS] : null }
}

function display(v: unknown): string {
  if (v == null) return 'Unset'
  if (typeof v === 'string') return v || 'Empty'
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (Array.isArray(v)) {
    const [a, b] = v
    const date = (d: CalendarDateDraft) => [d.year || '…', 'D' + (d.day || '…'), d.time || '…'].join(' ')
    if ('days' in a) return [a.days + ' d', a.hours + ' h', a.minutes + ' min', a.seconds + ' s'].join(' ')
    return typeof b === 'object' && b ? date(a) + ' – ' + date(b) : date(a)
  }
  if (typeof v === 'object' && 'kind' in v) return 'text' in v ? String(v.text) : 'Manual'
  return String(v)
}
export function differences(draft: Draft, other: Draft) {
  const a = editable(draft), b = editable(other)
  return Object.keys(a).filter(k => !same(a[k], b[k])).map(key => ({ key, local: display(a[key]), stored: display(b[key]) }))
}
export function reapply(d: Draft, fresh: Draft, fields: string[]): Draft {
  const keep = (key: string) => fields.includes(key)
  if (fresh.kind === 'event' && d.kind === 'event') {
    const event = { ...fresh.event }
    for (const key of ['title', 'status', 'priority', 'notes', 'provenance', 'intervention'] as const) {
      if (keep(key)) Object.assign(event, { [key]: d.event[key] })
    }
    if (keep('start')) event.utS = d.event.utS
    if (keep('duration')) event.durationS = d.event.durationS
    return { ...fresh, event, ...(keep('start') && { when: d.when, scheduled: d.scheduled }),
      ...(keep('duration') && { known: d.known, duration: d.duration }) }
  }
  if (fresh.kind === 'mission' && d.kind === 'mission') {
    return { ...fresh, ...(keep('title') && { title: d.title }), ...(keep('span') && { timed: d.timed, start: d.start, end: d.end }) }
  }
  return keep('title') ? d : fresh
}

export function reordered<T extends { id: string }>(list: T[], id: string, position: number) {
  const remaining = list.filter(entry => entry.id !== id).map(entry => entry.id)
  if (remaining.length !== list.length - 1 || !Number.isInteger(position) || position < 1 || position > list.length) return
  remaining.splice(position - 1, 0, id)
  return remaining
}
