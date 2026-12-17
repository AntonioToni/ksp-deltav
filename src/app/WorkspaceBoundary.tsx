import { Component, Suspense, type ReactNode } from 'react'
import { Alert, Typography } from '@mui/material'

export default class WorkspaceBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  render() {
    if (this.state.failed) return <Alert severity="error">
      Could not open this workspace. Save your work in Plans before reloading the page.
    </Alert>
    return <Suspense fallback={<Typography role="status" sx={{ p: 2 }}>Opening workspace…</Typography>}>
      {this.props.children}
    </Suspense>
  }
}
