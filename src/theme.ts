import { alpha, createTheme } from '@mui/material/styles'
import { phoneStyles } from './responsive'

export const surfaces = {
  canvas: '#080d17',
  map: '#080f21',
  header: '#0d131f',
  inset: '#0e1623',
  panel: '#111a28',
  overlay: '#182435',
  control: '#141e2d',
  selected: '#26445a',
  border: '#293548',
  controlBorder: '#586d87',
  focus: '#b3e3ff',
} as const

export const diagramColors = {
  available: '#92d5c6',
  marginal: '#e7bd7b',
  unavailable: '#ee9a92',
} as const

export const relayStatusColor = {
  available: 'success.main', marginal: 'warning.main', blocked: 'error.main', 'out-of-range': 'error.main',
} as const

const focus = { outline: `2px solid ${surfaces.focus}`, outlineOffset: 2 }

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#72c7f0', dark: '#3f91c3' },
    secondary: { main: diagramColors.marginal },
    success: { main: '#81c784' },
    warning: { main: diagramColors.marginal },
    error: { main: diagramColors.unavailable },
    background: { default: surfaces.canvas, paper: surfaces.panel },
    text: { primary: '#e6edf5', secondary: '#9daabd' },
    divider: surfaces.border,
  },
  typography: { fontFamily: 'Roboto, sans-serif', button: { textTransform: 'none' } },
  shape: { borderRadius: 12 },
  components: {
    MuiCssBaseline: { styleOverrides: {
      'html, body, #root': { width: '100%', height: '100%', margin: 0, overflow: 'hidden' },
      'summary:focus-visible, a:focus-visible': focus,
    } },
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: {
      root: { backgroundImage: 'none', border: `1px solid ${surfaces.border}` },
    } },
    MuiDialogActions: { styleOverrides: { root: {
      [phoneStyles]: { '& .MuiButton-root': { minHeight: 44 } },
    } } },
    MuiDialogTitle: { styleOverrides: { root: {
      [phoneStyles]: { '& .MuiIconButton-root': { minWidth: 44, minHeight: 44 } },
    } } },
    MuiDialogContent: { styleOverrides: { root: {
      [phoneStyles]: { overscrollBehaviorY: 'contain', '& input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), & textarea': { fontSize: 16 } },
    } } },
    MuiMenu: { styleOverrides: {
      paper: { backgroundColor: surfaces.overlay, boxShadow: '0 5px 16px #0005' },
      list: { paddingBlock: 4 },
    } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 14 } } },
    MuiMenuItem: { styleOverrides: {
      root: { [phoneStyles]: { minHeight: 44 }, '&.Mui-selected': { backgroundColor: surfaces.selected } },
    } },
    MuiTabs: { styleOverrides: { indicator: { display: 'none' } } },
    MuiTab: { styleOverrides: {
      root: ({ theme }) => ({
        borderRadius: 6,
        '&.Mui-selected': { backgroundColor: surfaces.selected, color: theme.palette.primary.light },
        '&.Mui-focusVisible': { ...focus, outlineOffset: -3 },
      }),
    } },
    MuiButtonBase: { styleOverrides: {
      root: { '&.Mui-focusVisible': { ...focus, zIndex: 1 }, '@media (prefers-reduced-motion: reduce)': { transition: 'none' } },
    } },
    MuiButton: { styleOverrides: { root: { minHeight: 44 } } },
    MuiIconButton: { styleOverrides: {
      root: ({ theme }) => ({ color: theme.palette.text.secondary, '&:hover': { color: theme.palette.text.primary, backgroundColor: alpha(theme.palette.primary.main, .09) } }),
    } },
    MuiToggleButton: { styleOverrides: {
      root: ({ theme }) => ({
        color: theme.palette.text.secondary,
        borderColor: theme.palette.divider,
        '&:hover': { backgroundColor: alpha(theme.palette.primary.main, .08) },
        '&.Mui-selected': {
          backgroundColor: surfaces.selected, color: theme.palette.text.primary,
          '&:hover': { backgroundColor: '#2e5067' },
        },
      }),
    } },
    MuiOutlinedInput: { styleOverrides: {
      root: ({ theme }) => ({
        backgroundColor: surfaces.inset, borderRadius: theme.shape.borderRadius,
        '& .MuiOutlinedInput-notchedOutline': { borderColor: surfaces.controlBorder },
        '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.text.secondary },
        '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.primary.main },
        '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.error.main },
        '&.Mui-disabled .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.divider },
      }),
    } },
    MuiSlider: { styleOverrides: {
      rail: { opacity: 1, backgroundColor: surfaces.controlBorder },
      track: { border: 0 },
      thumb: { '&.Mui-focusVisible': focus },
      valueLabel: { backgroundColor: surfaces.overlay, borderRadius: 5, fontSize: 12 },
    } },
    MuiTooltip: { defaultProps: { disableInteractive: true }, styleOverrides: {
      tooltip: ({ theme }) => ({
        backgroundColor: surfaces.overlay, color: theme.palette.text.primary,
        border: `1px solid ${surfaces.controlBorder}`, borderRadius: 7, fontSize: 12, lineHeight: 1.45,
        padding: '6px 9px', boxShadow: '0 4px 12px #0004', overflowWrap: 'anywhere',
      }),
      arrow: { color: surfaces.overlay },
    } },
    MuiAccordion: { styleOverrides: { root: { '&:before': { display: 'none' } } } },
  },
})
