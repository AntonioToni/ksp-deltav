import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Dialog, IconButton } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { guardTraversal } from '../app/navigation'
import { fitVisualViewport } from '../app/useVisualViewport'
import { campaigns, type CampaignResult, type LoadedCampaign } from '../campaign'
import { surfaces } from '../theme'
import { readClock, rememberClock } from '../timeline/campaignClock'
import { useResult } from './useReview'

export type BatchProps = {
  base: LoadedCampaign
  missionId: string
  stale: string
  close: () => void
  cancel: () => void
  accept: (next: LoadedCampaign, saved: boolean) => void
}

export function Destination({ base: { campaign }, missionId }: Pick<BatchProps, 'base' | 'missionId'>) {
  const subject = campaign.missions.find(m => m.id === missionId)
  if (!subject) return campaign.name
  return <>{campaign.name} › {subject.title}
    {campaign.missions.some(m => m.id !== missionId && m.title === subject.title) &&
      <small>Mission {campaign.missions.indexOf(subject) + 1} of {campaign.missions.length}</small>}
  </>
}

type Editor<R, S> = {
  review: R; busy: boolean; cancel: () => void; latest: () => void; error: string; stale: string
  publish: (stage: S, write: () => Promise<CampaignResult<LoadedCampaign>>, after: (saved: LoadedCampaign) => void) => void
}

function useBatch<R, S>({ base, missionId, stale, close, cancel, accept }: BatchProps,
  prepareReview: (base: LoadedCampaign, mission: string) => Promise<R>) {
  const [generation, refresh] = useState(0)
  const [receipt, saved] = useState<S>()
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
    return prepareReview(current.value, missionId)
  }, [base, missionId, prepareReview])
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
  async function publish(stage: S, write: () => Promise<CampaignResult<LoadedCampaign>>, after: (saved: LoadedCampaign) => void) {
    if (!review || locked.current || conflict || stale) return
    locked.current = true
    working(true)
    fail('')
    const result = await write()
    if (!active.current) return
    if (result.status === 'ok') {
      after(result.value)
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
  return { heading, receipt, busy, dismiss, latest, problem: conflict || result?.error,
    ready: review && { review, busy, cancel, latest, error, publish, stale: conflict || stale } }
}

// Both Timeline batches replace the attachment dialog within its single history
// entry. Each owns its typed proposal, consent and post-commit evidence.
export function BatchDialog<R, S>({ base, missionId, stale, close, cancel, accept, prepareReview,
  headingId, title, success, reading, className, width, editor, receiptBody }: BatchProps & {
  headingId: string; title: string; success: string; reading: string; className: string; width: number
  prepareReview: (base: LoadedCampaign, mission: string) => Promise<R>
  editor: (props: Editor<R, S>) => ReactNode
  receiptBody: (stage: S) => ReactNode
}) {
  const { heading, receipt, busy, dismiss, latest, problem, ready } = useBatch<R, S>(
    { base, missionId, stale, close, cancel, accept }, prepareReview)
  return <Dialog open aria-labelledby={headingId} ref={fitVisualViewport} transitionDuration={0} onClose={dismiss}
    onClickCapture={e => {
      if (e.detail > 1 && (e.target as Element).closest('button')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }}
    maxWidth={false} sx={{ '& .MuiDialog-container': { alignItems: { xs: 'end', sm: 'center' } } }}
    slotProps={{ paper: { className: 'ap-review ' + className, sx: {
      bgcolor: surfaces.inset, m: 0, width: '100%', maxWidth: width, maxHeight: 'calc(100% - 12px)',
      borderRadius: { xs: '18px 18px 0 0', sm: '18px' },
    } } }}>
    <div className="ap-bar"><h2 ref={heading} id={headingId} tabIndex={-1}>{receipt ? success : title}</h2>
      <IconButton aria-label="Close" disabled={busy} onClick={dismiss} sx={{ width: 44, height: 44 }}><CloseRounded /></IconButton>
    </div>
    {receipt ? receiptBody(receipt) : ready
      ? editor(ready)
      : <>
        <div className="ap-body">
          <div className="ap-path"><Destination base={base} missionId={missionId} /></div>
          {problem ? <p className="ap-warn" role="alert">{problem}</p> : <p role="status">{reading}</p>}
        </div>
        <footer><button disabled={busy} onClick={cancel}>Cancel</button>
          {problem && <button disabled={busy} onClick={latest}>Review latest</button>}
        </footer>
      </>}
  </Dialog>
}
