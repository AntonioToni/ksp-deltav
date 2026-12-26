import { expect, test, type Page } from '@playwright/test'
import { accessWorkingRecord } from './fixtures/workingRecords'
import { showSignalsView } from './helpers/signalsWorkspace'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const map = (page: Page) => page.getByTestId('signal-orbit-map')
const time = (page: Page) => page.getByTestId('signal-inspection')
const station = (page: Page, id: number) => map(page).locator('[data-chain-node="relay:' + id + '"]')
const work = (page: Page) => accessWorkingRecord(page, undefined, undefined, 'current:orbits-v2')
async function placement(page: Page, radius: string, phase: string) {
  await page.getByRole('textbox', { name: 'Orbital radius (Gm)' }).fill(radius)
  await page.getByRole('textbox', { name: 'Phase (°)' }).fill(phase)
}

test('creates and edits independent orbital relays without persisting inspection changes', async ({ page }) => {
  await page.goto('/signals')
  const camera = await map(page).getAttribute('data-camera')
  await button(page, 'Place relay').click()
  await placement(page, '0', '0')
  await expect(page.getByRole('status').filter({ hasText: 'outside the central star' })).toBeVisible()
  await expect(button(page, 'Confirm placement')).toBeDisabled()
  await page.getByRole('textbox', { name: 'Phase (°)' }).press('Escape')
  expect(await work(page)).toBeUndefined()
  await expect(button(page, 'Place relay')).toBeFocused()

  await button(page, 'Place relay').press('Enter')
  await placement(page, '17', '-90')
  await expect(page.getByTestId('orbital-relay-preview')).toBeVisible()
  expect(await work(page)).toBeUndefined()
  await button(page, 'Confirm placement').press('Enter')
  await expect(station(page, 1)).toHaveAttribute('data-y-m', '-17000000000')
  await expect(map(page)).toHaveAttribute('data-camera', camera!)
  await expect.poll(async () => (await work(page))?.draft.version).toBe(2)

  await showSignalsView(page, 'Setup')
  await button(page, 'Add relay').click()
  await showSignalsView(page, 'Analysis')
  await button(page, 'Place relay').click()
  await placement(page, '45', '85')
  await button(page, 'Confirm placement').click()
  await expect(station(page, 3)).toBeVisible()
  await expect.poll(async () => (await work(page))?.draft.inputs.signals?.relays.map(row => row.kind)).toEqual(['orbit', 'body', 'orbit'])
  await expect(button(page, 'Place relay')).toBeDisabled()
  const original = await work(page)
  const priorX = await station(page, 3).getAttribute('data-x-m')
  const priorFirst = await station(page, 1).getAttribute('data-x-m')
  await time(page).getByRole('slider').press('ArrowRight')
  await expect(station(page, 3)).not.toHaveAttribute('data-x-m', priorX!)
  await expect(station(page, 1)).not.toHaveAttribute('data-x-m', priorFirst!)
  expect(await work(page)).toEqual(original)
  await expect(map(page)).toHaveAttribute('data-camera', camera!)

  await station(page, 1).press('Enter')
  await button(page, 'Edit selected orbit').click()
  await placement(page, '19', '0')
  await button(page, 'Confirm orbit edit').click()
  await expect.poll(async () => (await work(page))?.draft.inputs.signals?.relays[0]).toMatchObject({
    id: 1, orbit: { radiusM: 19e9, epochS: Number(await time(page).getAttribute('data-parameter')) },
  })
  expect((await work(page))?.draft.inputs.signals?.relays[2]).toEqual(original?.draft.inputs.signals?.relays[2])

  await page.reload()
  await expect(station(page, 1)).toBeVisible()
  await expect(station(page, 3)).toBeVisible()
  await page.goto('/commnet')
  await page.getByRole('tab', { name: 'Signals', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Open Signals workspace' })).toBeVisible()
})

test('places a relay by map tap or click and ignores background drags', async ({ page }, testInfo) => {
  await page.goto('/signals')
  await button(page, 'Place relay').click()
  const canvas = map(page)
  await canvas.scrollIntoViewIfNeeded()
  const box = (await canvas.boundingBox())!
  const from = { x: box.x + box.width * .4, y: box.y + box.height * .25 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 25, from.y + 20, { steps: 5 })
  await page.mouse.up()
  await expect(button(page, 'Confirm placement')).toBeDisabled()
  const position = { x: box.width * .43, y: box.height * .68 }
  if (testInfo.project.use.hasTouch) await canvas.tap({ position })
  else await canvas.click({ position })
  await expect(page.getByTestId('orbital-relay-preview')).toBeVisible()
  await button(page, 'Confirm placement').click()
  const relay = station(page, 1)
  await expect(relay).toBeVisible()
  await expect.poll(async () => (await work(page))?.draft.version).toBe(2)
  const record = await work(page)
  const dot = (await relay.locator('circle').first().boundingBox())!
  await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2)
  await page.mouse.down()
  await page.mouse.move(dot.x + dot.width / 2 + 20, dot.y + dot.height / 2 - 15, { steps: 4 })
  await page.mouse.up()
  await expect(button(page, 'Confirm orbit edit')).toBeEnabled()
  expect(await work(page)).toEqual(record)
  await button(page, 'Confirm orbit edit').click()
  await expect.poll(async () => (await work(page))?.revision).not.toBe(record?.revision)
})

test('keeps new working revisions isolated from legacy slot writes and tombstones', async ({ page }) => {
  await page.goto('/signals')
  await button(page, 'Place relay').click()
  await placement(page, '17', '-90')
  await button(page, 'Confirm placement').click()
  await expect.poll(async () => (await work(page))?.draft.version).toBe(2)
  const orbital = await work(page)
  // The released reader writes only this original key, even when it clears a plan.
  const legacyTombstone = { version: 1, revision: 'legacy-reset', createdAt: 1, updatedAt: 2, draft: null }
  await accessWorkingRecord(page, legacyTombstone)
  await page.reload()
  await expect(station(page, 1)).toBeVisible()
  expect(await work(page)).toEqual(orbital)

  await showSignalsView(page, 'Setup')
  await button(page, 'Edit relay 1').click()
  await button(page, 'Remove relay 1').click()
  await expect.poll(async () => (await work(page))?.draft.version).toBe(1)
  expect((await work(page))?.draft.inputs.signals?.relays).toEqual([])
  expect(await accessWorkingRecord(page)).toEqual(legacyTombstone)
})

test('uses a positioned relay when the modeled direct connection is blocked', async ({ page }) => {
  await page.goto('/signals')
  await showSignalsView(page, 'Setup')
  for (const [field, option] of [['Radio setup', 'Kerbalism + CommNet'], ['Receiver body', 'Jool'], ['Kerbin antenna', 'DSN level 3']]) {
    await page.getByRole('combobox', { name: field, exact: true }).click()
    await page.getByRole('option', { name: option, exact: true }).click()
  }
  await showSignalsView(page, 'Analysis')
  await page.getByRole('tab', { name: 'Enter date', exact: true }).click()
  await page.getByRole('textbox', { name: 'Universal time', exact: true }).fill('7200')
  await button(page, 'Apply date').click()
  await expect(map(page).locator('[data-signal-map-hop="-1"]')).toHaveAttribute('data-link-status', 'blocked')
  await button(page, 'Place relay').click()
  await placement(page, '17', '-90')
  await button(page, 'Confirm placement').click()
  await expect(map(page).locator('[data-signal-map-hop="-1"]')).toHaveAttribute('data-alternative', 'true')
  await expect(map(page).locator('[data-signal-map-hop="0"]')).toHaveAttribute('data-alternative', 'false')
  await showSignalsView(page, 'Results')
  await expect(page.getByTestId('signal-direction')).toHaveText('Relay connection · Jool → Orbital relay 1 → Kerbin')
  await expect(page.getByTestId('signal-path-science-rate')).not.toHaveText('0 B/s')
  await expect(page.getByTestId('signal-path-science-rate')).not.toHaveText('Unknown')
})
