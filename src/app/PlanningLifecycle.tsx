import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import { deferWelcome, watchRestoration } from '../welcome/startup'
import { currentRoute } from './navigation'
import type { MissionMapView } from '../components/DeltaVMap'
import SavedPlansDialog from '../components/SavedPlansDialog'
import WorkingPlanNotice from '../components/WorkingPlanNotice'
import { paper as planPaper, planAction } from '../components/planPresentation'
import { planetPacks } from '../data/planetPacks'
import { stockPack } from '../data/stock'
import { observeWorkingPlan, readInstalledPacks } from '../planning/browserWorkingPlan'
import { defaultMission } from '../planning/state'
import { createPlanningStore, type PlanningStore } from '../planning/store'
import { useIncomingPlan } from '../planning/useIncomingPlan'
import { openWorkingPlanDatabase } from '../planning/workingPlanDatabase'
import { createWorkingPlanPersistence, type WorkingPersistence, type WorkingStatus } from '../planning/workingPlanPersistence'
import type { PlanetPack } from '../types/planner'
import { saveCustomPacks, validateCustomPackAddition } from '../utils/customPacks'

export interface PlanningWorkspaceProps {
  store: PlanningStore
  pack: PlanetPack
  mapViewRef: RefObject<MissionMapView | null>
  replacement: number
  availablePacks: readonly PlanetPack[]
  customPackState: ReturnType<typeof readInstalledPacks>
  importPack: (candidate: PlanetPack) => string | null
  removePack: (id: string) => void
  openPlans: () => void
  closePlans: () => void
  previewing: boolean
  workingBlocked: boolean
  verifyWorking?: () => Promise<boolean>
  notice?: ReactNode
}

interface Props {
  planningStore?: PlanningStore
  workspace: ComponentType<PlanningWorkspaceProps>
}

interface WorkingPlan {
  status: WorkingStatus
  persistence: WorkingPersistence | null
}

export default function PlanningLifecycle({ planningStore, workspace: Workspace }: Props) {
  const [{ store, injected }] = useState(() => ({
    store: planningStore ?? createPlanningStore({ mission: defaultMission(stockPack, true) }),
    injected: !!planningStore,
  }))
  const replacement = useSyncExternalStore(store.subscribe, store.getReplacement)
  // The working plan does not own Timeline. Decide at replacement (including
  // an async recovery), never on a route change or at the click that began it.
  const [shell, setShell] = useState({ replacement, key: replacement })
  if (shell.replacement !== replacement) {
    setShell({ replacement, key: currentRoute() === 'timeline' ? shell.key : replacement })
  }
  const mapViewRef = useRef<MissionMapView>(null)
  const packId = useSyncExternalStore(store.subscribe, () => store.getState().mission.packId)
  const [customPackState, setCustomPackState] = useState(readInstalledPacks)
  const customPacks = customPackState.packs
  const availablePacks = useMemo(() => [...planetPacks, ...customPacks], [customPacks])
  const pack = availablePacks.find(candidate => candidate.id === packId) ?? stockPack
  const packsRef = useRef(customPackState)
  const persistenceRef = useRef<WorkingPersistence | null>(null)
  const [{ status: workingStatus, persistence }, setWorking] = useState<WorkingPlan>({
    status: { kind: injected ? 'ready' : 'loading' }, persistence: null,
  })

  // An incoming preview can temporarily cover an already open manager.
  // Only an explicit open for this replacement should bring it back on dismissal.
  const [plansFor, setPlansFor] = useState<number | null>(null)
  const closePlans = useCallback(() => setPlansFor(null), [])
  const { incoming, begin, pending, unsaved, acknowledge } = useIncomingPlan(store, persistenceRef, packsRef)

  useLayoutEffect(() => {
    if (incoming || pending.current.input || unsaved || plansFor !== null || customPackState.warning) deferWelcome()
  }, [incoming, pending, unsaved, plansFor, customPackState])

  useEffect(() => {
    if (injected) return
    const persistence = createWorkingPlanPersistence({
      store,
      open: () => openWorkingPlanDatabase(window.indexedDB),
      activePack: id => packsRef.current.packs.find(pack => pack.id === id),
      installedPack: id => readInstalledPacks().packs.find(pack => pack.id === id),
      apply: (state, pack) => {
        const { packs, warning } = packsRef.current
        if (!pack || packs.includes(pack)) {
          store.replace(state)
          return
        }
        const next = { packs: [...packs.filter(existing => existing.id !== pack.id), pack], warning }
        packsRef.current = next
        flushSync(() => {
          setCustomPackState(next)
          store.replace(state)
        })
      },
      onStatus: status => setWorking(previous =>
        previous.persistence === persistence && previous.status.kind === 'saved' && status.kind === 'saved'
          ? previous : { status, persistence }),
      onSaved: revision => observer.notify(revision),
    })
    const observer = observeWorkingPlan(persistence)
    persistenceRef.current = persistence
    persistence.preview(!!pending.current.input)
    const release = watchRestoration(persistence, store)
    void persistence.start()
    return () => {
      persistenceRef.current = null
      release?.()
      observer.close()
      persistence.close()
    }
  }, [store, injected, pending])

  function storeCustomPacks(packs: PlanetPack[]) {
    let warning: string | null
    try { warning = saveCustomPacks(window.localStorage, packs) }
    catch { warning = 'Browser storage is unavailable. Imported packs will work for this session; export a copy to keep them.' }
    const next = warning ? { packs, warning } : readInstalledPacks()
    packsRef.current = next
    setCustomPackState(next)
    persistenceRef.current?.packsChanged()
  }

  function importPack(candidate: PlanetPack): string | null {
    const error = validateCustomPackAddition(candidate, customPacks)
    if (error) return error
    storeCustomPacks([...customPacks, candidate])
    return null
  }

  function removePack(id: string) {
    storeCustomPacks(customPacks.filter(candidate => candidate.id !== id))
  }

  if (workingStatus.kind === 'loading') {
    return <Typography role="status" sx={{ p: 2, color: 'text.secondary' }}>Opening the planner…</Typography>
  }
  const notice = !incoming && (workingStatus.kind === 'warning' || workingStatus.kind === 'recovery' || workingStatus.kind === 'conflict')
    ? <WorkingPlanNotice status={workingStatus}
      onLoad={() => { void persistenceRef.current?.load() }}
      onKeep={() => persistenceRef.current?.keep()}
      onRetry={() => { void persistenceRef.current?.retry() }} />
    : undefined
  return <>
    <Workspace key={shell.key} store={store} pack={pack} mapViewRef={mapViewRef} replacement={replacement} availablePacks={availablePacks} customPackState={customPackState}
      importPack={importPack} removePack={removePack} openPlans={() => setPlansFor(replacement)}
      verifyWorking={persistence?.verifyWorkingSource}
      workingBlocked={workingStatus.kind === 'conflict' || workingStatus.kind === 'recovery' || !!incoming}
      closePlans={closePlans} previewing={!!incoming} notice={notice} />
    {persistence && (plansFor === replacement || incoming) && <SavedPlansDialog
      key={replacement + ':' + (incoming?.key ?? 'local')} local={customPackState} incoming={incoming} onImport={begin}
      store={store} pack={pack} persistence={persistence} onClose={closePlans} />}
    {unsaved && <Dialog open maxWidth="xs" sx={planPaper} aria-labelledby="unsaved-plan">
      <DialogTitle id="unsaved-plan">Loaded in this tab only</DialogTitle>
      <DialogContent>Local saving did not complete. Keep {typeof unsaved === 'string' ? 'a copy of the address before closing this message' : 'the JSON file'} for recovery. Review the local save warning before refreshing.</DialogContent>
      <DialogActions><Button size="small" sx={planAction} onClick={acknowledge}>Continue in this tab</Button></DialogActions>
    </Dialog>}
  </>
}
