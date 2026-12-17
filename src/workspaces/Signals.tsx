import { useMemo, useState } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import InterplanetaryPlanner from '../components/InterplanetaryPlanner'
import { CommunicationTheme, ModeToggle, type PlannerProps } from '../components/CommunicationTheme'
import { createPlanetarySystem } from '../data/planetarySystem'
import { readRelayModePreference, writeRelayModePreference, type RelayMode } from '../utils/relayMode'
import { phoneStyles } from '../responsive'

export default function Signals({ store, pack, initialBodyId }: PlannerProps) {
  const system = useMemo(() => createPlanetarySystem(pack), [pack])
  const [mode, setMode] = useState(readRelayModePreference)
  function changeMode(next: RelayMode) {
    setMode(next)
    writeRelayModePreference(next)
  }
  return <CommunicationTheme>
    <Box sx={{ width: '100%', maxWidth: 1200, mx: 'auto', px: 1.5, pb: 2,
      [phoneStyles]: { px: 1.25, '& .MuiInputBase-root': { minHeight: 44 }, '& summary': { minHeight: 40, alignContent: 'center' } } }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', py: 1 }}>
        <Typography component="h2" sx={{ fontSize: 20, fontWeight: 500 }}>Signals</Typography>
        <ModeToggle mode={mode} onChange={changeMode} />
      </Stack>
      <InterplanetaryPlanner store={store} system={system} mode={mode} initialBodyId={initialBodyId}
        active plannerOpen onOpenAdvanced={() => changeMode('advanced')} />
    </Box>
  </CommunicationTheme>
}
