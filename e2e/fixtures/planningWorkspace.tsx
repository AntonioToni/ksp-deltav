import { createRoot } from 'react-dom/client'
import { CssBaseline, ThemeProvider } from '@mui/material'
import App from '../../src/App'
import { theme } from '../../src/theme'
import { stockPack } from '../../src/data/stock'
import { createPlanetaryReferenceResolver } from '../../src/data/planetaryReferences'
import { getSignalOrbitalCatalog } from '../../src/data/signalOrbitalCatalog'
import { defaultMission, defaultRadio, defaultRelay, defaultSignals, type PlanningState } from '../../src/planning/state'
import { capturePortablePlan, captureWorkingDraft, validatePlanningSnapshot } from '../../src/planning/snapshots'
import { createPlanningStore } from '../../src/planning/store'

function planningFixture() {
  const store = createPlanningStore({ mission: defaultMission(stockPack, true) })
  return {
    mount() {
      createRoot(document.getElementById('root')!).render(<ThemeProvider theme={theme}>
        <CssBaseline />
        <App planningStore={store} />
      </ThemeProvider>)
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
