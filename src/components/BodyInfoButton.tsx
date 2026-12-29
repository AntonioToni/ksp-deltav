import { useContext, useId } from 'react'
import { Button, type SxProps, type Theme } from '@mui/material'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import { BodyNavigationContext, useBodyTarget } from '../app/bodyNavigation'

interface Props {
  bodyId: string
  name?: string
  compact?: boolean
  sx?: SxProps<Theme>
}

export default function BodyInfoButton({ bodyId, name: label, compact, sx = [] }: Props) {
  const nav = useContext(BodyNavigationContext)
  const target = useBodyTarget()
  const button = useId()
  const name = label ?? nav?.name(bodyId)
  if (!nav || !name) return null
  return <Button size="small" data-body-info-id={bodyId} aria-label={`Body information for ${name}`}
    aria-haspopup="dialog" aria-expanded={target?.button === button}
    onPointerDown={event => event.stopPropagation()} onPointerUp={event => event.stopPropagation()}
    onTouchStart={event => event.stopPropagation()} onTouchEnd={event => event.stopPropagation()}
    onClick={event => {
      event.stopPropagation()
      nav.open(bodyId, event.currentTarget, button)
    }}
    sx={[{ maxWidth: '100%', overflowWrap: 'anywhere', minWidth: 44, minHeight: 44, px: compact ? 0 : 1, gap: .75, flexShrink: 0 },
      ...Array.isArray(sx) ? sx : [sx]]}>
    <InfoOutlined sx={{ fontSize: 19 }} />{!compact && <span>{name}</span>}
  </Button>
}
