import { describe, expect, it, vi } from 'vitest'
import { resolveDeploymentContext } from '../build/deployment'
import { ordinaryLaunch, preference } from './eligibility'

const root = 'https://planner.example/'
const key = 'ksp-deltav:welcome:v2'
const denied = (): never => { throw new Error('Storage unavailable') }

function memory() {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (name: string) => values.get(name) ?? null,
    setItem: vi.fn((name: string, value: string) => { values.set(name, value) }),
  }
}

describe('welcome intent, before any URL normalization', () => {
  it.each(['', 'index.html'])('accepts ordinary %s', path => {
    expect(ordinaryLaunch(root + path, '/')).toBe(true)
  })

  it.each(['?', '#', '?from=manual', 'index.html#', '#plan=broken', '#body=', 'signals', 'network',
    'timeline', 'bodies', 'commnet', 'missing', 'index.html?redirect=1'])('defers %s', path => {
    expect(ordinaryLaunch(root + path, '/')).toBe(false)
  })
})

describe('deployment-scoped welcome preference', () => {
  it('records only the successful presentation and reuses it across patches and plan changes', () => {
    const local = memory()
    const session = memory()
    const visit = () => preference(key, [() => local, () => session])
    expect(visit().eligible()).toBe(true)
    expect(local.setItem).not.toHaveBeenCalled()
    visit().record()
    visit().record()
    expect(visit().eligible()).toBe(false)
    expect(local.setItem.mock.calls).toEqual([[key, '1']])
    expect(session.setItem).not.toHaveBeenCalled()
    const preview = resolveDeploymentContext({ previewPRNumber: '24' })
    expect(preference(preview.storagePrefix + key, [() => local]).eligible()).toBe(true)
  })

  it('respects presence, even an empty value, in either store', () => {
    const local = memory()
    const tab = memory()
    const marker = preference(key, [() => local, () => tab])
    tab.values.set(key, '')
    expect(marker.eligible()).toBe(false)
    expect(preference(key, [denied, () => tab]).eligible()).toBe(false)
    tab.values.delete(key)
    local.values.set(key, '')
    expect(marker.eligible()).toBe(false)
  })

  it.each(['quota', 'read', 'getter'])('uses a surviving tab after %s denial', failure => {
    const tab = memory()
    const local = memory()
    if (failure === 'read') local.getItem = denied
    local.setItem.mockImplementation(denied)
    const marker = preference(key, [failure === 'getter' ? denied : () => local, () => tab])
    expect(marker.eligible()).toBe(true)
    marker.record()
    expect(tab.setItem.mock.calls).toEqual([[key, '1']])
    expect(marker.eligible()).toBe(false)
  })

  it('declines automatic entry with neither store and tolerates later eviction', () => {
    const marker = preference(key, [denied, denied])
    expect(marker.eligible()).toBe(false)
    expect(marker.record).not.toThrow()
    const local = memory()
    const stored = preference(key, [() => local])
    stored.record()
    local.values.delete(key)
    expect(stored.eligible()).toBe(true)
  })
})
