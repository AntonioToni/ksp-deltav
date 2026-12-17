import { expect, test, type Page } from '@playwright/test'
import { buildPlanningFixture } from './fixtures/planningBundle'
import { accessWorkingRecord as access, type StoredDraft } from './fixtures/workingRecords'
import type {} from './fixtures/planningWorkspace'
import type { WorkingPlanningDraft } from '../src/planning/snapshots'

let bundle: string
test.beforeAll(async () => { bundle = await buildPlanningFixture() })

const packKey = 'ksp-deltav:custom-packs:v1'
const launcher = (page: Page) => page.getByRole('button', { name: 'CommNet relay planner', exact: true })
const relay = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const node = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`)
const packDialog = (page: Page) => page.getByRole('dialog', { name: 'Planet packs' })

async function fixture(page: Page, script = bundle) {
  await page.route('**/__working-fixture', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div>',
  }))
  await page.goto('./__working-fixture')
  await page.addScriptTag({ content: script })
}


const envelope = (draft: WorkingPlanningDraft): StoredDraft => ({ version: 1, revision: 'seed', createdAt: 1, updatedAt: 1, draft })

test('StrictMode keeps one working observer through replacement and releases storage on unmount', async ({ page }) => {
  // Production React omits the development setup / cleanup / setup cycle.
  await fixture(page, await buildPlanningFixture('development'))
  await page.evaluate(() => {
    const events: string[] = []
    function record(event: string) {
      events.push(event)
      document.body.dataset.working = events.join(' ')
    }
    window.BroadcastChannel = class extends BroadcastChannel {
      constructor(name: string) {
        super(name)
        if (name === 'ksp-deltav:working-plan-change') record('open')
      }
      close() {
        if (this.name === 'ksp-deltav:working-plan-change') record('close')
        super.close()
      }
    }
    window.planningFixture.mount()
  })
  await expect(launcher(page)).toBeVisible()
  await page.evaluate(() => window.planningFixture.fixture('direct'))
  await expect(page.getByTestId('route-total')).toBeVisible()
  await page.evaluate(() => window.planningFixture.unmount())
  expect(await page.locator('body').getAttribute('data-working')).toBeNull()
  expect(await access(page)).toBeUndefined()

  const { draft } = await page.evaluate(() => window.planningFixture.working('stock', 'mission'))
  await access(page, envelope(draft))
  await page.evaluate(() => window.planningFixture.mount('persistent'))
  await expect(page.getByRole('button', { name: 'Choose origin' })).toContainText('Kerbin')
  expect(await access(page)).toEqual(envelope(draft))
  await expect(page.locator('body')).toHaveAttribute('data-working', 'open close open')
  const nav = page.getByRole('navigation', { name: 'Workspaces' })
  await nav.getByRole('link', { name: 'Timeline' }).click()
  await expect(page.getByRole('heading', { name: 'Mission timeline' })).toBeVisible()
  await nav.getByRole('link', { name: 'Mission' }).click()
  await expect(page.getByRole('button', { name: 'Choose origin' })).toContainText('Kerbin')
  expect(await access(page)).toEqual(envelope(draft))
  await expect(page.locator('body')).toHaveAttribute('data-working', 'open close open')
  await page.getByRole('button', { name: 'Plans', exact: true }).click()
  await page.getByRole('button', { name: 'New plan' }).click()
  await page.getByRole('button', { name: 'Continue without saving' }).click()
  await expect(page.getByRole('button', { name: 'Plans', exact: true })).toBeFocused()
  await expect.poll(async () => (await access(page))?.draft.inputs.mission.startId).toBeNull()
  expect(Object.keys((await access(page))!.draft.inputs)).toEqual(['mission'])
  await expect(page.locator('body')).toHaveAttribute('data-working', 'open close open')
  await page.evaluate(() => window.planningFixture.unmount())
  await expect(page.locator('body')).toHaveAttribute('data-working', 'open close open close')
  // An outstanding working or named connection would block this version change.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('ksp-deltav:planning')
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Planning database still open'))
  }))
})

test('persistently restores a mission and relay result through reload and CommNet history', async ({ page }) => {
  await page.goto('./')
  await expect(launcher(page)).toBeVisible()
  expect(await access(page)).toBeUndefined()
  for (const id of ['stock:kerbin:surface', 'stock:mun:surface']) await node(page, id).press('Enter')
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await expect.poll(async () => (await access(page))?.draft.inputs.mission.endId).toBe('stock:mun:surface')
  expect((await access(page))?.draft.inputs).not.toHaveProperty('relay')

  await launcher(page).click()
  await expect(page).toHaveURL(/\/commnet$/)
  const altitude = relay(page).getByLabel('Orbit altitude', { exact: true })
  await altitude.fill('845.123456789')
  const period = relay(page).getByTestId('relay-period')
  await expect(period).toBeVisible()
  const calculated = await period.innerText()
  await expect.poll(async () => (await access(page))?.draft.inputs.relay?.profiles[0]?.[1]).toMatchObject({ altitude: '845.123456789' })

  await page.reload()
  await expect(relay(page)).toBeVisible()
  await expect(altitude).toHaveValue('845.123456789')
  await expect(period).toHaveText(calculated)
  await expect(relay(page).getByTestId('interplanetary-planner')).toHaveCount(0)
  expect((await access(page))?.draft.inputs).not.toHaveProperty('signals')
  await page.goBack()
  await expect(relay(page)).toBeHidden()
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await page.goForward()
  await expect(relay(page)).toBeVisible()
  await expect(period).toHaveText(calculated)
})

test('loads incomplete calendar and numeric drafts, ordered relays, signed UT and directional zero allowances', async ({ page }) => {
  await fixture(page)
  const { draft } = await page.evaluate(() => window.planningFixture.working('stock-kcalbeloh', 'calendar'))
  await access(page, envelope(draft))
  await page.goto('./')
  await expect(launcher(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose destination' })).toContainText('Select destination')
  await expect(page.getByTestId('interplanetary-planner')).toHaveCount(0)
  expect(await access(page)).toEqual(envelope(draft))

  await launcher(page).click()
  await relay(page).getByRole('button', { name: 'Advanced', exact: true }).click()
  await relay(page).getByRole('tab', { name: 'Deployment', exact: true }).click()
  await expect(relay(page).getByLabel('Clearance margin', { exact: true })).toHaveValue('')
  await relay(page).getByRole('tab', { name: 'Signals', exact: true }).click()
  await expect(relay(page).getByTestId('signal-direction')).toHaveText('Kerbin → Eve → Dres → Duna')
  await relay(page).getByTestId('signal-simulation').locator(':scope > summary').press('Enter')
  await expect(relay(page).getByLabel('In-game year', { exact: true })).toHaveValue('8')
  await expect(relay(page).getByLabel('In-game day', { exact: true })).toHaveValue('')
  await expect(relay(page).getByLabel('In-game time', { exact: true })).toHaveValue('01:02:03.123456')
  await relay(page).getByLabel('In-game day', { exact: true }).fill('214')
  await expect.poll(async () => (await access(page))?.draft.inputs.signals?.ut).toBe('69015723.123456')
  await relay(page).getByLabel('In-game day', { exact: true }).fill('')
  await relay(page).getByRole('link', { name: 'Signals workspace' }).click()
  await expect(page).toHaveURL(/\/signals$/)
  const nav = page.getByRole('navigation', { name: 'Workspaces' })
  await nav.getByRole('link', { name: 'Bodies' }).click()
  await expect(page.getByRole('heading', { name: 'Body data' })).toBeVisible()
  await nav.getByRole('link', { name: 'Signals' }).click()
  await page.getByTestId('signal-simulation').locator(':scope > summary').press('Enter')
  await expect(page.getByLabel('In-game day', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('In-game time', { exact: true })).toHaveValue('01:02:03.123456')
  const persisted = (await access(page))!.draft.inputs
  expect(persisted.mission.connectionPlan).toEqual(draft.inputs.mission.connectionPlan)
  expect(persisted.signals).toMatchObject({ referenceUT: '-12.125', manualDistance: '-', relays: draft.inputs.signals?.relays })
})

test('restores a custom preset and preserves the record when its installed pack changes or disappears', async ({ page }) => {
  await fixture(page)
  const { draft, pack } = await page.evaluate(() => window.planningFixture.working('my-stock', 'custom'))
  await page.evaluate(({ key, pack }) => localStorage.setItem(key, JSON.stringify({ version: 1, packs: [pack] })), { key: packKey, pack })
  await access(page, envelope(draft))
  await page.goto('./commnet')
  await relay(page).getByRole('button', { name: 'Advanced', exact: true }).click()
  await relay(page).getByRole('tab', { name: 'Body data', exact: true }).click()
  const radius = relay(page).getByLabel('Body radius', { exact: true })
  await expect(radius).toHaveValue('612.3456789012345')
  await expect(relay(page).getByRole('button', { name: 'Restore matching built-in preset' })).toBeVisible()

  pack.maneuvers[0]!.deltaV++
  await page.evaluate(({ key, pack }) => localStorage.setItem(key, JSON.stringify({ version: 1, packs: [pack] })), { key: packKey, pack })
  await page.reload()
  await expect(relay(page).getByText(/Its planetary configuration has changed/)).toBeVisible()
  expect(await access(page)).toEqual(envelope(draft))
  await page.evaluate(key => localStorage.removeItem(key), packKey)
  await page.reload()
  await expect(relay(page).getByText(/Install the original planet pack/)).toBeVisible()
  expect(await access(page)).toEqual(envelope(draft))
  await relay(page).getByRole('button', { name: 'Replace saved plan with this one' }).click()
  await expect.poll(async () => (await access(page))?.draft.inputs.mission.packId).toBe('stock')
})

test('keeps the previous durable plan when importing a session-only pack', async ({ page }) => {
  await page.addInitScript(key => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('test storage quota', 'QuotaExceededError')
      return set.call(this, name, value)
    }
  }, packKey)
  await fixture(page)
  const { pack } = await page.evaluate(() => window.planningFixture.working('my-stock', 'custom'))
  await page.goto('./')
  await node(page, 'stock:kerbin:surface').press('Enter')
  await expect.poll(async () => (await access(page))?.draft.inputs.mission.startId).toBe('stock:kerbin:surface')
  const before = await access(page)
  await page.getByRole('button', { name: 'Planetary system, planet packs & add-ons' }).click()
  await packDialog(page).getByRole('tab', { name: 'Custom packs' }).click()
  await packDialog(page).locator('input[type="file"]').setInputFiles({
    name: 'my-stock.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)),
  })
  await packDialog(page).getByRole('button', { name: 'Use My stock copy', exact: true }).click()
  await expect(page.getByText(/planet pack is available only in this tab/)).toBeVisible()
  expect(await access(page)).toEqual(before)
})

test('keeps both tabs’ inputs when their transactions compete and supports deliberate replacement', async ({ page, context }) => {
  await context.addInitScript(() => { Object.defineProperty(window, 'BroadcastChannel', { value: undefined }) })
  const other = await context.newPage()
  await Promise.all([page.goto('./'), other.goto('./')])
  await Promise.all([expect(launcher(page)).toBeVisible(), expect(launcher(other)).toBeVisible()])
  await Promise.all([node(page, 'stock:kerbin:surface').press('Enter'), node(other, 'stock:mun:surface').press('Enter')])
  const keep = (tab: Page) => tab.getByRole('button', { name: 'Replace saved plan with this one' })
  await expect.poll(async () => (await keep(page).count()) + (await keep(other).count())).toBe(1)
  const losing = await keep(page).count() ? page : other
  const winner = losing === page ? other : page
  const original = await access(page)
  expect(original?.draft.inputs.mission.startId).toBe(losing === page ? 'stock:mun:surface' : 'stock:kerbin:surface')
  await expect(losing.getByRole('button', { name: 'Choose origin' })).toContainText(losing === page ? 'Kerbin' : 'Mun')
  await winner.close()
  await keep(losing).click()
  await expect.poll(async () => (await access(losing))?.draft.inputs.mission.startId)
    .toBe(losing === page ? 'stock:kerbin:surface' : 'stock:mun:surface')
  const revision = (await access(losing))?.revision
  await losing.reload()
  await expect(launcher(losing)).toBeVisible()
  expect((await access(losing))?.revision).toBe(revision)
})

test('preserves unreadable and unsupported records until explicitly replaced', async ({ page }) => {
  await fixture(page)
  const invalid = { version: 1, revision: 'corrupt', draft: 'broken' }
  await access(page, invalid)
  await page.goto('./')
  await expect(page.getByText(/saved plan could not be validated/)).toBeVisible()
  await node(page, 'stock:kerbin:surface').press('Enter')
  expect(await access(page)).toEqual(invalid)
  const unsupported = { ...invalid, version: 99, revision: 'unsupported' }
  await access(page, unsupported)
  await page.reload()
  await expect(page.getByText(/It requires a supported planner version/)).toBeVisible()
  expect(await access(page)).toEqual(unsupported)
  await page.getByRole('button', { name: 'Replace saved plan with this one' }).click()
  await expect.poll(async () => (await access(page))?.version).toBe(1)
})

for (const failure of ['abort', 'quota'] as const) {
  test(`an IndexedDB ${failure} preserves the last acknowledged record`, async ({ page }) => {
    await page.goto('./')
    await node(page, 'stock:kerbin:surface').press('Enter')
    await expect.poll(async () => (await access(page))?.draft.inputs.mission.startId).toBe('stock:kerbin:surface')
    const previous = await access(page)
    await page.evaluate(failure => {
      if (failure === 'quota') {
        const transact = IDBDatabase.prototype.transaction
        IDBDatabase.prototype.transaction = function (...args) {
          if (args[1] === 'readwrite') {
            IDBDatabase.prototype.transaction = transact
            throw new DOMException('test storage quota', 'QuotaExceededError')
          }
          return transact.apply(this, args)
        }
        return
      }
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (...args) {
        const request = put.apply(this, args)
        if (this.name === 'working') {
          IDBObjectStore.prototype.put = put
          request.addEventListener('success', () => this.transaction.abort(), { once: true })
        }
        return request
      }
    }, failure)
    await node(page, 'stock:mun:surface').press('Enter')
    await expect(page.getByText(failure === 'abort' ? /local save was interrupted/ : /run out of local storage/)).toBeVisible()
    expect(await access(page)).toEqual(previous)
    await page.getByRole('button', { name: 'Retry local save' }).click()
    await expect.poll(async () => (await access(page))?.draft.inputs.mission.endId).toBe('stock:mun:surface')
  })
}

test('leaves a newer database schema intact and runs in memory', async ({ page }) => {
  await fixture(page)
  const { draft } = await page.evaluate(() => window.planningFixture.working('opm', 'mission'))
  await access(page, envelope(draft))
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const upgraded = indexedDB.open('ksp-deltav:planning', 2)
    upgraded.onerror = () => reject(upgraded.error)
    upgraded.onsuccess = () => { upgraded.result.close(); resolve() }
  }))
  await page.goto('./')
  await expect(page.getByText(/storage requires a newer planner version/)).toBeVisible()
  await node(page, 'stock:kerbin:surface').press('Enter')
  expect(await access(page)).toEqual(envelope(draft))
})

test('opens in memory when IndexedDB is unavailable', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('test', 'SecurityError') } }) })
  await page.goto('./')
  await expect(page.getByText(/Local planning storage is unavailable/)).toBeVisible()
  for (const id of ['stock:kerbin:surface', 'stock:mun:surface']) await node(page, id).press('Enter')
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
})

test('keeps a preview database isolated on the same origin', async ({ page }) => {
  await fixture(page)
  const { draft } = await page.evaluate(() => window.planningFixture.working('opm', 'mission'))
  const preview = 'ksp-deltav:preview:pr-24:ksp-deltav:planning'
  await access(page, envelope(draft), preview)
  await page.goto('./')
  await expect(page.getByRole('button', { name: 'Stock', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await node(page, 'stock:kerbin:surface').press('Enter')
  await expect.poll(async () => (await access(page))?.draft.inputs.mission.packId).toBe('stock')
  expect(await access(page, undefined, preview)).toEqual(envelope(draft))
})

test('restores every exact built-in configuration without mounting a relay session', async ({ page }) => {
  test.setTimeout(60_000)
  await fixture(page)
  const configurations = await page.evaluate(() => Promise.all([
    'stock', 'opm', 'rss', 'stock-kcalbeloh', 'opm-kcalbeloh', 'stock-kcalbeloh-no-wormholes', 'opm-kcalbeloh-no-wormholes',
  ].map(id => window.planningFixture.working(id, 'mission'))))
  for (const { draft, pack } of configurations) {
    await access(page, envelope(draft))
    await page.goto('./')
    await page.getByRole('button', { name: 'Planetary system, planet packs & add-ons' }).click()
    await packDialog(page).getByRole('tab', { name: 'Custom packs' }).click()
    const customPanel = packDialog(page).getByRole('tabpanel', { name: 'Custom packs' })
    await expect(customPanel.getByText(pack.name, { exact: true })).toBeVisible()
    if (pack.id.includes('kcalbeloh')) {
      await packDialog(page).getByRole('tab', { name: 'Add-ons' }).click()
      await expect(packDialog(page).locator('#planet-packs-wormholes')).toBeChecked({ checked: !pack.id.endsWith('-no-wormholes') })
    }
    await expect(page.getByTestId('interplanetary-planner')).toHaveCount(0)
    expect(await access(page)).toEqual(envelope(draft))
  }
})

test('native revision transactions allow one winner and keep a stale writer from resurrecting a cleared plan', async ({ page }) => {
  await fixture(page)
  const result = await page.evaluate(() => window.planningFixture.competingTransactions())
  expect(result.results.sort()).toEqual(['conflict', 'saved'])
  expect(result.removed).toMatchObject({ status: 'saved', entry: { value: { draft: null } } })
  expect(result.resurrected).toEqual({ status: 'conflict', entry: result.removed.entry })
})

test('keeps edits paused when the saved plan is cleared between conflict and Load', async ({ page }) => {
  await page.goto('./')
  await node(page, 'stock:kerbin:surface').press('Enter')
  await expect.poll(async () => (await access(page))?.draft.inputs.mission.startId).toBe('stock:kerbin:surface')
  const baseline = (await access(page))!
  await access(page, { ...baseline, revision: 'newer' })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const load = page.getByRole('button', { name: 'Load saved plan', exact: true })
  await expect(load).toBeVisible()
  await node(page, 'stock:mun:surface').press('Enter')
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')

  const cleared = { ...baseline, revision: 'cleared', draft: null }
  await access(page, cleared)
  await load.click()
  await expect(page.getByText(/There is no saved working plan to load/)).toBeVisible()
  await expect(load).toHaveCount(0)
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  expect(await access(page)).toEqual(cleared)

  await page.getByRole('button', { name: 'Replace saved plan with this one' }).click()
  await expect.poll(async () => (await access(page))?.draft?.inputs.mission.endId).toBe('stock:mun:surface')
})

test('retries an interrupted startup verification without overwriting the saved plan', async ({ page }) => {
  await fixture(page)
  const { draft } = await page.evaluate(() => window.planningFixture.working('opm', 'mission'))
  const baseline = envelope(draft)
  await access(page, baseline)
  await page.addInitScript(() => {
    const open = IDBObjectStore.prototype.openCursor
    let reads = 0
    IDBObjectStore.prototype.openCursor = function (...args) {
      const cursor = open.apply(this, args)
      if (this.name === 'working' && ++reads === 2) {
        IDBObjectStore.prototype.openCursor = open
        cursor.addEventListener('success', () => this.transaction.abort(), { once: true })
      }
      return cursor
    }
  })
  await page.goto('./')
  await expect(page.getByText(/The local save was interrupted/)).toBeVisible()
  for (const id of ['stock:kerbin:surface', 'stock:mun:surface']) await node(page, id).press('Enter')
  await page.getByRole('button', { name: 'Retry local save' }).click()
  const load = page.getByRole('button', { name: 'Load saved plan', exact: true })
  await expect(load).toBeVisible()
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  expect(await access(page)).toEqual(baseline)

  await load.click()
  await expect(page.getByRole('button', { name: 'OPM', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('route-total')).toHaveCount(0)
  expect(await access(page)).toEqual(baseline)
})
