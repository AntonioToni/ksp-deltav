import { Box } from '@mui/material'
import { RelayContent } from '../components/RelayPlannerDialog'
import { CommunicationTheme, type PlannerProps } from '../components/CommunicationTheme'

export default function Network(props: PlannerProps) {
  return <Box sx={{ width: '100%', maxWidth: 1200, mx: 'auto', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
    <CommunicationTheme>
      <RelayContent {...props} open />
    </CommunicationTheme>
  </Box>
}
