import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Dialog, IconButton } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { guardTraversal } from '../app/navigation'
import { fitVisualViewport } from '../app/useVisualViewport'
import { useResult } from '../attachments/useReview'
import { size } from '../attachments/reviewModel'
import { campaigns, type LoadedCampaign } from '../campaign'
import { prepareChecklist, stageChecklist, type ChecklistChoice, type ChecklistOrder,
  type ChecklistReview, type ChecklistStage } from '../campaign/checklist'
import { surfaces } from '../theme'
import { download } from '../timeline/backup'
import { readClock, rememberClock } from '../timeline/campaignClock'
import { comparison, recordChecklist } from './memory'
import { Sequence, Step } from './Compare'
import './review.css'

type Props = {
  base: LoadedCampaign
  missionId: string
  stale: string
  close: () => void
  cancel: () => void
  accept: (next: LoadedCampaign, saved: boolean) => void
  view: (id: string | undefined, page: { last: boolean; limit: number }) => void
}

function destination({ campaign }: LoadedCampaign, missionId: string) {
  const subject = campaign.missions.find(m => m.id === missionId)
  if (!subject) return campaign.name
  return <>{campaign.name} › {subject.title}
    {campaign.missions.some(m => m.id !== missionId && m.title === subject.title) &&
      <small>Mission {campaign.missions.indexOf(subject) + 1} of {campaign.missions.length}</small>}
  </>
}

function reveal(stage: ChecklistStage, view: Props['view']) {
  const tasks = stage.events.filter(e => e.utS === undefined)
  const target = stage.addedIds[0] ?? stage.updatedIds[0] ?? stage.movedIds[0]
  const index = tasks.findIndex(e => e.id === target)
  const last = index >= 24 && index > tasks.length / 2
  view(target, { last, limit: Math.max(24, last ? tasks.length - index : index + 1) })
}

const number = new Intl.NumberFormat('en-US')
function counts(stage: ChecklistStage) {
  return stage.added + ' added · ' + stage.updated + ' updated · ' + stage.moved + ' moved'
}
function action(stage: ChecklistStage) {
  if (stage.updated || stage.moved) return 'Apply ' + stage.changed + (stage.changed === 1 ? ' change' : ' changes')
  return 'Add ' + stage.added + (stage.added === 1 ? ' task' : ' tasks')
}

const discard = () => window.confirm('Discard your checklist choices? Your saved events will stay unchanged.')

function Choices({ review, stale, busy, cancel, save, latest, error }: {
  review: ChecklistReview; stale: string; busy: boolean; cancel: () => void
  save: (stage: ChecklistStage, choices: ChecklistChoice[], order: ChecklistOrder) => void
  latest: () => void; error: string
}) {
  const { base, mission, route } = review
  const { tasks, budget } = route
  const calendar = base.campaign.system.calendar
  const [model] = useState(() => comparison(review))
  const [choices, choose] = useState(model.choices)
  const [order, arrange] = useState<ChecklistOrder>()
  const [allow, consent] = useState(false)
  const [expanded, expand] = useState<number>()
  const stage = useMemo(() => stageChecklist(review, choices, order), [review, choices, order])
  const paired = new Set(choices.flatMap(c => c.kind === 'use' ? [c.eventId] : []))
  const skipped = tasks.length - paired.size - stage.added
  const acknowledge = !!mission.events.length && !!stage.added
  const dirty = allow || order !== undefined || JSON.stringify(choices) !== JSON.stringify(model.choices)
  const ready = !!stage.changed && !busy && !stale && !stage.issue && (!stage.inverted || !!order) && (!acknowledge || allow)
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!dirty || busy) return
    const release = guardTraversal(discard, undefined, true)
    const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload', stay)
    return () => { release(); window.removeEventListener('beforeunload', stay) }
  }, [dirty, busy])

  function change(next: ChecklistChoice[]) {
    choose(next)
    arrange(undefined)
    consent(false)
  }
  function all(kind: 'skip' | 'add') {
    change(choices.map(c => c.kind === 'use' ? c : { kind }))
  }

  return <>
    <div className="ap-body" ref={body} inert={busy}>
      <div className="ap-path">{destination(base, mission.id)}
        <small>{route.system} · {route.mode} · {tasks.length} route tasks</small>
      </div>
      <section className="rc-route">
        <h3>{route.path}</h3>
        <small>Full route · {number.format(budget.baseDeltaV)} m/s base · {budget.redundancyPercent}% reserve · {number.format(budget.totalDeltaV)} m/s total</small>
        {!!route.allowances.length && <small>Allowance only · {route.allowances.map(x => number.format(x) + ' m/s').join(', ')}</small>}
      </section>
      {!!tasks.length && <>
        <div>
          <p>New tasks start planned and unscheduled. Duration is unknown.</p>
          <small>{model.exact ? 'Same route this session. Check paired events and skipped steps.'
            : model.changed ? 'Route changed. Compare each step again. Unpaired events stay in your mission.'
              : mission.events.length ? 'No confirmed pairings this session. Compare events before adding. Similar text can belong to a different visit.'
                : 'No events here. Select the tasks you want to add.'}</small>
        </div>
        <div className="ap-row" role="group" aria-label="Select unpaired steps">
          <span>{stage.added} of {stage.added + skipped} selected{paired.size > 0 && ' · ' + paired.size + ' paired'}</span>
          <div className="ap-row">
            <button disabled={!skipped} onClick={() => all('add')}>Select all</button>
            <button disabled={!stage.added} onClick={() => all('skip')}>Select none</button>
          </div>
        </div>
        <div>
          {tasks.map((task, i) => <div key={i}>
            {(task.direction !== tasks[i - 1]?.direction || task.leg !== tasks[i - 1]?.leg) &&
              <h3 className="rc-leg">{task.direction} · Leg {task.leg}</h3>}
            <Step {...{ task, calendar, model, paired }} index={i} choice={choices[i]!} open={expanded === i}
              toggle={() => expand(expanded === i ? undefined : i)} set={value => change(choices.with(i, value))} />
          </div>)}
        </div>
        {stage.inverted && <>
          <small className="ap-warn">Paired events run in a different order. Keep their order and append additions, or rearrange paired slots.</small>
          <div className="rc-columns" role="radiogroup" aria-label="Order for paired events">
            {(['keep', 'route'] as const).map(value => <label key={value} className="ap-choice">
              <input type="radio" name="checklist-order" checked={order === value}
                onChange={() => { arrange(value); consent(false) }} />
              {value === 'route' ? 'Use route order' : 'Keep stored order'}
            </label>)}
          </div>
        </>}
        {stage.tieChanged && <p className="ap-warn" role="alert">This changes Agenda order at equal times. Check the positions below.</p>}
        <Sequence {...{ model, stage, calendar }} />
        <small>{stage.events.length} of 500 mission events · {number.format(stage.total)} of 2,000 campaign events · {size(stage.bytes)} of 2 MiB</small>
        {acknowledge && <label className="ap-choice ap-warn">
          <input type="checkbox" aria-label="Allow possible duplicates" checked={allow} onChange={e => consent(e.target.checked)} />
          <span>Allow possible duplicates<small>These {stage.added} additions may repeat existing work. No events will be removed.</small></span>
        </label>}
      </>}
    </div>
    {(stale || error || stage.issue) && <div role="alert" className="ap-error" tabIndex={0}>
      {stale || error || stage.issue}
      {stale ? <button disabled={busy} onClick={() => { if (!dirty || discard()) latest() }}>Review latest</button>
        : (error || (stage.issue && tasks.length > 0)) &&
          <button onClick={async () => { const problem = await download(base.campaign.id); if (problem) window.alert(problem) }}>Download campaign backup</button>}
    </div>}
    <footer>
      <div className="rc-total" role="status">
        {busy ? 'Saving… If interrupted, check saved events before retrying.'
          : <>
            <span>{stage.added} new · {mission.events.length - (stage.changed - stage.added)} kept · {skipped} skipped</span>
            <small>{stage.updated} updated · {stage.moved} moved{stage.inverted && !order ? ' · Choose order' : !stage.changed && ' · No changes'}</small>
          </>}
      </div>
      {acknowledge && !allow && !stale && !stage.issue && <button onClick={() =>
        body.current?.querySelector<HTMLElement>('[aria-label="Allow possible duplicates"]')?.focus()}>Check duplicates</button>}
      <button disabled={busy} onClick={() => { if (!dirty || discard()) cancel() }}>Cancel</button>
      <button disabled={!ready} className="ap-primary" onClick={() => save(stage, choices, order ?? 'keep')}>{busy ? 'Saving…' : action(stage)}</button>
    </footer>
  </>
}

export default function Review({ base, missionId, stale, close, cancel, accept, view }: Props) {
  const [generation, refresh] = useState(0)
  const [receipt, saved] = useState<ChecklistStage>()
  const [error, fail] = useState('')
  const [conflict, invalidate] = useState('')
  const [busy, working] = useState(false)
  const locked = useRef(false)
  const active = useRef(true)
  const heading = useRef<HTMLHeadingElement>(null)
  const prepare = useCallback(async () => {
    const current = await campaigns.load(base.campaign.id)
    if (current.status === 'error') throw Error(current.message)
    if (current.value.token !== base.token) throw Error('This campaign changed. Review the latest mission before continuing.')
    return prepareChecklist(current.value, missionId)
  }, [base, missionId])
  const result = useResult(receipt ? null : prepare, generation)
  const review = result?.value
  useLayoutEffect(() => {
    active.current = true
    heading.current?.focus({ preventScroll: true })
    return () => { active.current = false }
  }, [receipt, generation])
  useLayoutEffect(() => {
    if (!busy) return
    const release = guardTraversal(() => false, undefined, true)
    const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload', stay)
    return () => { release(); window.removeEventListener('beforeunload', stay) }
  }, [busy])

  async function latest() {
    if (locked.current) return
    locked.current = true
    working(true)
    const next = await campaigns.load(base.campaign.id)
    if (!active.current) return
    if (next.status === 'ok') {
      fail('')
      invalidate('')
      accept(next.value, false)
      refresh(n => n + 1)
    } else invalidate(next.message + ' Return to Timeline to recover the campaign.')
    locked.current = false
    working(false)
  }
  async function save(stage: ChecklistStage, choices: ChecklistChoice[], order: ChecklistOrder) {
    if (!review || locked.current || conflict || stale || !stage.changed || stage.issue) return
    locked.current = true
    working(true)
    fail('')
    const result = await campaigns.applyChecklist(review, choices, order)
    if (!active.current) return
    if (result.status === 'ok') {
      recordChecklist(review, choices, stage, result.value)
      rememberClock(result.value, readClock(base))
      saved(stage)
      accept(result.value, true)
    } else {
      if (['conflict', 'not-found', 'missing-system', 'incompatible-system', 'corrupt'].includes(result.code)) {
        invalidate('The campaign or its system changed. Nothing was saved. Review the latest data and choose again.')
      } else fail(result.message + ' Check storage before trying again.')
      locked.current = false
    }
    working(false)
  }
  function dismiss() {
    if (!locked.current || receipt) close()
  }
  return <Dialog open aria-labelledby="rc-heading" ref={fitVisualViewport} transitionDuration={0} onClose={dismiss}
    onClickCapture={e => {
      if (e.detail > 1 && (e.target as Element).closest('button')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }}
    maxWidth={false} sx={{ '& .MuiDialog-container': { alignItems: { xs: 'end', sm: 'center' } } }}
    slotProps={{ paper: { className: 'ap-review rc-review', sx: {
      bgcolor: surfaces.inset, m: 0, width: '100%', maxWidth: 850, maxHeight: 'calc(100% - 12px)',
      borderRadius: { xs: '18px 18px 0 0', sm: '18px' },
    } } }}>
    <div className="ap-bar"><h2 ref={heading} id="rc-heading" tabIndex={-1}>{receipt ? 'Checklist saved' : 'Route checklist'}</h2>
      <IconButton aria-label="Close" disabled={busy} onClick={dismiss} sx={{ width: 44, height: 44 }}><CloseRounded /></IconButton>
    </div>
    {receipt ? <>
      <div className="ap-body">
        <div className="ap-path">{destination(base, missionId)}</div>
        <p role="status" className="ap-good">{counts(receipt)}</p>
        <small>{receipt.events.filter(e => e.utS === undefined).length} unscheduled in Checklist. Dated events stay in Agenda. The attached plan is unchanged.</small>
      </div>
      <footer>
        <button onClick={close}>Done</button>
        <button className="ap-primary" onClick={() => reveal(receipt, view)}>View Checklist</button>
      </footer>
    </> : review ? <Choices key={base.token + generation} {...{ review, busy, cancel, latest, error, save }} stale={conflict || stale} />
      : <>
        <div className="ap-body">
          {result?.error || conflict ? <p role="alert">{conflict || result?.error}</p> : <p role="status">Reading attached route…</p>}
        </div>
        <footer><button disabled={busy} onClick={cancel}>Cancel</button>
          {(result?.error || conflict) && <button disabled={busy} onClick={latest}>Review latest</button>}
        </footer>
      </>}
  </Dialog>
}
