import { expect, test, type Page } from '@playwright/test'
import { test as returningPlayer } from './fixtures/returningPlayer'
import { switchBaseSystem } from './helpers/planetarySystem'
import { accessWorkingRecord } from './fixtures/workingRecords'

const map = (page: Page) => page.getByTestId('signal-orbit-map')
const pin = (page: Page) => page.getByTestId('proposed-relay')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const card = (page: Page) => page.getByRole('dialog', { name: 'Proposed relay' })
const work = (page: Page) => accessWorkingRecord(page, undefined, undefined, 'current:orbits-v2')
type Point = { x: number; y: number }
const right = (page: Page, { x, y }: Point) => page.mouse.click(x, y, { button: 'right' })

async function open(page: Page, system = false) {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/signals')
  await expect(page.getByTestId('signal-inspection')).toHaveAttribute('data-parameter', '0')
  await expect(map(page).locator('[data-chain-node="b"]')).toHaveAttribute('data-signal-map-body', 'stock:duna')
  if (system) await button(page, 'System').click()
  await expect(map(page)).toHaveAttribute('data-scope', system ? 'system' : 'path')
  await map(page).scrollIntoViewIfNeeded()
  return page.evaluateHandle(() => {
    const writes: string[] = []
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'working') writes.push(args[0].revision)
      return put.apply(this, args)
    }
    return writes
  })
}

// The receiver can update before its dropdown releases the map. Sample before
// opening the proposal so rapid retargets never wait on its own backdrop.
async function blank(page: Page, dx = 54, dy = -56) {
  let point: Point | undefined
  await expect.poll(async () => {
    point = await map(page).evaluate((svg, { dx, dy }) => {
      const box = svg.getBoundingClientRect()
      for (const shift of [0, 5, -5, 12, -12, 20, -20]) {
        const x = Math.round(box.x + box.width / 2 + dx + shift)
        const y = Math.round(box.y + box.height / 2 + dy)
        if (document.elementFromPoint(x, y) === svg) return { x, y }
      }
    }, { dx, dy })
    return point
  }, { message: `Expected exposed map background near center offset (${dx}, ${dy})` }).toBeDefined()
  return point!
}

async function atPoint(page: Page, point: Point) {
  await expect(card(page)).toBeVisible()
  await expect(pin(page)).toHaveCount(1)
  await expect(card(page)).toContainText('Outside planetary spheres of influence at this date')
  const box = (await card(page).boundingBox())!
  expect(box.width).toBe(288)
  expect(Math.abs(box.x - point.x - 8)).toBeLessThanOrEqual(1)
  expect(Math.abs(box.y - point.y - 8)).toBeLessThanOrEqual(1)
  const dot = (await pin(page).boundingBox())!
  expect(Math.hypot(dot.x + dot.width / 2 - point.x, dot.y + dot.height / 2 - point.y)).toBeLessThanOrEqual(1)
  return pin(page).evaluate(el => [el.getAttribute('data-x-m'), el.getAttribute('data-y-m')])
}

test('rapid spatial retarget from point to point to a marker and back transfers only the last position once', async ({ page }) => {
  const writes = await open(page)
  const url = page.url()
  const camera = await map(page).getAttribute('data-camera')
  const first = await blank(page, 85, 55)
  const second = await blank(page, -60, 53)
  const final = await blank(page, -95, -80)
  const marker = map(page).locator('[data-chain-node="a"]')
  const kerbin = await marker.locator('circle').first().evaluate(el => {
    const box = el.getBoundingClientRect()
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    if (!el.parentElement!.contains(document.elementFromPoint(point.x, point.y))) throw Error('Kerbin is obscured')
    return point
  })
  await right(page, first)
  const initial = await atPoint(page, first)
  await card(page).locator('h2').click({ button: 'right' })
  expect(await atPoint(page, first)).toEqual(initial)
  await right(page, second)
  expect(await atPoint(page, second)).not.toEqual(initial)
  await right(page, kerbin)
  await expect(page.locator('[data-action-target="a"]')).toHaveCount(1)
  await expect(pin(page)).toHaveCount(0)
  await right(page, final)
  const [x, y] = await atPoint(page, final)
  expect([x, y]).not.toEqual(initial)
  await expect(button(page, 'Close actions')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Continue to editor')).toBeFocused()
  await page.keyboard.press('Enter')
  const preview = page.getByTestId('orbital-relay-preview')
  await expect(preview).toHaveAttribute('data-x-m', x!)
  await expect(preview).toHaveAttribute('data-y-m', y!)
  await expect(map(page)).toHaveAttribute('data-camera', camera!)
  await expect(map(page).locator('[aria-pressed=true][data-chain-node]')).toHaveCount(0)
  expect(await writes.jsonValue()).toEqual([])
  expect(await work(page)).toBeUndefined()
  await button(page, 'Confirm relay').click()
  await expect.poll(async () => (await work(page))?.draft.inputs.signals?.relays).toHaveLength(1)
  const record = (await work(page))!
  expect(record.draft.inputs.signals?.relays[0]).toMatchObject({ id: 1, kind: 'orbit',
    orbit: { parentId: 'stock:kerbol', plane: 'stellar-xy-prograde-v1', epochS: 0 } })
  expect(await writes.jsonValue()).toEqual([record.revision])
  await expect(map(page).locator('[data-chain-node="relay:1"]')).toHaveAttribute('data-x-m', x!)
  await expect(map(page).locator('[data-chain-node="relay:1"]')).toHaveAttribute('data-y-m', y!)
  expect(page.url()).toBe(url)
})

test('System pick agrees with the editor after zoom, pan and CSS scaling, preserves the draft across resize and cancels cleanly', async ({ page }) => {
  const writes = await open(page, true)
  await button(page, 'Zoom in').click()
  await map(page).press('ArrowRight')
  await map(page).evaluate(el => { el.style.transform = 'translate(5.25px, -2.125px) scale(.91)' })
  const camera = await map(page).getAttribute('data-camera')
  const point = await blank(page)
  await right(page, point)
  const [x, y] = await atPoint(page, point)
  await button(page, 'Continue to editor').click()
  const preview = page.getByTestId('orbital-relay-preview')
  await expect(preview).toHaveAttribute('data-x-m', x!)
  await expect(preview).toHaveAttribute('data-y-m', y!)
  await expect(map(page)).toHaveAttribute('data-camera', camera!)
  await page.mouse.click(point.x, point.y)
  await expect(preview).toHaveAttribute('data-x-m', x!)
  await expect(preview).toHaveAttribute('data-y-m', y!)
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(preview).toHaveAttribute('data-x-m', x!)
  await expect(preview).toHaveAttribute('data-y-m', y!)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Place orbital relay')).toBeFocused()
  expect(await writes.jsonValue()).toEqual([])
})

test('rejects a stale transform at Continue and dismisses on resize, blur and outside press without click-through', async ({ page }) => {
  const writes = await open(page)
  const point = await blank(page)
  await right(page, point)
  await atPoint(page, point)
  // Rotate around the center so the bounding rect is identical and the CTM changes.
  await map(page).evaluate(el => { el.style.transform = 'rotate(180deg)' })
  await button(page, 'Continue to editor').click()
  await expect(card(page)).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Orbital relay placement' })).toHaveCount(0)
  await map(page).evaluate(el => { el.style.transform = '' })
  await right(page, point)
  await expect(card(page)).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(pin(page)).toHaveCount(0)
  const next = await blank(page)
  await right(page, next)
  await expect(card(page)).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(pin(page)).toHaveCount(0)
  await right(page, next)
  await expect(card(page)).toBeVisible()
  const kerbin = map(page).locator('[data-chain-node="a"]')
  const box = (await kerbin.locator('circle').first().boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(pin(page)).toHaveCount(0)
  await expect(kerbin).toHaveAttribute('aria-pressed', 'false')
  await kerbin.locator('circle').last().click()
  await expect(kerbin).toHaveAttribute('aria-pressed', 'true')
  expect(await writes.jsonValue()).toEqual([])
})

test('leaves modified clicks, paths, active playback and an existing editor native', async ({ page }) => {
  const writes = await open(page)
  const prevented = await page.evaluateHandle(() => {
    const events: MouseEvent[] = []
    window.addEventListener('contextmenu', event => events.push(event), true)
    return events
  })
  const point = await blank(page)
  await page.keyboard.down('Shift')
  await right(page, point)
  await page.keyboard.up('Shift')
  const link = map(page).locator('[data-link-hit-area]').first()
  const box = (await link.boundingBox())!
  await right(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 })
  await expect(card(page)).toHaveCount(0)
  await button(page, 'Play').click()
  await expect(page.getByText('Pause playback to preview a relay with right-click.')).toBeVisible()
  await right(page, await blank(page))
  await expect(card(page)).toHaveCount(0)
  await button(page, 'Pause').click()
  const date = await page.getByTestId('signal-inspection').getAttribute('data-parameter')
  await right(page, await blank(page))
  await expect(card(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(map(page)).toBeFocused()
  await button(page, 'Place orbital relay').press('Enter')
  const radius = page.getByRole('textbox', { name: 'Orbital radius (Gm)' })
  await radius.fill('23.45')
  await right(page, await blank(page))
  await expect(radius).toHaveValue('23.45')
  await expect(page.getByTestId('signal-inspection')).toHaveAttribute('data-parameter', date!)
  await expect(card(page)).toHaveCount(0)
  expect(await prevented.evaluate(events => events.map(event => event.defaultPrevented))).toEqual([false, false, false, true, false])
  expect(await writes.jsonValue()).toEqual([])
})

returningPlayer('invalid System point has no Continue, can be retargeted and leaves no popup in history', async ({ page }) => {
  await page.goto('/')
  const writes = await open(page, true)
  const valid = await blank(page, -60, -63)
  const outside = await blank(page, 282, -80)
  const before = await page.evaluate(() => [location.href, history.length])
  await right(page, outside)
  const invalid = page.getByRole('dialog', { name: 'Choose another point' })
  await expect(invalid).toContainText('inside the supported stellar region')
  await expect(button(page, 'Continue to editor')).toHaveCount(0)
  await expect(pin(page)).toBeVisible()
  await right(page, valid)
  await atPoint(page, valid)
  await expect(invalid).toHaveCount(0)
  expect(await page.evaluate(() => [location.href, history.length])).toEqual(before)
  expect(await writes.jsonValue()).toEqual([])
  await page.goBack()
  await expect(page.locator('svg[data-map-presentation]')).toBeVisible()
  await page.goForward()
  await expect(map(page)).toBeVisible()
  await expect(pin(page)).toHaveCount(0)
  expect(await work(page)).toBeUndefined()
})

test('local Path explains the planetary exclusion and never relocates the point', async ({ page }) => {
  await open(page)
  await page.getByRole('combobox', { name: 'Receiver body' }).click()
  await page.getByRole('option', { name: 'Mun', exact: true }).click()
  await expect(map(page).locator('[data-chain-node="b"]')).toHaveAttribute('data-signal-map-body', 'stock:mun')
  await expect.poll(async () => (await accessWorkingRecord(page))?.draft.inputs.signals?.bId).toBe('stock:mun')
  const before = await accessWorkingRecord(page)
  const camera = await map(page).getAttribute('data-camera')
  await right(page, await blank(page))
  const invalid = page.getByRole('dialog', { name: 'Choose another point' })
  await expect(invalid).toContainText('outside the sphere of influence of Kerbin')
  await expect(invalid).toContainText('Try System or zoom out')
  await expect(button(page, 'Continue to editor')).toHaveCount(0)
  await button(page, 'Close actions').click()
  await expect(map(page)).toBeFocused()
  await expect(map(page)).toHaveAttribute('data-camera', camera!)
  expect(await accessWorkingRecord(page)).toEqual(before)
  expect(await work(page)).toBeUndefined()
})

test('fresh RSS proposal uses the changed pack and negative inspection UT in both scopes', async ({ page }) => {
  await open(page)
  await right(page, await blank(page))
  await expect(card(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await switchBaseSystem(page, 'RSS')
  await expect(map(page).locator('[data-chain-node="a"]')).toHaveAttribute('data-signal-map-body', 'rss:earth')
  await expect(map(page).locator('[data-chain-node="b"]')).toHaveAttribute('data-signal-map-body', 'rss:mars')
  await page.getByRole('tab', { name: 'Enter date' }).click()
  await page.getByRole('textbox', { name: 'Universal time', exact: true }).fill('-0.5')
  await button(page, 'Apply date').click()
  await expect(page.getByTestId('signal-inspection')).toHaveAttribute('data-parameter', '-0.5')
  for (const scope of ['Path', 'System']) {
    await button(page, scope).click()
    await map(page).scrollIntoViewIfNeeded()
    await right(page, await blank(page))
    await expect(card(page)).toContainText('Sun')
    await expect(card(page)).toContainText('Y1950 D365 23:59:59.5')
    if (scope === 'Path') await page.keyboard.press('Escape')
  }
  await button(page, 'Continue to editor').click()
  await button(page, 'Confirm relay').click()
  await expect.poll(async () => (await work(page))?.draft.inputs.signals?.relays[0]).toMatchObject({
    kind: 'orbit', orbit: { parentId: 'rss:sun', systemId: 'rss', epochS: -.5 },
  })
})

test('keeps unsaved coordinates visible but never reactivates a stale orbit after a date round trip', async ({ page }) => {
  await open(page)
  await right(page, await blank(page))
  await button(page, 'Continue to editor').click()
  const radius = page.getByRole('textbox', { name: 'Orbital radius (Gm)' })
  await radius.fill('23.123456')
  await expect(button(page, 'Confirm relay')).toBeEnabled()
  await page.getByRole('tab', { name: 'Enter date' }).click()
  for (const ut of ['123', '0']) {
    await page.getByRole('textbox', { name: 'Universal time', exact: true }).fill(ut)
    await button(page, 'Apply date').click()
    await expect(page.getByTestId('signal-inspection')).toHaveAttribute('data-parameter', ut)
    await expect(radius).toHaveValue('23.123456')
    await expect(page.getByText('Plan or date changed. Cancel and choose a fresh point.')).toBeVisible()
    await expect(button(page, 'Confirm relay')).toBeDisabled()
    await expect(page.getByTestId('orbital-relay-preview')).toHaveCount(0)
  }
  await radius.press('Enter')
  await expect(radius).toHaveValue('23.123456')
  expect(await work(page)).toBeUndefined()
  await button(page, 'Cancel').click()
  await right(page, await blank(page))
  await expect(card(page)).toContainText('Y1 D1 00:00:00')
})
