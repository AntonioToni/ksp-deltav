import { expect, type Page } from '@playwright/test'

export async function inspectAt(page: Page, name: string, point: { x: number; y: number }) {
  const panel = page.locator('[data-context-panel]')
  await panel.getByRole('button', { name: 'View body information' }).click()
  const card = page.getByRole('dialog', { name: 'Body information for ' + name, exact: true })
  await expect(card).toBeVisible()
  await expect(panel).toHaveCount(0)
  const box = (await card.boundingBox())!
  const viewport = page.viewportSize()!
  const sheet = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
  if (sheet) {
    expect(box.y + box.height).toBeCloseTo(viewport.height, 0)
  } else {
    expect(box.width).toBeGreaterThan(288)
    for (const [at, start, size, limit] of [
      [point.x, box.x, box.width, viewport.width],
      [point.y, box.y, box.height, viewport.height],
    ] as const) {
      expect(start).toBeGreaterThanOrEqual(11)
      expect(start + size).toBeLessThanOrEqual(limit - 11)
      // Assert the near edge even when a larger card has to flip.
      if (Math.max(at, limit - at) >= size + 20) {
        expect(Math.abs(Math.max(start - at, at - start - size) - 8)).toBeLessThanOrEqual(1)
      }
    }
  }
  return card
}
