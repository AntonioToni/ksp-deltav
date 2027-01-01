import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { guardTraversal } from '../app/navigation'
import { size } from '../attachments/reviewModel'
import type { CampaignEvent } from '../campaign'
import { stageReleases, type ReleaseReview, type ReleaseStage } from '../campaign/releases'
import { DateFields } from '../timeline/Common'
import { readClock } from '../timeline/campaignClock'
import { dateTime, length, prepMinutes, stamp } from '../timeline/clock'
import { blankDate, dateIssue, parseDate } from '../timeline/drafts'
import type { CalendarDateDraft, CalendarKind } from '../utils/gameTime'
import { countWarnings } from './warnings'

const discard = () => window.confirm('Discard your release choices? Your saved events will stay unchanged.')
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const kind = { direct: 'Direct overlap', prep: 'Preparation overlap', uncertain: 'Uncertain contact' }

function compact(ut: number, calendar: CalendarKind) {
  const { date, time } = stamp(ut, calendar)
  if (time.length <= 12) return date + ' ' + time
  // Only the label rounds. Keep the correct day even just before midnight.
  const rounded = stamp(Math.round(ut * 1000) / 1000, calendar)
  return '≈ ' + date + ' ' + (rounded.date === date ? rounded.time : time.slice(0, 12))
}

function invalidDate(date: CalendarDateDraft, calendar: CalendarKind) {
  for (const field of ['year', 'day'] as const) {
    if (!/^\d+$/.test(date[field])) return { field, message: 'Enter the ' + field + ' in whole digits.' }
  }
  return dateIssue(date, calendar)
}

function Previous({ events, calendar }: { events: CampaignEvent[]; calendar: CalendarKind }) {
  if (!events.length) return null
  const label = (e: CampaignEvent) => <small key={e.id} className="ap-warn">
    Possible repeat · {e.title} · {e.utS === undefined ? 'Unscheduled' : dateTime(e.utS, calendar)} · {e.status}
  </small>
  return <div className="release-note">{label(events[0]!)}
    {events.length > 1 && <details><summary>{events.length - 1} more possible repeats</summary>{events.slice(1).map(label)}</details>}
  </div>
}

type Row = ReleaseStage['rows'][number]

function Conflicts({ row, review }: { row: Row; review: ReleaseReview }) {
  const { campaign } = review.base
  const calendar = campaign.system.calendar
  const [expanded, expand] = useState(false)
  const { partners } = row
  if (!row.selected || row.utS === undefined || !partners.length) return null
  // Lead with the most serious contact. An earlier unknown end can otherwise
  // hide a collision. Keep full partner order identical to Timeline.
  const first = partners.find(p => p.contact.kind === 'direct') ??
    partners.find(p => p.contact.kind === 'prep') ?? partners[0]!
  return <div className="release-note">
    {(expanded ? partners : [first]).map(({ other, contact }) =>
      <small key={other.id} className="ap-warn">
        <b>{kind[contact.kind]}</b> · {campaign.missions.find(m => m.id === other.missionId)?.title} › {other.title}
        {' · '}{compact(other.utS!, calendar)} · {length(other.durationS, calendar, true)}
      </small>)}
    {partners.length > 1 && <button aria-expanded={expanded} onClick={() => expand(!expanded)}>
      {expanded ? 'Show less' : 'Review all ' + partners.length + ' contacts'}
    </button>}
  </div>
}

function Evidence({ review, rows }: { review: ReleaseReview; rows: Row[] }) {
  const { body, input, result, system, radio } = review.deployment
  const { deployment: carrier } = result
  const calendar = review.base.campaign.system.calendar
  return <details className="release-evidence"><summary>Exact times &amp; assumptions</summary>
    <small>{system} · {body} · Target {input.altitudeM} m · Phase {input.phaseDeg}°</small>
    <small>Carrier period {carrier.carrierPeriodS} s · Target period {result.orbitalPeriodS} s</small>
    <small>Clear carrier · Periapsis {number.format(carrier.periapsisAltitudeM / 1000)} km · Apoapsis {number.format(carrier.apoapsisAltitudeM / 1000)} km · Margin {number.format(input.safetyMarginM / 1000)} km</small>
    <small>Atmosphere {number.format(input.body.atmosphereHeightM / 1000)} km · Sphere of influence radius {number.format(input.body.sphereOfInfluenceM! / 1000)} km</small>
    <small>{radio} · Neighbor link {result.ringLinkStatus}. Carrier clearance alone cannot guarantee communication or insertion.</small>
    {rows.map(r => <small key={r.index}>Release {r.index} · +{r.offsetS} s
      {r.utS !== undefined && <> · {dateTime(r.utS, calendar)} · UT {r.utS} s</>}</small>)}
  </details>
}

export function Choices({ review, destination, busy, stale, error, save, latest, cancel }: {
  review: ReleaseReview; destination: ReactNode; busy: boolean; stale: string; error: string
  save: (stage: ReleaseStage, acknowledged: boolean) => void; latest: () => void; cancel: () => void
}) {
  const { base, deployment: { body, input, result } } = review
  const { deployment: carrier } = result
  const count = input.satelliteCount
  const calendar = base.campaign.system.calendar
  const [clock] = useState(() => readClock(base))
  const [date, edit] = useState<CalendarDateDraft>()
  const [all] = useState(() => Array.from({ length: count }, (_, i) => i + 1))
  const [indices, select] = useState(all)
  const [accepted, consent] = useState<ReleaseStage>()
  const prior = useRef<HTMLInputElement>(null)
  const { stage, invalid, field } = useMemo(() => {
    const issue = date && invalidDate(date, calendar)
    if (issue) return { invalid: issue.message, field: issue.field }
    const firstUT = date && parseDate(date, undefined, calendar)
    if (typeof firstUT === 'string') return { invalid: firstUT }
    try {
      return { stage: stageReleases(review, { indices, firstUT, prep: clock.prep }) }
    } catch (reason) {
      return { invalid: reason instanceof Error ? reason.message : 'Check the first release time.' }
    }
  }, [calendar, clock, date, indices, review])
  const acknowledged = !!stage && accepted === stage
  const dirty = !!date || indices.length !== count || acknowledged
  const repeat = stage?.repeat && !acknowledged
  const ready = stage && indices.length && !busy && !stale && !stage.issue && !repeat
  const alert = stale || invalid || stage?.issue || error
  const warnings = stage ? countWarnings(stage.rows) : 0

  useLayoutEffect(() => {
    if (!dirty || busy) return
    const release = guardTraversal(discard, undefined, true)
    const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload', stay)
    return () => { release(); window.removeEventListener('beforeunload', stay) }
  }, [dirty, busy])

  return <>
    <div className="ap-body" inert={busy}>
      {destination}
      <section className="release-summary">
        <h3>{body} · {count} satellites · {number.format(input.altitudeM / 1000)} km</h3>
        <small>{carrier.mode === 'lower' ? 'Lower' : 'Higher'} carrier · {count + (carrier.mode === 'lower' ? -1 : 1)}/{count} resonance · Estimated timing</small>
        <div className="release-metrics">
          <div><small>Release interval</small>{length(carrier.carrierPeriodS, calendar, true)}</div>
          <div><small>First to last · all {count}</small>{length(carrier.deploymentDurationS, calendar, true)}</div>
        </div>
      </section>
      <section className="release-anchor">
        <div className="ap-row">
          <h3>{date ? 'First separation · ' + (calendar === 'kerbin' ? 'Kerbin' : 'Earth') : 'Unscheduled'}</h3>
          <button onClick={() => edit(date ? undefined : blankDate())}>{date ? 'Leave unscheduled' : 'Set first release time'}</button>
        </div>
        {date ? <>
          <small>Use the first separation at the shared apsis, even if skipped. Exclude launch and injection.</small>
          <DateFields value={date} change={edit} calendar={calendar}
            externalError={field ? { field, describedBy: 'release-error' } : undefined} />
        </> : <small>Offsets start at the first separation. Dates won’t be added automatically. Conflicts need dates.</small>}
      </section>
      {stage && <>
        <section>
          <div className="ap-row">
            <h3>{indices.length} of {count} selected</h3>
            <div className="ap-row">
              <button disabled={indices.length === count} onClick={() => select(all)}>Select all</button>
              <button disabled={!indices.length} onClick={() => select([])}>Select none</button>
            </div>
          </div>
          {date && <small>Session preparation · {prepMinutes(clock.prep)} min{!clock.prep && ' (no buffer)'} · {clock.reference === undefined ? 'Reference unset' : 'Manual reference'} · Warnings won’t move events.</small>}
          {stage.rows.map(row => <div key={row.index} className="release-row">
            <label className="ap-choice">
              <input aria-label={'Add release ' + row.index} type="checkbox" checked={row.selected}
                onChange={() => select(row.selected ? indices.filter(i => i !== row.index) : [...indices, row.index].sort((a, b) => a - b))} />
              <span>Release {row.index}<small>{row.offsetS > 0 && row.offsetS < .001 ? '<0.001' : '+' + number.format(row.offsetS)} s</small></span>
              <span>{row.utS === undefined ? 'Unscheduled' : compact(row.utS, calendar)}
                {!row.selected ? <small>Skipped</small> : row.utS !== undefined && !row.partners.length && !stage.issue &&
                  <small className="ap-good">No overlap</small>}
              </span>
            </label>
            <Conflicts {...{ review, row }} />
            <Previous events={row.prior} calendar={calendar} />
          </div>)}
          <Previous events={stage.otherPrior} calendar={calendar} />
        </section>
        {stage.repeat && <label className="ap-choice">
          <input ref={prior} type="checkbox" aria-label="Allow possible duplicates" checked={acknowledged}
            onChange={e => consent(e.target.checked ? stage : undefined)} />
          <span>Allow possible duplicates<small>Similar events may belong to a different deployment. Skip repeats above or add new milestones alongside them.</small></span>
        </label>}
        <Evidence review={review} rows={stage.rows} />
        <div><small>The attached plan and existing events stay unchanged.</small>
          <small>After saving · {stage.count} of 500 mission events · {number.format(stage.total)} of 2,000 campaign events · {size(stage.bytes)} of 2 MiB</small></div>
      </>}
    </div>
    {alert && <div id="release-error" role="alert" className="ap-error" tabIndex={0}>{alert}
      {stale && <button disabled={busy} onClick={() => { if (!dirty || discard()) latest() }}>Review latest</button>}
    </div>}
    <footer>
      <button disabled={busy} onClick={() => { if (!dirty || discard()) cancel() }}>Cancel</button>
      <span role="status" className="ap-warn">
        {busy ? 'Check saved events if interrupted.' : !indices.length ? 'Select a release' :
          repeat ? <button onClick={() => prior.current?.focus()}>Check duplicates</button> :
            warnings > 0 && (warnings + (warnings === 1 ? ' warning' : ' warnings'))}
      </span>
      <button className="ap-primary" disabled={!ready} onClick={() => stage && save(stage, acknowledged)}>
        {busy ? 'Saving…' : 'Add ' + indices.length + (date ? ' ' : ' unscheduled ') + (indices.length === 1 ? 'release' : 'releases')}
      </button>
    </footer>
  </>
}
