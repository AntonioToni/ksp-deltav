import InfoOutlined from '@mui/icons-material/InfoOutlined'
import type { ContextType } from 'react'
import type { BodyNavigationContext } from '../app/bodyNavigation'
import type { Command } from './contextActions/model'

export function bodyAction(nav: ContextType<typeof BodyNavigationContext>, id: string): Command {
  return {
    key: 'body', label: 'View body information', icon: InfoOutlined, separate: true,
    disabled: nav?.name(id) ? undefined : 'No reference in this system.',
    handoff: ({ origin, marker, anchor, subject, panel }) => {
      const svg = marker.ownerSVGElement
      if (!svg || !marker.isConnected) return
      nav?.open(id, origin, 'map-actions', {
        anchor, subject, panel, key: marker.dataset.actionKey,
        marker: new WeakRef(marker), map: new WeakRef(svg),
      })
    },
  }
}
