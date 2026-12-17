import type { ReactNode } from 'react'
import { Fade, ThemeProvider, ToggleButton, ToggleButtonGroup, type Theme } from '@mui/material'
import type { PlanetPack } from '../types/planner'
import type { PlanningStore } from '../planning/store'
import type { RelayMode } from '../utils/relayMode'
import { phoneStyles } from '../responsive'
import { RelaySelect } from './RelayOverlays'

export interface PlannerProps {
  store: PlanningStore
  pack: PlanetPack
  initialBodyId: string | null
}

function relayPlannerTheme(theme: Theme): Theme {
  const menu = theme.components?.MuiMenu
  return {
    ...theme,
    components: {
      ...theme.components,
      MuiTextField: {
        ...theme.components?.MuiTextField,
        defaultProps: {
          ...theme.components?.MuiTextField?.defaultProps,
          slots: { ...theme.components?.MuiTextField?.defaultProps?.slots, select: RelaySelect },
        },
      },
      MuiMenu: {
        ...menu,
        defaultProps: {
          ...menu?.defaultProps,
          // Keep option hit targets stationary while planner menus open.
          slots: { ...menu?.defaultProps?.slots, transition: Fade },
          transitionDuration: 150,
        },
      },
    },
  }
}

export function CommunicationTheme({ children }: { children: ReactNode }) {
  return <ThemeProvider theme={relayPlannerTheme}>{children}</ThemeProvider>
}

export function ModeToggle({ mode, onChange }: { mode: RelayMode; onChange: (mode: RelayMode) => void }) {
  return <ToggleButtonGroup exclusive size="small" aria-label="Relay planner mode" value={mode} onChange={(_, value: RelayMode | null) => { if (value) onChange(value) }} sx={{ '& .MuiToggleButton-root': { minHeight: 32, px: 1.25, py: .5, fontSize: 12, textTransform: 'none', [phoneStyles]: { minHeight: 44, px: .85 } } }}>
    <ToggleButton value="basic">Basic</ToggleButton><ToggleButton value="advanced">Advanced</ToggleButton>
  </ToggleButtonGroup>
}
