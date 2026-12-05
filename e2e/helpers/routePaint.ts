import { expect, type Locator } from '@playwright/test'

export async function expectPaintedPath(path: Locator, motion: 'animated' | 'static') {
  // Axis-aligned paths can paint a stroke even when their geometric box has zero area.
  const paint = await path.evaluate((element: SVGPathElement) => {
    let hidden = false
    for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor)
      if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) hidden = true
    }
    const style = getComputedStyle(element)
    return {
      hidden, length: element.getTotalLength(), stroke: style.stroke,
      width: Number.parseFloat(style.strokeWidth), opacity: Number(style.strokeOpacity),
      animation: style.animationName,
    }
  })
  expect(paint.hidden, 'The path and its ancestors are displayed').toBe(false)
  expect(paint.length).toBeGreaterThan(0)
  expect(paint.stroke).not.toMatch(/^(none|transparent)$|^rgba\(.*?, 0\)$|\/ 0\)$/)
  expect(paint.width).toBeGreaterThan(0)
  expect(paint.opacity).toBeGreaterThan(0)
  if (motion === 'animated') expect(paint.animation).not.toBe('none')
  else expect(paint.animation).toBe('none')
}

export async function expectRouteAnimationDisabled(flow: Locator) {
  await expect(flow).toHaveCSS('display', 'none')
  await expect(flow.locator('path.route-flow-trail').first()).toHaveCSS('animation-name', 'none')
}
