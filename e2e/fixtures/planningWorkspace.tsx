import { StrictMode, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CssBaseline, ThemeProvider } from '@mui/material'
import InterplanetaryPlanner from '../../src/components/InterplanetaryPlanner'
import { createPlanetarySystem } from '../../src/data/planetarySystem'
import { rssPack } from '../../src/data/rss'
import { useRadioConfiguration } from '../../src/planning/useRadioConfiguration'
import App from '../../src/App'
import { theme } from '../../src/theme'
import { planetPacks } from '../../src/data/planetPacks'
import { stockPack } from '../../src/data/stock'
import { createPlanetaryReferenceResolver } from '../../src/data/planetaryReferences'
import { getSignalOrbitalCatalog } from '../../src/data/signalOrbitalCatalog'
import { defaultMission, defaultRadio, defaultRelay, defaultSignals, type PlanningState } from '../../src/planning/state'
import { capturePortablePlan, captureWorkingDraft, validatePlanningSnapshot } from '../../src/planning/snapshots'
import { openWorkingPlanDatabase } from '../../src/planning/workingPlanDatabase'
import { deployment } from '../../src/build/runtime'
import { encodePlan } from '../../src/planning/planTransport'
import { createPlanningStore } from '../../src/planning/store'

export function StandaloneSignals({ store, remember }: { store: ReturnType<typeof createPlanningStore>; remember: (edit: () => void) => void }) {
  const system = useMemo(() => createPlanetarySystem(stockPack), [])
  const { fields, effective } = useRadioConfiguration(store, system, 'observe')
  const [opened, setOpened] = useState(false)
  return <>
    <output data-testid="observed-profile">{effective.radioProfile.id}</output>
    <button onClick={() => setOpened(true)}>Open Signals</button>
    <button onClick={() => {
      const edit = () => fields.radioId('kerbalism')
      remember(edit)
      edit()
    }}>Set shared profile</button>
    {opened && <InterplanetaryPlanner store={store} system={system} active plannerOpen
      mode="advanced" initialBodyId={null} onOpenAdvanced={() => {}} />}
  </>
}

function planningFixture() {
  const store = createPlanningStore({ mission: defaultMission(stockPack, true) })
  let publications = 0
  store.subscribe(() => { publications++ })
  let rememberedEdit: () => void
  let root: ReturnType<typeof createRoot>
  return {
    mount(mode: 'injected' | 'persistent' | 'signals' = 'injected') {
      history.replaceState(null, '', '/')
      root = createRoot(document.getElementById('root')!)
      root.render(<StrictMode>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          {mode === 'signals' ? <StandaloneSignals store={store} remember={edit => { rememberedEdit = edit }} />
            : <App planningStore={mode === 'injected' ? store : undefined} />}
        </ThemeProvider>
      </StrictMode>)
    },
    unmount() { root.unmount() },
    switchAndReplayEdit() {
      store.switchPack(defaultMission(rssPack, true))
      rememberedEdit()
    },
    sections() {
      const { radio, relay, signals } = store.getState()
      return [Boolean(radio), Boolean(relay), Boolean(signals)]
    },
    fixture(mode: 'direct' | 'chain') {
      const mission = defaultMission(stockPack, true)
      const resolver = createPlanetaryReferenceResolver(stockPack)
      const body = resolver.bodies.get('stock:kerbin')!
      const preset = resolver.relayPreset(body.id)
      const catalog = getSignalOrbitalCatalog(stockPack)
      const candidates = catalog.bodies.filter(candidate => catalog.selectableBodyIds.includes(candidate.id))
      const radio = { ...defaultRadio(stockPack.id), radioId: 'kerbalism' as const, dampingMode: 'custom' as const, customExponent: '3.25' }
      const relay = defaultRelay(body, preset, radio)
      const signals = defaultSignals(candidates, body.id, 'stock:duna')
      mission.startId = 'stock:kerbin:surface'
      mission.endId = 'stock:mun:surface'
      mission.redundancy = 15
      relay.profiles = new Map(relay.profiles).set(body.id, {
        ...relay.profiles.get(body.id)!, altitude: '845.1234567890123', altitudeAutomatic: false,
      })
      relay.deploymentMode = 'higher'
      signals.savedADraft = { selection: 'custom', customPower: '1100000000000.125', customRate: '128.125', array: null }
      if (mode === 'direct') {
        signals.geometry = 'manual-distance'
        signals.manualDistance = '55.2134567890123'
      } else {
        signals.relays = [{ id: 8, bodyId: 'stock:eve' }, { id: 2, bodyId: 'stock:dres' }]
        signals.relayLoadouts = new Map([
          [8, { selection: 'array', customPower: '', customRate: '', array: [{ antennaId: 'ra-100', count: 2 }] }],
          [2, { selection: 'custom', customPower: '210000000000', customRate: '0', array: null }],
        ])
        signals.pathMode = 'forced'
        signals.alignment = 76
        signals.orbitalDrafts = new Map([['stock:dres', { inclinationDeg: '0', epochS: '0' }]])
      }
      const state: PlanningState = { mission, radio, relay, signals }
      store.replace(state)
    },
    async working(packId: string, variant: 'calendar' | 'mission' | 'custom') {
      const pack = variant === 'custom' ? { ...structuredClone(stockPack), id: packId, name: 'My stock copy' }
        : planetPacks.find(candidate => candidate.id === packId)!
      const mission = defaultMission(pack, variant !== 'custom')
      mission.startId = pack.nodes.find(node => node.bodyId === pack.transferHubBodyId && node.kind === 'surface')!.id
      const connection = pack.unpricedConnections?.[0]
      if (connection) mission.connectionPlan = [{ connectionId: connection.id, forward: null, reverse: 0 }]
      const state: PlanningState = { mission }
      if (variant !== 'mission') {
        const resolver = createPlanetaryReferenceResolver(pack)
        const body = resolver.bodies.get(pack.transferHubBodyId!)!
        state.radio = defaultRadio(pack.id)
        state.relay = defaultRelay(body, resolver.relayPreset(body.id), state.radio)
        if (variant === 'custom') {
          const adoptedPreset = resolver.matchingRelayPreset(body.id)!.preset
          state.relay.profiles = new Map([[body.id, {
            ...state.relay.profiles.get(body.id)!, adoptedPreset, radius: '612.3456789012345',
            mu: '3531600000000.123', atmosphere: '0', soi: '', altitude: '845.123456789', altitudeAutomatic: false, edited: true,
          }]])
        } else {
          const catalog = getSignalOrbitalCatalog(pack)
          const candidates = catalog.bodies.filter(candidate => catalog.selectableBodyIds.includes(candidate.id))
          state.signals = defaultSignals(candidates, body.id, 'stock:duna')
          Object.assign(state.signals, {
            positionMode: 'date', ut: '', calendarDraft: { year: '8', day: '', time: '01:02:03.123456' },
            referenceUT: '-12.125', manualDistance: '-', relays: [{ id: 8, bodyId: 'stock:eve' }, { id: 2, bodyId: 'stock:dres' }],
          })
          state.relay.safetyMargin = ''
        }
      }
      const result = await captureWorkingDraft(state, variant === 'custom' ? pack : undefined)
      if (result.status !== 'valid') throw new Error(JSON.stringify(result.issues))
      return { draft: result.value, pack }
    },
    async competingTransactions() {
      const first = await openWorkingPlanDatabase(indexedDB)
      const second = await openWorkingPlanDatabase(indexedDB)
      try {
        const [expected, stale] = await Promise.all([first.read(), second.read()])
        const captured = await captureWorkingDraft(store.getState())
        if (captured.status !== 'valid') throw new Error(JSON.stringify(captured.issues))
        const results = await Promise.all([first.write(expected, captured.value), second.write(stale, captured.value)])
        const winner = await first.read()
        const removed = await second.write(winner, null)
        const resurrected = await first.write(expected, captured.value)
        return { results: results.map(result => result.status), removed, resurrected }
      } finally {
        first.close()
        second.close()
      }
    },
    async audit() {
      const state = store.getState()
      const plan = await capturePortablePlan(state)
      if (plan.status !== 'valid') throw new Error(JSON.stringify(plan.issues))
      return {
        session: store.getSession(), replacement: store.getReplacement(), publications,
        sections: Object.keys(state), draft: await captureWorkingDraft(state),
        share: await encodePlan(plan.value, deployment, location.origin),
      }
    },
    orbit(axis: string, period?: string, geometry: 'actual' | 'manual-distance' = 'actual') {
      const seed = store.getState().signals!
      store.change('signals', current => ({
        ...current, geometry, orbitalDrafts: new Map([['stock:ike', {
          semiMajorAxisM: axis, ...(period === undefined ? {} : { periodS: period }),
        }]]),
      }), seed)
    },
    capture: () => captureWorkingDraft(store.getState()),
    capturePortable: () => capturePortablePlan(store.getState()),
    async restore(snapshot: unknown) {
      const result = await validatePlanningSnapshot(snapshot)
      if (result.status === 'valid') store.replace(result.value)
      return result.status === 'valid' ? 'valid' : result.issues
    },
  }
}

declare global {
  interface Window { planningFixture: ReturnType<typeof planningFixture> }
}

window.planningFixture = planningFixture()
