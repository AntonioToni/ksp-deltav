// Phones and short landscape windows have different space constraints.
// Keep their layout rules below the desktop planner breakpoint.
export const phone = '(max-width: 599px)'
export const shortLandscape = '(max-width: 899px) and (max-height: 500px)'
export const phoneSheetQuery = `${phone}, ${shortLandscape}`
export const phoneSheet = `@media ${phoneSheetQuery}`
export const phoneStyles = `@media ${phone}`
