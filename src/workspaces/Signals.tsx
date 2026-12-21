import { useMemo, useState } from 'react'
import { useMediaQuery } from '@mui/material'
import { compactWorkspace } from '../responsive'
import InterplanetaryPlanner from '../components/InterplanetaryPlanner'
import { CommunicationTheme, ModeToggle, type PlannerProps } from '../components/CommunicationTheme'
import { createPlanetarySystem } from '../data/planetarySystem'
import { readRelayModePreference, writeRelayModePreference, type RelayMode } from '../utils/relayMode'
import SignalsLayout from '../components/signals/SignalsLayout'
import SignalOrbitMap from '../components/signals/SignalOrbitMap'

export default function Signals({ store, pack, initialBodyId }: PlannerProps) {
  const compact = useMediaQuery(compactWorkspace)
  const system = useMemo(() => createPlanetarySystem(pack), [pack])
  const [mode, setMode] = useState(readRelayModePreference)
  function changeMode(next: RelayMode) {
    setMode(next)
    writeRelayModePreference(next)
  }
  return <CommunicationTheme>
    <InterplanetaryPlanner store={store} system={system} mode={mode} initialBodyId={initialBodyId}
      active plannerOpen onOpenAdvanced={() => changeMode('advanced')}
      workspace={{ compact, Layout: SignalsLayout, Map: SignalOrbitMap, modeControl: <ModeToggle mode={mode} onChange={changeMode} /> }} />
  </CommunicationTheme>
}
