import { Alert, Button, Stack } from '@mui/material'
import type { WorkingStatus } from '../planning/workingPlanPersistence'

interface Props {
  status: WorkingStatus
  onLoad: () => void
  onKeep: () => void
  onRetry: () => void
}

export default function WorkingPlanNotice({ status, onLoad, onKeep, onRetry }: Props) {
  switch (status.kind) {
    case 'conflict':
      return <Alert severity="warning">
        {status.canLoad
          ? 'The saved working plan needs your review. Your current plan is still in this tab.'
          : 'There is no saved working plan to load. Your current plan is still in this tab.'}
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: .5, mt: .5 }}>
          {status.canLoad && <Button size="small" onClick={onLoad}>Load saved plan</Button>}
          <Button size="small" onClick={onKeep}>Replace saved plan with this one</Button>
        </Stack>
      </Alert>
    case 'recovery': {
      const problem = status.problem === 'pack-missing' ? `Install the original planet pack “${status.packId}” to recover it.`
        : status.problem === 'pack-changed' ? 'Its planetary configuration has changed. Restore the original configuration to recover it.'
          : status.problem === 'unsupported' ? 'It requires a supported planner version.' : 'The saved plan could not be validated.'
      return <Alert severity="warning">
        The previous plan was kept. {problem}
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: .5, mt: .5 }}>
          <Button size="small" onClick={onLoad}>Retry saved plan</Button>
          <Button size="small" onClick={onKeep}>Replace saved plan with this one</Button>
        </Stack>
      </Alert>
    }
    case 'warning': {
      const message = {
        blocked: 'Another tab is blocking local planning storage. Close that tab and retry.',
        unavailable: 'Local planning storage is unavailable.',
        unsupported: 'Local planning storage requires a newer planner version.',
        interrupted: 'The local save was interrupted.',
        quota: 'This browser has run out of local storage for plans.',
        'session-pack': 'This configuration’s planet pack is available only in this tab or differs from the installed copy.',
        'invalid-edit': 'The current planning inputs could not be saved.',
        invalid: 'The local save could not be read.',
        'pack-missing': 'The planet pack is unavailable.',
        'pack-changed': 'The planetary configuration has changed.',
      }[status.problem]
      return <Alert severity="warning">
        {message} Changes can be used in this tab.
        <Button size="small" onClick={onRetry} sx={{ ml: .5 }}>Retry local save</Button>
      </Alert>
    }
    default:
      return null
  }
}
