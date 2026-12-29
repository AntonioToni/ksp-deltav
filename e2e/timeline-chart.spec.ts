import { expect, test, type Page } from '@playwright/test'
import { button, career, field, restore } from './fixtures/timeline'

const midnight = 233 * 21600
const menuItem = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true })
const track = (page: Page, id: string) => page.locator('[data-lane="' + id + '"]')

async function chart(page: Page, data: ReturnType<typeof career>) {
  await page.goto('/timeline')
  await restore(page, data)
  await button(page, 'Timeline').click()
  await expect(page.locator('.plot-row').first()).toBeVisible()
}

// Use genuine browser hit testing on the painted bar, above the label.
async function point(page: Page, id: string, fraction: number, right = false) {
  const box = (await track(page, id).boundingBox())!
  const x = box.x + box.width * fraction
  const y = box.y + box.height / 2 - 8
  await page.mouse.click(x, y, { button: right ? 'right' : 'left' })
  return { x, y, width: box.width }
}

test('creates once on the clicked mission, preserving the fitted window and duplicate names', async ({ page }) => {
  const data = career()
  const owner = data.missions[1]!
  owner.title = data.missions[2]!.title = 'Relay'
  owner.span = { startUT: midnight, endUT: midnight + 3600 }
  await chart(page, data)
  await track(page, data.missions[0]!.id).locator('.marker').first().press('Enter')
  await button(page, 'Close event details').click()
  await button(page, 'Fit Relay').first().click()
  await button(page, 'Collapse mission rail').click()
  const plot = page.locator('.gantt')
  await expect(plot).toHaveAttribute('data-start', String(midnight))
  await expect(plot).toHaveAttribute('data-span', '3600')
  await point(page, owner.id, 1 / 3, true)
  await expect(page.getByRole('menu')).toHaveAccessibleName('Relay · Y1 D234 · 00:20')
  await expect(page.locator('.guide')).toBeVisible()
  await menuItem(page, 'Add event here').click()
  await expect(field(page, 'Event title')).toBeFocused()
  await expect(page.getByRole('combobox', { name: 'Mission', exact: true })).toHaveValue(owner.id)
  await expect(field(page, 'Day')).toHaveValue('234')
  await expect(field(page, 'Time')).toHaveValue('00:20')
  await field(page, 'Event title').fill('Release window')
  await button(page, 'Save').click()
  await expect(page.locator('.editor')).toHaveCount(0)
  await expect(plot).toHaveAttribute('data-start', String(midnight))
  await expect(track(page, owner.id).locator('.marker')).toHaveCount(1)
  await page.reload()
  await page.locator('.entry button').click()
  await button(page, 'Agenda').click()
  const rows = page.locator('.event').filter({ hasText: 'Release window' })
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('00:20')
})

test('crosses midnight on a lane, cancels cleanly and zooms at the inspected keyboard target', async ({ page }) => {
  const data = career()
  const lane = data.missions[0]!
  lane.span = { startUT: midnight - 1800, endUT: midnight + 1800 }
  lane.events = []
  await chart(page, data)
  const fit = button(page, 'Fit Duna Expedition')
  await fit.click()
  await point(page, lane.id, 0.75, true)
  await expect(page.getByRole('menu')).toHaveAccessibleName('Duna Expedition · Y1 D234 · 00:15')
  await menuItem(page, 'Add event here').click()
  await expect(field(page, 'Day')).toHaveValue('234')
  await expect(field(page, 'Time')).toHaveValue('00:15')
  await field(page, 'Event title').fill('Cancelled creation')
  await button(page, 'Cancel').click()
  await expect(fit).toBeFocused()
  await expect(track(page, lane.id).locator('.marker')).toHaveCount(0)
  await fit.press('Shift+F10')
  await expect(page.getByRole('menu')).toHaveAccessibleName('Duna Expedition · Y1 D234 · 00:00')
  await page.keyboard.press('Escape')
  await expect(fit).toBeFocused()
  await fit.press('Shift+F10')
  await page.keyboard.press('ArrowDown')
  await expect(menuItem(page, 'Zoom in here')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.gantt')).toHaveAttribute('data-start', String(midnight - 900))
  await expect(page.locator('.gantt')).toHaveAttribute('data-span', '1800')
  await page.reload()
  await page.locator('.entry button').click()
  await expect(button(page, 'Fit Duna Expedition')).toContainText('0 events')
})

test('hits the middle and end of a burn, clipped spans and ambiguous bars without activating on pan', async ({ page }) => {
  const data = career()
  const lane = data.missions[0]!
  const cruise = lane.events.shift()!
  data.missions[1]!.events.push(cruise)
  await chart(page, data)
  for (const second of [1020, 1130]) {
    await point(page, lane.id, second / 2700)
    await expect(page.locator('.detail h2')).toHaveText('Course correction')
    await button(page, 'Close event details').click()
  }
  await point(page, lane.id, 1020 / 2700, true)
  await menuItem(page, 'Edit event').click()
  await expect(field(page, 'Time')).toHaveValue('03:00')
  await button(page, 'Cancel').click()
  const other = data.missions[1]!
  await point(page, other.id, 0.9)
  await expect(page.locator('.detail h2')).toHaveText('Transfer cruise')
  await button(page, 'Close event details').click()
  await point(page, other.id, 1140 / 2700, true)
  await menuItem(page, 'Choose event (2)').click()
  await expect(page.getByRole('dialog')).toContainText('Relay release')
  await page.keyboard.press('Escape')
  const box = (await track(page, lane.id).boundingBox())!
  await page.mouse.move(box.x + box.width * 1020 / 2700, box.y + box.height / 2 - 8)
  const start = await page.locator('.gantt').getAttribute('data-start')
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 8, { steps: 4 })
  await page.mouse.up()
  await expect(page.locator('.gantt')).not.toHaveAttribute('data-start', start!)
  await expect(page.locator('.detail, .editor, [role=dialog]')).toHaveCount(0)
})

test('adds at a ruler tick and keeps fine zoom and non-chart menus separate', async ({ page, isMobile }) => {
  const data = career()
  const lane = data.missions[0]!
  lane.span = { startUT: midnight, endUT: midnight + 600 }
  lane.events = []
  await chart(page, data)
  await button(page, 'Fit Duna Expedition').click()
  await point(page, lane.id, 0.375, true)
  const menu = page.getByRole('menu')
  // A mobile track can cover more than two seconds per physical CSS pixel.
  await expect(menu).toHaveAccessibleName(/Y1 D234 · 00:03:4[2-8]$/)
  const proposed = (await menu.getAttribute('aria-label'))!.split(' · ').at(-1)!
  await menuItem(page, 'Add event here').click()
  await expect(field(page, 'Time')).toHaveValue(proposed)
  await button(page, 'Cancel').click()
  await button(page, 'Zoom in').click()
  await point(page, lane.id, 0.5, true)
  await expect(menuItem(page, 'Zoom in here')).toBeDisabled()
  await page.mouse.click(10, 10)
  await expect(menu).toHaveCount(0)
  const tick = page.locator('.ruler .track button').first()
  const time = (await tick.getAttribute('aria-label'))!.split(' ').at(-1)!.replace(/:00$/, '')
  if (isMobile) await tick.tap()
  else await tick.click()
  const add = button(page, 'Add at this time')
  if (isMobile) await add.tap()
  else await add.click()
  await expect(field(page, 'Time')).toHaveValue(time)
  await field(page, 'Event title').click({ button: 'right' })
  await expect(menu).toHaveCount(0)
  await expect(field(page, 'Time')).toHaveValue(time)
})
