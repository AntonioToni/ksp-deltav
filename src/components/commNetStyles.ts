import { phoneSheet, phoneStyles } from '../responsive'
import { surfaces } from '../theme'

// CommNet planner styles are local to the dialog and its tools.
export const commNetGap = { xs: '4px', sm: '8px', md: '12px', lg: '16px', xl: '24px' } as const

export const commNetType = {
  title: { fontSize: 20, fontWeight: 700, lineHeight: 1.2 },
  heading: { fontSize: 16, fontWeight: 700, lineHeight: 1.3 },
  body: { fontSize: 14, lineHeight: 1.45 },
  secondary: { fontSize: 13, lineHeight: 1.4 },
  caption: { fontSize: 12, lineHeight: 1.4 },
  result: { fontSize: { xs: 24, sm: 28 }, fontWeight: 700, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' },
} as const

export const commNetTouchField = {
  [phoneSheet]: {
    '& .MuiInputBase-root': { minHeight: 44 },
    // Measure the interactive child, not just the outline that contains it.
    '& .MuiInputBase-root > .MuiSelect-select': { minHeight: '44px', boxSizing: 'border-box', alignContent: 'center' },
    '& .MuiInputBase-root > input.MuiInputBase-input:not([type="hidden"])': { minHeight: 44, boxSizing: 'border-box' },
  },
} as const

export const commNetField = {
  minWidth: 0,
  '& .MuiInputBase-root': { fontSize: 14, minHeight: 40 },
  '& .MuiInputLabel-root': { fontSize: 16 },
  '& .MuiOutlinedInput-notchedOutline > legend': { fontSize: 12 },
  '& .MuiSelect-select': { py: 1, pr: '28px !important', overflow: 'hidden', textOverflow: 'ellipsis' },
  '& .MuiFormHelperText-root': { ...commNetType.caption, mx: 0, mt: commNetGap.xs },
  ...commNetTouchField,
} as const

export const commNetAction = {
  fontSize: 14, minHeight: 36, lineHeight: 1.25, px: commNetGap.sm,
  [phoneSheet]: { minHeight: 44 },
} as const

export const commNetBodyNavigation = {
  ...commNetType.body, minHeight: 32, px: commNetGap.xs, borderRadius: '6px',
  textAlign: 'left', justifyContent: 'flex-start', '&:hover': { bgcolor: 'action.hover' },
  [phoneSheet]: { minHeight: 44 },
} as const

export const commNetToggle = {
  '& .MuiToggleButton-root': { ...commNetAction, minWidth: 0, py: commNetGap.xs },
} as const

export const commNetEditorTitle = {
  ...commNetType.title, px: commNetGap.lg, pt: commNetGap.lg, pb: commNetGap.sm,
  '@media (max-width: 359px)': { fontSize: 18 },
} as const

export const commNetEditorContent = {
  px: commNetGap.lg, minWidth: 0, minHeight: 0, overflowY: 'auto',
  '&&': { pt: commNetGap.sm, pb: commNetGap.sm },
} as const

export const commNetEditorActions = {
  px: commNetGap.lg, py: commNetGap.sm, gap: commNetGap.xs,
} as const

export const commNetPanel = {
  minWidth: 0, p: commNetGap.md, borderRadius: '12px', border: '1px solid', borderColor: 'divider', bgcolor: surfaces.inset,
  overflowWrap: 'anywhere',
} as const

export const commNetDisclosure = {
  borderTop: '1px solid', borderColor: 'divider',
  '& > summary': {
    ...commNetType.body, cursor: 'pointer', color: 'primary.light', py: commNetGap.sm,
    [phoneStyles]: { minHeight: 44, alignContent: 'center' },
  },
} as const

export const commNetDisclosurePanel = {
  ...commNetPanel,
  p: 0,
  '& > summary': {
    ...commNetType.heading, boxSizing: 'border-box', cursor: 'pointer', color: 'text.primary',
    px: commNetGap.md, py: commNetGap.md, borderRadius: 'inherit',
    [phoneSheet]: { minHeight: 44, alignContent: 'center' },
    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-3px' },
  },
} as const

export const commNetDisclosureContent = { px: commNetGap.md, pt: commNetGap.xs, pb: commNetGap.md, minWidth: 0 } as const
