import { showNetworkView } from './helpers/networkWorkspace'
import { showSignalsView } from './helpers/signalsWorkspace'
import { confirmPackSwitch, expectSystem, managePlanetPacks } from './helpers/planetarySystem'
import { openLegacyCommnet } from './helpers/about'
import { expect, test, type Page } from '@playwright/test'
import { test as returningPlayer } from './fixtures/returningPlayer'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { accessWorkingRecord as working } from './fixtures/workingRecords'
import type { PortablePlanningPlan } from '../src/planning/snapshots'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const click = (page: Page, name: string) => button(page, name).click()
const check = (page: Page, name: string) => page.getByRole('checkbox', { name })
const field = (page: Page) => page.getByLabel('Shareable link', { exact: true })
const node = (page: Page, id: string) => page.locator(`[data-node-id="stock:${id}:surface"]`).press('Enter')
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true })
const packKey = 'ksp-deltav:custom-packs:v1'

async function link(page: Page) {
  const hash = new URL(await field(page).inputValue()).hash
  expect(hash).toMatch(/^#plan=1\.gz\./)
  const plan: PortablePlanningPlan = JSON.parse(gunzipSync(Buffer.from(hash.split('.')[2]!, 'base64url')).toString())
  return { hash, plan }
}

async function download(page: Page) {
  const file = page.waitForEvent('download')
  await click(page, 'Export JSON')
  return JSON.parse(await readFile(await (await file).path(), 'utf8')) as PortablePlanningPlan
}

async function importPlan(page: Page, data: unknown) {
  await page.getByLabel('Import plan file').setInputFiles({
    name: 'file.json', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify(data)),
  })
  await expect(dialog(page, 'Imported plan')).toBeVisible()
}

async function missionLink(page: Page) {
  await page.goto('./')
  await node(page, 'kerbin')
  await node(page, 'mun')
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await click(page, 'Plans')
  await click(page, 'Share / Export')
  return link(page)
}

test('shares only selected inputs and exports exactly the same JSON as the current link', async ({ page }) => {
  await page.goto('./commnet')
  await page.getByLabel('Orbit altitude', { exact: true }).fill('845.1234567890123')
  await page.getByRole('tab', { name: 'Signals', exact: true }).click()
  await click(page, 'Add relay')
  await click(page, 'Add relay')
  await click(page, 'Plans')
  await click(page, 'Share / Export')
  const complete = await link(page)
  expect(complete.plan.sections).toEqual(['mission', 'relay', 'signals'])
  expect(complete.plan.inputs.signals!.relays).toHaveLength(2)
  expect(complete.plan.inputs.relay!.profiles[0]![1]).toMatchObject({ altitude: '845.1234567890123' })
  await check(page, 'Delta-V').uncheck()
  await check(page, 'Network').uncheck()
  const signals = await link(page)
  expect(Object.keys(signals.plan.inputs)).toEqual(['radio', 'signals'])
  expect(await download(page)).toEqual(signals.plan)
  await check(page, 'Signals').uncheck()
  await expect(button(page, 'Copy link')).toBeDisabled()
  await expect(button(page, 'Export JSON')).toBeDisabled()
  await expect(field(page)).toHaveCount(0)
  await check(page, 'Network').check()
  expect((await link(page)).plan.sections).toEqual(['relay'])
  await page.keyboard.press('Escape')
  await expect(button(page, 'Share / Export')).toBeFocused()
  await importPlan(page, signals.plan)
  await expect(dialog(page, 'Imported plan')).toContainText('2 relays')
  await click(page, 'Load plan')
  await click(page, 'Continue without saving')
  await expect.poll(async () => (await working(page))?.draft.inputs.signals).toEqual(signals.plan.inputs.signals)
  await expect(page.getByTestId('interplanetary-planner')).toBeVisible()
  expect((await working(page))?.draft.inputs.relay).toBeUndefined()
  await page.getByRole('link', { name: 'Network & Deployment', exact: true }).click()
  await showNetworkView(page, 'Setup')
  await expect(page.getByLabel('Orbit altitude', { exact: true })).not.toHaveValue('845.1234567890123')
  await expect(dialog(page, 'Loaded in this tab only')).toHaveCount(0)
})

returningPlayer('shares the saved revision independently, protects local edits and retains the link across refresh', async ({ page }) => {
  await page.goto('./')
  await node(page, 'kerbin')
  await click(page, 'Plans')
  await click(page, 'Save as')
  await page.getByLabel('Plan name').fill('Private draft')
  await click(page, 'Save')
  await expect(page.getByText('Named plan up to date')).toBeVisible()
  await click(page, 'Done')
  await node(page, 'mun')
  await click(page, 'Plans')
  await click(page, 'Share / Export')
  await expect(check(page, 'Network')).toBeDisabled()
  await expect(check(page, 'Signals')).toBeDisabled()
  expect((await link(page)).plan.inputs.mission!.endId).toBe('stock:mun:surface')
  await click(page, 'Close')
  await click(page, 'More actions for Private draft')
  await page.getByRole('menuitem', { name: 'Share / Export' }).click()
  const { hash, plan } = await link(page)
  expect(plan.inputs.mission!.endId).toBeNull()
  expect(JSON.stringify(plan)).not.toContain('Private draft')
  expect(Object.keys(plan).sort()).toEqual(['inputs', 'kind', 'requirements', 'sections', 'version'])
  const before = await working(page)
  await page.goto('./?campaign=test' + hash)
  await expect(button(page, 'Load plan')).toBeEnabled()
  await page.reload()
  await expect(dialog(page, 'Shared plan')).toContainText('No destination')
  expect(await working(page)).toEqual(before)
  await click(page, 'Load plan')
  await click(page, 'Cancel')
  await click(page, 'Cancel')
  await expect(page).toHaveURL(/\?campaign=test$/)
  expect(await working(page)).toEqual(before)
  await page.evaluate(hash => { location.hash = hash }, hash)
  await click(page, 'Load plan')
  await click(page, 'Save as')
  await page.getByLabel('Plan name').fill('Private draft')
  await click(page, 'Save')
  await expect(page.getByRole('alert')).toContainText('already in use')
  expect(await working(page)).toEqual(before)
  await page.getByLabel('Plan name').fill('Preserved')
  await click(page, 'Save')
  await expect(page).toHaveURL(/\?campaign=test$/)
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.endId).toBeNull()
  expect(await working(page)).not.toHaveProperty('source')
  await click(page, 'Plans')
  await expect(page.getByText('2 plans')).toBeVisible()
  await click(page, 'Open Preserved')
  await click(page, 'Continue without saving')
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
})

returningPlayer('loads a fresh shared mission after preview, handles changing fragments and preserves history', async ({ page, browser }) => {
  const { hash } = await missionLink(page)
  const recipient = await browser.newPage({ storageState: { cookies: [], origins: [] } })
  try {
    await recipient.goto(new URL('/commnet?x=1' + hash, page.url()).href)
    await expect(button(recipient, 'Load plan')).toBeEnabled()
    expect(await working(recipient)).toBeUndefined()
    await recipient.evaluate(() => { location.hash = '#plan=9.raw.fake' })
    await expect(recipient.getByRole('alert')).toContainText('unsupported')
    await expect(button(recipient, 'Load plan')).toBeDisabled()
    await recipient.goBack()
    await click(recipient, 'Load plan')
    await expect(recipient).toHaveURL(/\/\?x=1$/)
    await expect(button(recipient, 'Close relay planner')).toBeHidden()
    await expect(dialog(recipient, 'Loaded in this tab only')).toHaveCount(0)
    await expect(recipient.getByTestId('route-total')).toHaveText('5,120 m/s')
    await recipient.evaluate(() => { location.hash = '#notes' })
    await expect(recipient).toHaveURL(/#notes$/)
    await expect(dialog(recipient, 'Shared plan')).toHaveCount(0)
  } finally { await recipient.close() }
})

test('restores an open manager on preview dismissal and retires it on replacement', async ({ page }) => {
  const { gz, mission } = JSON.parse(await readFile('src/planning/fixtures/v1.3.0.json', 'utf8'))
  await page.goto('./?campaign=existing')
  await click(page, 'Plans')

  // Deliver a hash change without a history traversal, which closes local dialogs.
  await page.evaluate(hash => {
    history.replaceState(history.state, '', hash)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }, gz)
  await expect(button(page, 'Load plan')).toBeEnabled()
  await click(page, 'Cancel')
  await expect(dialog(page, 'Manage & Share plans')).toBeVisible()
  await expect(page).toHaveURL(/\?campaign=existing$/)
  expect(await working(page)).toBeUndefined()

  await importPlan(page, mission)
  await click(page, 'Load plan')
  await expect(button(page, 'Plans')).toBeFocused()
  await expect(dialog(page, 'Manage & Share plans')).toHaveCount(0)
  await expect.poll(async () => (await working(page))?.draft.inputs).toEqual(mission.inputs)
})

test('rejects a superseded acceptance and keeps the next link until the working transaction completes', async ({ page }) => {
  const { gz, raw, mission } = JSON.parse(await readFile('src/planning/fixtures/v1.3.0.json', 'utf8'))
  await page.goto('./' + gz)
  await expect(button(page, 'Load plan')).toBeEnabled()
  await page.evaluate(next => {
    // Change the request during the last durable revision check. Both links
    // represent identical inputs, so request identity must decide which wins.
    const open = IDBObjectStore.prototype.openCursor
    IDBObjectStore.prototype.openCursor = function (...args) {
      const cursor = open.apply(this, args)
      if (this.name === 'working' && this.transaction.mode === 'readonly') {
        IDBObjectStore.prototype.openCursor = open
        cursor.addEventListener('success', () => { location.hash = next })
      }
      return cursor
    }
  }, raw)
  await click(page, 'Load plan')
  await expect.poll(() => new URL(page.url()).hash).toBe(raw)
  await expect(button(page, 'Load plan')).toBeEnabled()
  expect(await working(page)).toBeUndefined()
  await page.evaluate(() => {
    // Register before the app's completion handler can resolve the save.
    const transaction = IDBDatabase.prototype.transaction
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = transaction.apply(this, args)
      if (tx.objectStoreNames.contains('working') && tx.mode === 'readwrite') {
        tx.addEventListener('complete', () => { document.body.dataset.hashAtCommit = location.hash })
      }
      return tx
    }
  })
  await click(page, 'Load plan')
  await expect(page.locator('body')).toHaveAttribute('data-hash-at-commit', raw)
  await expect(page).toHaveURL(/\/$/)
  expect((await working(page))?.draft.inputs).toEqual(mission.inputs)
})

returningPlayer('blocks a stale working replacement even without tab notifications', async ({ page }) => {
  const { hash } = await missionLink(page)
  await page.goto('./?preview' + hash)
  await expect(button(page, 'Load plan')).toBeEnabled()
  const other = { ...await working(page), revision: 'changed-in-another-tab' }
  await working(page, other)
  await click(page, 'Load plan')
  await click(page, 'Continue without saving')
  await expect(button(page, 'Load plan')).toBeEnabled()
  expect(new URL(page.url()).hash).toBe(hash)
  expect(await working(page)).toEqual(other)
})

returningPlayer('accepts custom files only after explicit installation and protects incompatible copies', async ({ page }) => {
  const pack = JSON.parse(await readFile('docs/examples/custom-pack.json', 'utf8'))
  await page.goto('./')
  await managePlanetPacks(page)
  await page.getByLabel('Import planet pack').setInputFiles('docs/examples/custom-pack.json')
  await click(page, 'Use ' + pack.name)
  await confirmPackSwitch(page)
  await click(page, 'Plans')
  await click(page, 'Share / Export')
  await expect(page.getByRole('status')).toContainText('Custom systems')
  await expect(field(page)).toHaveCount(0)
  const plan = await download(page)
  await page.evaluate(key => localStorage.removeItem(key), packKey)
  await page.goto('./?recipient')
  await click(page, 'Replace saved plan with this one')
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.packId).toBe('stock')
  await click(page, 'Plans')
  await importPlan(page, plan)
  await expect(button(page, 'Install and load')).toBeEnabled()
  // Keep the file selected through a delayed validation, a failed read and
  // a changed installed copy. An older success must never re-enable Load.
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer
    let reads = 0
    File.prototype.arrayBuffer = async function () {
      if (++reads === 1) {
        document.body.dataset.pending = 'yes'
        await new Promise(resolve => window.addEventListener('release-file', resolve, { once: true }))
      } else if (reads === 2) throw new Error('Failed to read file')
      return read.call(this)
    }
  })
  const other = await page.context().newPage()
  await other.goto(page.url())
  const setPacks = (packs: unknown[]) => other.evaluate(({ key, packs }) => {
    if (packs.length) localStorage.setItem(key, JSON.stringify({ version: 1, packs }))
    else localStorage.removeItem(key)
  }, { key: packKey, packs })
  await setPacks([pack])
  await expect(page.locator('body')).toHaveAttribute('data-pending', 'yes')
  await expect(button(page, 'Load plan')).toBeDisabled()
  await setPacks([])
  await expect(page.getByRole('alert')).toContainText('Failed to read file')
  await expect(button(page, 'Load plan')).toBeDisabled()
  const changed = structuredClone(pack)
  changed.maneuvers[0].deltaV++
  await setPacks([changed])
  await expect(page.getByRole('alert')).toContainText('different pack')
  await page.evaluate(() => window.dispatchEvent(new Event('release-file')))
  await expect(button(page, 'Load plan')).toBeDisabled()
  await setPacks([])
  await expect(button(page, 'Install and load')).toBeEnabled()
  await expect(page.getByText('Failed to read file')).toHaveCount(0)
  await other.close()
  expect(await page.evaluate(key => localStorage.getItem(key), packKey)).toBeNull()
  await click(page, 'Cancel')
  await expect(button(page, 'Import')).toBeFocused()
  pack.maneuvers[0].deltaV++
  const conflict = JSON.stringify({ version: 1, packs: [pack] })
  await page.evaluate(([key, raw]) => localStorage.setItem(key!, raw!), [packKey, conflict])
  await importPlan(page, plan)
  await expect(page.getByRole('alert')).toContainText('different pack')
  await expect(button(page, 'Load plan')).toBeDisabled()
  await click(page, 'Cancel')
  await page.evaluate(key => localStorage.removeItem(key), packKey)
  await importPlan(page, plan)
  const previous = await working(page)
  await page.evaluate(key => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (id, value) {
      if (id === key) {
        Storage.prototype.setItem = set
        throw new DOMException('Full', 'QuotaExceededError')
      }
      return set.call(this, id, value)
    }
  }, packKey)
  await click(page, 'Install and load')
  await expect(page.getByRole('alert').filter({ hasText: 'Could not save this pack' })).toBeVisible()
  expect(await working(page)).toEqual(previous)
  expect(await page.evaluate(key => localStorage.getItem(key), packKey)).toBeNull()
  await click(page, 'Install and load')
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.packId).toBe(pack.id)
  await expectSystem(page, pack.name)
  await click(page, 'Plans')
  await importPlan(page, plan)
  await expect(button(page, 'Load plan')).toBeEnabled()
  await expect(button(page, 'Install and load')).toHaveCount(0)
})

test('allows export in memory-only mode and gives clipboard and storage recovery guidance', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('Disabled', 'SecurityError') } })
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  const { hash } = await missionLink(page)
  await click(page, 'Copy link')
  await expect(page.getByText(/Copy the selected link/)).toBeVisible()
  expect(await field(page).evaluate((element: HTMLInputElement) => element.selectionEnd === element.value.length)).toBe(true)
  await page.goto('./?memory' + hash)
  await click(page, 'Load plan')
  await expect(dialog(page, 'Loaded in this tab only')).toBeVisible()
  expect(new URL(page.url()).hash).toBe(hash)
  await click(page, 'Continue in this tab')
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
})

returningPlayer('holds the original record and fragment when the accepted transaction aborts', async ({ page }) => {
  const { hash } = await missionLink(page)
  await click(page, 'Close')
  await click(page, 'Done')
  await click(page, 'Clear route')
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.startId).toBeNull()
  const previous = await working(page)
  await page.evaluate(hash => { location.hash = hash }, hash)
  await expect(button(page, 'Load plan')).toBeEnabled()
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      if (this.name === 'working') request.onsuccess = () => this.transaction.abort()
      return request
    }
  })
  await click(page, 'Load plan')
  await expect(dialog(page, 'Loaded in this tab only')).toBeVisible()
  expect(await working(page)).toEqual(previous)
  expect(new URL(page.url()).hash).toBe(hash)
  await page.reload()
  await expect(button(page, 'Load plan')).toBeEnabled()
  expect(await working(page)).toEqual(previous)
})

test('drops late link generation and keeps compact actions usable across viewports', async ({ page }) => {
  await page.goto('./commnet')
  // Configure the lazy relay planner before opening Plans. Otherwise Network
  // can start unchecked and unchecking it never requests a replacement link.
  await page.getByLabel('Orbit altitude', { exact: true }).fill('845')
  await click(page, 'Plans')
  await page.evaluate(() => {
    const original = Response.prototype.arrayBuffer
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = () => resolve() })
    window.addEventListener('release-link', release, { once: true })
    Response.prototype.arrayBuffer = async function () {
      Response.prototype.arrayBuffer = original
      document.body.dataset.linkPending = 'true'
      const bytes = await original.call(this)
      await gate
      return bytes
    }
  })
  await click(page, 'Share / Export')
  await expect(page.locator('body')).toHaveAttribute('data-link-pending', 'true')
  await expect(button(page, 'Copy link')).toBeDisabled()
  const network = dialog(page, 'Share / Export plan').getByRole('checkbox', { name: 'Network & Deployment', exact: true })
  await expect(network).toBeEnabled()
  await expect(network).toBeChecked()
  await network.uncheck()
  const current = await link(page)
  expect(current.plan.sections).toEqual(['mission'])
  await page.evaluate(() => window.dispatchEvent(new Event('release-link')))
  for (const [width, height] of [[1920, 1080], [1280, 720], [390, 844], [320, 568], [667, 375]] as const) {
    await page.setViewportSize({ width, height })
    const share = dialog(page, 'Share / Export plan')
    expect(await share.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    const touch = width < 900 || await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
    for (const name of ['Copy link', 'Export JSON', 'Close']) {
      const action = button(page, name)
      await expect(action).toBeInViewport({ ratio: .99 })
      expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(touch ? 44 : 36)
    }
  }
  expect(await link(page)).toEqual(current)
})

returningPlayer('previews ordered custom stops and long names with fallback icons and a reachable footer', async ({ page }) => {
  const pack = JSON.parse(await readFile('docs/examples/custom-pack.json', 'utf8'))
  const name = 'Haven'.repeat(15)
  pack.bodies[1].name = name
  await page.goto('./')
  await managePlanetPacks(page)
  await page.getByLabel('Import planet pack').setInputFiles({
    name: 'long.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)),
  })
  await click(page, 'Use ' + pack.name)
  await confirmPackSwitch(page)
  const select = (id: string) => page.locator(`[data-node-id="example:${id}"]`).press('Enter')
  await select('haven:surface')
  await select('pebble:surface')
  await click(page, 'Stops (0)')
  for (const id of ['haven:orbit', 'pebble:orbit']) {
    await click(page, 'Select stop on map')
    await expect(button(page, 'Cancel stop selection')).toBeVisible()
    await select(id)
  }
  await click(page, 'Done')
  await click(page, 'Plans')
  await click(page, 'Share / Export')
  const plan = await download(page)
  await click(page, 'Close')
  await importPlan(page, plan)
  const preview = dialog(page, 'Imported plan')
  await expect(preview.getByRole('listitem')).toHaveText([name + ' · Haven low orbit', 'Pebble · Pebble low orbit'])
  await expect(preview).toContainText(name)
  await expect(preview.locator('img')).toHaveCount(0)
  for (const [width, height] of [[320, 568], [667, 375]] as const) {
    await page.setViewportSize({ width, height })
    const content = preview.locator('.MuiDialogContent-root')
    expect(await content.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await content.evaluate(el => { el.scrollTop = el.scrollHeight })
    await expect(button(page, 'Load plan')).toBeInViewport({ ratio: .99 })
    await expect(button(page, 'Cancel')).toBeInViewport({ ratio: .99 })
  }
})

for (const [includeMission, includeNetwork, includeSignals, transport] of [
  [true, false, false, 'json'], [true, true, false, 'link'], [true, false, true, 'json'],
  [true, true, true, 'link'], [false, true, false, 'json'], [false, false, true, 'link'],
  [false, true, true, 'link'],
] as const) {
  const title = [includeMission && 'mission', includeNetwork && 'network', includeSignals && 'signals'].filter(Boolean).join(' + ')
  test(`opens the right planner for ${title} via ${transport}`, async ({ page }) => {
    await page.goto('./commnet?campaign=review')
    const advanced = transport === 'json'
    if (advanced) await click(page, 'Advanced')
    await page.getByRole('tab', { name: 'Signals' }).click()
    await click(page, 'Plans')
    await click(page, 'Share / Export')
    if (!includeMission) await check(page, 'Delta-V').uncheck()
    if (!includeNetwork) await check(page, 'Network').uncheck()
    if (!includeSignals) await check(page, 'Signals').uncheck()
    const { hash, plan } = await link(page)
    await click(page, 'Close')
    if (transport === 'json') await importPlan(page, plan)
    else {
      await click(page, 'Done')
      if (!includeMission) {
        await click(page, 'Close relay planner')
        await expect(page).toHaveURL(/\/\?campaign=review$/)
      }
      await page.evaluate(hash => { location.hash = hash }, hash)
    }
    const preview = dialog(page, transport === 'json' ? 'Imported plan' : 'Shared plan')
    await expect(preview).toContainText('Compatible')
    await expect(preview).toContainText('Saved plans are unaffected.')
    if (plan.sections.length < 3) await expect(preview).toContainText('Other sections reset to defaults.')
    await click(page, 'Load plan')
    await expect(page).toHaveURL(includeMission ? /\/\?campaign=review$/ : includeNetwork ? /\/network-deployment\?campaign=review$/ : /\/signals\?campaign=review$/)
    await expect(preview).toBeHidden()
    await expect.poll(async () => !!(await working(page))?.draft.inputs.signals).toBe(includeSignals)
    if (includeMission) {
      await expect(button(page, 'Close relay planner')).toBeHidden()
      await openLegacyCommnet(page)
    } else {
      const selected = includeNetwork ? page.getByRole('heading', { name: 'Relay geometry', exact: true }) : page.getByTestId('interplanetary-planner')
      await expect(selected).toBeVisible()
      if (transport === 'link') {
        await page.goBack()
        await expect(page).toHaveURL(/\/\?campaign=review$/)
        await page.goForward()
        await expect(selected).toBeVisible()
        await expect(preview).toBeHidden()
      }
    }
    if (!includeMission && includeNetwork) await showNetworkView(page, 'Setup')
    if (!includeMission && !includeNetwork) await showSignalsView(page, 'Setup')
    await expect(button(page, advanced ? 'Advanced' : 'Basic')).toHaveAttribute('aria-pressed', 'true')
  })
}

returningPlayer('revalidates a clean second tab without losing the shared preview', async ({ page, context }) => {
  const { hash } = await missionLink(page)
  const recipient = await context.newPage()
  await recipient.goto('./' + hash)
  await expect(recipient.getByTestId('route-total')).toHaveText('5,120 m/s')
  await expect(button(recipient, 'Load plan')).toBeEnabled()
  await click(page, 'Close')
  await click(page, 'Done')
  await click(page, 'Clear route')
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.startId).toBeNull()
  await expect(recipient.getByTestId('route-total')).toHaveCount(0)
  await expect(button(recipient, 'Load plan')).toBeEnabled()
  expect(new URL(recipient.url()).hash).toBe(hash)
  await click(recipient, 'Load plan')
  await expect(recipient).toHaveURL(/\/$/)
  await expect(recipient.getByTestId('route-total')).toHaveText('5,120 m/s')
})

returningPlayer('preserves local edits in a named copy and resumes the same file after a genuine conflict', async ({ page, context }) => {
  const { plan } = await missionLink(page)
  await click(page, 'Close')
  await click(page, 'Done')
  const other = await context.newPage()
  await other.goto('./')
  await expect(other.getByTestId('route-total')).toHaveText('5,120 m/s')
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      if (this.name === 'working') request.onsuccess = () => this.transaction.abort()
      return request
    }
  })
  await click(page, 'Round trip')
  await expect(page.getByText(/local save was interrupted/)).toBeVisible()
  await click(page, 'Plans')
  await importPlan(page, plan)
  await click(other, 'Clear route')
  await expect(button(page, 'Review local plan')).toBeVisible()
  await expect(button(page, 'Load plan')).toBeDisabled()
  await click(page, 'Review local plan')
  await expect(dialog(page, 'Review local plan')).toContainText('Round trip')
  await click(page, 'Save as')
  await page.getByLabel('Plan name').fill('Protected copy')
  await click(page, 'Save')
  await expect(dialog(page, 'Review local plan')).toContainText('Protected copy')
  await click(page, 'Load saved plan')
  await expect(dialog(page, 'Imported plan')).toContainText('One way')
  await expect(button(page, 'Load plan')).toBeEnabled()
  await click(page, 'Cancel')
  await click(page, 'Plans')
  await expect(button(page, 'Open Protected copy')).toBeEnabled()
})

test('shares the active manual distance and reversed endpoints instead of retained planetary IDs', async ({ page }) => {
  await page.goto('./commnet')
  await click(page, 'Advanced')
  await page.getByRole('tab', { name: 'Signals' }).click()
  await page.getByRole('combobox', { name: 'Signal geometry' }).click()
  await page.getByRole('option', { name: 'Manual link distance' }).click()
  await page.getByLabel('Link distance', { exact: true }).fill('55.123456789')
  await click(page, 'Reverse link')
  await click(page, 'Plans')
  await click(page, 'Share / Export')
  await check(page, 'Delta-V').uncheck()
  await check(page, 'Network').uncheck()
  const share = dialog(page, 'Share / Export plan')
  await expect(share).toContainText('Endpoint B → Endpoint A · Distance · 55.123456789 Gm')
  const { hash, plan } = await link(page)
  expect(plan.inputs.signals?.manualDistance).toBe('55.123456789')
  await page.goto('./' + hash)
  const preview = dialog(page, 'Shared plan')
  await expect(preview).toContainText(/Endpoint B.*→.*Endpoint A/)
  await expect(preview).toContainText('Distance · 55.123456789 Gm')
  await expect(preview).not.toContainText(/DSN|Kerbin|Duna/)
  await expect(preview.locator('img')).toHaveCount(0)
})
