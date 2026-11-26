import { describe, expect, it } from 'vitest'
import { boundCamera, cameraProjection, fitCamera, maximumZoom, moveCamera, revealCameraPoint } from './mapCamera'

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
})
