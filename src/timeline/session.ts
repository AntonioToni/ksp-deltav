import { useEffect, useRef, useState } from 'react'
import { appStorageKey } from '../build/runtime'
import { campaigns, observeCampaigns, type CampaignChange, type LoadedCampaign, type CampaignResult } from '../campaign'
import type { View, Rail } from './types'

export type Preferences = {
  compact?: View; wide?: View; rail: Rail; folded: boolean; collapsed: boolean
}
const key = appStorageKey('ksp-deltav:timeline-view')
const view = (v: unknown) => v === 'Agenda' || v === 'Timeline' || v === 'Checklist' ? v : undefined
export function preferences(value: unknown): Preferences {
  const x = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  return { compact: view(x.compact), wide: view(x.wide), folded: x.folded === true, collapsed: x.collapsed === true,
    rail: x.rail === 'narrow' || x.rail === 'wide' ? x.rail : 'default' }
}

export function readPreferences() {
  try { return preferences(JSON.parse(localStorage.getItem(key) ?? '{}')) }
  catch { return preferences(null) }
}
export function writePreferences(value: Preferences) {
  try { localStorage.setItem(key, JSON.stringify(preferences(value))) }
  catch { /* Presentation preferences are optional. */ }
}

export function useLeaveGuard(active: boolean) {
  useEffect(() => {
    if (!active) return
    const here = location.href
    const state = history.state
    const leave = () => window.confirm('Leave Timeline and discard unsaved changes?')
    function before(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    function click(e: MouseEvent) {
      if (!(e.target instanceof Element) || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = e.target.closest('a')
      if (e.target.closest('#map-plans') || (link && !link.target && !link.download && link.pathname !== location.pathname && !leave())) {
        e.preventDefault()
        e.stopPropagation()
        if (!link) window.alert('Save or cancel the Timeline draft before opening Plans.')
      }
    }
    function pop(e: PopStateEvent) {
      if (location.href !== here && !leave()) {
        e.stopImmediatePropagation()
        history.pushState(state, '', here)
      }
    }
    window.addEventListener('beforeunload', before)
    window.addEventListener('popstate', pop, true)
    document.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('beforeunload', before)
      window.removeEventListener('popstate', pop, true)
      document.removeEventListener('click', click, true)
    }
  }, [active])
}

// Keep pending reads independent of repository ordering. A save or later selection
// invalidates every older read, even when a notification arrives before resolution.
export function readGate() {
  let serial = 0
  return () => {
    const expected = ++serial
    return () => serial === expected
  }
}

export function useRecord(initial: LoadedCampaign, leave: () => void) {
  const [base, setBase] = useState(initial)
  const [latest, review] = useState<CampaignResult<LoadedCampaign>>()
  const [error, fail] = useState('')
  const [busy, working] = useState(false)
  const writing = useRef(false)
  const [begin] = useState(readGate)
  useEffect(() => {
    const check = async () => {
      if (writing.current) return
      const valid = begin()
      const result = await campaigns.load(base.campaign.id)
      if (valid()) review(result.status === 'ok' && result.value.token === base.token ? undefined : result)
    }
    const stop = observeCampaigns(check)
    void check()
    return () => { stop(); begin() }
  }, [base, begin])

  function accept(record: LoadedCampaign) {
    begin()
    setBase(record)
    review(undefined)
    fail('')
  }

  async function save(change: CampaignChange | 'delete') {
    if (writing.current || latest) return
    writing.current = true
    working(true)
    begin()
    try {
      const result = change === 'delete' ? await campaigns.delete(base) : await campaigns.update(base, change)
      if (result.status === 'ok') {
        if (result.value) accept(result.value)
        else leave()
        return result.value
      }
      fail(result.message)
      const fresh = await campaigns.load(base.campaign.id)
      if (fresh.status === 'error' || fresh.value.token !== base.token) review(fresh)
    } finally {
      working(false)
      writing.current = false
    }
  }
  return { base, latest, accept, error, fail, busy, save }
}
