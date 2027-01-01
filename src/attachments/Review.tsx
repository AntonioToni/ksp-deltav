import { lazy, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Dialog, IconButton } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { guardTraversal } from '../app/navigation'
import { fitVisualViewport } from '../app/useVisualViewport'
import { advanceChecklists } from '../checklist/memory'
import { campaigns, type CampaignChange } from '../campaign'
import { proposeAttachment } from '../campaign/attachment'
import { planSections, type PlanSection } from '../planning/snapshots'
import type { PlanningStore } from '../planning/store'
import { surfaces } from '../theme'
import { download } from '../timeline/backup'
import { readClock, rememberClock } from '../timeline/campaignClock'
import { readGate } from '../timeline/session'
import type { PlanetPack } from '../types/planner'
import type { Arrival, Request } from './context'
import { availability, bytes, count, describe, eventCount, findPack, fresh, inspectCopy, installed,
  labels, removal, size, system, usage, type Source } from './reviewModel'
import { library, named, useChanges, useResult } from './useReview'
import './review.css'

const Releases = lazy(() => import('../releases/Review'))
const Checklist = lazy(() => import('../checklist/Review'))

type Screen = 'releases' | 'checklist' | 'detail' | 'copy' | 'replace' | 'remove' | 'saved'
type Props = {
  request: Request; store: PlanningStore; pack: PlanetPack; workingBlocked: boolean
  verifyWorking?: () => Promise<boolean>
  close: () => void; view: (next?: Arrival) => void
}

export default function Review({ request, store, pack, workingBlocked, verifyWorking, close: back, view }: Props) {
  const timeline = request.host === 'timeline'
  const [screen, show] = useState<Screen>(timeline ? 'detail' : 'copy')
  const [base, load] = useState(timeline ? request.record : undefined)
  const [campaignId, choose] = useState(base?.campaign.id ?? '')
  const [missionId, select] = useState(timeline ? request.missionId : '')
  const [sourceId, from] = useState('working')
  const [selection, check] = useState<PlanSection[]>()
  const [agreed, consent] = useState(false)
  const [working, freeze] = useState(() => ({ state: store.getState(), pack }))
  const [generation, refresh] = useState(0)
  const [error, fail] = useState('')
  const [stale, invalidate] = useState('')
  const [loading, pending] = useState(false)
  const [busy, saving] = useState(false)
  const [begin] = useState(readGate)
  const opening = useRef(false)
  const releaseTrigger = useRef<HTMLButtonElement>(null)
  const checklistTrigger = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const copying = screen === 'copy' || screen === 'replace'
  const replacing = screen === 'replace'
  const campaign = base?.campaign
  const mission = campaign?.missions.find(m => m.id === missionId)
  const previous = mission?.snapshot?.plan
  const receiving = campaign && findPack(campaign.system.requirements.identity.packId)
  const total = useMemo(() => campaign && bytes(campaign), [campaign])
  const used = campaign ? count(campaign) : 0
  const catalog = useResult(!timeline ? library : null, generation)
  const plans = useResult(copying ? named : null, generation)
  const read = useCallback(() => inspectCopy(previous!), [previous])
  const existing = useResult(previous ? read : null)
  const chosen = plans?.value?.find(p => p.record?.id === sourceId)
  const source = useMemo<Source | undefined>(() => {
    if (!copying) return
    if (sourceId === 'working') return working
    if (chosen?.state) return { state: chosen.state, pack: chosen.pack, record: chosen.record }
  }, [chosen, working, copying, sourceId])
  const writingRef = useChanges(base, source, store, busy, invalidate)
  const info = useMemo(() => source && availability(source, request.host), [source, request.host])
  const sections = useMemo(() => info && (selection ?? info.defaults).filter(s => !info.issues[s]), [selection, info])
  const blocked = workingBlocked && sourceId === 'working'
  const mismatch = source && campaign && source.pack.id !== campaign.system.requirements.identity.packId
  const prepare = useCallback(() => proposeAttachment({
    campaign: campaign!, missionId, source: source!.state, pack: source!.pack, sections: sections!,
    mode: replacing ? 'replace' : 'update', installed,
  }), [campaign, missionId, source, sections, replacing])
  const result = useResult(copying && source && mission && sections?.length && sections.every(s => !info?.issues[s]) && !blocked && !mismatch && !stale ? prepare : null)
  const candidate = result?.value
  const remove = useMemo(() => screen === 'remove' && base && mission?.snapshot ? removal(base, mission) : undefined,
    [screen, base, mission])
  const removed = previous?.sections.filter(s => !sections?.includes(s)) ?? []
  const action = replacing ? 'Replace entire plan' : screen === 'remove' ? 'Remove plan' : previous ? 'Update plan' : 'Add plan'
  const title = screen === 'saved' ? 'Plan saved' : screen === 'detail' ? 'Attached plans'
    : screen === 'copy' && !timeline ? 'Add to Timeline' : action
  const projected = remove?.bytes ?? candidate?.bytes
  const canSave = !loading && !busy && !stale && !!mission && (!!remove || (candidate && !candidate.unchanged &&
    (!replacing || !removed.length || agreed)))
  const alert = stale || error || existing?.error || catalog?.error ||
    (copying && (blocked ? 'Resolve the working plan notice first or choose a saved plan.'
      : mismatch ? 'Different systems. Choose a matching campaign or plan source. The planner will stay on its current system.'
      : sourceId !== 'working' && !source && plans ? 'Saved plan unavailable. Restore its original system or choose another source.'
        : result?.error))

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true })
    scroll.current?.scrollTo(0, 0)
  }, [screen])
  useLayoutEffect(() => () => { begin() }, [begin])
  useLayoutEffect(() => { if (stale) opening.current = false }, [stale])
  useLayoutEffect(() => {
    if (!busy) return
    // Do not turn a pending transaction into a misleading cancellation.
    const release = guardTraversal(() => false, undefined, true)
    const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload', stay)
    return () => { release(); window.removeEventListener('beforeunload', stay) }
  }, [busy])

  function reset(clearSelection = true) {
    if (clearSelection) check(undefined)
    consent(false)
    fail('')
  }
  function changeScreen(next: Screen) {
    reset()
    if (next === 'detail') from('working')
    show(next)
  }
  function close() {
    begin()
    back()
  }
  function cancel() {
    if (writingRef.current) return
    if (timeline && screen !== 'detail') changeScreen('detail')
    else if (replacing) changeScreen('copy')
    else close()
  }
  async function destination(id: string, reload = false) {
    const current = begin()
    opening.current = false
    reset(!reload && !!campaignId)
    invalidate('')
    if (replacing && !reload) show('copy')
    choose(id)
    select('')
    load(undefined)
    pending(!!id)
    if (!id) return
    const result = await campaigns.load(id)
    if (!current()) return
    pending(false)
    if (result.status === 'error') {
      fail(result.code === 'missing-system' || result.code === 'incompatible-system'
        ? 'Restore the original planet pack before using this campaign.' : result.message)
      return
    }
    load(result.value)
    if (reload) {
      if (timeline) request.refreshed(result.value)
      if (result.value.campaign.missions.some(m => m.id === missionId)) select(missionId)
      else fail('Choose a current mission. The previous destination is gone.')
    }
  }
  // The receipt can outlive its campaign, even across a byte-identical
  // restore. Never seed Timeline from the receipt after a missed notification.
  async function openTimeline() {
    if (opening.current || loading || stale) return
    if (!base) return view()
    const current = begin()
    opening.current = true
    pending(true)
    const result = await campaigns.load(base.campaign.id)
    if (!current()) return
    pending(false)
    if (!opening.current) return
    if (result.status === 'ok' && result.value.token === base.token && result.value.campaign.revision === base.campaign.revision) {
      view({ record: result.value, missionId: mission?.id })
    } else {
      opening.current = false
      invalidate(result.status === 'error' ? result.message : 'The campaign changed. Review it again before opening Timeline.')
    }
  }
  function reviewLatest() {
    refresh(g => g + 1)
    freeze({ state: store.getState(), pack })
    if (screen === 'remove' || replacing || screen === 'saved') show(timeline ? 'detail' : 'copy')
    void destination(campaignId, true)
  }

  async function commit(change: CampaignChange) {
    if (!base || !mission || !canSave || writingRef.current) return
    const current = begin()
    writingRef.current = true
    saving(true)
    fail('')
    try {
      if (source && !source.record && verifyWorking && !await verifyWorking()) {
        invalidate('Cannot verify the working plan. Check browser storage and resolve any changes in the planner before retrying.')
        return
      }
      if (source && !await fresh(source, store)) {
        invalidate('The plan source changed or was deleted. Review it again before saving.')
        return
      }
      if (!current()) return
      // The repository re-reads this exact token and revision, checks installed
      // data and compares the complete previous slot in its write transaction.
      const saved = await campaigns.update(base, change)
      if (!current()) return
      if (saved.status === 'error') {
        if (saved.code === 'conflict' || saved.code === 'not-found') {
          invalidate('Another tab changed or removed this campaign. Nothing was saved. Review the latest mission.')
        } else fail(saved.message + ' Nothing was saved. Try again after resolving the problem.')
        return
      }
      const next = saved.value
      advanceChecklists(base, next, replacing ? mission.id : undefined)
      rememberClock(next, readClock(base))
      load(next)
      if (timeline) request.saved(next)
      changeScreen(timeline ? 'detail' : 'saved')
    } finally {
      writingRef.current = false
      if (current()) saving(false)
    }
  }

  if ((screen === 'checklist' || screen === 'releases') && timeline && base) {
    const shared = {
      base, missionId, close, stale,
      cancel() {
        changeScreen('detail')
        const trigger = screen === 'releases' ? releaseTrigger : checklistTrigger
        requestAnimationFrame(() => trigger.current?.focus())
      },
      accept(next: typeof request.record, saved: boolean) {
        invalidate('')
        load(next)
        if (saved) request.saved(next)
        else request.refreshed(next)
        if (!next.campaign.missions.some(m => m.id === missionId)) {
          select('')
          changeScreen('detail')
          fail('The previous mission is gone. Choose a current mission.')
        }
      },
    }
    return screen === 'releases'
      ? <Releases {...shared} hidden={request.hidesReleases(missionId)}
          view={(id, dated) => { request.viewReleases(missionId, id, dated); close() }} />
      : <Checklist {...shared} view={(id, page) => { request.viewChecklist(missionId, id, page); close() }} />
  }

  // Ordinals only disambiguate labels. Every read and command uses the selected identities.
  const campaignIndex = catalog?.value?.findIndex(row => row.id === campaignId) ?? -1
  const destinationLabel = campaign && mission && <div className="ap-path">
    {campaign.name} › {mission.title}
    <small>{receiving && system(receiving)} · {eventCount(mission)}</small>
    {(catalog?.value?.some(row => !('status' in row) && row.id !== campaignId && row.name === campaign.name) ||
      campaign.missions.some(m => m.id !== missionId && m.title === mission.title)) && <small>
      {campaignIndex >= 0 && 'Campaign ' + (campaignIndex + 1) + ' · '}Mission {campaign.missions.indexOf(mission) + 1} of {campaign.missions.length}
    </small>}
  </div>
  const picker = campaign && !!campaign.missions.length && <label>Mission
    <select aria-label="Mission" value={missionId} onChange={e => {
      reset(!!missionId)
      select(e.target.value)
      if (replacing) show('copy')
    }}>
      {(!timeline || !mission) && <option value="">Choose a mission</option>}
      {campaign.missions.map((m, i) => <option key={m.id} value={m.id}>
        {i + 1} · {m.title} · {eventCount(m)}{m.snapshot && ' · attached'}
      </option>)}
    </select>
  </label>
  const capacity = campaign && <div className="ap-capacity">
    <small>Now · {usage(used)} · {size(total!)} of 2 MiB</small>
    {projected !== undefined && !candidate?.unchanged && <small className="ap-good">
      After saving · {usage(used + (remove ? -1 : previous ? 0 : 1))} · {size(projected)} of 2 MiB
      {candidate && <> · Plan {size(candidate.planBytes)} of 512 KiB</>}
    </small>}
  </div>
  const summary = previous && <div className="ap-box">
    {previous.sections.map(s => <div key={s}>{labels[s]}
      {existing?.value && <small>{describe(existing.value, s)}</small>}
      {s === 'relay' && screen === 'detail' &&
        <button className="ap-schedule" ref={releaseTrigger} disabled={!!stale}
          onClick={() => changeScreen('releases')}>Schedule releases</button>}
    </div>)}
    <small>Separate copy · {usage(used)}</small>
  </div>
  const create = !timeline && (catalog?.value?.length === 0 || campaign?.missions.length === 0)

  return <Dialog open aria-labelledby="ap-heading" ref={fitVisualViewport} transitionDuration={0}
    onClickCapture={e => {
      if (e.detail > 1 && (e.target as Element).closest('button')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }}
    onClose={() => { if (!writingRef.current) close() }}
    sx={{ '& .MuiDialog-container': { alignItems: { xs: 'end', sm: 'center' } } }}
    slotProps={{ paper: { className: 'ap-review', sx: {
      bgcolor: surfaces.inset, m: 0, width: '100%', maxWidth: 610, maxHeight: 'calc(100% - 12px)',
      borderRadius: { xs: '18px 18px 0 0', sm: '18px' },
    } } }}>
    <div className="ap-bar"><h2 ref={heading} id="ap-heading" tabIndex={-1}>{title}</h2>
      <IconButton aria-label="Close" disabled={busy} onClick={close} sx={{ width: 44, height: 44 }}><CloseRounded /></IconButton>
    </div>
    <div className="ap-body" ref={scroll} inert={busy}>
      {screen === 'detail' && mission && <>
        {picker}
        {destinationLabel}
        {summary ?? <div className="ap-box"><h3>No plan attached</h3><small>{usage(used)} · One plan per mission</small></div>}
        {previous?.sections.includes('mission')
          ? <button ref={checklistTrigger} disabled={!!stale} onClick={() => changeScreen('checklist')}>Review route checklist</button>
          : <small>To create a route checklist, choose {previous ? 'Update plan' : 'Add plan'} and include Mission route.</small>}
        {!previous?.sections.includes('relay') && <small>To schedule releases, choose {previous ? 'Update plan' : 'Add plan'} and include Network &amp; Deployment.</small>}
        {previous && <div className="ap-row">
          <button onClick={() => changeScreen('replace')}>Replace entire plan</button>
          <button className="ap-warn" onClick={() => changeScreen('remove')}>Remove plan</button>
        </div>}
      </>}
      {screen === 'detail' && !mission && (picker || <small>Return to Timeline to add a mission.</small>)}
      {screen === 'saved' && <>
        {destinationLabel}{summary}<p>The planner and mission events are unchanged.</p>
      </>}
      {screen === 'remove' && <>
        {destinationLabel}{summary}
        <p>Only the attached plan will be removed. The mission, events, dates, notes and saved plans stay unchanged.</p>
        <button onClick={async () => fail(await download(campaignId) ?? '')}>Download campaign backup</button>
        {capacity}
      </>}
      {copying && <>
        {!timeline && <>
          <div className="ap-target">
            <label>Campaign<select aria-label="Campaign" value={campaignId} onChange={e => void destination(e.target.value)}>
              <option value="">{catalog ? 'Choose a campaign' : 'Reading campaigns…'}</option>
              {catalog?.value?.map((row, i) => 'status' in row
                ? <option key={i} disabled>Unavailable · recover in Timeline</option>
                : <option key={row.id} value={row.id}>{i + 1} · {row.name} · {row.missions} missions</option>)}
            </select></label>
            {picker}
          </div>
          {campaign && !mission && <small>{campaign.name}{receiving && ' · ' + system(receiving)}</small>}
          {loading && <small role="status">Reading campaign…</small>}
          {create && <div className="ap-box">
            <p>{campaign ? 'Add a mission in Timeline first.' : 'Create a campaign and mission in Timeline first.'} Nothing will be saved here.</p>
            <button disabled={loading || !!stale} onClick={openTimeline}>Open Timeline</button>
          </div>}
        </>}
        {destinationLabel}
        {timeline && !mission && picker}
        <label>Plan source
          <select aria-label="Plan source" value={sourceId} onChange={e => {
            reset()
            if (replacing) show('copy')
            from(e.target.value)
          }}>
            <option value="working">Working plan</option>
            {sourceId !== 'working' && !chosen && <option disabled value={sourceId}>Unavailable saved plan</option>}
            {plans?.value?.map((row, i) => <option key={row.record?.id ?? i} value={row.record?.id} disabled={!row.state}>
              {row.record?.name ?? 'Unreadable saved plan'}{!row.state && ' · unavailable'}
            </option>)}
          </select>
          {plans?.error && <small role="alert">{plans.error}</small>}
          {source && info && <small>{source.record && source.record.name + ' · '}{info.system}
            {info.custom && ' · custom pack included'}</small>}
        </label>
        <div><h3>{replacing ? 'Replace the whole copy' : 'What to copy'}</h3>
          <small>This saves a separate copy. Later edits won’t sync.</small></div>
        {source && info && <div>{planSections.map(s => {
          const prior = previous?.sections.includes(s)
          const status = candidate?.actions[s] ?? (prior && !sections?.includes(s) ? replacing ? 'Remove' : 'Keep' : undefined)
          const issue = info.issues[s]
          return <label className="ap-choice" key={s}>
            <input type="checkbox" aria-label={labels[s]} checked={!!sections?.includes(s)} disabled={!!issue || blocked}
              onChange={e => {
                check(e.target.checked ? [...sections ?? [], s] : sections?.filter(item => item !== s))
                consent(false)
                fail('')
              }}/>
            <span>{labels[s]}
              {prior && existing?.value && <small>Attached · {describe(existing.value, s)}</small>}
              <small>{issue ?? (prior ? 'Source · ' : '') + describe(source, s)}</small>
            </span>
            {status && <strong className={status === 'Remove' ? 'ap-warn' : ''}>{status}</strong>}
          </label>
        })}</div>}
        {!sections?.length && <small className="ap-warn">Choose at least one available section.</small>}
        {sections?.includes('signals') && <small>Playback, inspection and unfinished relay edits stay out of the copy.</small>}
        {replacing && removed.length > 0 && <label className="ap-choice ap-warn">
          <input type="checkbox" aria-label="Remove unselected sections" checked={agreed} onChange={e => consent(e.target.checked)} />
          <span>Remove unselected sections · {removed.map(s => labels[s]).join(', ')}</span>
        </label>}
        {previous && !replacing && <div className="ap-row">
          <small>Unchecked sections already attached stay in the plan.</small>
          <button onClick={() => changeScreen('replace')}>Replace entire plan</button>
        </div>}
        <div aria-live="polite">
          {mission && !alert && sections?.length && !result ? <small>Checking this plan…</small> : null}
          {candidate?.unchanged ? <p>No changes to save.</p> : mission && <p>Events, notes and dates stay unchanged.</p>}
          {capacity}
        </div>
      </>}
    </div>
    {alert && <div role="alert" className="ap-error" tabIndex={0}>{alert}
      {(stale || catalog?.error || (!campaign && error)) && <button onClick={reviewLatest}>Review latest</button>}
    </div>}
    <footer>
      {screen === 'saved' ? <>
        <button onClick={close}>Stay here</button>
        <button className="ap-primary" disabled={loading || !!stale} onClick={openTimeline}>
          {loading ? 'Opening Timeline…' : 'View in Timeline'}
        </button>
      </> : screen === 'detail' ? <>
        <button onClick={close}>Done</button>
        {mission && <button disabled={!!stale} className="ap-primary" onClick={() => changeScreen('copy')}>{previous ? 'Update plan' : 'Add plan'}</button>}
      </> : <>
        <button disabled={busy} onClick={cancel}>Cancel</button>
        <button className="ap-primary" disabled={!canSave} onClick={() => {
          const change = remove?.change ?? candidate?.change
          if (change) void commit(change)
        }}>{busy ? 'Saving…' : action}</button>
      </>}
    </footer>
  </Dialog>
}
