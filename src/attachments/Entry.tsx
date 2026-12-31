import { Button, Typography } from '@mui/material'
import type { PlanSection } from '../planning/snapshots'
import { surfaces } from '../theme'
import { useAttachments } from './context'

/** Mission shows the same prerequisite in the itinerary below its narrow header. */
export default function AttachmentEntry({ host, issue }: { host: PlanSection; issue?: string }) {
  const { open } = useAttachments()
  return <>
    <Button type="button" variant="outlined" disabled={!!issue} aria-haspopup="dialog" aria-description={issue}
      onClick={event => {
        event.currentTarget.focus({ preventScroll: true })
        open({ host })
      }} sx={{
        minHeight: 44, px: 1.5, py: .75, fontSize: 14, lineHeight: 1.2, letterSpacing: 0,
        color: 'primary.light', bgcolor: surfaces.control, borderColor: surfaces.controlBorder,
        '&:hover': { bgcolor: surfaces.selected },
        '@media (min-width: 1000px) and (pointer: fine)': { minHeight: 32, fontSize: 13 },
      }}>Add to Timeline</Button>
    {issue && host !== 'mission' && <Typography sx={{ width: '100%', color: 'text.secondary', fontSize: 13 }}>
      {issue}
    </Typography>}
  </>
}
