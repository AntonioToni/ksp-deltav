const halfLength = 8.05
const maximumHalfHeight = 6

export const atmosphericArrowColors = {
  available: '#F1F5F9',
  enabled: '#39FF14',
}

export const atmosphericArrowIcon = {
  width: halfLength * 2,
  height: maximumHalfHeight * 2,
  viewBox: `${-halfLength} ${-maximumHalfHeight} ${halfLength * 2} ${maximumHalfHeight * 2}`,
}

export function atmosphericArrowPath(strokeWidth = atmosphericArrowIcon.height): string {
  const halfHeight = Math.min(maximumHalfHeight, strokeWidth / 2)
  return `M ${-halfLength} ${-halfHeight} L ${halfLength} 0 L ${-halfLength} ${halfHeight} Z`
}
