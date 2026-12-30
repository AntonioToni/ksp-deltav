import type { Point } from './contract'

type Bounds = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>
const gap = 8

// The anchor is either a zero-size client point or the invoking control's bounds.
// An exact fit stays on the preferred side. If neither fits, minimize the clamp.
function axis(start: number, end: number, min: number, max: number, size: number) {
  const after = max - end - gap
  const before = start - min - gap
  const forward = after >= size || (before < size && after >= before)
  const position = forward ? end + gap : start - gap - size
  return Math.max(min, Math.min(position, max - size))
}

export function beside(anchor: Bounds, viewport: Bounds, width: number, height: number) {
  return {
    left: axis(anchor.left, anchor.right, viewport.left, viewport.right, width),
    top: axis(anchor.top, anchor.bottom, viewport.top, viewport.bottom, height),
  }
}

// Read once when resolving a target. A menu change can rerun placement, a pan cannot.
export function markerRect(el: Element, point: Point) {
  const shape = el.matches('[data-signal-map-body],[data-node-id]') && el.querySelector('circle')
  if (shape) return shape.getBoundingClientRect()
  if (el.matches('[data-body-label],[data-body-id],[data-relay-body-radius]')) return el.getBoundingClientRect()
  return new DOMRect(point.x - 12, point.y - 12, 24, 24)
}

function intersection(a: DOMRect, b: DOMRect) {
  return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
    * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
}

function pad(r: DOMRect, gap: number) {
  return new DOMRect(r.x - gap, r.y - gap, r.width + 2 * gap, r.height + 2 * gap)
}

export function place(source: Element, point: Point, screen: DOMRect, width: number, height: number, sheet: boolean) {
  const target = pad(markerRect(source, point), 9)
  const plot = source.closest('[data-map-viewport],[data-testid=signal-orbit-map]')?.getBoundingClientRect() ?? screen
  const limit = (x: number, y: number) => new DOMRect(
    Math.max(screen.left, Math.min(x, screen.right - width)),
    Math.max(screen.top, Math.min(y, screen.bottom - height)), width, height)
  const bottom = limit(screen.left, screen.bottom - height)
  if (sheet) {
    const top = limit(screen.left, screen.top)
    return intersection(bottom, target) && !intersection(top, target) ? top : bottom
  }
  const rects = (selector: string) => Array.from(document.querySelectorAll(selector), el => el.getBoundingClientRect())
  const controls = rects('[data-map-controls], [aria-label="Map camera controls"], .act-tools')
  const markers = rects('[data-chain-node] > circle:first-child, [data-node-id][aria-pressed=true] > circle:first-of-type')
  const routes = rects('[data-route-edge], [data-link-hit-area]').map(r => pad(r, 3))
  const candidates: DOMRect[] = []
  const ys = [point.y - 24, point.y - height + 24, plot.top + 6, plot.bottom - height - 6,
    ...markers.map(r => r.top - height - 8)]
  const xs = [target.right, target.left - width, plot.right - width - 6, plot.left + 6]
  for (const x of xs) for (const y of ys) candidates.push(limit(x, y))
  for (const y of [target.bottom, target.top - height]) candidates.push(limit(point.x - width / 2, y))
  // Lexicographic placement. Never let many minor improvements outweigh hiding the subject.
  const rank = (r: DOMRect) => [
    intersection(r, target),
    controls.some(c => intersection(r, c)) ? 1 : 0,
    markers.filter(m => intersection(r, m)).length,
    Math.round(width * height - intersection(r, plot)),
    routes.filter(e => intersection(r, e)).length,
    Math.hypot(Math.max(0, r.left - point.x, point.x - r.right), Math.max(0, r.top - point.y, point.y - r.bottom)),
    Math.abs(point.y - (r.y + 24)),
  ]
  return candidates.map(rect => ({ rect, order: rank(rect) })).sort((a, b) => {
    for (const [i, value] of a.order.entries()) if (value !== b.order[i]) return value - b.order[i]!
    return 0
  })[0]!.rect
}
