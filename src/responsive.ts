// Phones and short landscape windows have different space constraints.
// Keep their layout rules below the desktop planner breakpoint.
export const phone = '(max-width: 599px)'
export const shortLandscape = '(max-width: 899px) and (max-height: 500px)'
export const phoneSheetQuery = `${phone}, ${shortLandscape}`
export const phoneSheet = `@media ${phoneSheetQuery}`
export const phoneStyles = `@media ${phone}`

// Two 300px panels still leave a 400px primary area at the breakpoint.
export const compactWorkspace = '(max-width: 999px), (max-width: 1279px) and (max-height: 500px)'
export const workspaceSheets = `@media ${compactWorkspace}`
