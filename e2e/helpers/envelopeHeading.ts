import { expect, type Locator } from '@playwright/test'

export async function expectMetricBesideHeading(planner: Locator, metricLabel: string, desktop: boolean) {
  const heading = planner.getByRole('heading', { name: 'Orbital signal envelope' })
  const metrics = planner.getByRole('group', { name: metricLabel, exact: true })
  await expect(metrics).toBeVisible()
  const title = (await heading.boundingBox())!
  const group = (await metrics.boundingBox())!
  const row = (await heading.locator('..').boundingBox())!
  expect(Math.abs(group.x + group.width - (row.x + row.width))).toBeLessThanOrEqual(1)
  if (desktop) {
    expect(group.x).toBeGreaterThanOrEqual(title.x + title.width)
    expect(Math.abs(group.y + group.height / 2 - (title.y + title.height / 2))).toBeLessThanOrEqual(1)
  } else {
    expect(group.x).toBeGreaterThanOrEqual(row.x - 1)
    expect(group.x >= title.x + title.width || group.y >= title.y + title.height).toBe(true)
  }
}
