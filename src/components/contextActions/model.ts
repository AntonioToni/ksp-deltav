import type { ReactNode } from 'react'
import type MoreHoriz from '@mui/icons-material/MoreHoriz'
import type { Bounds, Marker } from './geometry'

export interface ActionSource {
  origin: Marker | HTMLButtonElement
  marker: Marker
  anchor: Bounds
  subject: Bounds
  panel: Bounds
}

export interface Command {
  key: string
  label: string
  icon?: typeof MoreHoriz
  disabled?: string
  danger?: boolean
  separate?: boolean
  next?: () => ActionPage
  run?: () => void
  handoff?: (source: ActionSource) => void
}

export interface ActionPage {
  title: string
  detail?: string
  description?: ReactNode
  commands: Command[]
  review?: boolean
}

/** Immutable proposal resolved by the map. Only a command can hand off to an editor. */
export interface MapLocation {
  readonly guide: ReactNode
  readonly page: ActionPage
}

export interface ActionHost {
  locate?: (map: SVGSVGElement, client: { x: number; y: number }) => MapLocation | undefined
  revision: readonly unknown[]
  valid: () => boolean
  resolve: (key: string) => ActionPage | undefined
  selected?: { key: string; label: string }
}

// Rebuild every step against the current owner. A removed, disabled or
// repurposed parent action cannot leave an executable confirmation behind.
export function follow(page: ActionPage | undefined, keys: readonly string[]) {
  for (const key of keys) {
    const action: Command | undefined = page?.commands.find(item => item.key === key)
    if (!action || action.disabled || !action.next) return
    page = action.next()
  }
  return page
}
