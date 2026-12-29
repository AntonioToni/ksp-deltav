// Timeline compares the decimal seconds that round-trip through campaign JSON.
// One tick is 10^-324 seconds, the smallest decimal place in a finite Number's
// shortest spelling, including 5e-324. This is a common denominator for exact
// integer arithmetic, never a tolerance. Keep ticks out of storage and React.
// A whole-second schedule can do the same arithmetic directly with safe integers.
const places = 324
const unit = 10n ** BigInt(places)
const powers = new Map<number, bigint>()

export function ticks(seconds: number): bigint {
  if (Number.isInteger(seconds)) return BigInt(seconds) * unit
  const [value, exponent] = String(seconds).split('e')
  const [whole, fraction = ''] = value!.split('.')
  const shift = places + Number(exponent ?? 0) - fraction.length
  let factor = powers.get(shift)
  if (factor === undefined) {
    factor = 10n ** BigInt(shift)
    powers.set(shift, factor)
  }
  return BigInt(whole! + fraction) * factor
}

export function asSeconds(value: bigint | number): number {
  return typeof value === 'number' ? value : Number(value + 'e-' + places)
}

// The instant just before Earth's epoch can require 324 fractional digits at
// 23:59:59. Preserve those before subtracting the day. Limit BigInt input
// to the number of decimal places supported by Number.
export function withFraction(whole: number, digits: string): number {
  return asSeconds(ticks(whole) + BigInt(digits.slice(0, places).padEnd(places, '0')))
}

export function addSeconds(a: number, b: number): number {
  if (!a || !b || (Number.isInteger(a) && Number.isInteger(b)) || !Number.isFinite(a + b)) return a + b
  return asSeconds(ticks(a) + ticks(b))
}

export function minuteSeconds(minutes: number): number {
  if (Number.isInteger(minutes) || !Number.isFinite(minutes)) return minutes * 60
  return asSeconds(ticks(minutes) * 60n)
}

export function prepMinutes(seconds: number): number {
  if (Number.isInteger(seconds)) return seconds / 60
  return asSeconds(ticks(seconds) / 60n)
}

// Compare before converting a derived end back to Number. Tiny durations at a
// large UT can end after the reference even if the labels show the same instant.
export function endsAfter(start: number, duration: number, reference: number) {
  if (!duration || (Number.isInteger(start) && Number.isInteger(duration))) return start + duration > reference
  // During pan most event bounds are far away. Whole-second lower and
  // upper bounds are exact, so only close comparisons need decimal arithmetic.
  if (Math.floor(start) + Math.floor(duration) > reference) return true
  if (Math.ceil(start) + Math.ceil(duration) <= reference) return false
  return ticks(start) + ticks(duration) > ticks(reference)
}
