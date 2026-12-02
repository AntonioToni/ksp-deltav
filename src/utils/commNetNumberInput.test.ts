import { describe, expect, it } from 'vitest'
import { groupCommNetDecimal, parseCommNetDraft, shiftCommNetDecimal } from './commNetNumberInput'

describe('CommNet decimal input', () => {
  it.each([
    ['3531600000000', '3,531,600,000,000'],
    ['84159.2864796305', '84,159.2864796305'],
    ['-9203544.617501413', '-9,203,544.617501413'],
    ['1000.000e-16', '1,000.000e-16'],
    ['1.23e+11', '1.23e+11'],
  ])('groups %s without changing its digits', (raw, grouped) => {
    expect(groupCommNetDecimal(raw)).toBe(grouped)
    expect(parseCommNetDraft(grouped)).toBe(raw)
  })

  it.each(['', '-', '+.', '12.', '-.5', '1e-', '1.2E+'])('accepts draft %s', draft => {
    expect(parseCommNetDraft(draft)).toBe(draft)
  })

  it.each(['1,23', '1234,567', '2,5.6', '1.2.3', '0x10', 'Infinity'])('rejects ambiguous or invalid text %s', draft => {
    expect(parseCommNetDraft(draft)).toBeNull()
  })

  it('converts every prefix with no loss of significant digits', () => {
    const metres = '100000000000.123456789'
    for (const [places, display] of [
      [0, metres],
      [3, '100000000.000123456789'],
      [6, '100000.000000123456789'],
      [9, '100.000000000123456789'],
      [12, '0.100000000000123456789'],
    ] as const) {
      expect(shiftCommNetDecimal(metres, -places)).toBe(display)
      expect(shiftCommNetDecimal(display, places)).toBe(metres)
    }
  })

  it('converts exponents and handles incomplete or extremely small drafts', () => {
    expect(shiftCommNetDecimal('1.00000000000000001e+11', -9)).toBe('100.000000000000001')
    expect(shiftCommNetDecimal('.125e-8', 9)).toBe('1.25')
    expect(shiftCommNetDecimal('1e-310', 12)).toBe('1e-298')
    expect(shiftCommNetDecimal('1e-', 9)).toBeNull()
    expect(shiftCommNetDecimal('0', -9)).toBe('0')
  })
})
