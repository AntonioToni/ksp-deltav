// Use the study server on its own loopback origin. Record only synthetic profiles.
import { join } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { openAbout, legacyCommnetLink } from '../../../e2e/helpers/about.ts'
import { button, manual } from '../../../e2e/fixtures/timeline.ts'
import { openRedHorizon } from '../../../e2e/fixtures/deploymentReleases.ts'
import { row, seedInspection, storedState, watchInspection } from '../../../e2e/fixtures/eventSignals.ts'

async function timeline(page, campaign) {
  await openRedHorizon(page)
  await manual(page, '5')
  await button(page, 'Filters').click()
  const mission = campaign.missions[0]
  await page.getByRole('combobox', { name: 'Mission', exact: true }).selectOption(mission.id)
  await button(page, 'Apply').click()
  await button(page, 'Agenda').click()
  const queue = page.locator('.queue')
  await button(page, 'Show more events').click()
  const event = mission.events.at(-1)
  await row(page, event.id).click()
  await expect(page.locator('.detail h2')).toHaveText(event.title)
  await expect.poll(() => queue.evaluate(node => node.scrollTop)).toBeGreaterThan(0)
  return () => page.evaluate(() => ({
    event: document.querySelector('.detail h2').textContent,
    selected: document.querySelector('.queue [aria-pressed=true]')?.dataset.event,
    scroll: document.querySelector('.queue').scrollTop,
    filters: document.querySelector('.filters').textContent,
    clock: document.querySelector('[aria-label="Manual reference time"]').textContent,
    buffer: document.querySelector('.buffer').textContent,
  }))
}

async function chart(page, campaign) {
  await timeline(page, campaign)
  await button(page, 'Locate').click()
  await button(page, 'Close event details').click()
  const plot = page.locator('.gantt')
  const span = await plot.getAttribute('data-span')
  await button(page, 'Zoom in').click()
  await expect(plot).not.toHaveAttribute('data-span', span)
  await expect(plot.locator('.marker[aria-pressed=true]')).toBeVisible()
  return () => plot.evaluate(el => ({
    start: el.dataset.start,
    span: el.dataset.span,
    rail: el.dataset.rail,
    time: el.querySelector('.inspection').textContent,
    selected: el.querySelector('.marker[aria-pressed=true]').dataset.marker,
    scroll: el.querySelector('.lane-scroll').scrollTop,
  }))
}

async function signals(page) {
  await page.goto('/signals')
  const bar = page.getByTestId('signal-inspection')
  await expect(bar).toHaveAttribute('data-parameter', '345600')
  await button(page, 'Zoom in').click()
  await button(page, 'Next inspection step').click()
  const hop = page.getByTestId('signal-orbit-map').locator('[data-signal-map-hop="1"]')
  await hop.press('Enter')
  await expect(hop).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('tab', { name: 'Enter date' }).click()
  const ut = page.getByRole('textbox', { name: 'Universal time' })
  await ut.fill('12e-')
  return async () => ({
    draft: await ut.inputValue(),
    camera: await page.getByTestId('signal-orbit-map').getAttribute('data-camera'),
    selected: await hop.getAttribute('aria-pressed'),
    cursor: await bar.getAttribute('data-parameter'),
  })
}

async function verify(page, setup, mobile) {
  const data = await seedInspection(page, 'paged')
  if (calendar || refined) await page.evaluate(settings => {
    sessionStorage.setItem('pr19g-tour:controls', JSON.stringify({ ...settings, visit:'repeat' }))
  }, calendar ? { option:'tb', input:'auto', hints:'all', size:'wide' } : { option:'6' })
  const read = await setup(page, data)
  await expect(page.locator('html')).toHaveAttribute('data-study', 'deferred')
  const snapshot = async () => ({
    state: await storedState(page, data.id), ui: await read(),
    navigation: await page.evaluate(() => [location.href, history.state, navigation.currentEntry.index, scrollX, scrollY]),
  })
  const before = await snapshot()
  const watch = await watchInspection(page)
  const activate = mobile ? 'tap' : 'click'
  for (const [label, exit] of [['Welcome tour', 'Skip tour'], ['What’s new', 'Done']]) {
    const launcher = await openAbout(page, activate)
    await expect(legacyCommnetLink(page)).toBeVisible()
    await button(page, label)[activate]()
    const modal = page.locator('dialog.tour')
    await expect(modal).toBeVisible()
    await expect(page.locator('[role=dialog]')).toHaveCount(0)
    if (exit === 'Skip tour') {
      await button(page, 'Show me around')[activate]()
      await expect(modal).toHaveAccessibleName('Plan your route')
      if (refined) await expect(modal.locator('.steps')).toHaveAccessibleName('Step 2 of 6')
      if (calendar) {
        const next = modal.getByRole('button', { name:'Next', exact:true })
        for (let n=3; n<=6; n++) await next[activate]()
        await expect(modal.locator('.steps')).toHaveAccessibleName('Step 6 of 7')
        await expect(modal).toHaveAccessibleName('Connect your plans')
      }
    } else {
      await expect(modal).toHaveAccessibleName('What’s new in v2.0.0')
      if (refined) await expect(modal.locator('dl img')).toHaveCount(3)
      if (calendar) await expect(modal.locator('dl img')).toHaveCount(4)
    }
    await button(page, exit)[activate]()
    await expect(modal).toHaveCount(0)
    await expect(launcher).toBeFocused()
    expect(await snapshot()).toEqual(before)
    expect(await watch()).toEqual({ attempts: [], observers: 0 })
    console.log(mobile ? 'phone' : 'desktop', setup.name, label, 'preserved', before.ui)
  }
}

const calendar = process.argv.includes('--calendar')
const refined = !calendar && process.argv.includes('--refined')
const output = process.argv.slice(2).find(arg => !arg.startsWith('--'))
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
try {
  const setups = calendar ? [timeline, chart, signals] : [timeline, signals]
  for (const mobile of [false, true]) for (const setup of setups) {
    const page = await browser.newPage({
      baseURL: 'http://127.0.0.1:4219', isMobile: mobile, hasTouch: mobile,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    })
    const trace = page.context().tracing
    await trace.start({ screenshots: true, snapshots: true, sources: true })
    try {
      await verify(page, setup, mobile)
      await trace.stop()
    } catch (error) {
      await trace.stop({ path: join(output, setup.name + (mobile ? '-phone-' : '-desktop-') + Date.now() + '.zip') })
      throw error
    } finally { await page.close() }
  }
} finally { await browser.close() }
