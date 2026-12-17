import { openSignalSimulation } from './helpers/signalGeometry'
import { expect, test, type Page } from '@playwright/test'
import { buildPlanningFixture } from './fixtures/planningBundle'
import type {} from './fixtures/planningWorkspace'
import type { WorkingPlanningDraft } from '../src/planning/snapshots'

let browserFixture: string
test.beforeAll(async () => { browserFixture = await buildPlanningFixture() })

const dialog = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const open = (page: Page) => page.getByRole('button', { name: 'CommNet relay planner', exact: true }).click()
const tab = (page: Page, name: string) => dialog(page).getByRole('tab', { name, exact: true }).click()

async function loadFixture(page: Page, initialDraft?: WorkingPlanningDraft, mode: 'injected' | 'signals' = 'injected') {
  await page.route('**/__planning-fixture', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div>',
  }))
  await page.goto('./__planning-fixture')
  const scriptError = page.waitForEvent('pageerror').then(error => { throw error })
  await page.addScriptTag({ content: browserFixture })
  const result = await Promise.race([
    page.evaluate(async ({ snapshot, mode }) => {
      const restored = snapshot ? await window.planningFixture.restore(snapshot) : 'valid'
      window.planningFixture.mount(mode)
      return restored
    }, { snapshot: initialDraft, mode }),
    scriptError,
  ])
  expect(result).toBe('valid')
}

async function capture(page: Page) {
  const result = await page.evaluate(() => window.planningFixture.capture())
  expect(result.status).toBe('valid')
  if (result.status !== 'valid') throw new Error(JSON.stringify(result.issues))
  return JSON.parse(JSON.stringify(result.value)) as WorkingPlanningDraft
}

async function metric(page: Page, id: string) {
  const value = page.getByTestId(id)
  await expect(value).toBeVisible()
  return value.innerText()
}

async function readResults(page: Page) {
  const mission = await metric(page, 'route-total')
  await open(page)
  const orbit = await metric(page, 'relay-period')
  const coverage = await metric(page, 'relay-coverage')
  await tab(page, 'Deployment')
  const deployment = await metric(page, 'relay-circularization')
  await tab(page, 'Signals')
  const strength = await metric(page, 'signal-strength')
  const science = await metric(page, 'signal-science-rate')
  return { mission, orbit, coverage, deployment, strength, science }
}

test('sheet reflow leaves unused slices untouched and plan replacement resets presentation', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 932 })
  await loadFixture(page)
  const before = await capture(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Collapse configuration').click()
  await button('Show breakdown').press('Enter')
  await expect(button('Close breakdown')).toBeFocused()
  await expect(page.locator('[data-configuration]')).toBeHidden()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(button('Expand breakdown')).toHaveCount(0)
  expect(await page.evaluate(() => window.planningFixture.sections())).toEqual([false, false, false])
  expect(await capture(page)).toEqual(before)
  await page.evaluate(() => window.planningFixture.fixture('direct'))
  await expect(button('Show breakdown')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('[data-configuration]')).toBeVisible()
})

test('observes radio without seeding a plan and edits it alongside standalone Signals', async ({ page }) => {
  await loadFixture(page, undefined, 'signals')
  const observed = page.getByTestId('observed-profile')
  const sections = () => page.evaluate(() => window.planningFixture.sections())
  await expect(observed).toHaveText('stock')
  expect(await sections()).toEqual([false, false, false])
  await page.getByRole('button', { name: 'Open Signals' }).click()
  await expect(page.getByTestId('interplanetary-planner')).toBeVisible()
  expect(await sections()).toEqual([true, false, true])
  const profile = page.getByRole('combobox', { name: 'Radio setup' })
  await page.getByRole('button', { name: 'Set shared profile' }).click()
  await expect(profile).toHaveText('Kerbalism + CommNet')
  await profile.click()
  await page.getByRole('option', { name: 'Stock CommNet', exact: true }).click()
  await expect(observed).toHaveText('stock')
  expect((await capture(page)).inputs.radio?.radioId).toBe('stock')
  expect(await sections()).toEqual([true, false, true])
  await page.evaluate(() => {
    window.planningFixture.unmount()
    window.planningFixture.switchAndReplayEdit()
  })
  expect(await sections()).toEqual([false, false, false])
})

test('keeps Signals absent until visited and its endpoints independent of Network', async ({ page }) => {
  await loadFixture(page)
  await open(page)
  await expect(page.getByTestId('relay-period')).toBeVisible()
  expect(await page.evaluate(() => window.planningFixture.sections())).toEqual([true, true, false])
  await tab(page, 'Signals')
  await dialog(page).getByRole('combobox', { name: 'Receiver body' }).click()
  await page.getByRole('option', { name: 'Jool', exact: true }).click()
  const before = (await capture(page)).inputs
  expect(before.relay?.bodyId).toBe('stock:kerbin')
  expect(before.signals?.bId).toBe('stock:jool')
  await tab(page, 'Network')
  await dialog(page).getByRole('combobox', { name: 'Relay body' }).click()
  await page.getByRole('option', { name: 'Mun', exact: true }).click()
  const after = (await capture(page)).inputs
  expect(after.relay?.bodyId).toBe('stock:mun')
  expect(after.signals).toEqual(before.signals)
})

test('replays a complete captured plan before the relay or Signals views have mounted', async ({ page }) => {
  await loadFixture(page)
  await expect(page.getByTestId('interplanetary-planner')).toHaveCount(0)
  expect(await page.evaluate(() => window.planningFixture.sections())).toEqual([false, false, false])
  await page.evaluate(() => window.planningFixture.fixture('direct'))
  const before = await readResults(page)
  const snapshot = await capture(page)
  await dialog(page).getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dialog(page)).toBeHidden()

  // Use a clean workspace and keep the normal Basic preference.
  await loadFixture(page, snapshot)
  expect(await page.evaluate(() => window.planningFixture.sections())).toEqual([true, true, true])
  await expect(page.getByTestId('interplanetary-planner')).toHaveCount(0)
  expect(await readResults(page)).toEqual(before)
  await expect(dialog(page).getByRole('button', { name: 'Basic', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect(await capture(page)).toEqual(snapshot)
})

test('keeps restored relay loadouts attached to their instances during reorder and reversal', async ({ page }) => {
  await loadFixture(page)
  await page.evaluate(() => window.planningFixture.fixture('chain'))
  const snapshot = await capture(page)
  expect(await page.evaluate(snapshot => window.planningFixture.restore(snapshot), snapshot)).toBe('valid')
  await open(page)
  await expect(page.getByTestId('interplanetary-planner')).toHaveCount(0)
  await tab(page, 'Signals')
  await expect(dialog(page).getByTestId('signal-direction')).toHaveText('Kerbin → Eve → Dres → Duna')
  await expect(dialog(page).getByRole('combobox', { name: 'Relay 1 antenna', exact: true })).toHaveText('Array (2)')
  await dialog(page).getByRole('button', { name: 'Move relay 2 up' }).click()
  await expect(dialog(page).getByRole('combobox', { name: 'Relay 1 antenna', exact: true })).toHaveText('Custom antenna')
  await dialog(page).getByRole('button', { name: 'Reverse route', exact: true }).click()
  const restored = await capture(page)
  expect(restored.inputs.signals?.relays.map(row => row.id)).toEqual([8, 2])
  expect(restored.inputs.signals?.relayLoadouts).toEqual(snapshot.inputs.signals?.relayLoadouts)
  expect(restored.inputs.signals?.receivingEndpoint).toBe('a')
  await dialog(page).getByRole('button', { name: 'Add relay', exact: true }).click()
  expect((await capture(page)).inputs.signals?.relays.map(row => row.id)).toEqual([8, 2, 1])
})

async function showSimulation(page: Page) {
  await dialog(page).getByRole('button', { name: 'Advanced', exact: true }).click()
  await tab(page, 'Signals')
  await openSignalSimulation(page)
}

test('restores unfinished calendar fields and reconciles calendar and UT edits', async ({ page }) => {
  await loadFixture(page)
  await open(page)
  await showSimulation(page)
  await dialog(page).getByRole('button', { name: 'In-game date', exact: true }).click()
  const year = dialog(page).getByLabel('In-game year', { exact: true })
  const day = dialog(page).getByLabel('In-game day', { exact: true })
  const time = dialog(page).getByLabel('In-game time', { exact: true })
  await year.fill('8')
  await day.fill('')
  await time.fill('01:02:03.123456')
  const snapshot = await capture(page)
  expect(snapshot.inputs.signals?.ut).toBe('')
  expect(snapshot.inputs.signals?.calendarDraft).toEqual({ year: '8', day: '', time: '01:02:03.123456' })
  await dialog(page).getByRole('button', { name: 'Close', exact: true }).click()
  await loadFixture(page, snapshot)
  await open(page)
  await showSimulation(page)
  await expect(year).toHaveValue('8')
  await expect(day).toHaveValue('')
  await expect(time).toHaveValue('01:02:03.123456')
  await expect(dialog(page).getByText(/Enter a valid year, day/)).toBeVisible()

  await day.fill('214')
  const completed = (await capture(page)).inputs.signals
  expect(completed).toMatchObject({ ut: '69015723.123456', windowUT: '69015723.123456' })
  expect(completed).not.toHaveProperty('calendarDraft')
  await expect(dialog(page).getByText(/Enter a valid year, day/)).toHaveCount(0)

  await dialog(page).getByRole('button', { name: 'Closest', exact: true }).click()
  const navigated = (await capture(page)).inputs.signals
  expect(navigated?.ut).not.toBe(completed?.ut)
  expect(navigated?.windowUT).toBe(completed?.windowUT)
  expect(navigated).not.toHaveProperty('calendarDraft')

  // A valid hh:mm prefix must leave room to continue typing seconds.
  await time.fill('')
  await time.pressSequentially('01:02:03.5')
  await expect(time).toHaveValue('01:02:03.5')
  await time.fill('01:02:')
  expect((await capture(page)).inputs.signals?.calendarDraft?.time).toBe('01:02:')
  await dialog(page).getByLabel('Universal time', { exact: true }).fill('0.125')
  await expect(year).toHaveValue('1')
  await expect(day).toHaveValue('1')
  await expect(time).toHaveValue('00:00:00.125')
  const edited = (await capture(page)).inputs.signals
  expect(edited).toMatchObject({ ut: '0.125', windowUT: '0.125' })
  expect(edited).not.toHaveProperty('calendarDraft')
})

test('round-trips negative reference UT entered in Stock relative phase', async ({ page }) => {
  await loadFixture(page)
  await open(page)
  await showSimulation(page)
  const reference = dialog(page).getByLabel('Reference time (UT)', { exact: true })
  await dialog(page).getByText('Reference settings', { exact: true }).click()
  await reference.fill('-12.125')
  const distance = await metric(page, 'signal-distance')
  const portable = await page.evaluate(() => window.planningFixture.capturePortable())
  expect(portable.status).toBe('valid')
  if (portable.status !== 'valid') throw new Error(JSON.stringify(portable.issues))
  expect(portable.value.inputs.signals?.referenceUT).toBe('-12.125')
  await dialog(page).getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dialog(page)).toBeHidden()
  expect(await page.evaluate(plan => window.planningFixture.restore(plan), portable.value)).toBe('valid')
  await expect(page.getByTestId('interplanetary-planner')).toHaveCount(0)
  await open(page)
  await showSimulation(page)
  await dialog(page).getByText('Reference settings · Modified time', { exact: true }).click()
  await expect(reference).toHaveValue('-12.125')
  expect(await metric(page, 'signal-distance')).toBe(distance)
})
