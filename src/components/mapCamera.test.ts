import { describe, expect, it } from 'vitest'
import { boundCamera, cameraProjection, cameraViewBox, fitCamera, interpolateMapCamera, mapToolbarCorner, maximumZoom, moveCamera, revealCameraPoint } from './mapCamera'

const layout = { width: 800, height: 400 }
const viewport = { width: 1000, height: 800, left: 100, top: 20 } as DOMRectReadOnly
const projection = cameraProjection(layout, viewport)

describe('map camera', () => {
  it('uses the drawn origin inside centered SVG letterboxing', () => {
    expect(projection).toEqual({ scale: 1.25, x: 100, y: 170 })
    expect(cameraProjection(layout, { ...viewport, width: 800, height: 250 })).toEqual({ scale: .625, x: 250, y: 20 })
  })

  it('keeps a world point under the pointer across zoom and resize', () => {
    const pointer = { x: 400, y: 420 }
    const camera = moveCamera(fitCamera, layout, projection, pointer, pointer, 2)
    expect(camera).toEqual({ x: 120, y: 100, zoom: 2 })
    const nextProjection = cameraProjection(layout, { ...viewport, width: 800, height: 250 })
    const nextPointer = { x: 400, y: 145 }
    expect(moveCamera(camera, layout, nextProjection, nextPointer, nextPointer, .5)).toEqual(fitCamera)
  })

  it('keeps the old fitted projection while painting the full surface', () => {
    const projected = cameraProjection(layout, viewport, { width: 640, height: 320 })
    expect(projected).toEqual({ scale: .8, x: 280, y: 260 })
    expect(cameraViewBox(fitCamera, viewport, projected)).toEqual({ x: -225, y: -300, width: 1250, height: 1000 })
    expect(cameraViewBox({ x: 200, y: 100, zoom: 2 }, viewport, projected)).toEqual({ x: 87.5, y: -50, width: 625, height: 500 })
  })

  it('keeps the focal point fixed while interpolating the camera span', () => {
    const cursor = { x: 400, y: 420 }
    const target = moveCamera(fitCamera, layout, projection, cursor, cursor, 2)
    const intermediate = interpolateMapCamera(fitCamera, target, .5)
    expect(intermediate.zoom).toBeGreaterThan(1)
    expect(intermediate.zoom).toBeLessThan(2)
    expect(intermediate.x + (cursor.x - projection.x) / (projection.scale * intermediate.zoom)).toBeCloseTo(240)
    expect(intermediate.y + (cursor.y - projection.y) / (projection.scale * intermediate.zoom)).toBeCloseTo(200)
    expect(interpolateMapCamera(fitCamera, target, 1)).toEqual(target)
  })

  it('pans by the gesture distance in map units', () => {
    const start = { x: 400, y: 420 }
    const next = { x: 350, y: 395 }
    expect(moveCamera({ x: 120, y: 100, zoom: 2 }, layout, projection, start, next))
      .toEqual({ x: 140, y: 110, zoom: 2 })
  })

  it('bounds zoom and position so the complete map can always be recovered', () => {
    const limited = boundCamera({ x: -100, y: 1000, zoom: 100 }, layout)
    expect(limited).toEqual({ x: 0, y: layout.height * (1 - 1 / maximumZoom), zoom: maximumZoom })
    expect(boundCamera({ x: 300, y: 100, zoom: .2 }, layout)).toEqual(fitCamera)
  })

  it('reveals a keyboard target only when it lies outside the padded camera', () => {
    const camera = { x: 120, y: 100, zoom: 2 }
    expect(revealCameraPoint(camera, layout, { x: 250, y: 160 }, 20)).toEqual(camera)
    expect(revealCameraPoint(camera, layout, { x: 98, y: 310 }, 20)).toEqual({ x: 78, y: 130, zoom: 2 })
  })

  it('places the toolbar away from fitted node targets on a tight viewport', () => {
    const bounds = { top: 0, left: 0, right: 320, bottom: 210 } as DOMRectReadOnly
    const toolbar = { width: 116, height: 40 }
    const projection = { x: 0, y: 0, scale: .5 }
    expect(mapToolbarCorner(bounds, toolbar, 8, projection, [{ x: 300, y: 200 }], 30)).toEqual({ corner: 'bottom-right', vertical: false })
    expect(mapToolbarCorner(bounds, toolbar, 8, projection, [{ x: 500, y: 365 }], 30)).toEqual({ corner: 'bottom-left', vertical: false })
    expect(mapToolbarCorner(bounds, toolbar, 8, projection, [
      { x: 30, y: 30 }, { x: 600, y: 30 }, { x: 30, y: 390 }, { x: 600, y: 390 },
    ], 30)).toBeNull()
  })
})
