import { Box, Button, Typography } from '@mui/material'
import { routeLink } from '../app/navigation'

export default function Timeline({ suffix }: { suffix: string }) {
  return <Box sx={{ width: '100%', maxWidth: 760, mx: 'auto', p: { xs: 2, sm: 4 } }}>
    <Typography component="h2" sx={{ fontSize: 22, fontWeight: 500 }}>Mission timeline</Typography>
    <Typography sx={{ mt: 2, color: 'text.secondary' }}>
      Campaigns and event scheduling are not available yet. To review maneuvers in order,
      select a route in Mission and choose Show breakdown.
    </Typography>
    <Button component="a" {...routeLink('mission', suffix)} variant="outlined" sx={{ mt: 2, minHeight: 44 }}>
      Open Mission
    </Button>
  </Box>
}
