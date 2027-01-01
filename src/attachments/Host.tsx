import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, Dialog, DialogActions, DialogTitle } from '@mui/material'
import { enterAttachment, viewTimeline } from '../app/navigation'
import WorkspaceBoundary from '../app/WorkspaceBoundary'
import type { PlanningStore } from '../planning/store'
import type { PlanetPack } from '../types/planner'
import { AttachmentContext, type Arrival, type Request } from './context'

const Review = lazy(() => import('./Review'))

// The shell owns only the transient entry. The repository and review UI load on demand.
export default function Host({ children, store, pack, suffix, workingBlocked, verifyWorking }: {
  children: ReactNode; store: PlanningStore; pack: PlanetPack; suffix: string; workingBlocked: boolean
  verifyWorking?: () => Promise<boolean>
}) {
  const [request, show] = useState<Request>()
  const [arrival, deliver] = useState<Arrival>()
  const trigger = useRef<HTMLElement | null>(null)
  const active = useRef(false)
  const open = useCallback((next: Request) => {
    if (active.current) return
    active.current = true
    trigger.current = document.activeElement as HTMLElement | null
    enterAttachment()
    show(next)
  }, [])
  const value = useMemo(() => ({ open, arrival, arrived: () => deliver(undefined) }), [open, arrival])
  useLayoutEffect(() => {
    if (!request) return
    const dismiss = () => {
      active.current = false
      show(undefined)
      const target = trigger.current
      requestAnimationFrame(() => {
        // Dismissal can finish before this frame. Respect a later focus choice.
        if (active.current || (document.activeElement && document.activeElement !== document.body)) return
        const destination = target?.isConnected && target !== document.body && target.getClientRects().length && !target.matches(':disabled')
          ? target : document.querySelector<HTMLElement>('.attached-entry') ?? document.querySelector<HTMLElement>('.campaign')
            ?? document.querySelector<HTMLElement>('nav a[aria-current=page]')
        destination?.focus({ preventScroll: true })
      })
    }
    window.addEventListener('popstate', dismiss)
    return () => window.removeEventListener('popstate', dismiss)
  }, [request])
  function view(next?: Arrival) {
    active.current = false
    deliver(next)
    show(undefined)
    viewTimeline(suffix)
  }
  const close = () => history.back()
  return <AttachmentContext.Provider value={value}>
    {children}
    {request && <WorkspaceBoundary onReturn={close}>
      <Suspense fallback={<Dialog open transitionDuration={0} aria-label="Opening plan review" onClose={close}>
        <DialogTitle>Opening plan review</DialogTitle>
        <DialogActions><Button onClick={close}>Cancel</Button></DialogActions>
      </Dialog>}>
        <Review {...{ request, store, pack, workingBlocked, verifyWorking, view, close }} />
      </Suspense>
    </WorkspaceBoundary>}
  </AttachmentContext.Provider>
}
