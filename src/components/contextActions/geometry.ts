export type Bounds = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>
export const point = (x: number, y: number): Bounds => ({ left: x, right: x, top: y, bottom: y })

const gap = 8

function axis(start: number, end: number, min: number, max: number, size: number, preferBefore: boolean) {
  const after = max - end - gap
  const before = start - min - gap
  const forward = before < size ? after >= before : !preferBefore && after >= size
  return Math.max(min, Math.min(forward ? end + gap : start - gap - size, max - size))
}

export function beside(anchor: Bounds, viewport: Bounds, width: number, height: number, previous?: Bounds) {
  return {
    left: axis(anchor.left, anchor.right, viewport.left, viewport.right, width, !!previous && previous.right <= anchor.left),
    top: axis(anchor.top, anchor.bottom, viewport.top, viewport.bottom, height, !!previous && previous.bottom <= anchor.top),
  }
}

export function sameRevision(before: readonly unknown[], after: readonly unknown[]) {
  return before.length === after.length && before.every((value, i) => Object.is(value, after[i]))
}

export function geometry(svg: SVGSVGElement, includeTransform = false) {
  const { x, y, width, height } = svg.getBoundingClientRect()
  const viewport = window.visualViewport
  const ctm = includeTransform && svg.getScreenCTM()
  return [x, y, width, height, svg.getAttribute('viewBox'), svg.getAttribute('data-camera'), viewport?.offsetLeft, viewport?.offsetTop,
    viewport?.width, viewport?.height, window.innerWidth, window.innerHeight,
    ...(ctm ? [ctm.a, ctm.b, ctm.c, ctm.d, ctm.e, ctm.f, ctm.is2D] : [])]
}

export type Marker = SVGGElement & { dataset: { actionKey: string } }
export const markers = (svg: SVGSVGElement) => Array.from(svg.querySelectorAll<Marker>('g[data-action-key]'))
export const glyph = (marker: SVGGElement) => (marker.querySelector('[data-action-glyph]') ?? marker.firstElementChild!).getBoundingClientRect()

// Read the actual projected hit shapes only on invocation. Labels and strokes
// outside a participating group never opt an otherwise blank point in.
export function hits(svg: SVGSVGElement, marker: Marker, x: number, y: number) {
  const client = new DOMPoint(x, y)
  const matrix = svg.getScreenCTM()
  if (!matrix || !Number.isFinite(client.matrixTransform(matrix.inverse()).x)) return []
  return markers(svg).filter(candidate => {
    const shape = candidate.firstElementChild
    if (!(shape instanceof SVGGeometryElement)) return false
    const transform = shape.getScreenCTM()
    if (!transform) return false
    const local = client.matrixTransform(transform.inverse())
    return Number.isFinite(local.x) && Number.isFinite(local.y) && (candidate === marker || shape.isPointInFill(local))
  })
}
