import { expect, type Locator, type Page } from '@playwright/test'
import type { PlanetPack } from '../../src/types/planner'
import { buildGraph } from '../../src/utils/buildGraph'
import { findMissionRoute, type MissionMode, type SuccessfulRoute } from '../../src/utils/mission'

type Direction = 'Outbound' | 'Return'
export const itineraryPanel = (page: Page) => page.getByRole('region', { name: 'Maneuver itinerary panel', exact: true })
export const itineraryDirection = (page: Page, name: Direction) => itineraryPanel(page).getByRole('region', { name, exact: true })
export const itineraryLeg = (page: Page, name: string, direction: Direction = 'Outbound') => itineraryDirection(page, direction).getByRole('region', { name, exact: true })
export const maneuverRows = (scope: Locator) => scope.locator('[data-maneuver]')

// UI completeness uses the selected journey. Independent oracles verify the arithmetic.
export function expectedMission(pack: PlanetPack, start: string, end: string, mode: MissionMode, stops: readonly string[] = []) {
  const result = findMissionRoute(buildGraph(pack), start, end, mode, stops)
  if (result.status !== 'success') throw new Error(`Expected reachable test journey: ${result.message}`)
  return result
}

/** Inspect the chronological rows, then verify both ends can scroll into view. */
export async function expectItinerary(page: Page, pack: PlanetPack, journey: SuccessfulRoute, scope: Locator) {
  const rows = maneuverRows(scope)
  const missionTotal = await page.getByTestId('route-total').innerText()
  const nodes = new Map(pack.nodes.map(node => [node.id, node]))
  const format = new Intl.NumberFormat('en-US')
  await expect(rows).toHaveCount(journey.legs.length)
  for (const [index, { edge }] of journey.legs.entries()) {
    const row = rows.nth(index)
    await expect(row).toContainText(nodes.get(edge.to)!.label)
    await expect(row).toContainText(`${format.format(edge.deltaV)} m/s`)
    expect(await row.getAttribute('aria-description')).toContain(`${edge.label} · `)
  }
  for (const row of [rows.first(), rows.last()]) {
    await row.scrollIntoViewIfNeeded()
    await expect(row).toBeInViewport({ ratio: .99 })
  }
  await expect(page.getByTestId('route-total')).toHaveText(missionTotal)
  const panelBounds = (await itineraryPanel(page).boundingBox())!
  const dock = (await page.getByRole('contentinfo').boundingBox())!
  expect(panelBounds.x).toBeGreaterThanOrEqual(0)
  expect(panelBounds.y).toBeGreaterThanOrEqual(0)
  expect(panelBounds.x + panelBounds.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
  expect(panelBounds.y + panelBounds.height).toBeLessThanOrEqual(dock.y + 1)
}

export async function expectBudgetDetails(page: Page, base?: string, reserve?: string) {
  await page.getByRole('button', { name: 'Budget assumptions', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'About these estimates' })
  if (base !== undefined) await expect(dialog.getByTestId('estimate-base')).toHaveText(`${base} m/s`)
  if (reserve !== undefined) await expect(dialog.getByTestId('estimate-reserve')).toHaveText(`${reserve} m/s`)
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dialog).toBeHidden()
}
