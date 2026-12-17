import { useCallback, useLayoutEffect, useMemo, useState, useSyncExternalStore, type SetStateAction } from 'react'
import type { PlanningSlice, PlanningStore, Slice } from './store'

type FieldSetters<T> = { [K in keyof T]: (value: SetStateAction<T[K]>) => void }

function changeField<T, K extends keyof T>(previous: T, field: K, action: SetStateAction<T[K]>): T {
  const current = previous[field]
  const next = typeof action === 'function' ? (action as (value: typeof current) => typeof current)(current) : action
  return Object.is(next, current) ? previous : { ...previous, [field]: next }
}

export function usePlanningSlice<K extends PlanningSlice>(store: PlanningStore, key: K, initialize: () => Slice<K>, publish = true) {
  const value = useSyncExternalStore(store.subscribe, () => store.getState()[key])
  const [seed] = useState(() => store.getState()[key] ?? initialize())
  const session = store.getSession()
  const update = useCallback((change: (previous: Slice<K>) => Slice<K>, urgency: 'edit' | 'commit' = key === 'mission' ? 'commit' : 'edit') => {
    if (store.getSession() === session) store.change(key, change, seed, urgency)
  }, [store, key, seed, session])

  // First visits publish the seed once. A previously restored slice always wins.
  useLayoutEffect(() => {
    if (publish && store.getSession() === session) store.visit(key, seed)
  }, [store, session, publish, key, seed])

  const fields = useMemo(() => {
    function setter<F extends keyof Slice<K>>(field: F) {
      return (action: SetStateAction<Slice<K>[F]>) => update(previous => changeField<Slice<K>, F>(previous, field, action),
        field === 'redundancy' ? 'edit' : undefined)
    }
    return Object.fromEntries((Object.keys(seed) as (keyof Slice<K>)[]).map(field => [field, setter(field)])) as FieldSetters<Slice<K>>
  }, [seed, update])

  return [value ?? seed, fields, update] as const
}
