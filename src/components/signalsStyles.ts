import { phoneSheet, phoneStyles } from '../responsive'
import { surfaces } from '../theme'

// Signals is the first consumer. Keep density and typography local until the
// layout has been reviewed on desktop and phone.
export const signalGap = { xs: '4px', sm: '8px', md: '12px', lg: '16px', xl: '24px' } as const

export const signalType = {
  title: { fontSize: 20, fontWeight: 700, lineHeight: 1.2 },
  heading: { fontSize: 16, fontWeight: 700, lineHeight: 1.3 },
  body: { fontSize: 14, lineHeight: 1.45 },
  secondary: { fontSize: 13, lineHeight: 1.4 },
  caption: { fontSize: 12, lineHeight: 1.4 },
  result: { fontSize: { xs: 24, sm: 28 }, fontWeight: 700, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' },
} as const

export const signalField = {
  minWidth: 0,
  '& .MuiInputBase-root': { fontSize: 14, minHeight: 40 },
  '& .MuiInputLabel-root': { fontSize: 16 },
  '& .MuiOutlinedInput-notchedOutline > legend': { fontSize: 12 },
  '& .MuiSelect-select': { py: 1, pr: '28px !important', overflow: 'hidden', textOverflow: 'ellipsis' },
  '& .MuiFormHelperText-root': { ...signalType.caption, mx: 0, mt: signalGap.xs },
  [phoneSheet]: {
    '& .MuiSelect-select': { minHeight: '44px', boxSizing: 'border-box', alignContent: 'center' },
    '& .MuiInputBase-root': { minHeight: 44 },
  },
} as const

export const signalAction = {
  fontSize: 14, minHeight: 36, lineHeight: 1.25, px: signalGap.sm,
  [phoneSheet]: { minHeight: 44 },
} as const

export const signalToggle = {
  '& .MuiToggleButton-root': { ...signalAction, minWidth: 0, py: signalGap.xs },
} as const

export const signalResultSurface = {
  minWidth: 0, p: signalGap.md, borderRadius: '12px', border: '1px solid', borderColor: 'divider', bgcolor: surfaces.inset,
  overflowWrap: 'anywhere',
} as const

export const signalDisclosure = {
  borderTop: '1px solid', borderColor: 'divider',
  '& > summary': {
    ...signalType.body, cursor: 'pointer', color: 'primary.light', py: signalGap.sm,
    [phoneStyles]: { minHeight: 44, alignContent: 'center' },
  },
} as const

export const signalDisclosurePanel = {
  ...signalResultSurface,
  p: 0,
  '& > summary': {
    ...signalType.heading, boxSizing: 'border-box', cursor: 'pointer', color: 'text.primary',
    px: signalGap.md, py: signalGap.md, borderRadius: 'inherit',
    [phoneSheet]: { minHeight: 44, alignContent: 'center' },
    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-3px' },
  },
} as const

export const signalDisclosureContent = { px: signalGap.md, pt: signalGap.xs, pb: signalGap.md, minWidth: 0 } as const
