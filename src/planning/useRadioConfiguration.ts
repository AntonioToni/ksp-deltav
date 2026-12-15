import { useMemo } from 'react'
import type { PlanetarySystem } from '../data/planetarySystem'
import { deriveRadioConfiguration } from './radioConfiguration'
import { defaultRadio } from './state'
import type { PlanningStore } from './store'
import { usePlanningSlice } from './usePlanningSlice'

/** Only a planner visit publishes missing defaults. Observation alone leaves the store untouched. */
export function useRadioConfiguration(store: PlanningStore, system: PlanetarySystem, mode: 'observe' | 'visit') {
  const [draft, fields] = usePlanningSlice(store, 'radio', () => defaultRadio(system.pack.id), mode === 'visit')
  const effective = useMemo(() => deriveRadioConfiguration(draft, system), [draft, system])
  return { draft, fields, effective }
}

export type RadioConfiguration = ReturnType<typeof useRadioConfiguration>
