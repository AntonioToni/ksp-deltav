import { test, expect, type Page } from '@playwright/test'
import { readAttached } from './fixtures/attachedPlans'
import {
  anchorReleases, openRedHorizon, openReleaseReview, releaseEntry, releaseGallery, releaseReview,
  releaseTitle, seedReleases, selectRelease,
} from './fixtures/deploymentReleases'
import { countCampaignWrites } from './fixtures/routeChecklist'
import { button, field, manual } from './fixtures/timeline'

const plans = (p: Page) => button(p, 'Attached plans')
const submit = (p: Page) => button(p, 'Add 3 releases')
const warnings = (p: Page) => releaseReview(p).locator('footer [role=status]')
const position = (p: Page) => p.evaluate(() => window.navigation.currentEntry!.index)

for (const [geometry, issue] of [
  ['blocked', 'reaches or enters the body'],
  ['unchecked', 'sphere of influence is missing'],
  ['marginal', 'very close to the sphere of influence'],
] as const) {
  test(geometry + ' carrier explains why even undated milestones cannot be generated', async ({ page, isMobile }) => {
    const capture = await releaseGallery(page, isMobile)
    const data = await seedReleases(page, { geometry })
    const writes = await countCampaignWrites(page)
    await openReleaseReview(page)
    const review = releaseReview(page)
    await expect(review.getByRole('alert')).toContainText(issue)
    await expect(review.getByRole('alert')).toContainText(geometry)
    await expect(review.getByRole('button', { name: /^Add / })).toHaveCount(0)
    if (geometry === 'blocked') await capture('blocked')
    await button(page, 'Cancel').click()
    await expect(releaseEntry(page)).toBeFocused()
    await expect(button(page, 'Update plan')).toBeEnabled()
    expect(await writes()).toBe(0)
    expect((await readAttached(page, data.id)).campaign).toEqual(data)
  })
}

test('the footer counts each release pair once while both rows show the contact', async ({ page }) => {
  await seedReleases(page, { empty: true })
  const writes = await countCampaignWrites(page)
  await openRedHorizon(page)
  await manual(page, '84')
  await plans(page).click()
  await releaseEntry(page).click()
  await expect(warnings(page)).toBeEmpty()
  await anchorReleases(page)
  const rows = releaseReview(page).locator('.release-row')
  await rows.nth(1).getByRole('button', { name: 'Review all 2 contacts' }).click()
  await expect(rows.first()).toContainText(releaseTitle(2))
  await expect(rows.nth(1).locator('.ap-warn')).toContainText([releaseTitle(1), releaseTitle(3)])
  await expect(rows.last()).toContainText(releaseTitle(2))
  await expect(warnings(page)).toHaveText('2 warnings')
  await selectRelease(page, 3).uncheck()
  await expect(warnings(page)).toHaveText('1 warning')
  await selectRelease(page, 3).check()
  await selectRelease(page, 2).uncheck()
  await expect(warnings(page)).toBeEmpty()
  await expect(rows.last()).toContainText('Y2 D1 02:34:06.593')
  await button(page, 'Select all').click()
  await expect(warnings(page)).toHaveText('2 warnings')
  await button(page, 'Leave unscheduled').click()
  await expect(warnings(page)).toBeEmpty()
  await button(page, 'Cancel').click()
  expect(await writes()).toBe(0)
})

test('date and preparation errors fail closed, contacts follow only selected releases, and zero UT survives',
  async ({ page }) => {
    const data = await seedReleases(page)
    const writes = await countCampaignWrites(page)
    await openRedHorizon(page)
    await manual(page, '1.5')
    await plans(page).click()
    await releaseEntry(page).click()
    await anchorReleases(page)
    const first = page.locator('.release-row').first()
    await expect(first).toContainText('No overlap')
    await expect(warnings(page)).toBeEmpty()
    const time = field(page, 'Time')
    await time.fill('05:48:00.5')
    await expect(first).toContainText('Direct overlap')
    await expect(first).toContainText('Antenna check')
    await expect(warnings(page)).toHaveText('1 warning')
    await selectRelease(page, 1).uncheck()
    await expect(releaseReview(page)).not.toContainText('Direct overlap')
    await button(page, 'Select all').click()
    await expect(first).toContainText('Direct overlap')
    await time.fill('05:59')
    await expect(warnings(page)).toBeEmpty()
    for (const invalid of ['', '05:', '06:00']) {
      await time.fill(invalid)
      await expect(submit(page)).toBeDisabled()
      await expect(time).toHaveAttribute('aria-invalid', 'true')
      await expect(button(page, 'Add 3 unscheduled releases')).toHaveCount(0)
    }
    await time.fill('05:59')
    for (const [label, invalid, valid] of [['Year', '1.', '1'], ['Year', '0x10', '1'], ['Day', '1e1', '426']] as const) {
      await field(page, label).fill(invalid)
      await expect(submit(page)).toBeDisabled()
      await expect(releaseReview(page).locator('.ap-error')).toBeVisible()
      await field(page, label).fill(valid)
      await expect(submit(page)).toBeEnabled()
    }
    await field(page, 'Year').fill('9999')
    await expect(submit(page)).toBeDisabled()
    await expect(releaseReview(page)).toContainText(/every release within the campaign calendar/)
    await field(page, 'Year').fill('1')
    await field(page, 'Day').fill('1')
    await time.fill('00:00')
    await expect(submit(page)).toBeDisabled()
    await expect(releaseReview(page)).toContainText('Preparation would start outside')
    await selectRelease(page, 1).uncheck()
    await expect(button(page, 'Add 2 releases')).toBeEnabled()
    await button(page, 'Leave unscheduled').click()
    await expect(button(page, 'Add 2 unscheduled releases')).toBeEnabled()
    await button(page, 'Select all').click()
    await button(page, 'Cancel').click()
    await button(page, 'Done').click()
    expect(await writes()).toBe(0)
    expect((await readAttached(page, data.id)).campaign).toEqual(data)

    await manual(page)
    await plans(page).click()
    await releaseEntry(page).click()
    await button(page, 'Set first release time').click()
    await expect(time).toHaveValue('00:00')
    await expect(submit(page)).toBeDisabled()
    await field(page, 'Year').fill('1')
    await expect(submit(page)).toBeDisabled()
    await field(page, 'Day').fill('1')
    await submit(page).click()
    await button(page, 'View Agenda').click()
    const result = await readAttached(page, data.id)
    expect(result.campaign.missions[0]!.events.map(e => e.utS)).toEqual([0, 4923.046383054265, 9846.09276610853])
    expect(await writes()).toBe(1)
  })

test('reject Escape, then discard through Back without changing a filtered, scrolled Timeline view', async ({ page }) => {
  const data = await seedReleases(page, { events: 24 })
  const writes = await countCampaignWrites(page)
  await openRedHorizon(page)
  await manual(page, '2')
  await button(page, 'Filters').click()
  await page.getByRole('combobox', { name: 'Mission', exact: true }).selectOption(data.missions[0]!.id)
  await button(page, 'Apply').click()
  await button(page, 'Timeline').click()
  await button(page, 'Zoom in').click()
  await button(page, 'Next window').click()
  const range = () => page.locator('.gantt').evaluate(el => [el.getAttribute('data-start'), el.getAttribute('data-span')])
  const priorWindow = await range()
  const checklist = page.locator('[data-mode=Checklist]')
  await checklist.click()
  const id = data.missions[0]!.events[19]!.id
  await page.locator('.queue [data-event="' + id + '"]').click()
  const trigger = page.locator('.detail').getByRole('button', { name: 'Attached plans' })
  const scroll = () => page.locator('.queue').evaluate(el => el.scrollTop)
  await expect(trigger).toBeVisible()
  const top = await scroll()
  expect(top).toBeGreaterThan(0)
  await trigger.click()
  await releaseEntry(page).press('Enter')
  await anchorReleases(page)
  await selectRelease(page, 3).uncheck()
  const index = await position(page)
  const refused = page.waitForEvent('dialog').then(async d => { await d.dismiss(); return d.message() })
  await page.keyboard.press('Escape')
  expect(await refused).toContain('Discard')
  await expect.poll(() => position(page)).toBe(index)
  await expect(button(page, 'Add 2 releases')).toBeEnabled()
  await expect(selectRelease(page, 3)).not.toBeChecked()
  await expect(field(page, 'Time')).toHaveValue('05:50:00.5')
  const accepted = page.waitForEvent('dialog').then(async d => { await d.accept(); return d.message() })
  await page.goBack()
  expect(await accepted).toContain('Discard')
  await expect(trigger).toBeFocused()
  await page.goForward()
  await expect(releaseReview(page)).toHaveCount(0)
  await expect(page.locator('.detail h2')).toHaveText('Instrument check 20')
  expect(await scroll()).toBe(top)
  await expect(checklist).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Timeline').click()
  await expect(page.locator('.filters')).toContainText('Duna Expedition')
  await expect(page.locator('.buffer')).toHaveText('Prep 2 min')
  await expect(button(page, 'Manual reference time')).toContainText('02:50')
  expect(await range()).toEqual(priorWindow)
  expect((await readAttached(page, data.id)).campaign).toEqual(data)
  expect(await writes()).toBe(0)
})

test('long names, keyboard focus, readable errors and reachable actions in narrow and short layouts',
  async ({ page, isMobile }) => {
    const capture = await releaseGallery(page, isMobile)
    const data = await seedReleases(page, { long: true })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openReleaseReview(page)
    const panel = releaseReview(page)
    await expect(panel).toContainText(data.missions[0]!.title)
    await button(page, 'Set first release time').press('Enter')
    await page.keyboard.press('Tab')
    await expect(field(page, 'Year')).toBeFocused()
    await expect(field(page, 'Year')).toHaveCSS('outline-style', 'solid')
    await field(page, 'Year').fill('1')
    await field(page, 'Day').fill('426')
    await field(page, 'Time').fill('05:50:00.5')
    await expect(submit(page)).toBeEnabled()
    for (const [width, height, size] of [[1280, 720, 16], [1920, 1080, 16], [390, 844, 20], [320, 568, 16],
      [667, 320, 16], [390, 356, 16]] as const) {
      await page.setViewportSize({ width, height })
      await page.evaluate(px => { document.documentElement.style.fontSize = px + 'px' }, size)
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const box = await panel.evaluate(el => {
        const body = el.querySelector('.ap-body')!
        const targets = Array.from(el.querySelectorAll('footer button, .release-row label, .fields input, summary'))
        return {
          overflow: Math.max(el.scrollWidth - el.clientWidth, body.scrollWidth - body.clientWidth),
          visible: body.getBoundingClientRect().height,
          footer: el.querySelector('footer')!.getBoundingClientRect().bottom - window.innerHeight,
          minTarget: Math.min(...targets.map(t => t.getBoundingClientRect().height)),
        }
      })
      expect(box.overflow).toBeLessThanOrEqual(1)
      expect(box.footer).toBeLessThanOrEqual(1)
      expect(box.visible).toBeGreaterThan(44)
      expect(box.minTarget).toBeGreaterThanOrEqual(44)
      const time = field(page, 'Time')
      await time.fill('05:')
      await expect(submit(page)).toBeDisabled()
      await expect(panel.locator('.ap-error')).toBeInViewport()
      if (width === 320 && isMobile) await capture('narrow', '.release-review .fields')
      await time.fill('05:50:00.5')
      await expect(submit(page)).toBeEnabled()
      await expect(submit(page)).toBeInViewport()
    }
    page.once('dialog', d => d.accept())
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    expect((await readAttached(page, data.id)).campaign).toEqual(data)
  })

for (const which of ['mission', 'campaign'] as const) {
  test(which + ' limit forbids one too many and reveals exactly two selected rows past pagination', async ({ page }) => {
    const data = await seedReleases(page, { events: 498, ...(which === 'campaign' && { variant: 'dense', shift: 20 }) })
    const owner = data.missions[0]!
    const writes = await countCampaignWrites(page)
    await openRedHorizon(page)
    await button(page, 'Filters').click()
    await page.getByRole('combobox', { name: 'Mission', exact: true }).selectOption(owner.id)
    await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('completed')
    await button(page, 'Apply').click()
    await plans(page).click()
    await releaseEntry(page).click()
    await expect(releaseReview(page).getByRole('alert')).toContainText(which === 'mission' ? '500 events' : '2,000 events')
    await expect(button(page, 'Add 3 unscheduled releases')).toBeDisabled()
    expect(await writes()).toBe(0)
    await selectRelease(page, 1).uncheck()
    await button(page, 'Add 2 unscheduled releases').click()
    await expect(page.getByRole('dialog')).toContainText('clears only filters that hide it')
    await button(page, 'View Checklist').click()
    await expect(page.locator('.filters')).toContainText(owner.title)
    await expect(page.locator('.filters')).not.toContainText('completed')
    const target = page.locator('.queue [aria-pressed=true]')
    await expect(target).toContainText(releaseTitle(2))
    await expect(target).toBeFocused()
    await expect(target).toBeInViewport()
    const saved = (await readAttached(page, data.id)).campaign
    const events = saved.missions[0]!.events
    expect(which === 'mission' ? events.length : saved.missions.flatMap(m => m.events).length)
      .toBe(which === 'mission' ? 500 : 2000)
    expect(events.slice(0, -2)).toEqual(owner.events)
    expect(events.slice(-2).map(e => e.title)).toEqual([releaseTitle(2), releaseTitle(3)])
    expect(await writes()).toBe(1)
  })
}

test('late deployment reads cannot revive a cancelled review or overwrite a second set of choices', async ({ page }) => {
  const data = await seedReleases(page, { variant: 'custom' })
  const writes = await countCampaignWrites(page)
  await openRedHorizon(page)
  await plans(page).click()
  // An unrelated attachment-summary digest can finish during the opening
  // click. Hold all validation in this review until Cancel, then leave the
  // next review free to finish while the old results are still outstanding.
  const gate = await page.evaluateHandle(() => {
    let release!: () => void
    let held = false
    const hold = new Promise<void>(resolve => { release = resolve })
    const digest = crypto.subtle.digest.bind(crypto.subtle)
    crypto.subtle.digest = async (...args) => {
      if (!document.querySelector('.release-review')) return digest(...args)
      const value = await digest(...args)
      held = true
      await hold
      return value
    }
    return { release, held: () => held, disarm: () => { crypto.subtle.digest = digest } }
  })
  await releaseEntry(page).click()
  await expect.poll(() => gate.evaluate(value => value.held())).toBe(true)
  try {
    await expect(releaseReview(page)).toContainText('Reading attached deployment')
    await expect(releaseReview(page).getByRole('button', { name: /^Add / })).toHaveCount(0)
    await button(page, 'Cancel').click()
    await expect(releaseEntry(page)).toBeFocused()
    await gate.evaluate(value => value.disarm())
    await releaseEntry(page).click()
    await anchorReleases(page)
    await selectRelease(page, 1).uncheck()
  } finally { await gate.evaluate(value => { value.disarm(); value.release() }) }
  await field(page, 'Time').fill('05:')
  await expect(button(page, 'Add 2 releases')).toBeDisabled()
  await field(page, 'Time').fill('05:50:00.5')
  await selectRelease(page, 3).uncheck()
  await expect(button(page, 'Add 1 release')).toBeEnabled()
  expect(await writes()).toBe(0)
  await button(page, 'Add 1 release').click()
  await button(page, 'View Agenda').click()
  const receiver = (await readAttached(page, data.id)).campaign.missions[0]!
  expect(receiver.snapshot).toEqual(data.missions[0]!.snapshot)
  expect(receiver.events).toHaveLength(1)
  expect(receiver.events[0]).toMatchObject({ title: releaseTitle(2), utS: 9_205_923.546383055, durationS: 0 })
  expect(await writes()).toBe(1)
})
