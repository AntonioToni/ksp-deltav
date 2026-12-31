import { createContext, useContext, useSyncExternalStore } from 'react'
import { resolveRoute } from '../build/plannerRoutes'
import type { PlanetPack } from '../types/planner'
import type { PlanningStore } from '../planning/store'
import type { Bounds } from '../components/contextActions/geometry'
import { planPrefix } from '../planning/planTransport'

export interface BodyView {
  id: string | null
  query: string
  pane: 'list' | 'reader'
  expanded: string[]
  treeTop: number
  hitsTop: number
  readerTop: number
  focus?: string
  hitId?: string
  disclosures?: string[]
  unavailable?: boolean
  notice?: string
}

type Host = 'signals' | 'mission' | 'network'
export interface BodyTarget {
  host: Host
  id: string
  trigger: WeakRef<HTMLElement | SVGGElement>
  source?: {
    anchor: Bounds
    subject: Bounds
    panel: Bounds
    key: string
    marker: WeakRef<SVGGElement>
    map: WeakRef<SVGSVGElement>
  }
  button: string
}

interface Entry {
  target: BodyTarget | null
  view: BodyView | null
  openedList: boolean
  depth: number
}

const empty: Entry = { target: null, view: null, openedList: false, depth: 0 }
const current = () => resolveRoute(location.pathname)
const marker = () => history.state?.kspBodyView

// Owned by one shell, store session and exact pack object. History gets only
// opaque keys and a bounded distance. In particular no query, plan data or DOM node is serialized.
export function createBodyNavigation(pack: PlanetPack, store: PlanningStore, session: number) {
  const entries = new Map<string, Entry>()
  const listeners = new Set<() => void>()
  let independent: BodyView | null = null
  let entry = empty
  let restore = 0
  let snapshot = { ...entry, restore }
  let pending: ReturnType<typeof setTimeout> | undefined
  let predecessor: string | undefined = history.state?.kspBodyPrevious
  let focusFrame = 0
  let key: string | undefined
  let offset = history.state?.kspBodyOffset ?? 0
  // Leave room for the original host in Chromium's finite history. Replace
  // the deepest entry on unusually long browsing excursions.
  const limit = 32

  function publish() {
    snapshot = { ...entry, restore }
    listeners.forEach(listener => listener())
  }

  function write(next: Entry, push = false) {
    if (pending !== undefined || store.getSession() !== session) return
    if (!key || push) {
      key = crypto.getRandomValues(new Uint32Array(4)).join('-')
      // Reinitializing after reload must retain the previous marker and distance.
      if (push) {
        predecessor = marker()
        offset = next.depth
      }
      const state = { ...history.state, kspBodyView: key, kspBodyPrevious: predecessor, kspBodyOffset: offset }
      if (push) {
        delete state.kspReceipt
        const hash = location.hash
        const suffix = hash.startsWith(planPrefix) || hash.startsWith('#body=') ? '' : hash
        history.pushState(state, '', location.pathname + location.search + suffix)
      } else history.replaceState(state, '')
    }
    entry = next
    if (!entry.target) independent = next.view
    entries.set(key, entry)
    if (entries.size > 80) entries.delete(entries.keys().next().value!)
    publish()
  }

  function cancelTraversal() {
    clearTimeout(pending)
    pending = undefined
  }

  function go(steps: number, interrupted: () => void) {
    // history.length includes Forward entries. Going past a pruned entry can
    // silently do nothing, with no popstate to release the modal or its guard.
    const from = marker()
    function recover() {
      cancelTraversal()
      if (store.getSession() === session && marker() === from) interrupted()
    }
    if (steps >= history.length) return recover()
    pending = setTimeout(recover, 1000)
    try {
      history.go(-steps)
    } catch {
      recover()
    }
  }

  function visibleTrigger(target: BodyTarget) {
    const button = target.trigger.deref()
    const source = target.source
    if (source) {
      const marker = source.marker.deref()
      if (!marker?.isConnected || marker.dataset.actionKey !== source.key ||
        marker.ownerSVGElement !== source.map.deref() || !marker.getClientRects().length ||
        (marker.dataset.signalMapBody && marker.dataset.signalMapBody !== target.id)) return
      return button?.isConnected && button.getBoundingClientRect().width ? button : marker
    }
    return button?.isConnected && button.dataset.bodyInfoId === target.id && button.getClientRects().length
      ? button : undefined
  }

  function navigate() {
    cancelTraversal()
    const route = current()
    const previous = entry.target
    const saved = entries.get(marker())
    const step = history.state?.kspBodyOffset
    // Reload or a session change can expire a whole same-URL excursion.
    // On backward traversal skip its remaining dead steps in one go.
    if (!saved && marker() && marker() === predecessor && Number.isInteger(step)
      && step > 0 && step === offset - 1 && step < limit) {
      offset = 0
      go(step, navigate)
      return
    }
    offset = step ?? 0
    predecessor = history.state?.kspBodyPrevious
    // A compact layout can hide a mounted control. Keep an active reader
    // usable, but never reopen a closed one on a different or hidden opener.
    const valid = saved?.target
      ? saved.target.host === route && (saved.target === previous || visibleTrigger(saved.target))
      : saved && route === 'bodies'
    key = valid ? marker() : undefined
    entry = valid && saved ? saved : empty
    if (entry.view && !entry.target) independent = entry.view
    restore++
    publish()
    cancelAnimationFrame(focusFrame)
    if (previous && !entry.target && route === previous.host) {
      focusFrame = requestAnimationFrame(() => {
        if (entry.target || current() !== previous.host) return
        const focused = document.activeElement
        if (previous.source && focused && focused !== document.body && focused.isConnected &&
          focused.getClientRects().length && !focused.closest('[inert], [aria-hidden="true"]')) return
        const destination = [visibleTrigger(previous), previous.source?.map.deref(),
          document.querySelector<HTMLElement>('nav [aria-current="page"]')]
          .find(el => el?.isConnected && el.getClientRects().length && !el.closest('[hidden],[inert],[aria-hidden="true"]')
            && getComputedStyle(el).visibility === 'visible')
        if (!destination) return
        // Map keyboard navigation normally pans toward the focused node.
        if (previous.source) destination.dataset.actionReturn = ''
        destination.focus({ preventScroll: true })
        delete destination.dataset.actionReturn
      })
    }
    for (const [id, item] of entries) {
      if (item.target && (item.target.host !== route || (!valid && item.target === saved?.target))) entries.delete(id)
    }
  }

  function traverse(steps: number) {
    if (pending !== undefined || key !== marker() || store.getSession() !== session) return
    go(steps, () => {
      if (entry.openedList && steps === 1 && entry.view) {
        restore++
        write({ ...entry, openedList: false, view: { ...entry.view, pane: 'reader', focus: 'find' } })
        return
      }
      for (const [id, item] of entries) {
        if (item.target === entry.target) entries.delete(id)
      }
      try {
        history.replaceState({ ...history.state, kspBodyView: undefined, kspBodyOffset: undefined, kspBodyPrevious: undefined }, '')
      } catch {
        // A browser refusing traversal can also deny writes. Release the host
        // even if we cannot remove its expired marker.
      }
      navigate()
    })
  }

  return {
    name: (id: string) => pack.bodies.find(body => body.id === id)?.name,
    subscribe(callback: () => void) {
      listeners.add(callback)
      return () => { listeners.delete(callback) }
    },
    getSnapshot: () => snapshot,
    getTarget: () => entry.target,
    listen() {
      window.addEventListener('popstate', navigate)
      window.addEventListener('ksp:navigate', navigate)
      return () => {
        cancelTraversal()
        cancelAnimationFrame(focusFrame)
        window.removeEventListener('popstate', navigate)
        window.removeEventListener('ksp:navigate', navigate)
      }
    },
    initialize(initial: (stale: boolean) => BodyView) {
      if (entry.view || entry.target || current() !== 'bodies') return
      const explicit = location.hash.startsWith('#body=')
      const view = !explicit && !marker() && independent ? independent : initial(!!marker() && !explicit)
      write({ ...empty, view })
    },
    change(next: Partial<BodyView>, push = false) {
      if (!entry.view || key !== marker()) return
      const view = { ...entry.view, ...next }
      const advance = push && entry.depth < limit
      const openedList = push ? advance && next.pane === 'list' && next.id === undefined : entry.openedList
      write({ ...entry, view, openedList, depth: entry.depth + Number(advance) }, advance)
    },
    open(id: string, trigger: HTMLElement | SVGGElement, button: string, source?: BodyTarget['source']) {
      const host = current()
      if (entry.target || (host !== 'signals' && host !== 'network' && host !== 'mission')) return
      write({ ...empty, target: { host, id, trigger: new WeakRef(trigger), button, source }, depth: 1 }, true)
    },
    full(view: BodyView) {
      if (!entry.target || entry.view || key !== marker()) return
      restore++
      write({ ...entry, view })
    },
    back() {
      if (entry.openedList) traverse(1)
      else if (entry.view) {
        restore++
        write({ ...entry, view: { ...entry.view, pane: 'reader', focus: 'find' } })
      }
    },
    close() {
      if (entry.target) traverse(entry.depth)
    },
  }
}

export const BodyNavigationContext = createContext<ReturnType<typeof createBodyNavigation> | null>(null)
const idle = () => () => {}
const closed = () => null

export function useBodyTarget() {
  const nav = useContext(BodyNavigationContext)
  return useSyncExternalStore(nav?.subscribe ?? idle, nav?.getTarget ?? closed)
}

export function useBodyContextOpen() {
  return !!useBodyTarget()
}
