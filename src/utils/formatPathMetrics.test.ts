import { expect, it } from 'vitest'
import { boundedPercent } from './formatPathMetrics'

it.each([
  [0, '0%'],
  [0.00001, '<0.01%'],
  [.713, '71.3%'],
  [.999949, '99.99%'],
  [.999999999, '<100%'],
  [1 - Number.EPSILON, '<100%'],
  [1, '100%'],
] as const)('formats the conservative bound %s as %s', (value, expected) => {
  expect(boundedPercent(value)).toBe(expected)
})
