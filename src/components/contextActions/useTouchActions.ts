import { useMediaQuery } from '@mui/material'

// A mouse can be primary on a touch laptop. The workspace breakpoint
// controls the sheet, never whether touch input is available.
export function useTouchActions() {
  const coarse = useMediaQuery('(any-pointer: coarse)')
  return coarse || navigator.maxTouchPoints > 0
}
