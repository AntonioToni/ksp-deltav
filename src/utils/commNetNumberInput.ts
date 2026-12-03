const decimal = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/
const partialDecimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d*)?$|^[+-]?\.?$/
const groupedDecimal = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d*)?(?:[eE][+-]?\d*)?$/

export function parseCommNetDraft(value: string): string | null {
  const text = value.trim()
  if (groupedDecimal.test(text)) return text.replaceAll(',', '')
  return partialDecimal.test(text) ? text : null
}

export function groupCommNetDecimal(value: string): string {
  const match = /^([+-]?)(\d{4,})(.*)$/.exec(value)
  if (!match) return value
  const [, sign = '', digits = '', remainder = ''] = match
  const firstLength = digits.length % 3 || 3
  const groups = digits.slice(firstLength).match(/\d{3}/g) ?? []
  return `${sign}${[digits.slice(0, firstLength), ...groups].join(',')}${remainder}`
}

/** Scale by a positive integer and a power of ten without rounding the digits. */
export function shiftCommNetDecimal(value: string, places: number, multiplier = 1): string | null {
  const match = decimal.exec(value)
  if (!match) return null
  const [, sign = '', integer = '', fraction = '', exponent = '0'] = match
  if (!integer && !fraction) return null
  const power = Number(exponent) + places
  if (!Number.isSafeInteger(power)) return null
  const digits = multiplier === 1 ? integer + fraction : String(BigInt(integer + fraction) * BigInt(multiplier))
  const point = digits.length - fraction.length + power
  if (point < -24 || point > digits.length + 24) {
    if (multiplier !== 1) return `${sign}${digits}e${power - fraction.length}`
    return `${sign}${integer || '0'}${fraction ? `.${fraction}` : ''}e${power}`
  }
  const whole = (point <= 0 ? '0' : digits.slice(0, point).padEnd(point, '0')).replace(/^0+(?=\d)/, '')
  const rest = (point < 0 ? digits.padStart(digits.length - point, '0') : digits.slice(point)).replace(/0+$/, '')
  return `${sign}${whole}${rest ? `.${rest}` : ''}`
}
