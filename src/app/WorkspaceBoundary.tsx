import { Component, Suspense, type ReactNode } from 'react'
import { deferWelcome } from '../welcome/startup'
import { Alert, Button, Typography } from '@mui/material'

export default class WorkspaceBoundary extends Component<{ children: ReactNode, onReturn?: () => void }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  componentDidCatch() { deferWelcome() }

  render() {
    if (this.state.failed) return <Alert severity="error">
      Could not open this workspace. Save your work in Plans before reloading the page.
      {this.props.onReturn && <Button onClick={this.props.onReturn}>Return to planner</Button>}
    </Alert>
    return <Suspense fallback={<Typography role="status" sx={{ p: 2 }}>Opening workspace…</Typography>}>
      {this.props.children}
    </Suspense>
  }
}
