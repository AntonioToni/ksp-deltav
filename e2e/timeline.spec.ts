import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { button, career, field, file, manual, reference, restore } from './fixtures/timeline'

const row = (p: Page, id: string) => p.locator('[data-event="' + id + '"]')
const menu = (p: Page) => p.locator('.tl .campaign')
async function addEvent(p: Page) {
  await p.locator('.workbar').waitFor()
  if (await button(p, 'Add').isVisible()) await button(p, 'Add').click()
  await button(p, 'Add event').click()
}
async function open(p: Page) {
  await p.goto('/timeline')
  await p.locator('.library .entry button').first().click()
  await expect(menu(p)).toBeVisible()
}
async function backup(p: Page) {
  await menu(p).click()
  p.once('dialog', d => d.accept())
  const download = p.waitForEvent('download')
  await button(p, 'Export backup').click()
  const data = readFileSync(await (await download).path())
  await button(p, 'Close dialog').click()
  return data
}
async function save(p: Page) {
  await button(p, 'Save').click()
  await expect(p.locator('.editor')).toHaveCount(0)
}

test('creates a real checklist, schedules a milestone and restores its exact backup in a clean profile', async ({ page, browser, baseURL }) => {
  await page.goto('/timeline')
  await expect(page.locator('.entry')).toHaveCount(0)
  await button(page, 'New campaign').click()
  await field(page, 'Campaign name').fill('Crew')
  await expect(page.getByRole('combobox', { name: 'Campaign system', exact: true })).toHaveValue('stock')
  await button(page, 'Create campaign').click()
  await button(page, 'Add mission').click()
  await field(page, 'Mission title').fill('Station')
  await save(page)
  await addEvent(page)
  await field(page, 'Event title').fill('Rotation')
  await save(page)
  const task = page.locator('.todo .event')
  await expect(task).toContainText('Duration unknown')
  await task.click()
  await button(page, 'Schedule').click()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('1')
  await field(page, 'Time').fill('00:00:00.25')
  await page.getByRole('combobox', { name: 'Duration type', exact: true }).selectOption('known')
  await save(page)
  await expect(page.locator('.event')).toContainText('Milestone')
  const bytes = await backup(page)
  const first = JSON.parse(bytes.toString())
  expect(first.campaign.missions[0].events[0]).toMatchObject({
    utS: 0.25, durationS: 0, intervention: false, status: 'planned', notes: '', provenance: { kind: 'manual' },
  })
  const fresh = await browser.newPage({ baseURL })
  try {
    await fresh.goto('/timeline')
    await button(fresh, 'Restore backup').click()
    await fresh.locator('input[type=file]').setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer: bytes })
    await button(fresh, 'Confirm restore').click()
    expect(JSON.parse((await backup(fresh)).toString())).toEqual(first)
  } finally { await fresh.close() }
})

test('reviews a hidden partner, previews preparation, cancels and reopens a clear schedule', async ({ page, isMobile }) => {
  const data = career()
  const mun = data.missions[1]!.events[0]!
  await page.goto('/timeline')
  await restore(page, data)
  await expect(button(page, isMobile ? 'Agenda' : 'Timeline')).toHaveAttribute('aria-pressed', 'true')
  await manual(page, '2')
  await button(page, 'Filters').click()
  await page.getByRole('combobox', { name: 'Mission', exact: true }).selectOption(data.missions[0]!.id)
  await button(page, 'Apply').click()
  const cue = page.locator('.cue')
  await expect(cue).toContainText('In 10 min')
  await expect(cue).toContainText('1 min overlap')
  await cue.click()
  await expect(page.locator('.verdict')).toContainText('03:03–03:04')
  await button(page, 'Reveal hidden event').click()
  await expect(page.locator('.detail h2')).toHaveText('Relay release')
  await expect(cue).toContainText('Course correction')
  await button(page, 'Edit event').click()
  await field(page, 'Time').fill('03:05')
  await expect(page.locator('.preview')).toContainText('1 min prep overlap')
  await expect(page.locator('.preview')).toContainText('03:03–03:04')
  await button(page, 'Cancel').click()
  await button(page, 'Edit event').click()
  await expect(field(page, 'Time')).toHaveValue(/^03:03/)
  await field(page, 'Time').fill('03:06')
  await expect(page.locator('.preview')).toContainText('No overlap')
  await save(page)
  await expect(cue).not.toContainText('overlap')
  await page.reload()
  await page.locator('.entry button').click()
  await button(page, 'Agenda').click()
  await row(page, mun.id).click()
  await expect(page.locator('.detail')).toContainText('03:06')
  await expect(page.locator('.verdict')).toContainText('No overlap')
  await button(page, 'Close event details').click()
  await expect(row(page, mun.id)).toBeFocused()
  const restored = JSON.parse((await backup(page)).toString()).campaign.missions[1].events[0]
  expect(restored).toEqual({ ...mun, utS: reference + 960, revision: expect.any(String) })
  expect(restored.revision).not.toBe(mun.revision)
})

test('keeps drafts through view switches, navigation and rotation, saves only title and status', async ({ page }) => {
  const data = career()
  const event = data.missions[1]!.events[0]!
  event.utS = event.utS! + 0.125
  await page.goto('/bodies')
  await page.locator('a[href="/timeline"]:visible').first().click()
  await restore(page, data)
  await button(page, 'Agenda').click()
  await row(page, event.id).click()
  await button(page, 'Edit event').click()
  await field(page, 'Event title').fill('Revised')
  await button(page, 'Timeline').click()
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(field(page, 'Event title')).toHaveValue('Revised')
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(button(page, 'Timeline')).toHaveAttribute('aria-pressed', 'true')
  page.once('dialog', d => d.dismiss())
  await page.goBack()
  await expect(page).toHaveURL(/\/timeline$/)
  await expect(field(page, 'Event title')).toBeFocused()
  await page.keyboard.press('Escape')
  await button(page, 'Keep editing').click()
  await save(page)
  await button(page, 'Agenda').click()
  await row(page, event.id).click()
  await button(page, 'Edit event').click()
  await page.locator('.editor summary').click()
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('completed')
  await save(page)
  const record = JSON.parse((await backup(page)).toString()).campaign
  expect(record.missions[1].events[0]).toEqual({ ...event, title: 'Revised', status: 'completed', revision: expect.any(String) })
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Revised')
})

for (const lost of [false, true]) {
  test('reviews stale edits before reapplying one field ' + (lost ? 'without notifications' : 'after notification'), async ({ page, context }) => {
    if (lost) await context.addInitScript(() => { Object.defineProperty(window, 'BroadcastChannel', { value: undefined }) })
    await page.goto('/timeline')
    const data = career()
    await restore(page, data)
    const other = await context.newPage()
    await open(other)
    const id = data.missions[1]!.events[0]!.id
    for (const p of [page, other]) {
      await button(p, 'Agenda').click()
      await row(p, id).click()
      await button(p, 'Edit event').click()
    }
    await field(page, 'Event title').fill('My release')
    await field(other, 'Time').fill('03:08')
    await save(other)
    if (lost && await button(page, 'Save').isEnabled()) await button(page, 'Save').click()
    await expect(page.locator('.stale')).toContainText('Updated in another tab')
    await expect(field(page, 'Event title')).toHaveValue('My release')
    await expect(button(page, 'Save')).toBeDisabled()
    await page.getByLabel(/Keep my title/).check()
    await button(page, 'Reapply selected fields').click()
    await expect(field(page, 'Time')).toHaveValue(/^03:08/)
    await expect(field(page, 'Event title')).toHaveValue('My release')
    await save(page)
    await menu(page).click()
    await button(page, 'All campaigns').click()
    await page.locator('.entry button').click()
    await button(page, 'Agenda').click()
    await expect(row(page, id)).toContainText('My release')
    await expect(row(page, id)).toContainText('03:08')
  })
}

test('retains the editor on a simulated quota failure and retries only on explicit save', async ({ page }) => {
  await page.goto('/timeline')
  await restore(page, career())
  await addEvent(page)
  await field(page, 'Event title').fill('Unsaved')
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.transaction.db.name.endsWith(':campaigns')) {
        IDBObjectStore.prototype.put = original
        throw new DOMException('Storage full', 'QuotaExceededError')
      }
      return original.apply(this, args)
    }
  })
  await button(page, 'Save').click()
  await expect(page.locator('.tl [role=alert]')).toBeVisible()
  await expect(field(page, 'Event title')).toHaveValue('Unsaved')
  await save(page)
  await expect(page.locator('.todo .event').first()).toContainText('Unsaved')
})

test('rejects invalid files and cancels inspection without importing', async ({ page }) => {
  await page.goto('/timeline')
  const data = career()
  const chosen = file(data)
  await restore(page, data, false)
  await expect(button(page, 'Confirm restore')).toBeEnabled()
  await button(page, 'Cancel').click()
  await expect(page.locator('.entry')).toHaveCount(0)
  await button(page, 'Restore backup').click()
  for (const buffer of [Buffer.from([255]), Buffer.alloc(2 * 1024 * 1024 + 1), Buffer.from('{"version":123}'),
    file({ ...data, missions: [...data.missions, data.missions[0]!] }).buffer]) {
    const input = page.locator('input[type=file]')
    await input.setInputFiles({ ...chosen, buffer })
    await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
    await expect(button(page, 'Confirm restore')).toHaveCount(0)
  }
  await button(page, 'Cancel').click()
  await page.reload()
  await expect(button(page, 'New campaign')).toBeVisible()
  await expect(page.locator('.entry')).toHaveCount(0)
})

test('reaches the last grouped intervention by keyboard and pages the full set of partners', async ({ page }) => {
  await page.goto('/timeline')
  await restore(page, career(2000, 'burst'))
  await button(page, 'Timeline').click()
  const first = page.locator('.lane-scroll [tabindex="0"]').first()
  await first.focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('of 500')
  await page.keyboard.press('End')
  await expect(page.getByRole('dialog')).toContainText('476–500')
  await page.keyboard.press('Enter')
  await expect(page.locator('.detail h2')).toHaveText('Science sequence 500')
  await expect(page.locator('.pairs')).toContainText('1 of 1999')
  await field(page, 'Partner number').fill('1999')
  await expect(page.locator('.pairs')).toContainText('1999 of 1999')
})

test('keeps the anchor through chart controls and reaches the last undated task after changing views', async ({ page }) => {
  await page.goto('/timeline')
  const data = career(2000, 'uniform')
  const last = data.missions.at(-1)!
  for (const e of last.events) delete e.utS
  await restore(page, data)
  await button(page, 'Timeline').click()
  const chart = page.locator('.gantt')
  const start = await chart.getAttribute('data-start')
  await button(page, 'Collapse mission rail').click()
  await expect(chart).toHaveAttribute('data-start', start!)
  if (await button(page, 'Maximize chart').isVisible()) {
    await button(page, 'Collapse upcoming events').click()
    await button(page, 'Maximize chart').click()
    await page.keyboard.press('Escape')
    await expect(button(page, 'Maximize chart')).toBeFocused()
    await expect(button(page, 'Expand upcoming events')).toBeVisible()
    await expect(chart).toHaveAttribute('data-start', start!)
  }
  await button(page, 'Zoom in').click()
  await expect(chart).toHaveAttribute('data-span', '1350')
  await button(page, 'Checklist (500)').click()
  await button(page, 'Last tasks').click()
  const end = row(page, last.events.at(-1)!.id)
  await end.click()
  await expect(page.locator('.detail h2')).toHaveText('Science sequence 500')
  await button(page, 'Close event details').click()
  await expect(end).toBeFocused()
  await button(page, 'Timeline').click()
  await expect(chart).toHaveAttribute('data-span', '1350')
  await button(page, 'Checklist (500)').click()
  await expect(end).toBeInViewport()
  await open(page)
  await expect(button(page, 'Checklist (500)')).toHaveAttribute('aria-pressed', 'true')
})

test('reorders by stored position and deliberately removes timing without dropping the duration', async ({ page }) => {
  const data = career()
  const m = data.missions[1]!
  const e = m.events[0]!
  await page.goto('/timeline')
  await restore(page, data)
  await menu(page).click()
  await button(page, 'Manage missions & order').click()
  await button(page, '2 · Mun Relay').click()
  await field(page, 'Position for Relay release').fill('3')
  await button(page, 'Move to position').first().click()
  await expect(button(page, '3 · Relay release')).toBeVisible()
  await button(page, 'Close dialog').click()
  await button(page, 'Agenda').click()
  await row(page, e.id).click()
  await button(page, 'Edit event').click()
  await button(page, 'Remove start').click()
  await save(page)
  await expect(row(page, e.id)).toContainText('2 min')
  const events = JSON.parse((await backup(page)).toString()).campaign.missions[1].events
  expect(events.map((v: { id: string }) => v.id)).toEqual([m.events[1]!.id, m.events[2]!.id, e.id])
  expect(events[2]).not.toHaveProperty('utS')
  expect(events[2].durationS).toBe(120)
})

test('handles stale confirmation, deletion and identical restore without reviving an old edit', async ({ page, context }) => {
  const other = await context.newPage()
  const data = career()
  for (const p of [page, other]) {
    await p.goto('/timeline')
    await restore(p, data, false)
    await expect(button(p, 'Confirm restore')).toBeVisible()
  }
  await button(page, 'Confirm restore').click()
  await expect(menu(page)).toBeVisible()
  await button(other, 'Confirm restore').click()
  await expect(other.getByRole('dialog').getByRole('alert')).toBeVisible()
  await button(other, 'Cancel').click()
  await other.locator('.library .entry button').click()
  await addEvent(other)
  await field(other, 'Event title').fill('Keep me')
  await menu(page).click()
  await button(page, 'Delete campaign').click()
  await expect(page.getByRole('dialog')).toContainText('5 missions, 18 events')
  await button(page, 'Confirm deletion').click()
  await expect(field(other, 'Copy draft')).toHaveValue(/Keep me/)
  await restore(page, data)
  await expect(other.locator('.stale')).toContainText('Updated in another tab')
  await expect(button(other, 'Save')).toBeDisabled()
  await button(other, 'Discard draft').click()
  expect(JSON.parse((await backup(other)).toString()).campaign).toEqual(data)
})
