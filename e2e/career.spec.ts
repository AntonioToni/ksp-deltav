import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { devices, expect, test, type Page } from '@playwright/test'
import { readAttached } from './fixtures/attachedPlans'
import { anchorReleases, releaseUT } from './fixtures/deploymentReleases'
import { exitInspection, inspect, inspection, row, seedInspection, watchInspection } from './fixtures/eventSignals'
import { countCampaignWrites, plannerRecords } from './fixtures/routeChecklist'
import { button, field } from './fixtures/timeline'
import { accessWorkingRecord as working } from './fixtures/workingRecords'
import { showNetworkView } from './helpers/networkWorkspace'
import { showSignalsView } from './helpers/signalsWorkspace'

// Reuse the exact 19E Duna and Eve sources. Keep only the planning prerequisites.
// The actual campaign, mission, association and every event are created through the UI.
async function sources(page: Page) {
  const seed = await seedInspection(page)
  const plan = seed.missions[0]!.snapshot!.plan
  await page.evaluate(async ({ plan, id }) => {
    const { plans, named, storage, campaign: { campaigns } } = window.AttachmentFixture
    const saved = await campaigns.load(id)
    if (saved.status !== 'ok' || (await campaigns.delete(saved.value)).status !== 'ok') throw Error('Fixture cleanup failed')
    const direct = await plans.validatePlanningSnapshot(plan)
    if (direct.status !== 'valid') throw Error('Invalid Duna fixture')
    const source = await plans.captureWorkingDraft(direct.value)
    if (source.status !== 'valid') throw Error('Invalid deployment fixture')
    await named.changePlan({ kind: 'create', draft: source.value, name: 'Lower carrier' })
    const db = await storage.openWorkingPlanDatabase(indexedDB)
    try {
      const current = await db.read()
      const eve = await plans.validatePlanningSnapshot(storage.readWorkingRecord(current.value)?.draft)
      if (eve.status !== 'valid') throw Error('Invalid Eve fixture')
      const draft = await plans.captureWorkingDraft({ ...eve.value, relay: direct.value.relay })
      if (draft.status !== 'valid' || (await db.write(current, draft.value)).status !== 'saved') throw Error('Cannot seed working plan')
    } finally { db.close() }
  }, { plan, id: seed.id })
  return plan.inputs
}

async function start(page: Page) {
  await page.goto('/timeline')
  // Only notifications from the campaign store count. Planner edits have their own autosave.
  const messages = await page.evaluateHandle(() => {
    let count = 0
    const send = BroadcastChannel.prototype.postMessage
    BroadcastChannel.prototype.postMessage = function (message) {
      if (this.name === 'ksp-deltav:campaigns') count++
      send.call(this, message)
    }
    return () => count
  })
  await button(page, 'New campaign').click()
  await field(page, 'Campaign name').fill('Red Horizon')
  await button(page, 'Create campaign').click()
  await button(page, 'Add mission').click()
  await field(page, 'Mission title').fill('Duna Expedition')
  await button(page, 'Save').click()
  await expect(page.locator('.editor')).toHaveCount(0)
  return () => messages.evaluate(count => count())
}

async function destination(page: Page) {
  await button(page, 'Add to Timeline').click()
  const dialog = page.getByRole('dialog', { name: 'Add to Timeline' })
  async function choose(label: string, text: string) {
    const selector = dialog.getByLabel(label, { exact: true })
    const id = await selector.locator('option').filter({ hasText: text }).getAttribute('value')
    await selector.selectOption(id!)
    return id!
  }
  const id = await choose('Campaign', 'Red Horizon')
  await choose('Mission', 'Duna Expedition')
  return id
}

async function editVisit(page: Page, id: string) {
  await row(page, id).click()
  await button(page, 'Schedule').click()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('5')
  await field(page, 'Time').fill('00:00')
  await page.locator('.editor summary').click()
  await field(page, 'Notes').fill('Crew A · verify fuel before Minmus')
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('completed')
  await page.getByRole('combobox', { name: 'Priority', exact: true }).selectOption('high')
  await button(page, 'Save').click()
  await expect(page.locator('.editor')).toHaveCount(0)
}

// One real document per project throughout the career. Split only at verified
// database boundaries. Recreating the page would lose route pairings and hide
// controller lifecycle bugs. Run this serial group as one unit.
test.describe.serial('Red Horizon · connected career', () => {
  let page: Page
  let inputs: Awaited<ReturnType<typeof sources>>
  let writes: () => Promise<number>
  let broadcasts: () => Promise<number>
  let id: string
  let association: string
  const load = () => readAttached(page, id)
  const owner = async () => (await load()).campaign.missions[0]!
  const nav = (name: string) => page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name, exact: true }).click()
  const timeline = async () => {
    await nav('Timeline')
    await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
  }
  const attached = () => button(page, 'Attached plans').click()
  async function published(n: number) {
    expect(await writes()).toBe(n)
    expect(await broadcasts()).toBe(n)
  }
  test.beforeAll(async ({ browser, baseURL, isMobile }) => {
    const device = devices[isMobile ? 'Pixel 7' : 'Desktop Chrome']
    page = await browser.newPage({ ...device, baseURL })
    inputs = await sources(page)
    writes = await countCampaignWrites(page)
  })
  test.afterAll(async () => { await page?.close() })

  test('create the campaign and attach only the route before changing the planner', async () => {
    broadcasts = await start(page)
    await published(2)
    await nav('Mission')
    await button(page, 'Show breakdown').click()
    id = await destination(page)
    await button(page, 'Add plan').click()
    await button(page, 'Stay here').click()
    const first = await owner()
    expect(first.snapshot!.plan.inputs).toEqual({ mission: inputs.mission })
    expect(first.events).toEqual([])
    association = first.snapshot!.id
    await button(page, 'Close breakdown').click()
    await button(page, 'Clear route').click()
    for (const body of ['kerbin', 'eve']) await page.locator('[data-node-id="stock:' + body + ':surface"]').press('Enter')
    await expect.poll(async () => (await working(page))?.draft.inputs.mission.endId).toBe('stock:eve:surface')
    await published(3)
    expect(await owner()).toEqual(first)
  })

  test('generate ten tasks once and schedule the first Mun visit', async () => {
    const checklist = () => button(page, 'Review route checklist').click()
    const first = await owner()
    await timeline()
    await attached()
    await checklist()
    await expect(page.locator('.rc-step')).toHaveCount(10)
    await expect(page.locator('.rc-step[data-step="3"]')).toContainText('Mun low orbit → Minmus low orbit · Visit 1')
    await expect(page.locator('.rc-step[data-step="4"]')).toContainText('Minmus low orbit → Mun low orbit · Visit 2')
    await button(page, 'Select none').click()
    for (const n of [3, 4]) await field(page, 'Add task ' + n).check()
    page.once('dialog', d => d.accept())
    await button(page, 'Cancel').click()
    await published(3)
    expect(await owner()).toEqual(first)
    await checklist()
    await button(page, 'Add 10 tasks').click()
    await button(page, 'View Checklist').click()
    const tasks = (await owner()).events
    expect(tasks).toHaveLength(10)
    expect(tasks.every(e => e.utS === undefined)).toBe(true)
    await attached()
    await checklist()
    await expect(button(page, 'Add 0 tasks')).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(button(page, 'Attached plans')).toBeFocused()
    await published(4)
    await editVisit(page, tasks[1]!.id)
    const edited = (await owner()).events
    expect(edited[1]).toMatchObject({ ...tasks[1], revision: expect.any(String), utS: 86400,
      notes: 'Crew A · verify fuel before Minmus', status: 'completed', priority: 'high' })
    await published(5)
  })

  test('add a deployment, reject a radio conflict and publish three exact releases', async () => {
    const edited = (await owner()).events
    await nav('Network & Deployment')
    await showNetworkView(page, 'Deployment')
    await destination(page)
    await field(page, 'Plan source').selectOption({ label: 'Lower carrier' })
    await button(page, 'Update plan').click()
    await button(page, 'Stay here').click()
    await showNetworkView(page, 'Setup')
    await field(page, 'Orbit altitude').fill('600')
    await expect.poll(async () => {
      const profile = (await working(page))!.draft.inputs.relay!.profiles[0]![1]
      return !profile.altitudeAutomatic && profile.altitude
    }).toBe('600')
    const pair = { mission: inputs.mission, relay: inputs.relay, radio: inputs.radio }
    expect((await owner()).snapshot!.plan.inputs).toEqual(pair)
    const before = await load()
    await nav('Signals')
    await showSignalsView(page, 'Setup')
    await destination(page)
    await expect(page.getByRole('alert')).toContainText('share radio settings')
    await expect(button(page, 'Update plan')).toBeDisabled()
    await button(page, 'Cancel').click()
    expect(await load()).toEqual(before)
    await published(6)

    await timeline()
    const records = await plannerRecords(page)
    await attached()
    await button(page, 'Schedule releases').click()
    await expect(page.getByRole('dialog')).toContainText('426.667')
    await anchorReleases(page)
    await button(page, 'Add 3 releases').click()
    await button(page, 'View Agenda').click()
    const scheduled = (await owner()).events
    expect(scheduled.slice(0, 10)).toEqual(edited)
    const releases = scheduled.slice(10)
    expect(releases.map(e => e.utS)).toEqual(releaseUT)
    await published(7)
    const release = releases[0]!
    await row(page, release.id).click()
    await expect(inspect(page)).toBeDisabled()
    const close = () => button(page, 'Close event details').click()
    await close()
    expect(await plannerRecords(page)).toEqual(records)
  })

  test('inspect the dated releases and Recheck the forced route', async () => {
    const scheduled = (await owner()).events
    const releases = scheduled.slice(10)
    const release = releases[0]!
    const records = await plannerRecords(page)
    const close = () => button(page, 'Close event details').click()
    const pair = { mission: inputs.mission, relay: inputs.relay, radio: inputs.radio }
    async function updateSignals(source: string) {
      await attached()
      await button(page, 'Update plan').click()
      await field(page, 'Plan source').selectOption({ label: source })
      await page.getByRole('checkbox', { name: 'Signals', exact: true }).check()
      await button(page, 'Update plan').click()
      await button(page, 'Done').click()
      const current = await owner()
      expect(current.events).toEqual(scheduled)
      expect(current.snapshot!.id).toBe(association)
      expect(current.snapshot!.plan.sections).toEqual(['mission', 'relay', 'signals'])
      expect(current.snapshot!.plan.inputs).toMatchObject(pair)
      return current.snapshot!
    }
    const direct = await updateSignals('Duna direct')
    expect(direct.plan.inputs).toEqual(inputs)
    expect(direct.plan.inputs.signals).toMatchObject({ ut: '0', relays: [] })
    const dialog = inspection(page)
    const map = dialog.getByTestId('signal-orbit-map')
    const strength = dialog.locator('.inspection-strength')
    // PR 19E reference distances from the independent orbital point calculation.
    const distances = [10_861_334_999.993963, 10_879_681_734.037277, 10_898_042_107.199963]
    for (const [i, event] of releases.entries()) {
      await row(page, event.id).click()
      await inspect(page).click()
      await expect(strength).toHaveText(i ? '98.64%' : '98.65%')
      await expect(dialog.locator('.inspection-direction')).toContainText('Duna → Kerbin')
      await expect(map.locator('[data-chain-node]')).toHaveCount(2)
      const meters = await map.locator('[data-signal-map-hop]').getAttribute('data-distance-m')
      expect(Number(meters)).toBeCloseTo(distances[i]!, 4)
      await dialog.getByText('Exact time & assumptions').click()
      await expect(dialog).toContainText('UT ' + event.utS + ' s')
      await exitInspection(page).click()
      await expect(inspect(page)).toBeFocused()
      await close()
    }
    await published(8)
    expect((await owner()).snapshot).toEqual(direct)
    const forced = await updateSignals('Eve chain')
    expect(forced.revision).not.toBe(direct.revision)
    await row(page, release.id).click()
    const watch = await watchInspection(page)
    await inspect(page).click()
    await expect(strength).toHaveText('25.41%')
    await expect(dialog.locator('.inspection-baseline')).toContainText('94.47%')
    const hop = dialog.locator('.inspection-route').getByRole('button', { name: /^Hop 2/ })
    await hop.click()
    const initial = await map.getAttribute('data-camera')
    await map.press('ArrowRight')
    await expect(map).not.toHaveAttribute('data-camera', initial!)
    const path = await map.getAttribute('data-camera')
    await button(page, 'System').click()
    await dialog.getByText('Exact time & assumptions').click()
    await button(page, 'Recheck').click()
    await expect(dialog).toContainText('Up to date.')
    await expect(map).toHaveAttribute('data-scope', 'system')
    await button(page, 'Path').click()
    await expect(map).toHaveAttribute('data-camera', path!)
    await expect(hop).toHaveAttribute('aria-pressed', 'true')
    await page.goBack()
    await expect(inspect(page)).toBeFocused()
    await expect(page.locator('.detail h2')).toHaveText(release.title)
    expect(await watch()).toEqual({ attempts: [], observers: 0 })
    await close()
    await published(9)
    expect(await plannerRecords(page)).toEqual(records)
  })

  test('export, remove the attachment and restore in a fresh profile', async ({ browser, baseURL, viewport, isMobile }) => {
    const scheduled = (await owner()).events
    await attached()
    await button(page, 'Remove plan').click()
    page.once('dialog', d => d.accept())
    const download = page.waitForEvent('download')
    await button(page, 'Download campaign backup').click()
    const buffer = readFileSync(await (await download).path())
    const saved = await load()
    expect(JSON.parse(buffer.toString()).campaign).toEqual(saved.campaign)
    if (process.env.CAREER_EXPORT) writeFileSync(join(process.env.CAREER_EXPORT, isMobile ? 'career-mobile.json' : 'career-desktop.json'), buffer)
    await button(page, 'Remove plan').click()
    await expect(page.getByRole('dialog', { name: 'Attached plans' })).toBeVisible()
    await published(10)
    expect((await owner()).snapshot).toBeUndefined()
    expect((await owner()).events).toEqual(scheduled)

    const fresh = await browser.newPage({ baseURL, isMobile, hasTouch: isMobile, viewport })
    try {
      const imports = await countCampaignWrites(fresh)
      await fresh.goto('/timeline')
      await button(fresh, 'Restore backup').click()
      await fresh.locator('input[type=file]').setInputFiles({ name: 'Duna.json', mimeType: 'application/json', buffer })
      await button(fresh, 'Confirm restore').click()
      await button(fresh, 'Attached plans').click()
      await button(fresh, 'Review route checklist').click()
      await expect(fresh.locator('.rc-step')).toHaveCount(10)
      await expect(fresh.locator('.rc-step .ap-good')).toHaveCount(0)
      await expect(button(fresh, 'Add 0 tasks')).toBeDisabled()
      expect((await readAttached(fresh, id)).campaign).toEqual(saved.campaign)
      expect(await imports()).toBe(1)
    } finally { await fresh.close() }
  })
})
