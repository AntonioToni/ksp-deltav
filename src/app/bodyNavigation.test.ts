import { afterEach, expect, it, vi } from 'vitest'
import { stockPack } from '../data/stock'
import { defaultMission } from '../planning/state'
import { createPlanningStore } from '../planning/store'
import { createBodyNavigation, type BodyView } from './bodyNavigation'

function browser(path: string) {
  const events = new EventTarget()
  const url = new URL(path, 'https://example.test')
  const history = {
    length: 1,
    state: { unrelated: 5, kspReceipt: 'pending' } as Record<string, unknown>,
    replaceState(state: Record<string, unknown>) { this.state = state },
    pushState(state: Record<string, unknown>, _: string, next: string) {
      this.state = state
      this.length++
      url.href = new URL(next, url).href
    },
    go: vi.fn(),
  }
  vi.stubGlobal('history', history)
  vi.stubGlobal('location', url)
  vi.stubGlobal('window', events)
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('requestAnimationFrame', vi.fn())
  const store = createPlanningStore({ mission: defaultMission(stockPack, true) })
  const nav = createBodyNavigation(stockPack, store, store.getSession())
  return { store, nav, events, history, url }
}

const view: BodyView = {
  id: 'stock:duna', query: '', expanded: ['stock:kerbol'], pane: 'reader',
  treeTop: 1, hitsTop: 2, readerTop: 3,
}
afterEach(() => vi.unstubAllGlobals())

it('keeps transient values in memory, merges unrelated state and ignores stale callbacks', () => {
  const { store, nav, events, history, url } = browser('/bodies?sample#notes')
  const stop = nav.listen()
  nav.initialize(() => view)
  const first = history.state
  nav.change({ query: 'private', treeTop: 99 })
  nav.change({ expanded: [] })
  expect(history.state).toBe(first)
  nav.change({ id: 'stock:ike' }, true)
  expect(history.length).toBe(2)
  expect(JSON.stringify(history.state)).not.toMatch(/private|kerbol|ike|stock/)
  expect(url.href).toBe('https://example.test/bodies?sample#notes')
  history.state = first
  events.dispatchEvent(new Event('popstate'))
  expect(nav.getSnapshot().view).toEqual({ ...view, query: 'private', expanded: [], treeTop: 99 })
  stop()
  const snapshot = nav.getSnapshot()
  store.replace(store.getState())
  nav.change({ query: 'later' }, true)
  events.dispatchEvent(new Event('popstate'))
  expect(nav.getSnapshot()).toBe(snapshot)
  expect(history.length).toBe(2)
})

it('preserves the original receipt, strips the shared fragment and bounds the return distance', () => {
  const { nav, history, url } = browser('/signals?mode=1#plan=private')
  const stop = nav.listen()
  const original = history.state
  nav.open('stock:duna', {} as HTMLElement, 'test')
  expect(url.href).toBe('https://example.test/signals?mode=1')
  expect(history.state).not.toHaveProperty('kspReceipt')
  expect(history.state.unrelated).toBe(5)
  expect(original.kspReceipt).toBe('pending')
  nav.full(view)
  expect(history.length).toBe(2)
  for (let i = 0; i < 100; i++) nav.change({ id: i % 2 ? 'stock:ike' : 'stock:duna' }, true)
  expect(history.length).toBe(33)
  expect(nav.getSnapshot().view?.id).toBe('stock:ike')
  nav.close()
  nav.close()
  expect(history.go).toHaveBeenCalledExactlyOnceWith(-32)
  stop()
})

it('recovers the host if the browser prunes its history', () => {
  const { nav, history } = browser('/signals')
  nav.open('stock:duna', {} as HTMLElement, 'test')
  history.length = 1
  nav.close()
  expect(nav.getTarget()).toBeNull()
  expect(history.go).not.toHaveBeenCalled()
  expect(history.state.unrelated).toBe(5)
})

function liveTrigger(id = 'stock:duna') {
  return { isConnected: true, dataset: { bodyInfoId: id }, getClientRects: () => [{}] } as unknown as HTMLElement
}

it('leaves the new session history alone when old modal callbacks arrive', () => {
  const { nav, store, history } = browser('/signals')
  nav.open('stock:duna', liveTrigger(), 'info')
  nav.full(view)
  nav.change({ id: 'stock:ike' }, true)
  const before = history.state
  store.replace(store.getState())
  nav.close()
  expect(history.go).not.toHaveBeenCalled()
  expect(history.state).toBe(before)
})

it('crosses expired intermediate steps on the first Back after reload', () => {
  const { nav, store, history, events } = browser('/bodies?source=review')
  nav.initialize(() => view)
  const base = history.state
  nav.change({ id: 'stock:ike' }, true)
  nav.change({ id: 'stock:duna' }, true)
  const previous = history.state
  nav.change({ id: 'stock:ike', query: 'private' }, true)
  const reloaded = createBodyNavigation(stockPack, store, store.getSession())
  const stop = reloaded.listen()
  reloaded.initialize(stale => ({ ...view, id: null, unavailable: stale }))
  expect(reloaded.getSnapshot().view?.unavailable).toBe(true)
  history.state = previous
  events.dispatchEvent(new Event('popstate'))
  expect(history.go).toHaveBeenCalledExactlyOnceWith(-2)
  history.state = base
  events.dispatchEvent(new Event('popstate'))
  expect(history.go).toHaveBeenCalledTimes(1)
  stop()
})

it('discards all invalid endpoint history even if the original body is selected again', () => {
  const { nav, history, events } = browser('/signals')
  const stop = nav.listen()
  const trigger = liveTrigger()
  const host = history.state
  nav.open('stock:duna', trigger, 'info')
  nav.full(view)
  const summary = history.state
  nav.change({ id: 'stock:ike' }, true)
  const nested = history.state
  function visit(state: Record<string, unknown>) {
    history.state = state
    events.dispatchEvent(new Event('popstate'))
  }
  visit(host)
  trigger.dataset.bodyInfoId = 'stock:jool'
  visit(summary)
  expect(nav.getTarget()).toBeNull()
  trigger.dataset.bodyInfoId = 'stock:duna'
  visit(nested)
  expect(nav.getTarget()).toBeNull()
  expect(nav.getSnapshot().view).toBeNull()
  stop()
})

it('recovers when a pruned traversal never dispatches popstate', () => {
  vi.useFakeTimers()
  try {
    const { nav, history, events } = browser('/signals?source=review')
    const stop = nav.listen()
    nav.open('stock:duna', liveTrigger(), 'info')
    nav.full(view)
    const previous = history.state
    nav.change({ id: 'stock:ike' }, true)
    nav.close()
    nav.close()
    expect(history.go).toHaveBeenCalledExactlyOnceWith(-2)
    // Browser accepted the call but never traversed, so no popstate.
    vi.runAllTimers()
    expect(nav.getTarget()).toBeNull()
    expect(history.state.unrelated).toBe(5)
    history.state = previous
    events.dispatchEvent(new Event('popstate'))
    expect(nav.getTarget()).toBeNull()
    nav.open('stock:duna', liveTrigger(), 'new-info')
    expect(nav.getTarget()?.button).toBe('new-info')
    nav.close()
    stop()
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

it('recovers the host when browser history traversal is refused', () => {
  const { nav, history } = browser('/signals')
  nav.open('stock:duna', liveTrigger(), 'info')
  const denied = () => { throw new DOMException('Denied', 'SecurityError') }
  history.go.mockImplementationOnce(denied)
  history.replaceState = denied
  nav.close()
  expect(nav.getTarget()).toBeNull()
  expect(history.state.unrelated).toBe(5)
})

it('evicts old records after 80 snapshots and does not jump into a different history trail', () => {
  const { nav, history, events, url } = browser('/bodies')
  const stop = nav.listen()
  const visit = (state: Record<string, unknown>) => {
    history.state = state
    events.dispatchEvent(new Event('popstate'))
  }
  nav.initialize(() => view)
  nav.change({ id: 'stock:ike', query: 'first' }, true)
  const oldest = history.state
  for (let i = 0; i < 80; i++) {
    url.pathname = '/signals'
    visit({})
    url.pathname = '/bodies'
    visit({})
    nav.initialize(() => view)
    nav.change({ query: String(i) })
  }
  const last = history.state
  nav.change({ id: 'stock:ike' }, true)
  nav.change({ id: 'stock:duna' }, true)
  visit(oldest)
  expect(history.go).not.toHaveBeenCalled()
  expect(nav.getSnapshot().view).toBeNull()
  visit(last)
  expect(nav.getSnapshot().view?.query).toBe('79')
  stop()
})

it('does not let a second activation or an old dismissal escape the host', () => {
  const { nav, history, events } = browser('/signals')
  const stop = nav.listen()
  const host = history.state
  const info = liveTrigger()
  nav.open('stock:duna', info, 'info')
  nav.open('stock:duna', info, 'info')
  expect(history.length).toBe(2)
  history.state = host
  nav.close()
  events.dispatchEvent(new Event('popstate'))
  nav.close()
  expect(history.go).not.toHaveBeenCalled()
  expect(nav.getTarget()).toBeNull()
  stop()
})
