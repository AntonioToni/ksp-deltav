import { expect, test, type Page } from '@playwright/test'
import { readAttached, seedAttached } from './fixtures/attachedPlans'
import { button } from './fixtures/timeline'
import { accessWorkingRecord as working } from './fixtures/workingRecords'
import { showSignalsView } from './helpers/signalsWorkspace'

const entry = (page: Page) => button(page, 'Add to Timeline')
const inspection = (page: Page) => page.getByTestId('signal-inspection')
const date = (page: Page) => page.getByRole('textbox', { name: 'Universal time', exact: true })
const review = (page: Page) => page.getByRole('dialog', { name: 'Add to Timeline', exact: true })

test('a cold review blocks planner edits and repeat activation until cancelled', async ({ page }) => {
  const campaign = await seedAttached(page)
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  const chunk = /\/(?:src\/attachments\/Review\.tsx|assets\/Review-[\w-]+\.js)(?:\?.*)?$/
  await page.route(chunk, async route => { await hold; await route.continue() }, { times: 1 })
  await page.goto('/signals')
  await showSignalsView(page, 'Setup')
  const before = await working(page)
  const length = await page.evaluate(() => history.length)
  const opening = page.getByRole('dialog', { name: 'Opening plan review' })
  const response = page.waitForResponse(chunk)
  try {
    // Both activations reach the same opener before the browser can paint the dialog.
    await entry(page).evaluate((button: HTMLButtonElement) => { button.click(); button.click() })
    await expect(opening).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(entry(page)).toHaveCount(0)
    await expect(button(page, 'Place orbital relay')).toHaveCount(0)
    expect(await page.evaluate(() => history.length)).toBe(length + 1)
    await opening.getByRole('button', { name: 'Cancel' }).click()
    await expect(entry(page)).toBeFocused()
  } finally { release() }
  await (await response).finished()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await entry(page).press('Enter')
  await expect(review(page)).toBeVisible()
  await page.goBack()
  await expect(entry(page)).toBeFocused()
  expect(await working(page)).toEqual(before)
  expect((await readAttached(page, campaign.id)).campaign).toEqual(campaign)
})

test('only the latest section choices can be saved when an older proposal arrives late', async ({ page }) => {
  const campaign = await seedAttached(page)
  await page.goto('/signals')
  await showSignalsView(page, 'Setup')
  const before = (await working(page))!
  await entry(page).click()
  await review(page).getByLabel('Campaign', { exact: true }).selectOption(campaign.id)
  await review(page).getByLabel('Mission', { exact: true }).selectOption(campaign.missions[0]!.id)
  const save = button(page, 'Add plan')
  const section = (name: string) => review(page).getByRole('checkbox', { name, exact: true })
  await expect(save).toBeEnabled()

  // Hold delivery of one real compatibility result. Subsequent choices still
  // use the ordinary browser implementation and may complete ahead of it.
  const gate = await page.evaluateHandle(() => {
    let release!: () => void
    let held = false
    const hold = new Promise<void>(resolve => { release = resolve })
    const digest = crypto.subtle.digest.bind(crypto.subtle)
    crypto.subtle.digest = async (...args) => {
      crypto.subtle.digest = digest
      const value = await digest(...args)
      held = true
      await hold
      return value
    }
    return { release, held: () => held }
  })
  await section('Mission route').check()
  await expect.poll(() => gate.evaluate(value => value.held())).toBe(true)
  await expect(save).toBeDisabled()
  await section('Signals').uncheck()
  await section('Network & Deployment').check()
  await section('Mission route').uncheck()
  await expect(save).toBeEnabled()
  await gate.evaluate(async value => {
    value.release()
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  await expect(review(page).getByText('Add', { exact: true })).toHaveCount(1)
  await save.click()
  await button(page, 'Stay here').click()
  const saved = (await readAttached(page, campaign.id)).campaign.missions[0]!
  const { relay, radio } = before.draft.inputs
  expect(saved.snapshot?.plan.inputs).toEqual({ relay, radio })
  expect(saved.events).toEqual(campaign.missions[0]!.events)
  expect(await working(page)).toEqual(before)
})

test('copies the precise applied Signals date while preserving a different paused inspection', async ({ page, isMobile }) => {
  const campaign = await seedAttached(page)
  await page.goto('/signals')
  const authored = '12345.50000700'
  await page.getByRole('tab', { name: 'Enter date' }).click()
  await date(page).fill(authored)
  await button(page, 'Apply date').click()
  await expect.poll(async () => (await working(page))?.draft.inputs.signals?.ut).toBe(authored)
  const before = (await working(page))!
  const { signals, radio } = before.draft.inputs
  expect(signals?.windowUT).toBe('0')
  await page.getByRole('tab', { name: 'Timeline' }).click()
  await button(page, 'Play').click()
  await expect(inspection(page)).toHaveAttribute('data-playing', 'true')
  if (!isMobile) await expect(entry(page)).toBeDisabled()
  await expect(inspection(page)).not.toHaveAttribute('data-parameter', String(Number(authored)))
  await button(page, 'Pause').click()
  await expect(inspection(page)).toHaveAttribute('data-playing', 'false')
  await inspection(page).getByRole('slider').press('ArrowRight')
  const inspected = await inspection(page).getAttribute('data-parameter')
  const map = page.getByTestId('signal-orbit-map')
  const camera = await map.getAttribute('data-camera')
  await showSignalsView(page, 'Setup')
  await entry(page).press('Enter')
  await expect(review(page)).toContainText('Authored UT ' + authored + ' s')
  await page.keyboard.press('Escape')
  await expect(entry(page)).toBeFocused()
  expect((await readAttached(page, campaign.id)).campaign).toEqual(campaign)
  if (isMobile) await entry(page).tap()
  else await entry(page).press('Space')
  await review(page).getByLabel('Campaign', { exact: true }).selectOption(campaign.id)
  await review(page).getByLabel('Mission', { exact: true }).selectOption(campaign.missions[0]!.id)
  await button(page, 'Add plan').click()
  await button(page, 'Stay here').click()
  await expect(entry(page)).toBeFocused()
  const saved = (await readAttached(page, campaign.id)).campaign.missions[0]!
  expect(saved.snapshot?.plan.inputs).toEqual({ signals, radio })
  expect(saved.events).toEqual(campaign.missions[0]!.events)
  expect(await working(page)).toEqual(before)
  await showSignalsView(page, 'Analysis')
  await expect(inspection(page)).toHaveAttribute('data-parameter', inspected!)
  await expect(map).toHaveAttribute('data-camera', camera!)
})

test('keeps unapplied date text and a pending relay out of the copy flow', async ({ page }) => {
  const campaign = await seedAttached(page)
  await page.goto('/signals')
  const before = await working(page)
  await page.getByRole('tab', { name: 'Enter date' }).click()
  for (const raw of ['12e-', '12.125']) {
    await date(page).fill(raw)
    await showSignalsView(page, 'Setup')
    await expect(entry(page)).toBeDisabled()
    await expect(entry(page)).toHaveAccessibleDescription(/apply or cancel/i)
    await showSignalsView(page, 'Analysis')
    await expect(date(page)).toHaveValue(raw)
  }
  await button(page, 'Cancel date edit').click()
  await expect(date(page)).toHaveValue('0')
  await button(page, 'Place orbital relay').press('Enter')
  const radius = page.getByRole('textbox', { name: 'Orbital radius (Gm)' })
  await radius.fill('17.125')
  await page.getByRole('textbox', { name: 'Orbital angle (°)' }).fill('-90')
  await expect(page.getByTestId('orbital-relay-preview')).toBeVisible()
  await showSignalsView(page, 'Setup')
  await expect(entry(page)).toBeDisabled()
  await expect(entry(page)).toHaveAccessibleDescription(/finish or cancel/i)
  await showSignalsView(page, 'Analysis')
  await expect(radius).toHaveValue('17.125')
  await radius.press('Escape')
  await showSignalsView(page, 'Setup')
  await expect(entry(page)).toBeEnabled()
  expect(await working(page)).toEqual(before)
  expect((await readAttached(page, campaign.id)).campaign).toEqual(campaign)
})

test('blocks a partial working number both in Signals and from another planner', async ({ page }) => {
  const campaign = await seedAttached(page)
  await page.goto('/signals')
  await page.getByRole('tab', { name: 'Enter date' }).click()
  // The existing editor accepts a finite value with a trailing decimal point.
  await date(page).fill('12.')
  await button(page, 'Apply date').click()
  await showSignalsView(page, 'Setup')
  await expect(entry(page)).toBeDisabled()
  await expect.poll(async () => (await working(page))?.draft.inputs.signals?.ut).toBe('12.')
  const before = await working(page)
  await page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name: 'Mission', exact: true }).click()
  await button(page, 'Show breakdown').click()
  await entry(page).press('Enter')
  await expect(review(page).getByRole('checkbox', { name: 'Signals' })).toBeDisabled()
  await expect(review(page)).toContainText(/apply a valid Signals date/)
  await expect(review(page).getByRole('checkbox', { name: 'Mission route' })).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(entry(page)).toBeFocused()
  expect(await working(page)).toEqual(before)
  expect((await readAttached(page, campaign.id)).campaign).toEqual(campaign)
})
