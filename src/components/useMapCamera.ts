import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { MapLayout } from './mapLayout'
import { mapViewportFit, maximumFittedMapSize } from './mapViewport'
import { boundCamera, cameraProjection, cameraViewBox, fitCamera, interpolateMapCamera, maximumZoom, moveCamera, revealCameraPoint, zoomStep } from './mapCamera'
import type { CameraPoint, MapCamera } from './mapCamera'

const dragThreshold = 5
const zoomDuration = 180
const point = (event: MouseEvent): CameraPoint => ({ x: event.clientX, y: event.clientY })
const distance = (a: CameraPoint, b: CameraPoint) => Math.hypot(a.x - b.x, a.y - b.y)
const center = (a: CameraPoint, b: CameraPoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export function useMapCamera(layout: MapLayout, wideLayout: MapLayout, regionId: string, starfield: RefObject<HTMLDivElement | null>) {
  const viewport = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const camera = useRef(fitCamera)
  const previous = useRef({ layout, regionId })
  const controls = useRef<{ zoom: (factor: number) => void; fit: () => void } | null>(null)
  const zoomIn = useCallback(() => controls.current?.zoom(zoomStep), [])
  const zoomOut = useCallback(() => controls.current?.zoom(1 / zoomStep), [])
  const fit = useCallback(() => controls.current?.fit(), [])
  const [limit, setLimit] = useState<'fit' | 'maximum' | 'between'>('fit')

  useLayoutEffect(() => {
    const surface = viewport.current
    const map = svg.current
    if (!surface || !map) return
    const old = previous.current
    previous.current = { layout, regionId }
    if (old.regionId !== regionId) camera.current = fitCamera
    else if (old.layout !== layout) {
      const current = camera.current
      const oldCenter = { x: current.x + old.layout.width / (2 * current.zoom), y: current.y + old.layout.height / (2 * current.zoom) }
      // Anchor responsive reflows to the nearest retained node when possible.
      let anchor: CameraPoint | undefined
      let closest = Infinity
      let nextCenter = { x: oldCenter.x * layout.width / old.layout.width, y: oldCenter.y * layout.height / old.layout.height }
      for (const [id, place] of old.layout.nodePositions) {
        const next = layout.nodePositions.get(id)
        if (!next) continue
        const separation = distance(oldCenter, place)
        if (separation >= closest) continue
        closest = separation
        anchor = place
        nextCenter = next
      }
      camera.current = boundCamera({
        zoom: current.zoom,
        x: nextCenter.x + (anchor ? (oldCenter.x - anchor.x) * layout.width / old.layout.width : 0) - layout.width / (2 * current.zoom),
        y: nextCenter.y + (anchor ? (oldCenter.y - anchor.y) * layout.height / old.layout.height : 0) - layout.height / (2 * current.zoom),
      }, layout)
    }

    const stars = starfield.current
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const toolbarButton = surface.querySelector<HTMLElement>('[data-map-controls] button')
    let rect = map.getBoundingClientRect()
    let projection = cameraProjection(layout, rect, maximumFittedMapSize(layout, wideLayout, rect))
    let frame = 0
    let animation: { from: MapCamera; to: MapCamera; startedAt: number } | undefined
    let starTransform: string | undefined
    function drawStarfield(current: MapCamera) {
      if (!stars) return
      let transform = ''
      if (!motion.matches && current.zoom > 1) {
        // Project the map centre relative to fit. A centred zoom only scales
        // the stars, while pans and off-centre zooms move them with the map.
        const offset = (span: number, position: number, viewportSpan: number) => {
          const pixels = (span / 2 * (current.zoom - 1) - position * current.zoom) * projection.scale
          const limit = viewportSpan * .1
          return Math.max(-limit, Math.min(limit, pixels * .15))
        }
        const x = offset(layout.width, current.x, rect.width)
        const y = offset(layout.height, current.y, rect.height)
        const scale = 1 + .01 * (current.zoom - 1)
        transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`
      }
      if (transform !== starTransform) {
        stars.style.transform = transform
        starTransform = transform
      }
    }
    function draw() {
      if (projection.scale <= 0) return
      const current = camera.current
      const { x, y, width, height } = cameraViewBox(current, rect, projection)
      map!.setAttribute('viewBox', `${x} ${y} ${width} ${height}`)
      drawStarfield(current)
      const nextLimit = current.zoom === 1 ? 'fit' : current.zoom === maximumZoom ? 'maximum' : 'between'
      if (surface!.dataset.mapZoomLimit !== nextLimit) {
        surface!.dataset.mapZoomLimit = nextLimit
        setLimit(nextLimit)
      }
    }
    function tick(now: number) {
      frame = 0
      if (animation) {
        const progress = (now - animation.startedAt) / zoomDuration
        camera.current = interpolateMapCamera(animation.from, animation.to, progress)
        if (progress >= 1) animation = undefined
      }
      draw()
      if (animation) frame = requestAnimationFrame(tick)
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(tick)
    }
    function cancelZoom() {
      if (!animation) return
      animation = undefined
      cancelAnimationFrame(frame)
      frame = 0
    }
    function update(next: MapCamera) {
      cancelZoom()
      const current = camera.current
      if (next.x === current.x && next.y === current.y && next.zoom === current.zoom) return
      camera.current = next
      schedule()
    }
    function animate(next: MapCamera) {
      const current = camera.current
      if (motion.matches || next.x === current.x && next.y === current.y && next.zoom === current.zoom) {
        update(next)
        return
      }
      animation = { from: current, to: next, startedAt: performance.now() }
      schedule()
    }
    function zoomAt(position: CameraPoint, factor: number) {
      const zoom = animation?.to.zoom ?? camera.current.zoom
      const next = boundCamera({ ...camera.current, zoom: zoom * factor }, layout).zoom
      if (next !== zoom) animate(moveCamera(camera.current, layout, projection, position, position, next / camera.current.zoom))
    }
    function move(from: CameraPoint, to: CameraPoint, factor = 1) {
      update(moveCamera(camera.current, layout, projection, from, to, factor))
    }
    function motionChanged() {
      if (motion.matches && animation) update(animation.to)
      drawStarfield(camera.current)
    }
    controls.current = {
      zoom(factor) {
        zoomAt({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, factor)
      },
      fit: () => animate(fitCamera),
    }

    // Choose the toolbar position from the unreserved fit so its placement
    // stays fixed while the camera moves and doesn't oscillate on resize.
    function resizeViewport() {
      const bounds = map!.getBoundingClientRect()
      const size = toolbarButton?.offsetWidth ?? 0
      const inset = Number.parseFloat(getComputedStyle(surface!).getPropertyValue('--map-controls-inset'))
      const { placement, projection: nextProjection } = mapViewportFit(layout, wideLayout, bounds, size, inset)
      surface!.dataset.mapToolbarPosition = placement?.corner ?? 'bottom-right'
      surface!.toggleAttribute('data-map-toolbar-vertical', placement?.vertical ?? false)
      if (rect.width !== bounds.width || rect.height !== bounds.height || projection.scale !== nextProjection.scale) cancelZoom()
      rect = bounds
      projection = nextProjection
      draw()
    }
    resizeViewport()
    const resize = new ResizeObserver(resizeViewport)
    resize.observe(surface)

    const pointers = new Map<number, CameraPoint>()
    let dragging = false
    let suppressClick = false
    const onControl = (event: Event) => event.target instanceof Element && Boolean(event.target.closest('[data-map-controls]'))
    function wheel(event: WheelEvent) {
      const mode = event.deltaMode
      if (event.ctrlKey || event.metaKey || onControl(event) || event.deltaY === 0) return
      event.preventDefault()
      const unit = mode === 1 ? 16 : mode === 2 ? surface!.clientHeight : 1
      const delta = Math.max(-160, Math.min(160, event.deltaY * unit))
      const position = point(event)
      if (!pointers.size) zoomAt(position, Math.exp(-delta * .004))
    }
    function capture(id: number) {
      // A finger can be cancelled by the OS while capture is being transferred.
      try { surface!.setPointerCapture(id) } catch { /* pointer already inactive */ }
    }
    function startDrag() {
      dragging = true
      suppressClick = true
      surface!.dataset.mapDragging = 'true'
      for (const id of pointers.keys()) capture(id)
    }
    function down(event: PointerEvent) {
      if (event.button !== 0 || onControl(event) || pointers.size >= 2) return
      if (pointers.size && event.pointerType !== 'touch') return
      if (!pointers.size) {
        cancelZoom()
        suppressClick = false
      }
      pointers.set(event.pointerId, point(event))
      if (pointers.size === 2) startDrag()
    }
    function drag(event: PointerEvent) {
      const origin = pointers.get(event.pointerId)
      if (!origin) return
      const next = point(event)
      if (!dragging) {
        if (distance(origin, next) < dragThreshold) return
        startDrag()
      }
      const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1]
      pointers.set(event.pointerId, next)
      if (other) move(center(origin, other), center(next, other), Math.max(8, distance(next, other)) / Math.max(8, distance(origin, other)))
      else move(origin, next)
    }
    function finish(event: PointerEvent) {
      pointers.delete(event.pointerId)
      if (!pointers.size) endDrag()
    }
    function endDrag() {
      const ids = [...pointers.keys()]
      pointers.clear()
      dragging = false
      delete surface!.dataset.mapDragging
      for (const id of ids) if (surface!.hasPointerCapture(id)) surface!.releasePointerCapture(id)
    }
    function blur() {
      cancelZoom()
      endDrag()
    }
    function lost(event: PointerEvent) {
      // Ignore the original touch target losing its implicit capture to the viewport.
      if (event.target === surface) finish(event)
    }
    function leave(event: PointerEvent) {
      if (!dragging) finish(event)
    }
    function click(event: MouseEvent) {
      if (!suppressClick || event.detail === 0 || onControl(event)) return
      event.preventDefault()
      event.stopPropagation()
    }
    function focus(event: FocusEvent) {
      if (dragging || !(event.target instanceof Element) || !event.target.matches('[data-node-id]:focus-visible')) return
      const id = event.target.getAttribute('data-node-id')
      const position = id && layout.nodePositions.get(id)
      if (position) update(revealCameraPoint(camera.current, layout, position, layout.hitRadius + 12))
    }

    surface.addEventListener('wheel', wheel, { passive: false })
    surface.addEventListener('pointerdown', down)
    surface.addEventListener('pointermove', drag)
    surface.addEventListener('pointerup', finish)
    surface.addEventListener('pointercancel', finish)
    surface.addEventListener('lostpointercapture', lost)
    surface.addEventListener('pointerleave', leave)
    surface.addEventListener('click', click, true)
    surface.addEventListener('focusin', focus)
    window.addEventListener('blur', blur)
    motion.addEventListener('change', motionChanged)
    return () => {
      endDrag()
      resize.disconnect()
      cancelAnimationFrame(frame)
      surface.removeEventListener('wheel', wheel)
      surface.removeEventListener('pointerdown', down)
      surface.removeEventListener('pointermove', drag)
      surface.removeEventListener('pointerup', finish)
      surface.removeEventListener('pointercancel', finish)
      surface.removeEventListener('lostpointercapture', lost)
      surface.removeEventListener('pointerleave', leave)
      surface.removeEventListener('click', click, true)
      surface.removeEventListener('focusin', focus)
      window.removeEventListener('blur', blur)
      motion.removeEventListener('change', motionChanged)
    }
  }, [layout, wideLayout, regionId, starfield])

  return { viewport, svg, limit, zoomIn, zoomOut, fit }
}
