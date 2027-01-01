import { expect, test, type Page } from '@playwright/test'
import type { Campaign } from '../src/campaign'
import { openRedHorizon } from './fixtures/deploymentReleases'
import { row, seedInspection, storedState, watchInspection } from './fixtures/eventSignals'
import { button, manual } from './fixtures/timeline'
import { accessWorkingRecord } from './fixtures/workingRecords'
import { legacyCommnetLink, openAbout } from './helpers/about'
import { showNetworkView } from './helpers/networkWorkspace'

// All launches deliberately defer the automatic tour. The fixtures populate a
// campaign, two named plans and unrelated working inputs, never a welcome marker.
async function mission(page: Page) {
  await page.goto('/?campaign=A#notes')
  await button(page, 'Zoom in').click()
  await button(page, 'Stops (3)').click()
  await button(page, 'Select stop on map').click()
  const cancel = button(page, 'Cancel stop selection')
  await expect(cancel).toBeVisible()
  return async () => ({
    picking: await cancel.isVisible(),
    camera: await page.locator('svg[data-map-presentation]').getAttribute('viewBox'),
  })
}

async function network(page: Page) {
  await page.goto('/network-deployment')
  await showNetworkView(page, 'Setup')
  const altitude = page.getByLabel('Orbit altitude', { exact: true })
  await altitude.fill('')
  // Wait for this intentional edit to finish its ordinary working-plan save.
  await expect.poll(async () => (await accessWorkingRecord(page))?.draft.inputs.relay?.profiles[0]?.[1]).toMatchObject({ altitude: '' })
  return () => altitude.inputValue()
}

async function signals(page: Page) {
  await page.goto('/signals')
  const bar = page.getByTestId('signal-inspection')
  const map = page.getByTestId('signal-orbit-map')
  await expect(bar).toHaveAttribute('data-parameter', '345600')
  await button(page, 'Zoom in').click()
  await button(page, 'Next inspection step').click()
  const hop = map.locator('[data-signal-map-hop="1"]')
  await hop.press('Enter')
  await expect(hop).toHaveAttribute('aria-pressed', 'true')
  await expect(bar).not.toHaveAttribute('data-parameter', '345600')
  await page.getByRole('tab', { name: 'Enter date' }).click()
  const ut = page.getByRole('textbox', { name: 'Universal time' })
  await ut.fill('12e-')
  return async () => ({
    draft: await ut.inputValue(),
    camera: await map.getAttribute('data-camera'),
    selected: await hop.getAttribute('aria-pressed'),
    cursor: await bar.getAttribute('data-parameter'),
  })
}

async function agenda(page: Page, campaign: Campaign) {
  await openRedHorizon(page)
  await manual(page, '5')
  await button(page, 'Filters').click()
  const mission = campaign.missions[0]!
  await page.getByRole('combobox', { name: 'Mission', exact: true }).selectOption(mission.id)
  await button(page, 'Apply').click()
  await button(page, 'Agenda').click()
  await button(page, 'Show more events').click()
  const event = mission.events.at(-1)!
  await row(page, event.id).click()
  await expect(page.locator('.detail h2')).toHaveText(event.title)
  const queue = page.locator('.queue')
  await expect.poll(() => queue.evaluate(node => node.scrollTop)).toBeGreaterThan(0)
  return () => page.evaluate(() => ({
    event: document.querySelector('.detail h2')!.textContent,
    selected: document.querySelector('.queue [aria-pressed=true]')!.getAttribute('data-event'),
    scroll: document.querySelector('.queue')!.scrollTop,
    filters: document.querySelector('.filters')!.textContent,
    clock: document.querySelector('[aria-label="Manual reference time"]')!.textContent,
    buffer: document.querySelector('.buffer')!.textContent,
  }))
}

async function chart(page: Page, campaign: Campaign) {
  await agenda(page, campaign)
  await button(page, 'Locate').click()
  await button(page, 'Close event details').click()
  const plot = page.locator('.gantt')
  const span = await plot.getAttribute('data-span')
  await button(page, 'Zoom in').click()
  await expect(plot).not.toHaveAttribute('data-span', span!)
  await expect(plot.locator('.marker[aria-pressed=true]')).toBeVisible()
  return () => plot.evaluate(el => ({
    start: el.getAttribute('data-start'),
    span: el.getAttribute('data-span'),
    rail: el.getAttribute('data-rail'),
    time: el.querySelector('.inspection')!.textContent,
    selected: el.querySelector('.marker[aria-pressed=true]')!.getAttribute('data-marker'),
    scroll: el.querySelector('.lane-scroll')!.scrollTop,
  }))
}

async function bodies(page: Page) {
  await page.goto('/bodies#body=stock/stock%3Aduna')
  const details = page.getByRole('article', { name: 'Body details' })
  await details.getByRole('button', { name: 'Ike', exact: true }).click()
  await expect(details.getByRole('heading', { name: 'Ike', exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/bodies$/)
  return () => details.innerText()
}

for (const [name, prepare] of Object.entries({ mission, network, signals, agenda, chart, bodies })) {
  test('About replays both views without writing or losing ' + name + ' context', async ({ page, hasTouch }) => {
    const data = await seedInspection(page, 'paged')
    const read = await prepare(page, data)
    const snapshot = async () => ({
      state: await storedState(page, data.id),
      ui: await read(),
      navigation: await page.evaluate(() => [
        location.href, history.state, window.navigation?.currentEntry?.index, scrollX, scrollY,
      ]),
    })
    const before = await snapshot()
    for (const storage of before.state.preferences) expect(storage).not.toHaveProperty('ksp-deltav:welcome:v2')
    const watch = await watchInspection(page)
    for (const label of ['Welcome tour', 'What’s new']) {
      const launcher = await openAbout(page, hasTouch ? 'tap' : 'keyboard')
      await expect(legacyCommnetLink(page)).toBeVisible()
      if (hasTouch) await button(page, label).tap()
      else await button(page, label).press('Enter')
      const dialog = page.getByRole('dialog')
      if (label === 'Welcome tour') {
        await expect(dialog).toHaveAccessibleName('Welcome to KSP Mission Planner')
        await button(page, 'Show me around').click()
        await expect(dialog).toHaveAccessibleName('Plan your route')
        await page.keyboard.press('Escape')
      } else {
        await expect(dialog).toHaveAccessibleName('What’s new in v2.0.0')
        await button(page, 'Done').click()
      }
      await expect(dialog).toHaveCount(0)
      await expect(launcher).toBeFocused()
      expect(await snapshot()).toEqual(before)
      expect((await watch()).attempts).toEqual([])
    }
  })
}
