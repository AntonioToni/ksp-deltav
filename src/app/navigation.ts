import { useLayoutEffect, useSyncExternalStore, type MouseEvent } from 'react'
import { resolveRoute, routes, type Route } from '../build/plannerRoutes'
import { deployment } from '../build/runtime'
import { syncPlannerMetadata } from '../build/syncPlannerMetadata'
import { planPrefix } from '../planning/planTransport'

const changed = 'ksp:navigate'
// A browser traversal changes location before subscribers run. A pending
// form must be able to decline it before React unmounts the workspace.
interface Guard {
  url: string
  index: number
  returning: boolean
  sameUrl: boolean
  allow: () => boolean
  stayed?: () => void
}

let guard: Guard | undefined
const snapshot = () => guard?.url ?? location.href
export const currentRoute = () => resolveRoute(new URL(snapshot()).pathname)

// Older browsers without the Navigation API only need an index for app
// entries. A Bodies excursion already records its distance from its host.
function position(): number {
  const index = window.navigation?.currentEntry?.index
  if (index !== undefined) return index
  const { kspRouteIndex, kspBodyOffset } = history.state ?? {}
  return (Number.isSafeInteger(kspRouteIndex) ? kspRouteIndex : 0)
    + (Number.isSafeInteger(kspBodyOffset) ? kspBodyOffset : 0)
}

export function guardTraversal(allow: () => boolean, stayed?: () => void, sameUrl = false) {
  const entry = { url: location.href, index: position(), returning: false, allow, stayed, sameUrl }
  guard = entry
  return () => { if (entry === guard) guard = undefined }
}

function subscribe(update: () => void) {
  function traverse(event: PopStateEvent) {
    if (guard) {
      const distance = guard.index - position()
      if (guard.returning && !distance && location.href === guard.url) {
        event.stopImmediatePropagation()
        guard.returning = false
        guard.stayed?.()
        return
      }
      if (!guard.sameUrl && location.href === guard.url) guard.index = position()
      else if (guard.returning || !guard.allow()) {
        // Revisit the original entry, preserving both its state and the
        // Forward branch. Neither leg should reach other workspace listeners.
        event.stopImmediatePropagation()
        if (distance) {
          guard.returning = true
          history.go(distance)
        }
        return
      } else guard = undefined
    }
    update()
  }
  function hash(event: HashChangeEvent) {
    if (guard?.returning) event.stopImmediatePropagation()
    else update()
  }
  window.addEventListener(changed, update)
  window.addEventListener('popstate', traverse, true)
  window.addEventListener('hashchange', hash, true)
  return () => {
    window.removeEventListener(changed, update)
    window.removeEventListener('popstate', traverse, true)
    window.removeEventListener('hashchange', hash, true)
  }
}

export function useNavigation() {
  const url = new URL(useSyncExternalStore(subscribe, snapshot))
  const route = resolveRoute(url.pathname)
  // Never duplicate a shared plan (including one still being saved) on a new entry.
  const bodyLink = route === 'bodies' && url.hash.startsWith('#body=')
  const suffix = url.search + (bodyLink || url.hash.startsWith(planPrefix) ? '' : url.hash)
  useLayoutEffect(() => {
    if (route) syncPlannerMetadata(document, route, deployment.isPreview)
  }, [route])
  return { route, suffix }
}

export function routeLink(id: Route, suffix: string) {
  return {
    href: routes[id].path + suffix,
    onClick(event: MouseEvent<HTMLAnchorElement>) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey
        || event.altKey || event.currentTarget.target || event.currentTarget.hasAttribute('download')) return
      event.preventDefault()
      if (currentRoute() === id) return
      const state = id === 'commnet' ? { kspCommnetEntry: true } : null
      history.pushState(window.navigation?.currentEntry ? state : { ...state, kspRouteIndex: position() + 1 },
        '', event.currentTarget.href)
      window.dispatchEvent(new Event(changed))
    },
  }
}

// A review is a same-URL entry. Back closes it, Forward never recreates
// a stale selection. Only a deliberate View replaces the entry with Timeline.
export function enterAttachment() {
  history.pushState({ kspRouteIndex: position() + 1 }, '')
}

// Only the kind of entry survives Back or a reload. The event, plan and
// camera live exclusively in the mounted Timeline.
export function enterSignalInspection() {
  history.pushState({ kspRouteIndex: position() + 1, kspSignalInspection: true }, '')
}

export function viewTimeline(suffix: string) {
  history.replaceState(history.state, '', routes.timeline.path + suffix)
  window.dispatchEvent(new Event(changed))
}

export function closeCommnet() {
  if (currentRoute() !== 'commnet') return
  if (history.state?.kspCommnetEntry && history.length > 1) history.back()
  else {
    history.replaceState(history.state, '', '/' + location.search + location.hash)
    window.dispatchEvent(new Event(changed))
  }
}

// Replace the share entry itself. The lifecycle's atomic replacement reads
// this URL on mount, with no intermediate visit that could seed stale inputs.
export function routeAcceptedPlan(sections: readonly string[], receipt?: string) {
  const id = sections.includes('mission') ? 'mission' : sections.includes('relay') ? 'network' : 'signals'
  history.replaceState({ ...history.state, kspCommnetEntry: false, kspRelayTab: undefined, kspReceipt: receipt },
    '', routes[id].path + location.search + location.hash)
}

export function removePlanHash(input: string) {
  if (input !== location.hash) return
  history.replaceState({ ...history.state, kspReceipt: undefined }, '', location.pathname + location.search)
  window.dispatchEvent(new Event(changed))
}
