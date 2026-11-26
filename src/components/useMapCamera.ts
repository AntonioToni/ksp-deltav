import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { MapLayout } from './mapLayout'
import { maximumMapSize } from './mapViewport'
import { boundCamera, cameraProjection, fitCamera, mapToolbarCorner, maximumZoom, moveCamera, revealCameraPoint, zoomStep } from './mapCamera'
import type { CameraPoint, MapCamera } from './mapCamera'

const dragThreshold = 5
const point = (event: MouseEvent): CameraPoint => ({ x: event.clientX, y: event.clientY })
const distance = (a: CameraPoint, b: CameraPoint) => Math.hypot(a.x - b.x, a.y - b.y)
const center = (a: CameraPoint, b: CameraPoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export function useMapCamera(layout: MapLayout, regionId: string) {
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

    let frame = 0
    const draw = () => {
      frame = 0
      const { x, y, zoom } = camera.current
      map.setAttribute('viewBox', `${x} ${y} ${layout.width / zoom} ${layout.height / zoom}`)
      const nextLimit = zoom === 1 ? 'fit' : zoom === maximumZoom ? 'maximum' : 'between'
      if (surface.dataset.mapZoomLimit !== nextLimit) {
        surface.dataset.mapZoomLimit = nextLimit
        setLimit(nextLimit)
      }
    }
    function update(next: MapCamera) {
      const current = camera.current
      if (next.x === current.x && next.y === current.y && next.zoom === current.zoom) return
      camera.current = next
      if (!frame) frame = requestAnimationFrame(draw)
    }
    function move(from: CameraPoint, to: CameraPoint, factor = 1) {
      update(moveCamera(camera.current, layout, cameraProjection(layout, map!.getBoundingClientRect()), from, to, factor))
    }
    controls.current = {
      zoom(factor) {
        const rect = map.getBoundingClientRect()
        const midpoint = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        move(midpoint, midpoint, factor)
      },
      fit: () => update(fitCamera),
    }
    draw()

    const toolbarButton = surface.querySelector<HTMLElement>('[data-map-controls] button')
    const maximum = maximumMapSize(layout)
    // Pick a stable corner from the fitted map. Panning does not move the toolbar.
    const placeToolbar = () => {
      if (!toolbarButton) return
      const size = toolbarButton.offsetWidth
      const bounds = surface.getBoundingClientRect()
      const width = Math.min(bounds.width, maximum.width)
      const height = Math.min(bounds.height, maximum.height)
      const fitted = new DOMRect(bounds.left + (bounds.width - width) / 2, bounds.top + (bounds.height - height) / 2, width, height)
      const placement = mapToolbarCorner(bounds, { width: size * 3 + 2, height: size + 2 }, 8,
        cameraProjection(layout, fitted), layout.nodePositions.values(), Math.max(layout.hitRadius, layout.radius + 15) + 4)
      surface.dataset.mapToolbarPosition = placement?.corner ?? 'bottom-right'
      surface.toggleAttribute('data-map-toolbar-vertical', placement?.vertical ?? false)
      // Reserve a strip only when no corner can avoid fitted node targets.
      surface.toggleAttribute('data-map-toolbar-strip', !placement)
      surface.style.setProperty('--map-toolbar-space', `${size + 12}px`)
    }
    placeToolbar()
    const resize = new ResizeObserver(placeToolbar)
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
      move(position, position, Math.exp(-delta * .004))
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
      if (!pointers.size) suppressClick = false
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
    window.addEventListener('blur', endDrag)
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
      window.removeEventListener('blur', endDrag)
    }
  }, [layout, regionId])

  return { viewport, svg, limit, zoomIn, zoomOut, fit }
}
