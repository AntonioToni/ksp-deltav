import { advanceChecklists } from '../checklist/memory'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { guardTraversal } from '../app/navigation'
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

export function useLeaveGuard(active: boolean, stayed?: () => void) {
  useLayoutEffect(() => {
    if (!active) return
    const leave = () => window.confirm('Leave Timeline and discard unsaved changes?')
    function before(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    const release = guardTraversal(leave, stayed)
    function click(e: MouseEvent) {
      if (!(e.target instanceof Element) || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = e.target.closest('a')
      if (link && !link.target && !link.download && link.pathname !== location.pathname) {
        if (leave()) { release(); return }
        stayed?.()
      } else if (e.target.closest('#map-plans')) {
        window.alert('Save or cancel the Timeline draft before opening Plans.')
      } else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('beforeunload', before)
    document.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('beforeunload', before)
      release()
      document.removeEventListener('click', click, true)
    }
  }, [active, stayed])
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

export function useRecord(initial: LoadedCampaign, leave: () => void, inspecting = false) {
  const [base, setBase] = useState(initial)
  const [latest, review] = useState<CampaignResult<LoadedCampaign>>()
  const [error, fail] = useState('')
  const [busy, working] = useState(false)
  const writing = useRef(false)
  const [begin] = useState(readGate)
  useEffect(() => {
    // The inspection owns revalidation while its dialog is open. Resume
    // with an authoritative read when returning to the underlying view.
    if (inspecting) return
    const check = async () => {
      if (writing.current) return
      const valid = begin()
      const result = await campaigns.load(base.campaign.id)
      if (valid()) review(result.status === 'ok' && result.value.token === base.token ? undefined : result)
    }
    const stop = observeCampaigns(check)
    void check()
    return () => { stop(); begin() }
  }, [base, begin, inspecting])

  const accept = useCallback((record: LoadedCampaign) => {
    begin()
    setBase(record)
    review(undefined)
    fail('')
  }, [begin])

  async function save(change: CampaignChange | 'delete') {
    if (writing.current || latest) return
    writing.current = true
    working(true)
    begin()
    try {
      const result = change === 'delete' ? await campaigns.delete(base) : await campaigns.update(base, change)
      if (result.status === 'ok') {
        if (result.value) {
          advanceChecklists(base, result.value)
          accept(result.value)
        } else leave()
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
