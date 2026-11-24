import { formatScienceRateBitsPerSecond } from './formatScienceRate'

const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
export const pathPercent = (value: number) => value > 0 && value < .0001 ? '<0.01%' : `${decimal.format(value * 100)}%`
export const pathRate = (value: number | null) => value === null ? 'Unknown' : formatScienceRateBitsPerSecond(value)
