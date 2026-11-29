import { formatScienceRateBitsPerSecond } from './formatScienceRate'

const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
export const pathPercent = (value: number) => value > 0 && value < .0001 ? '<0.01%' : `${decimal.format(value * 100)}%`
export const pathRate = (value: number | null) => value === null ? 'Unknown' : formatScienceRateBitsPerSecond(value)

/** Keep a rounded upper label from implying exact full strength. */
export function boundedPercent(value: number): string {
  const formatted = pathPercent(value)
  return value < 1 && formatted === '100%' ? '<100%' : formatted
}
