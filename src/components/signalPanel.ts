import { surfaces } from '../theme'
import { signalResultSurface } from './signalsStyles'

export const signalPanel = { border: '1px solid', borderColor: 'divider', borderRadius: 1.2, bgcolor: surfaces.inset, p: 1.5, minWidth: 0 } as const

export const signalComparisonPanel = { ...signalResultSurface, py: .75, '& summary': { cursor: 'pointer', color: 'primary.light', py: .4, fontSize: 13 } } as const
export const signalComparisonTable = { tableLayout: 'fixed', '& th, & td': { px: .65, py: .55, fontSize: { xs: 12, sm: 13 }, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' } } as const
