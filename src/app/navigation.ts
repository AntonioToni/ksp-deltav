import { useLayoutEffect, useSyncExternalStore, type MouseEvent } from 'react'
import { resolveRoute, routes, type Route } from '../build/plannerRoutes'
import { deployment } from '../build/runtime'
import { syncPlannerMetadata } from '../build/syncPlannerMetadata'
import { planPrefix } from '../planning/planTransport'

const changed = 'ksp:navigate'
const current = () => resolveRoute(location.pathname)
// A browser traversal changes location before subscribers run. A pending
// form must be able to decline it before React unmounts the workspace.
let guard: { url: string; allow: () => boolean } | undefined
const snapshot = () => guard?.url ?? location.href

export function guardTraversal(allow: () => boolean) {
  const entry = { url: location.href, allow }
  guard = entry
  return () => { if (entry === guard) guard = undefined }
}

function subscribe(update: () => void) {
  function traverse(event: PopStateEvent) {
    if (guard && location.href !== guard.url) {
      if (!guard.allow()) {
        event.stopImmediatePropagation()
        return
      }
      guard = undefined
    }
    update()
  }
  window.addEventListener(changed, update)
  window.addEventListener('popstate', traverse, true)
  window.addEventListener('hashchange', update)
  return () => {
    window.removeEventListener(changed, update)
    window.removeEventListener('popstate', traverse, true)
    window.removeEventListener('hashchange', update)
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
      if (current() === id) return
      history.pushState(id === 'commnet' ? { kspCommnetEntry: true } : null, '', event.currentTarget.href)
      window.dispatchEvent(new Event(changed))
    },
  }
}

export function closeCommnet() {
  if (current() !== 'commnet') return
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
