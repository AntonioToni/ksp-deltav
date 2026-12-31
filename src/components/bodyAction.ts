import InfoOutlined from '@mui/icons-material/InfoOutlined'
import type { ContextType } from 'react'
import type { BodyNavigationContext } from '../app/bodyNavigation'
import type { Command } from './contextActions/model'

export function bodyAction(nav: ContextType<typeof BodyNavigationContext>, id: string): Command {
  return {
    key: 'body', label: 'View body information', icon: InfoOutlined, separate: true,
    disabled: nav?.name(id) ? undefined : 'No reference in this system.',
    run: trigger => {
      // The action row disappears. Keep the existing history owner's return
      // address on the persistent launcher, bound to this exact body.
      trigger.dataset.bodyInfoId = id
      nav?.open(id, trigger, 'map-actions')
    },
  }
}
