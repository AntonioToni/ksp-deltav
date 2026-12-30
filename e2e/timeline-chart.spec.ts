import { expect, test, type Page } from '@playwright/test'
import { button, career, field, reference, restore } from './fixtures/timeline'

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
async function barPoint(page: Page, id: string, fraction: number) {
  const box = (await track(page, id).boundingBox())!
  const x = box.x + box.width * fraction
  const y = box.y + box.height / 2 - 8
  return { x, y, width: box.width }
}

async function point(page: Page, id: string, fraction: number, right = false) {
  const target = await barPoint(page, id, fraction)
  await page.mouse.click(target.x, target.y, { button: right ? 'right' : 'left' })
  return target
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

test('locating a precise event promises the same instant through Add, Save and reopen', async ({ page }) => {
  const data = career()
  const owner = data.missions[0]!
  const event = owner.events[1]!
  event.utS = reference + 645.5
  owner.events = [event]
  data.missions = [owner]
  await chart(page, data)
  await page.locator('[data-marker="' + event.id + '"]').press('Enter')
  await button(page, 'Locate').click()
  await button(page, 'Close event details').click()
  await expect(page.locator('.gantt')).toHaveAttribute('data-span', '2700')
  await expect(page.locator('.range')).toHaveText('Y1 D42 · 02:45 – 03:30')
  const add = button(page, 'Add at this time')
  await expect(page.locator('.inspection')).toContainText('Y1 D42 · 03:00:45.5')
  await expect(add).toHaveAccessibleDescription('Y1 D42 · 03:00:45.5')
  await add.click()
  await expect(field(page, 'Day')).toHaveValue('42')
  await expect(field(page, 'Time')).toHaveValue('03:00:45.5')
  await field(page, 'Event title').fill('Companion burn')
  await button(page, 'Save').click()
  await expect(page.locator('.editor')).toHaveCount(0)
  await page.reload()
  await page.locator('.entry button').click()
  await button(page, 'Agenda').click()
  const saved = page.locator('.event').filter({ hasText: 'Companion burn' })
  await expect(saved).toContainText('03:00:45.5')
  await saved.click()
  await button(page, 'Edit event').click()
  await expect(field(page, 'Time')).toHaveValue('03:00:45.5')
})

test('an exact reference tick retains fractional seconds when inspected at fine zoom', async ({ page, isMobile }) => {
  await chart(page, career())
  await button(page, 'Manual reference time').click()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('42')
  await field(page, 'Time').fill('03:00:45.5')
  await button(page, 'Apply').click()
  const tick = page.locator('.ref-tick')
  await tick.click()
  await field(page, 'Time range').selectOption('600')
  await page.locator('.inspection').click()
  if (isMobile) await tick.tap()
  else await tick.press('Enter')
  await expect(page.locator('.inspection')).toContainText('Y1 D42 · 03:00:45.5')
  await expect(tick).toHaveAccessibleName('Inspect Y1 D42 03:00:45.5')
  const add = button(page, 'Add at this time')
  await expect(add).toHaveAccessibleDescription('Y1 D42 · 03:00:45.5')
  if (isMobile) await add.tap()
  else await add.press('Enter')
  await expect(field(page, 'Time')).toHaveValue('03:00:45.5')
})

test('leaving a lane before capture cannot turn a button-free hover into a pan', async ({ page }) => {
  const data = career()
  const lane = data.missions[0]!
  lane.events.shift()
  await chart(page, data)
  const plot = page.locator('.gantt')
  const original = await plot.getAttribute('data-start')
  const label = await plot.locator('.range').textContent()
  const box = (await track(page, lane.id).boundingBox())!
  const x = box.x + box.width * 0.8
  // Only three pixels of travel before reaching the sticky ruler, below
  // the five-pixel drag threshold. The release happens outside the stack.
  await page.mouse.move(x, box.y + 2)
  await page.mouse.down()
  await page.mouse.move(x, box.y - 1)
  const tools = (await plot.locator('.chart-tools').boundingBox())!
  await page.mouse.move(x, tools.y + tools.height / 2)
  await page.mouse.up()
  await page.mouse.move(x - 29, box.y + 12)
  // Sample after the queued preview frame rather than matching the old
  // range before the browser has had a chance to paint it.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await expect(plot).toHaveAttribute('data-start', original!)
  await expect(plot.locator('.range')).toHaveText(label!)
  await point(page, lane.id, 1020 / 2700)
  await expect(page.locator('.detail h2')).toHaveText('Course correction')
  await button(page, 'Close event details').click()
  await button(page, 'Agenda').click()
  await button(page, 'Timeline').click()
  await expect(plot).toHaveAttribute('data-start', original!)
})

// Delay only delivery for the mounted chart. Layout, hit testing and resize
// entries come from the browser, including the first click after Close.
async function resizableChart(page: Page, data: ReturnType<typeof career>, viewport = { width: 1280, height: 720 }) {
  await page.setViewportSize(viewport)
  await page.goto('/timeline')
  const delivery = await page.evaluateHandle(() => {
    const Native = window.ResizeObserver
    let hold = false
    let pending: (() => void) | undefined
    window.ResizeObserver = class extends Native {
      constructor(notify: ResizeObserverCallback) {
        super((entries, observer) => {
          if (hold && entries.some(e => e.target.matches('.lane-scroll, .ruler .track'))) {
            pending = () => notify(entries, observer)
          } else notify(entries, observer)
        })
      }
    }
    return {
      pause() { window.ResizeObserver = Native; hold = true },
      pending: () => !!pending,
      release() { hold = false; pending?.(); pending = undefined },
    }
  })
  await restore(page, data)
  await button(page, 'Timeline').click()
  await expect(page.locator('.plot-row').first()).toBeVisible()
  return delivery
}

test('keeps the first measured bar under the pointer when Cancel expands the compact chart', async ({ page }) => {
  const data = career()
  const lane = data.missions[1]!
  lane.events.push(data.missions[0]!.events.shift()!)
  const delivery = await resizableChart(page, data, { width: 412, height: 839 })
  const midline = () => track(page, lane.id).locator('.lane-glyphs').evaluate(svg => {
    const rect = svg.getBoundingClientRect()
    return rect.top + rect.height / 2
  })
  const expanded = await midline()
  await point(page, data.missions[0]!.id, 1020 / 2700, true)
  await menuItem(page, 'Edit event').click()
  await expect(field(page, 'Time')).toHaveValue('03:00')
  await expect.poll(midline).toBeLessThan(expanded)
  await delivery.evaluate(d => d.pause())
  await button(page, 'Cancel').click()

  // Force the resize delivery between measurement and dispatch. Never
  // remeasure the click or wait for the rows to settle before taking it.
  const { x, y } = await barPoint(page, lane.id, 0.9)
  await expect.poll(() => delivery.evaluate(d => d.pending())).toBe(true)
  await delivery.evaluate(d => d.release())
  await expect.poll(midline).toBeCloseTo(expanded)
  await page.mouse.click(x, y)
  await expect(page.locator('.detail h2')).toHaveText('Transfer cruise')
  expect(y).toBeCloseTo(expanded)
})

test('keeps marker targets on their own glyphs before a narrower plot is observed', async ({ page, hasTouch }) => {
  const data = career()
  const lane = data.missions[1]!
  const delivery = await resizableChart(page, data, { width: 2016, height: 720 })
  const glyphs = track(page, lane.id).locator('.lane-glyphs')
  await expect(glyphs).toHaveAttribute('viewBox', '0 0 1706 22')
  await delivery.evaluate(d => d.pause())
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect.poll(() => delivery.evaluate(d => d.pending())).toBe(true)
  // The old Relay release button occupied the new Antenna test position.
  const { x, y } = await barPoint(page, lane.id, 0.67)
  if (hasTouch) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
  await delivery.evaluate(d => d.release())
  await expect(page.locator('.detail h2')).toHaveText('Antenna test')
})

test('does not retarget a held press when another event moves underneath it', async ({ page }) => {
  const data = career()
  const lane = data.missions[1]!
  await page.setViewportSize({ width: 1920, height: 720 })
  await chart(page, data)
  const { x, y } = await barPoint(page, lane.id, 0.426) // Relay release
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(track(page, lane.id).locator('.lane-glyphs')).toHaveAttribute('viewBox', '0 0 1024 22')
  await page.mouse.up()
  await expect(page.locator('.detail, [role=dialog]')).toHaveCount(0)
  await page.mouse.click(x, y)
  await expect(page.locator('.detail h2')).toHaveText('Antenna test')
})

test('keeps the overlap chooser when the expanded chart resize arrives after right-click', async ({ page }) => {
  const data = career()
  const lane = data.missions[1]!
  lane.events.push(data.missions[0]!.events.shift()!)
  const delivery = await resizableChart(page, data)
  const width = () => page.locator('.ruler .track').evaluate(el => el.clientWidth)
  const glyphs = track(page, lane.id).locator('.lane-glyphs')
  const expanded = await width()
  await point(page, lane.id, 0.9)
  await expect(page.locator('.detail h2')).toHaveText('Transfer cruise')
  const narrow = await width()
  expect(narrow).toBeLessThan(expanded)
  await expect(glyphs).toHaveAttribute('viewBox', '0 0 ' + narrow + ' 22')
  await delivery.evaluate(d => d.pause())
  await button(page, 'Close event details').click()
  await point(page, lane.id, 1140 / 2700, true)
  const menu = page.getByRole('menu', { name: 'Mun Relay · Y1 D42 · 03:04' })
  await expect(menu).toBeVisible()
  await expect.poll(() => delivery.evaluate(d => d.pending())).toBe(true)
  await delivery.evaluate(d => d.release())
  await expect(glyphs).toHaveAttribute('viewBox', '0 0 ' + expanded + ' 22')
  await expect(menu).toBeVisible()
  await menuItem(page, 'Choose event (2)').click()
  const choices = page.getByRole('dialog').locator('.group-events button')
  await expect(choices).toHaveText([/Transfer cruise$/, /Relay release$/])
  await choices.filter({ hasText: 'Relay release' }).click()
  await expect(page.locator('.detail h2')).toHaveText('Relay release')
})

test('rejects a stale keyboard action even before a real chart resize is delivered', async ({ page }) => {
  const delivery = await resizableChart(page, career())
  const fit = button(page, 'Fit Mun Relay')
  await fit.press('Shift+F10')
  await expect(menuItem(page, 'Add event here')).toBeFocused()
  await delivery.evaluate(d => d.pause())
  await page.setViewportSize({ width: 1152, height: 720 })
  await expect.poll(() => delivery.evaluate(d => d.pending())).toBe(true)
  await page.keyboard.press('Enter')
  await delivery.evaluate(d => d.release())
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(page.locator('.editor')).toHaveCount(0)
  await expect(fit).toBeFocused()

  await fit.press('Shift+F10')
  await expect(menuItem(page, 'Add event here')).toBeFocused()
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(page.locator('.guide')).toHaveCount(0)
})

test('invalidates an open chart menu when another tab deletes its event', async ({ page, context }) => {
  const data = career()
  const id = data.missions[1]!.events[0]!.id
  await chart(page, data)
  const other = await context.newPage()
  await other.goto('/timeline')
  await other.locator('.library .entry button').click()
  await button(other, 'Agenda').click()
  await other.locator('[data-event="' + id + '"]').click()
  await button(other, 'Delete event').click()

  const marker = page.locator('[data-marker="' + id + '"]')
  await marker.press('Shift+F10')
  await expect(menuItem(page, 'Edit event')).toBeVisible()
  await button(other, 'Confirm deletion').click()
  await expect(button(page, 'Load latest')).toBeVisible()
  await expect(page.getByRole('menu')).toHaveCount(0)
  await button(page, 'Load latest').click()
  await expect(marker).toHaveCount(0)
  await expect(page.locator('.editor')).toHaveCount(0)
})

test('retargets an open context menu within and across mission lanes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const data = career()
  const relay = data.missions[1]!
  const duna = data.missions[0]!
  await chart(page, data)
  const menu = page.getByRole('menu')
  await point(page, relay.id, 0.2, true)
  await expect(menu).toHaveAccessibleName('Mun Relay · Y1 D42 · 02:54')
  const guide = page.locator('.guide')
  const first = (await guide.boundingBox())!
  await point(page, relay.id, 0.8, true)
  await expect(menu).toHaveAccessibleName('Mun Relay · Y1 D42 · 03:21')
  await expect(guide).toHaveCount(1)
  expect((await guide.boundingBox())!.x).toBeGreaterThan(first.x)
  await point(page, duna.id, 0.2, true)
  await expect(menu).toHaveAccessibleName('Duna Expedition · Y1 D42 · 02:54')
  await expect(menuItem(page, 'View event')).toBeFocused()
  await menuItem(page, 'Add event here').click()
  await expect(page.getByRole('combobox', { name: 'Mission', exact: true })).toHaveValue(duna.id)
  await expect(field(page, 'Time')).toHaveValue('02:54')
})
