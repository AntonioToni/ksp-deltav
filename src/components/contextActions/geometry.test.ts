import { expect, test } from 'vitest'
import { beside, point, sameRevision } from './geometry'

const viewport = { left: 10, top: 10, right: 1010, bottom: 710 }
const cases: [string, number, number, number, number][] = [
  ['right below', 100, 130, 108, 138],
  ['left below', 918, 90, 622, 98],
  ['right above', 490, 600, 498, 310],
  ['left above', 940, 670, 644, 380],
  ['exact fit below and right', 714, 420, 722, 428],
  ['fraction past exact fit', 714.25, 420.5, 418.25, 130.5],
  ['near top left', 10.1, 10.5, 18.1, 18.5],
  ['near bottom right', 1009.75, 709.75, 713.75, 419.75],
]
for (const [label, x, y, left, top] of cases) test(label, () => {
  expect(beside(point(x, y), viewport, 288, 282)).toEqual({ left, top })
})

test('constrained axes choose more room then clamp only those axes', () => {
  const small = { left: 10, top: 10, right: 490, bottom: 390 }
  expect(beside(point(225, 200), small, 288, 282)).toEqual({ left: 202, top: 108 })
  expect(beside(point(265, 232), small, 288, 282)).toEqual({ left: 10, top: 10 })
  expect(beside(point(40, 232), small, 288, 282)).toEqual({ left: 48, top: 10 })
  expect(beside(point(248, 24), small, 288, 282)).toEqual({ left: 202, top: 32 })
  expect(beside(point(180, 120), small, 480, 380)).toEqual({ left: 10, top: 10 })
})

test('layout already measured after wrapping', () => {
  const p = point(112.5, 367)
  expect(beside(p, viewport, 288, 300)).toEqual({ left: 120.5, top: 375 })
  expect(beside(p, viewport, 288, 347)).toEqual({ left: 120.5, top: 12 })
})

test('offset visual viewport, with safe insets already included', () => {
  const visible = { left: 83.25, right: 905.5, top: 150, bottom: 784.5 }
  expect(beside(point(609.5, 494.5), visible, 288, 282)).toEqual({ left: 617.5, top: 502.5 })
  expect(beside(point(610, 495), visible, 288, 282)).toEqual({ left: 314, top: 205 })
})

test('keyboard and button anchors use the full invoking rectangle', () => {
  const trigger = { left: 685, right: 829, top: 624, bottom: 668 }
  expect(beside(trigger, viewport, 288, 282)).toEqual({ left: 389, top: 334 })
})

test('a replaced owner invalidates the target even when IDs and values match', () => {
  const plan = { id: 1 }
  expect(sameRevision([plan, 1], [plan, 1])).toBe(true)
  expect(sameRevision([plan, 1], [{ ...plan }, 1])).toBe(false)
  expect(sameRevision([plan, 1], [plan, 2])).toBe(false)
})

test('a replacement card keeps the original directions only where its own size fits', () => {
  const anchor = point(510, 350)
  const panel = { left: 214, right: 502, top: 42, bottom: 342 }
  expect(beside(anchor, viewport, 370, 240, panel)).toEqual({ left: 132, top: 102 })
  expect(beside(anchor, viewport, 370, 340, panel)).toEqual({ left: 132, top: 358 })
  expect(beside(point(220, 100), viewport, 370, 340, panel)).toEqual({ left: 228, top: 108 })
})
