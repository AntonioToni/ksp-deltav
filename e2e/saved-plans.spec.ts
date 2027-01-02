import { openLegacyCommnet } from './helpers/about'
import { expect, test, type Page } from './fixtures/returningPlayer'
import { test as unseeded } from '@playwright/test'
import { buildPlanningFixture } from './fixtures/planningBundle'
import { accessWorkingRecord } from './fixtures/workingRecords'
import type {} from './fixtures/planningWorkspace'
import type { NamedRecord } from '../src/planning/namedPlans'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const click = (page: Page, name: string) => button(page, name).click()
const plans = (page: Page) => page.getByRole('dialog', { name: 'Manage & Share plans', exact: true })
const node = (page: Page, body: string) => page.locator(`[data-node-id="stock:${body}:surface"]`).press('Enter')
const nameField = (page: Page) => page.getByLabel('Plan name', { exact: true })
const saved = (page: Page) => plans(page).getByText('Named plan up to date')

async function expectActionHeights(page: Page, names: string[]) {
  const touch = await page.evaluate(() => matchMedia('(max-width: 599px), (max-width: 899px) and (max-height: 500px), (pointer: coarse)').matches)
  for (const name of names) {
    const action = button(page, name)
    await expect(action).toBeVisible()
    const height = (await action.boundingBox())!.height
    expect(height, name).toBeGreaterThanOrEqual(touch ? 44 : 36)
    expect(height, name).toBeLessThanOrEqual(touch ? 46 : 38)
  }
}

async function save(page: Page, name: string) {
  await click(page, 'Save as')
  await nameField(page).fill(name)
  await nameField(page).press('Enter')
  await expect(saved(page)).toBeVisible()
  await expect(plans(page).getByText('Working plan saved locally')).toBeVisible()
}

async function action(page: Page, name: string, operation: string) {
  await click(page, `More actions for ${name}`)
  await page.getByRole('menuitem', { name: operation }).click()
}

function records(page: Page, put?: unknown[]) {
  return page.evaluate(values => new Promise<NamedRecord[]>((resolve, reject) => {
    const request = indexedDB.open('ksp-deltav:planning')
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('named', values ? 'readwrite' : 'readonly')
      const store = tx.objectStore('named')
      for (const value of values ?? []) store.put(value)
      const result = store.getAll()
      tx.oncomplete = () => { db.close(); resolve(result.result) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
    request.onerror = () => reject(request.error)
  }), put)
}

test('protects named saves from autosave, updates explicitly and restores the original result', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('./')
  await button(page, 'Plans').press('Enter')
  await expect(plans(page).getByText('No saved plans yet.')).toBeVisible()
  await expect(plans(page).getByText('0 plans', { exact: true })).toBeVisible()
  await expectActionHeights(page, ['Save as', 'New plan', 'Done'])
  await page.keyboard.press('Escape')
  await expect(button(page, 'Plans')).toBeFocused()
  await node(page, 'kerbin')
  await node(page, 'mun')
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await click(page, 'Plans')
  await save(page, 'Landing')
  await expect(plans(page).getByText('1 plan', { exact: true })).toBeVisible()
  await expectActionHeights(page, ['Open Landing', 'More actions for Landing'])
  const [original] = await records(page)
  await click(page, 'Done')
  await page.getByRole('slider', { name: 'Delta-V reserve' }).press('ArrowRight')
  await expect.poll(async () => (await accessWorkingRecord(page))?.draft.inputs.mission.redundancy).toBe(5)
  await page.reload()
  await click(page, 'Plans')
  await expect(plans(page).getByText('Changes since named save')).toBeVisible()
  await expectActionHeights(page, ['Update'])
  expect(await records(page)).toEqual([original])
  await click(page, 'New plan')
  await expectActionHeights(page, ['Cancel', 'Continue without saving', 'Save as'])
  await click(page, 'Cancel')
  await click(page, 'Update')
  await expect(saved(page)).toBeVisible()
  const [updated] = await records(page)
  expect(updated!.draft.inputs.mission.redundancy).toBe(5)
  expect(updated!.revision).not.toEqual(original!.revision)
  await click(page, 'New plan')
  await expect(plans(page)).toBeHidden()
  await expect(button(page, 'Plans')).toBeFocused()
  await expect(page.getByTestId('route-total')).toHaveCount(0)
  await node(page, 'kerbin')
  await click(page, 'Plans')
  await click(page, 'Open Landing')
  await click(page, 'Save as')
  await nameField(page).fill('Partial')
  await click(page, 'Save')
  await expect(page.getByTestId('route-total')).toHaveText('5,376 m/s')
  expect(await records(page)).toHaveLength(2)
  await click(page, 'Plans')
  await click(page, 'Open Partial')
  await expect(button(page, 'Choose origin')).toContainText('Kerbin surface')
  await expect(button(page, 'Choose destination')).toContainText('Select destination')
})

test('renames, duplicates and deletes only confirmed records, keeping working inputs', async ({ page }) => {
  await page.goto('./')
  await node(page, 'kerbin')
  await click(page, 'Plans')
  await save(page, 'Orbit')
  await action(page, 'Orbit', 'Rename')
  await expectActionHeights(page, ['Cancel', 'Rename'])
  await nameField(page).fill('Kerbin')
  await click(page, 'Rename')
  await action(page, 'Kerbin', 'Duplicate')
  await expectActionHeights(page, ['Cancel', 'Duplicate'])
  await nameField(page).fill('kerbin')
  await click(page, 'Duplicate')
  await expect(page.getByRole('alert')).toContainText('already in use')
  await nameField(page).fill('Backup')
  await click(page, 'Duplicate')
  await expect(button(page, 'Open Backup')).toBeVisible()
  const [a, b] = await records(page)
  expect(a!.draft).toEqual(b!.draft)
  await action(page, 'Kerbin', 'Delete')
  await expectActionHeights(page, ['Cancel', 'Delete'])
  await click(page, 'Cancel')
  await action(page, 'Kerbin', 'Delete')
  await click(page, 'Delete')
  await expect(plans(page).getByText('Unnamed working plan')).toBeVisible()
  await expect(button(page, 'Open Kerbin')).toHaveCount(0)
  await expect(button(page, 'Open Backup')).toBeVisible()
  await click(page, 'Done')
  await expect(button(page, 'Choose origin')).toContainText('Kerbin surface')
})

test('opens a relay copy before mounting CommNet, preserving precision and lazy defaults', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('./')
  await click(page, 'Plans')
  await save(page, 'Empty')
  await click(page, 'Done')
  await openLegacyCommnet(page)
  const relayPlans = page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
    .getByRole('button', { name: 'Plans', exact: true })
  await relayPlans.click()
  await expect(saved(page)).toBeVisible()
  await click(page, 'Done')
  await click(page, 'Advanced')
  await page.getByRole('tab', { name: 'Signals', exact: true }).click()
  await relayPlans.click()
  await expect(saved(page)).toBeVisible()
  await click(page, 'Done')
  await page.getByRole('tab', { name: 'Network', exact: true }).click()
  const altitude = page.getByLabel('Orbit altitude', { exact: true })
  await altitude.fill('845.123456789')
  const period = page.getByTestId('relay-period')
  await expect(period).toBeVisible()
  const before = await period.innerText()
  await relayPlans.click()
  await save(page, 'Network')
  await click(page, 'New plan')
  await expect(altitude).not.toHaveValue('845.123456789')
  await click(page, 'Close relay planner')
  await expect(page).toHaveURL(/\/$/)
  await page.reload()
  await click(page, 'Plans')
  await click(page, 'Open Network')
  await expect(plans(page)).toBeHidden()
  await expect(page.getByTestId('interplanetary-planner')).toHaveCount(0)
  await openLegacyCommnet(page)
  await expect(altitude).toHaveValue('845.123456789')
  await expect(period).toHaveText(before)
  await expect(button(page, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
})

test('keeps unsaved changes across remote update, rename and deletion', async ({ page, context }) => {
  test.setTimeout(60_000)
  await page.goto('./')
  await click(page, 'Plans')
  await save(page, 'Original')
  await click(page, 'Done')
  const other = await context.newPage()
  await other.goto('./')
  await node(other, 'mun')
  await click(other, 'Plans')
  await expect(button(other, 'Update')).toBeVisible()
  await node(page, 'kerbin')
  await click(page, 'Plans')
  await click(page, 'Update')
  await expect(saved(page)).toBeVisible()
  await expect(plans(other).getByText(/named plan changed/)).toBeVisible()
  await expect(button(other, 'Update')).toHaveCount(0)
  await action(page, 'Original', 'Rename')
  await nameField(page).fill('Remote')
  await click(page, 'Rename')
  await expect(button(other, 'Open Remote')).toBeVisible()
  // Keep the older menu's delete confirmation open across the competing delete.
  await action(other, 'Remote', 'Delete')
  await action(page, 'Remote', 'Delete')
  await click(page, 'Delete')
  await expect(button(page, 'Open Remote')).toHaveCount(0)
  await click(other, 'Delete')
  await expect(other.getByRole('alert')).toContainText('changed or was deleted')
  expect(await records(other)).toHaveLength(0)
  await click(other, 'Cancel')
  await expect(plans(other).getByText(/named plan was deleted/)).toBeVisible()
  await click(other, 'Done')
  await expect(button(other, 'Choose origin')).toContainText('Mun surface')
})

test('rejects an interrupted named save without changing the working plan or original', async ({ page }) => {
  await page.goto('./')
  await click(page, 'Plans')
  await save(page, 'Safe')
  const before = await records(page)
  await click(page, 'Done')
  await node(page, 'kerbin')
  await page.evaluate(() => {
    const write = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const result = write.apply(this, args)
      if (this.name === 'named') this.transaction.abort()
      return result
    }
  })
  await click(page, 'Plans')
  await click(page, 'Update')
  await expect(plans(page).getByRole('alert')).toContainText('interrupted')
  expect(await records(page)).toEqual(before)
  await expect(button(page, 'Update')).toBeEnabled()
  await click(page, 'Done')
  await expect(button(page, 'Choose origin')).toContainText('Kerbin surface')
})

test('keeps long lists scrollable and isolates malformed and unsupported records', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('./')
  await click(page, 'Plans')
  await save(page, 'A'.repeat(80))
  await click(page, 'Done')
  const [row] = await records(page)
  await records(page, [
    ...Array.from({ length: 16 }, (_, i) => ({ ...row, name: `Plan ${i}`, id: String(i), updatedAt: row!.updatedAt + i + 1 })),
    { ...row, name: 'Future', id: 'future', draft: { ...row!.draft, version: 42 } },
    { id: 'broken' },
  ])
  await click(page, 'Plans')
  await expect(button(page, 'Open Future')).toBeDisabled()
  await expect(plans(page).getByText('Unsupported plan version.', { exact: true })).toBeVisible()
  await expect(button(page, 'Open Plan 15')).toBeEnabled()
  await expect(plans(page).getByText('Unreadable plan')).toBeAttached()
  await expect(plans(page).getByText('19 plans', { exact: true })).toBeVisible()
  for (const viewport of [{ width: 320, height: 568 }, { width: 667, height: 375 }]) {
    await page.setViewportSize(viewport)
    await plans(page).getByText('Unreadable plan').scrollIntoViewIfNeeded()
    await expect(plans(page).getByText('Unreadable plan')).toBeInViewport()
    await expect(button(page, 'Done')).toBeInViewport({ ratio: 1 })
    await expect(plans(page).getByText('Plans are stored in this browser. Clearing site data removes them.')).toBeInViewport({ ratio: 1 })
    await expectActionHeights(page, ['Done'])
    expect(await plans(page).locator('.MuiDialogContent-root').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  expect(await records(page)).toHaveLength(19)
})

test('reopens unfinished Signals and custom profiles, blocking missing and changed packs', async ({ page }) => {
  test.setTimeout(75_000)
  const bundle = await buildPlanningFixture()
  await page.route('**/__named-fixture', route => route.fulfill({ contentType: 'text/html', body: '<div id="root"></div>' }))
  await page.goto('./__named-fixture')
  await page.addScriptTag({ content: bundle })
  const { calendar, custom } = await page.evaluate(async () => ({
    calendar: await window.planningFixture.working('stock-kcalbeloh', 'calendar'),
    custom: await window.planningFixture.working('my-stock', 'custom'),
  }))
  const key = 'ksp-deltav:custom-packs:v1'
  const install = () => page.evaluate(({ key, pack }) =>
    localStorage.setItem(key, JSON.stringify({ version: 1, packs: [pack] })), { key, pack: custom.pack })
  await install()
  await accessWorkingRecord(page)
  const originals = await records(page, [calendar, custom].map(({ draft }, i) => ({
    id: String(i), name: i ? 'Custom' : 'Chain', createdAt: 1, updatedAt: 2,
    version: 1, kind: 'ksp-deltav-named', revision: `original-${i}`, draft,
  })))
  await page.goto('./')
  await click(page, 'Plans')
  const chain = plans(page).getByRole('listitem').filter({ has: button(page, 'Open Chain') })
  await expect(chain).toContainText('Kerbin surface → No destination · One way')
  await expect(chain).toContainText('Stock + Kcalbeloh · Wormholes on')
  await expect(chain).toContainText('Network · Kerbin · 3 satellites')
  await expect(chain).toContainText('Signals · Kerbin → Duna · 2 relays')
  await click(page, 'Open Chain')
  await expect.poll(async () => (await accessWorkingRecord(page))?.draft.inputs).toEqual(calendar.draft.inputs)
  await openLegacyCommnet(page)
  await page.getByRole('tab', { name: 'Signals', exact: true }).click()
  await expect(page.getByTestId('signal-direction')).toHaveText('Kerbin → Eve → Dres → Duna')
  await click(page, 'Plans')
  await click(page, 'Open Custom')
  await expect.poll(async () => (await accessWorkingRecord(page))?.draft.inputs).toEqual(custom.draft.inputs)
  await click(page, 'Advanced')
  await page.getByRole('tab', { name: 'Body data', exact: true }).click()
  await expect(page.getByLabel('Body radius', { exact: true })).toHaveValue('612.3456789012345')
  await click(page, 'Plans')
  await click(page, 'Open Chain')
  await expect.poll(async () => (await accessWorkingRecord(page))?.draft.inputs.mission.packId).toBe('stock-kcalbeloh')
  await page.evaluate(key => localStorage.removeItem(key), key)
  await click(page, 'Plans')
  await expect(button(page, 'Open Custom')).toBeDisabled()
  await expect(plans(page)).toContainText('Install the original planet pack')
  await click(page, 'Done')
  custom.pack.maneuvers[0]!.deltaV++
  await install()
  await click(page, 'Plans')
  await expect(button(page, 'Open Custom')).toBeDisabled()
  await expect(plans(page)).toContainText('Restore the original planet pack')
  expect(await records(page)).toEqual(originals)
})

unseeded('keeps working in memory when the browser denies storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('Denied', 'SecurityError') } })
  })
  await page.goto('./')
  await node(page, 'kerbin')
  await click(page, 'Plans')
  await expect(plans(page).getByText(/Saved plans are unavailable/)).toBeVisible()
  await expect(button(page, 'Save as')).toBeDisabled()
  await click(page, 'Done')
  await expect(button(page, 'Choose origin')).toContainText('Kerbin surface')
})
