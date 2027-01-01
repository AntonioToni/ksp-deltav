import { useCallback, useLayoutEffect, useState } from 'react'
import { guardTraversal } from '../../app/navigation'
import { resolveRoute } from '../../build/plannerRoutes'

// The ordinary Signals route unmounts on a workspace change. Only protect
// local edits and playback here. Authored fields already live in the store.
export function useSignalLeaveGuard(reason: string | undefined) {
  const [proposal, preview] = useState(false)
  useLayoutEffect(() => {
    if (!reason && !proposal) return
    function stay() {
      window.alert(reason ?? 'Close the relay preview or continue to the editor before opening Timeline.')
      return false
    }
    // A right-click preview already consumes outside clicks. Keep 18F's
    // normal dismissal elsewhere, including Back to the map it came from.
    const release = guardTraversal(() => !reason && resolveRoute(location.pathname) !== 'timeline' || stay())
    function click(event: MouseEvent) {
      if (!(event.target instanceof Element) || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const link = event.target.closest('a')
      if (!link || link.target || link.download || link.pathname === location.pathname) return
      event.preventDefault()
      event.stopPropagation()
      stay()
    }
    function before(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    if (reason) {
      document.addEventListener('click', click, true)
      window.addEventListener('beforeunload', before)
    }
    return () => {
      release()
      document.removeEventListener('click', click, true)
      window.removeEventListener('beforeunload', before)
    }
  }, [proposal, reason])
  return useCallback(() => {
    preview(true)
    return () => preview(false)
  }, [])
}
