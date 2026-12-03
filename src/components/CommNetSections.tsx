import type { ReactNode } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import {
  commNetDisclosure, commNetDisclosureContent, commNetDisclosurePanel, commNetGap, commNetType,
} from './commNetStyles'

export function CommNetSection({ children, level = 'h3' }: { children: ReactNode; level?: 'h3' | 'h4' }) {
  return <Typography component={level} sx={{ ...commNetType.heading, m: 0 }}>{children}</Typography>
}

export function CommNetTopic({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return <Box component="details" open={open} sx={commNetDisclosurePanel}>
    <Box component="summary">{title}</Box>
    <Stack spacing={1} sx={commNetDisclosureContent}>{children}</Stack>
  </Box>
}

export function CommNetHelp({ title, children, separated }: { title: string; children: ReactNode; separated?: boolean }) {
  return <Box component="details" sx={{
    ...commNetDisclosure, mt: separated ? commNetGap.lg : undefined, color: 'text.secondary',
    '& > summary': { ...commNetDisclosure['& > summary'], fontWeight: 500 },
  }}>
    <Box component="summary">{title}</Box>
    <Stack spacing={1} sx={{ pt: commNetGap.sm, pb: commNetGap.md, '& p, & li': { ...commNetType.body, fontWeight: 400 } }}>
      {children}
    </Stack>
  </Box>
}
