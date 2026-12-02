import { createContext, forwardRef, useContext, useState, type ReactNode } from 'react'
import { Select, Tooltip, type SelectProps, type TooltipProps } from '@mui/material'

const RelayOverlaysActive = createContext(true)

export function RelayOverlayScope({ active, children }: { active: boolean; children: ReactNode }) {
  return <RelayOverlaysActive.Provider value={active}>{children}</RelayOverlaysActive.Provider>
}

function useTransientOverlay() {
  const active = useContext(RelayOverlaysActive)
  const [open, setOpen] = useState(false)
  // The dialog stays mounted to retain the plan. Discard UI-only overlay state
  // on exit so a portaled menu or tooltip cannot survive or reopen on Forward.
  if (!active && open) setOpen(false)
  return { active, open: active && open, setOpen }
}

export const RelaySelect = forwardRef<HTMLDivElement, SelectProps & { ownerState?: unknown }>(
  function RelaySelect({ onOpen, onClose, ...props }, ref) {
    const { active, open, setOpen } = useTransientOverlay()
    delete props.ownerState // TextField slot prop, consumed before reaching Select's DOM.
    return <Select {...props} ref={ref} open={open}
      onOpen={event => {
        if (!active) return
        setOpen(true)
        onOpen?.(event)
      }}
      onClose={event => {
        setOpen(false)
        onClose?.(event)
      }} />
  },
)

export function RelayTooltip({ onOpen, onClose, ...props }: TooltipProps) {
  const { active, open, setOpen } = useTransientOverlay()
  return <Tooltip {...props} open={open}
    onOpen={event => {
      if (!active) return
      setOpen(true)
      onOpen?.(event)
    }}
    onClose={event => {
      setOpen(false)
      onClose?.(event)
    }} />
}
