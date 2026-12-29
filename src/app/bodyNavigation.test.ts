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
