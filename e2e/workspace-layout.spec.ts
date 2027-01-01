import { showNetworkView } from './helpers/networkWorkspace'
import { itineraryDirection } from './helpers/itinerary'
import { switchBaseSystem } from './helpers/planetarySystem'
import { expect, test, type Page } from '@playwright/test'
import { test as returningPlayer } from './fixtures/returningPlayer'
import { accessWorkingRecord as working } from './fixtures/workingRecords'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const map = (page: Page) => page.locator('[data-map-viewport]')
const configuration = (page: Page) => page.locator('[data-configuration]')
const results = (page: Page) => page.locator('[data-results]')

async function plannedMission(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  for (const body of ['kerbin', 'mun']) {
    await page.locator(`[data-node-id="stock:${body}:surface"]`).press('Enter')
  }
  await button(page, 'Round trip').click()
  await expect(page.getByTestId('route-total')).toHaveText('6,840 m/s')
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.missionMode).toBe('round-trip')
  const record = await working(page)
  expect(Object.keys(record!.draft.inputs)).toEqual(['mission'])
  return record
}

returningPlayer('desktop dock stays pinned while the map and results use the full width', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  const before = await plannedMission(page)
  const camera = await map(page).elementHandle()
  await button(page, 'Zoom in').click()
  await expect(button(page, 'Zoom out')).toBeEnabled()
  const initial = (await map(page).boundingBox())!
  await button(page, 'Show breakdown').press('Enter')
  const leg = itineraryDirection(page, 'Return')
  await expect(leg.getByTestId('leg-total')).toHaveText('1,720 m/s')
  const open = (await map(page).boundingBox())!
  const panel = (await results(page).boundingBox())!
  expect(open.x).toBeCloseTo(initial.x)
  expect(open.height).toBeCloseTo(initial.height)
  expect(panel.x + panel.width).toBeCloseTo(1920)
  expect(open.width).toBeGreaterThan(1450)
  await expect(button(page, 'Collapse configuration')).toHaveCount(0)
  await expect(configuration(page)).toBeVisible()
  await button(page, 'Close breakdown').press('Escape')
  await expect(button(page, 'Show breakdown')).toBeFocused()
  await expect(button(page, 'Zoom out')).toBeEnabled()
  await button(page, 'Show breakdown').click()
  await expect(leg).toBeVisible()
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(configuration(page)).toBeHidden()
  await page.setViewportSize({ width: 1024, height: 768 })
  await expect(configuration(page)).toBeVisible()
  await expect(leg).toBeVisible()
  await expect(page.getByTestId('route-total')).toHaveText('6,840 m/s')
  expect(await camera.evaluate(el => el === document.querySelector('[data-map-viewport]'))).toBe(true)
  expect(await working(page)).toEqual(before)
  await switchBaseSystem(page, 'OPM')
  await expect(results(page)).toBeHidden()
  await expect(button(page, 'Choose origin')).toContainText('Kerbin')
})

returningPlayer('mobile results replace the dock and restore its previous state', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const before = await plannedMission(page)
  await page.addStyleTag({ content: '#root > :first-child { padding-top: 20px; padding-bottom: 24px }' })
  const activate = (name: string) => hasTouch ? button(page, name).tap() : button(page, name).click()
  const nav = page.getByRole('navigation', { name: 'Workspaces' })
  const frame = (await nav.boundingBox())!
  expect(frame.y + frame.height).toBeLessThanOrEqual(820)
  await activate('Collapse configuration')
  await expect(configuration(page)).toBeHidden()
  await expect(page.getByRole('contentinfo')).toContainText('6,840 m/s')
  await activate('Show breakdown')
  await expect(itineraryDirection(page, 'Return').getByTestId('leg-total')).toHaveText('1,720 m/s')
  await button(page, 'Close breakdown').press('Escape')
  await expect(button(page, 'Show breakdown')).toBeFocused()
  await expect(configuration(page)).toBeHidden()
  await activate('Open configuration')
  await expect(configuration(page)).toBeVisible()
  await expect(button(page, 'Expand configuration')).toHaveCount(0)
  await activate('Stops (0)')
  const dialog = page.getByRole('dialog', { name: 'Mission stops' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(configuration(page)).toBeVisible()
  await page.setViewportSize({ width: 844, height: 390 })
  await activate('Show breakdown')
  await expect(configuration(page)).toBeHidden()
  await expect(button(page, 'Expand breakdown')).toHaveCount(0)
  await expect(itineraryDirection(page, 'Return')).toBeVisible()
  await expect(button(page, 'Close breakdown')).toBeInViewport({ ratio: 1 })
  await activate('Close breakdown')
  await expect(configuration(page)).toBeVisible()
  await expect(button(page, 'Show breakdown')).toBeFocused()
  expect(await working(page)).toEqual(before)
  await activate('Show breakdown')
  await nav.getByRole('link', { name: 'Bodies' }).click()
  await expect(page.getByRole('region', { name: 'Body library' })).toBeVisible()
  await expect(results(page)).toHaveCount(0)
  await page.goBack()
  await expect(results(page)).toBeHidden()
  await expect(page.getByTestId('route-total')).toHaveText('6,840 m/s')
})

test('a keyboard-sized viewport keeps a focused Network draft above navigation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/network-deployment')
  await showNetworkView(page, 'Setup')
  const altitude = page.getByLabel('Orbit altitude', { exact: true })
  await altitude.fill('')
  await page.setViewportSize({ width: 375, height: 390 })
  await expect(altitude).toBeFocused()
  await expect(altitude).toBeInViewport({ ratio: 1 })
  const nav = page.getByRole('navigation', { name: 'Workspaces' })
  const input = (await altitude.boundingBox())!
  expect(input.y + input.height).toBeLessThanOrEqual((await nav.boundingBox())!.y)
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(altitude).toHaveValue('')
})
