import { formatScienceRateBitsPerSecond } from './formatScienceRate'
import type { MetricRange } from './orbitalPathEnvelope'
import type { PathRadio } from './signalPath'

const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
export const distanceUnit = (value: number) => value >= 1e12 ? [1e12, 'Tm'] as const : value >= 1e9 ? [1e9, 'Gm'] as const
  : value >= 1e6 ? [1e6, 'Mm'] as const : value >= 1000 ? [1000, 'km'] as const : [1, 'm'] as const
export const distance = (value: number): string => {
  const [scale, unit] = distanceUnit(value)
  return `${format.format(value / scale)} ${unit}`
}

const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
export const pathPercent = (value: number) => value > 0 && value < .0001 ? '<0.01%' : `${decimal.format(value * 100)}%`
export const pathRate = (value: number | null) => value === null ? 'Unknown' : formatScienceRateBitsPerSecond(value)

export function describePathBound(hops: PathRadio['hops'], bound: MetricRange['min'], limit = 'limiting hop') {
  const hop = bound.hop === null ? 'Unknown' : hops[bound.hop]?.name ?? 'Unknown'
  return bound.path === 'direct' ? 'Direct' : bound.path === 'none' ? 'Neither within range'
    : bound.path === 'relay' ? `Via relays${bound.hop === null ? '' : ` · ${limit} ${hop}`}` : hop
}

/** Keep a rounded upper label from implying exact full strength. */
export function boundedPercent(value: number): string {
  const formatted = pathPercent(value)
  return value < 1 && formatted === '100%' ? '<100%' : formatted
}
