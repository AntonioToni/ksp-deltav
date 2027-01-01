import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { guardTraversal } from '../app/navigation'
import { BatchDialog, Destination, type BatchProps } from '../attachments/BatchDialog'
import { size } from '../attachments/reviewModel'
import { campaigns } from '../campaign'
import { prepareChecklist, stageChecklist, type ChecklistChoice, type ChecklistOrder,
  type ChecklistReview, type ChecklistStage } from '../campaign/checklist'
import { download } from '../timeline/backup'
import { comparison, recordChecklist } from './memory'
import { Sequence, Step } from './Compare'
import './review.css'

type Props = BatchProps & {
  view: (id: string | undefined, page: { last: boolean; limit: number }) => void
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
      <div className="ap-path"><Destination base={base} missionId={mission.id} />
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

export default function Review(props: Props) {
  const { base, missionId, close, view } = props
  return <BatchDialog<ChecklistReview, ChecklistStage> {...props} prepareReview={prepareChecklist}
    headingId="rc-heading" title="Route checklist" success="Checklist saved" reading="Reading attached route…"
    className="rc-review" width={850}
    editor={({ review, publish, ...editor }) => <Choices key={review.base.token} {...editor} review={review}
      save={(stage, choices, order) => {
        if (stage.changed && !stage.issue) publish(stage,
          () => campaigns.applyChecklist(review, choices, order),
          saved => recordChecklist(review, choices, stage, saved))
      }} />}
    receiptBody={receipt => <>
      <div className="ap-body">
        <div className="ap-path"><Destination base={base} missionId={missionId} /></div>
        <p role="status" className="ap-good">{counts(receipt)}</p>
        <small>{receipt.events.filter(e => e.utS === undefined).length} unscheduled in Checklist. Dated events stay in Agenda. The attached plan is unchanged.</small>
      </div>
      <footer>
        <button onClick={close}>Done</button>
        <button className="ap-primary" onClick={() => reveal(receipt, view)}>View Checklist</button>
      </footer>
    </>} />
}
