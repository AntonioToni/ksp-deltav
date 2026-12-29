import { createContext, useContext, useSyncExternalStore } from 'react'
import { resolveRoute } from '../build/plannerRoutes'
import type { PlanetPack } from '../types/planner'
import type { PlanningStore } from '../planning/store'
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
  trigger: HTMLElement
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
// an opaque key. In particular no query, plan data or DOM node is serialized.
export function createBodyNavigation(pack: PlanetPack, store: PlanningStore, session: number) {
  const entries = new Map<string, Entry>()
  const listeners = new Set<() => void>()
  let independent: BodyView | null = null
  let entry = empty
  let restore = 0
  let snapshot = { ...entry, restore }
  let traversing = false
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
    if (traversing || store.getSession() !== session) return
    if (!key || push) {
      key = crypto.getRandomValues(new Uint32Array(4)).join('-')
      offset = next.depth
      const state = { ...history.state, kspBodyView: key, kspBodyOffset: offset }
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

  function navigate() {
    traversing = false
    const route = current()
    const previous = entry.target
    const saved = entries.get(marker())
    const step = history.state?.kspBodyOffset
    // Reload or a session change can expire a whole same-URL excursion.
    // On backward traversal skip its remaining dead steps in one go.
    if (!saved && marker() && Number.isInteger(step) && step > 0 && step < offset
      && step <= limit && step < history.length) {
      offset = 0
      traversing = true
      history.go(-step)
      return
    }
    offset = step ?? 0
    // Never resurrect a detached workspace or a trigger from a previous mount.
    const valid = saved?.target ? saved.target.host === route && saved.target.trigger.isConnected
      && saved.target.trigger.dataset.bodyInfoId === saved.target.id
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
        const button = previous.trigger
        const fallback = document.querySelector<HTMLElement>('nav [aria-current="page"], #map-plans')
        if (button.isConnected && button.getClientRects().length && button.dataset.bodyInfoId === previous.id) button.focus({ preventScroll: true })
        else fallback?.focus({ preventScroll: true })
      })
    }
    for (const [id, item] of entries) {
      if (item.target && item.target.host !== route) entries.delete(id)
    }
  }

  function traverse(steps: number) {
    if (traversing || key !== marker()) return
    if (steps >= history.length) {
      // A browser can prune early entries. Keep the current host usable.
      if (key) entries.delete(key)
      history.replaceState({ ...history.state, kspBodyView: undefined, kspBodyOffset: undefined }, '')
      navigate()
      return
    }
    traversing = true
    history.go(-steps)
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
    open(id: string, trigger: HTMLElement, button: string) {
      const host = current()
      if (entry.target || (host !== 'signals' && host !== 'network' && host !== 'mission')) return
      write({ ...empty, target: { host, id, trigger, button }, depth: 1 }, true)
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
