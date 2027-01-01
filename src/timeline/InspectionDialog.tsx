import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Dialog } from '@mui/material'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import { campaigns, observeCampaigns, type LoadedCampaign } from '../campaign'
import { fitVisualViewport } from '../app/useVisualViewport'
import type { Target } from '../inspection/session'
import { readGate } from './session'

export type InspectionRequest = Target & { trigger: HTMLButtonElement }
type Display = { body?: ReactNode; error?: string; checking?: boolean }

export default function InspectionDialog({ base, target, onReturn }: {
  base: LoadedCampaign; target: InspectionRequest; onReturn: (accepted?: LoadedCampaign, obsolete?: boolean) => void
}) {
  const [display, show] = useState<Display>({})
  const [begin] = useState(readGate)
  const [attempt, retry] = useState(0)
  const accepted = useRef(base)
  const obsolete = useRef(false)
  const closing = useRef(false)
  const back = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    function dismiss() {
      closing.current = true
      begin()
      onReturn(obsolete.current || accepted.current.token === base.token ? undefined : accepted.current, obsolete.current)
    }
    window.addEventListener('popstate', dismiss)
    return () => { window.removeEventListener('popstate', dismiss); begin() }
  }, [base, begin, onReturn])

  useEffect(() => {
    let withdrawn = false
    async function check(explicit = false) {
      const current = begin()
      try {
        const [loaded, session, { default: Result }] = await Promise.all([
          campaigns.load(base.campaign.id), import('../inspection/session'), import('../inspection/Result'),
        ])
        if (!current()) return
        if (loaded.status === 'error') {
          if (loaded.code === 'not-found') obsolete.current = true
          throw Error(loaded.message)
        }
        const fresh = loaded.value
        const update = session.changed(accepted.current, fresh, target)
        const freshEvent = session.findEvent(fresh.campaign, target)?.event
        const previous = session.findEvent(accepted.current.campaign, target)?.event
        obsolete.current = !freshEvent || freshEvent.revision !== previous?.revision || freshEvent.utS !== previous.utS
        if (update && !explicit) throw Error(update)
        const point = await session.inspect(fresh, target)
        if (!current()) return
        if (withdrawn) throw Error('This event is available again. Retry to review the saved plan.')
        obsolete.current = false
        accepted.current = fresh
        // Keep the map and its camera mounted across a successful focus check.
        show({ body: <Result key={fresh.token} point={point} /> })
      } catch (error) {
        if (!current()) return
        withdrawn = true
        show({ error: error instanceof Error && !(error instanceof TypeError) ? error.message
          : 'Cannot open this inspection. Check browser access and reload the planner if retrying fails.' })
      }
    }
    function refresh() {
      if (closing.current) return
      show(previous => previous.error ? previous : { ...previous, checking: true })
      void check()
    }
    function visible() { if (document.visibilityState === 'visible') refresh() }
    const stop = observeCampaigns(refresh)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('pageshow', refresh)
    void check(attempt > 0)
    return () => {
      begin()
      stop()
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('pageshow', refresh)
    }
  }, [attempt, base, begin, target])

  function close() {
    if (closing.current) return
    closing.current = true
    begin()
    history.back()
  }

  return <Dialog open aria-labelledby="event-inspection-heading" ref={fitVisualViewport} onClose={close}
    transitionDuration={0} disableRestoreFocus maxWidth={false} slotProps={{ paper: {
      className: 'event-inspection', sx: {
        m: { xs: 0, sm: 2 }, width: 'min(1180px, 100%)', maxWidth: '100%', maxHeight: { xs: '100%', sm: 'calc(100% - 32px)' },
        height: { xs: '100%', sm: 'auto' }, borderRadius: { xs: 0, sm: 3 }, overflow: 'hidden',
      },
    } }}>
    <div className="inspection-bar">
      <Button ref={back} autoFocus onClick={close} startIcon={<ArrowBackRounded />} sx={{ minHeight: 44 }}>Return to Timeline</Button>
      <h2 id="event-inspection-heading">Signals at event time</h2>
    </div>
    {(!display.body && !display.error || display.checking) && <p className="inspection-message" role="status"
      style={display.body ? { position: 'absolute', top: '45%' } : undefined}>Verifying the event and attached plan…</p>}
    {display.error && !display.checking && <div className="inspection-message">
      <p role="alert">{display.error}</p>
      <Button variant="outlined" sx={{ minHeight: 44 }} onClick={() => {
        back.current?.focus()
        show({})
        retry(n => n + 1)
      }}>Retry</Button>
    </div>}
    {display.body && <div className="inspection-scroll" style={{ visibility: display.checking ? 'hidden' : undefined }}>{display.body}</div>}
  </Dialog>
}
