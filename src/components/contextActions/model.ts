import type MoreHoriz from '@mui/icons-material/MoreHoriz'

export interface Command {
  key: string
  label: string
  icon?: typeof MoreHoriz
  disabled?: string
  danger?: boolean
  separate?: boolean
  next?: () => ActionPage
  run?: (trigger: HTMLButtonElement) => void
}

export interface ActionPage {
  title: string
  detail?: string
  description?: string
  commands: Command[]
  review?: boolean
}

export interface ActionHost {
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
