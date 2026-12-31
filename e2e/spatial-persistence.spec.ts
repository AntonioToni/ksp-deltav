import { expect, test, type Page } from '@playwright/test'
import { createPlanetarySystem } from '../src/data/planetarySystem'
import { stockPack } from '../src/data/stock'
import type { NamedRecord } from '../src/planning/namedPlans'
import { captureWorkingDraft } from '../src/planning/snapshots'
import { defaultMission, defaultRadio, defaultSignalLoadout, defaultSignals } from '../src/planning/state'
import { relayPlane } from '../src/utils/orbitalRelay'
import { accessWorkingRecord } from './fixtures/workingRecords'

const slot = 'current:orbits-v2'
const working = (page: Page) => accessWorkingRecord(page, undefined, undefined, slot)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const map = (page: Page) => page.getByTestId('signal-orbit-map')
const proposal = (page: Page) => page.getByRole('dialog', { name: 'Proposed relay' })

// Exercise a saved, reversed, forced path. Authored IDs deliberately differ from route positions.
async function restore(page: Page) {
  const { signalBodies } = createPlanetarySystem(stockPack)
  const signals = defaultSignals(signalBodies, stockPack.transferHubBodyId, null, 'date')
  signals.pathMode = 'forced'
  signals.receivingEndpoint = 'a'
  signals.savedBDraft = { ...defaultSignalLoadout, selection: 'hg-5' }
  signals.relays = [
    { id: 8, kind: 'orbit', orbit: { systemId: stockPack.id, parentId: 'stock:kerbol', plane: relayPlane,
      radiusM: 17e9, phaseRad: -Math.PI / 2, epochS: 0 } },
    { id: 1, bodyId: 'stock:eve' },
  ]
  signals.relayLoadouts = new Map([
    [8, { ...defaultSignalLoadout, selection: 'array', array: [{ antennaId: 'ra-100', count: 2 }] }],
    [1, { ...defaultSignalLoadout, selection: 'ra-2' }],
  ])
  const captured = await captureWorkingDraft({ mission: defaultMission(stockPack, true), radio: defaultRadio(stockPack.id), signals })
  if (captured.status !== 'valid') throw new Error(JSON.stringify(captured.issues))
  const seed = { version: 1, revision: 'seed', createdAt: 1, updatedAt: 1, draft: captured.value }
  await page.goto('/favicon.svg')
  await accessWorkingRecord(page, seed, undefined, slot)
  await page.goto('/signals')
  await expect(map(page).locator('[data-chain-node="relay:8"]')).toBeVisible()
  await expect(map(page).locator('[data-chain-node="relay:1"]')).toHaveAttribute('data-signal-map-body', 'stock:eve')
  await expect(page.getByTestId('signal-inspection')).toHaveAttribute('data-parameter', '0')
  return seed
}

async function propose(page: Page) {
  await button(page, 'System').click()
  const canvas = map(page)
  await expect(canvas).toHaveAttribute('data-scope', 'system')
  await canvas.scrollIntoViewIfNeeded()
  const { x, y } = await canvas.evaluate(svg => {
    const rect = svg.getBoundingClientRect()
    // Use real blank space clear of the tracks, body labels and transparent hop hit areas.
    for (const [dx, dy] of [[54, -56], [-51, -54], [60, 50], [-65, 40]] as const) {
      const x = Math.round(rect.left + rect.width / 2 + dx)
      const y = Math.round(rect.top + rect.height / 2 + dy)
      if (document.elementFromPoint(x, y) === svg) return { x, y }
    }
    throw new Error('No unobstructed System location')
  })
  await page.mouse.click(x, y, { button: 'right' })
  await expect(proposal(page)).toBeVisible()
  await expect(button(page, 'Continue to editor')).toBeEnabled()
}

function namedRecords(page: Page) {
  return page.evaluate(() => new Promise<NamedRecord[]>((resolve, reject) => {
    const request = indexedDB.open('ksp-deltav:planning')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('named')
      const records = tx.objectStore('named').getAll()
      tx.oncomplete = () => { db.close(); resolve(records.result) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }))
}

test.use({ viewport: { width: 1280, height: 720 } })

test('appends to a reversed forced chain once, preserving sparse IDs, arrays and the independent named plan', async ({ page }) => {
  const seed = await restore(page)
  await button(page, 'Plans').click()
  await button(page, 'Save as').click()
  const name = page.getByLabel('Plan name', { exact: true })
  await name.fill('Relay survey')
  await name.press('Enter')
  await expect(page.getByText('Named plan up to date')).toBeVisible()
  await expect(page.getByText('Working plan saved locally')).toBeVisible()
  await button(page, 'Done').click()
  const saved = await namedRecords(page)
  expect(saved).toMatchObject([{ name: 'Relay survey', draft: seed.draft }])
  const before = await working(page)
  expect(before).toMatchObject({ source: { revision: saved[0]!.revision } })

  const writes = await page.evaluateHandle(() => {
    const revisions: string[] = []
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'working') revisions.push(args[0].revision)
      return put.apply(this, args)
    }
    return revisions
  })
  await propose(page)
  await button(page, 'Continue to editor').click()
  const preview = page.getByTestId('orbital-relay-preview')
  const x = await preview.getAttribute('data-x-m')
  const y = await preview.getAttribute('data-y-m')
  await page.getByRole('combobox', { name: 'Relay antenna' }).click()
  await page.getByRole('option', { name: 'RA-15', exact: true }).click()
  await expect(preview).toHaveAttribute('data-x-m', x!)
  await expect(preview).toHaveAttribute('data-y-m', y!)
  expect(await working(page)).toEqual(before)
  expect(await writes.jsonValue()).toEqual([])

  await button(page, 'Confirm relay').click()
  await expect.poll(async () => (await working(page))?.draft.inputs.signals?.relays).toHaveLength(3)
  const confirmed = (await working(page))!
  const original = seed.draft.inputs.signals!
  expect(confirmed.draft.inputs).toEqual({ ...seed.draft.inputs, signals: {
    ...original,
    relays: [...original.relays, { id: 2, kind: 'orbit', orbit: {
      parentId: 'stock:kerbol', systemId: stockPack.id, plane: relayPlane, epochS: 0,
      radiusM: expect.any(Number), phaseRad: expect.any(Number),
    } }],
    relayLoadouts: [...original.relayLoadouts, [2, { ...defaultSignalLoadout, selection: 'ra-15' }]],
  } })
  expect(await writes.jsonValue()).toEqual([confirmed.revision])
  await page.reload()
  const added = map(page).locator('[data-chain-node="relay:2"]')
  await expect(added).toHaveAttribute('data-x-m', x!)
  await expect(added).toHaveAttribute('data-y-m', y!)
  await expect(button(page, 'Place orbital relay')).toBeDisabled()
  expect(await working(page)).toEqual(confirmed)
  expect(await namedRecords(page)).toEqual(saved)

  // Use the existing confirmed removal to reverse the addition.
  await added.press('Shift+F10')
  await button(page, 'Remove relay').click()
  await button(page, 'Apply').click()
  await expect.poll(async () => (await working(page))?.draft).toEqual(seed.draft)
  expect(await namedRecords(page)).toEqual(saved)
  expect(await accessWorkingRecord(page)).toBeUndefined()
})

for (const editing of [false, true]) {
  test(editing ? 'blocks stale confirm after another tab deletes the plan and keeps the edited coordinates'
    : 'a new working revision in another tab dismisses a proposal even with identical object IDs', async ({ page, context }) => {
    const seed = await restore(page)
    const other = await context.newPage()
    await other.goto('/favicon.svg')
    await page.bringToFront()
    await propose(page)
    const radius = page.getByRole('textbox', { name: 'Orbital radius (Gm)' })
    if (editing) {
      await button(page, 'Continue to editor').click()
      await radius.fill('35.123456789')
      await expect(button(page, 'Confirm relay')).toBeEnabled()
    }
    const change = { ...seed, updatedAt: 2, revision: 'other-tab', draft: editing ? null : seed.draft }
    await accessWorkingRecord(other, change, undefined, slot)
    await other.evaluate(revision => {
      const channel = new BroadcastChannel('ksp-deltav:working-plan-change')
      channel.postMessage(revision)
      channel.close()
    }, change.revision)
    await expect(button(page, 'Replace saved plan with this one')).toBeVisible()
    await expect(proposal(page)).toHaveCount(0)
    if (editing) {
      await expect(radius).toHaveValue('35.123456789')
      await expect(button(page, 'Confirm relay')).toBeDisabled()
      await radius.press('Enter')
      await expect(radius).toHaveValue('35.123456789')
      await button(page, 'Cancel').click()
    } else await expect(button(page, 'Load saved plan')).toBeVisible()
    await expect(radius).toHaveCount(0)
    expect(await working(page)).toEqual(change)
  })
}

test('quota failure at confirmation keeps the prior record until explicit local recovery', async ({ page }) => {
  const seed = await restore(page)
  await propose(page)
  await button(page, 'Continue to editor').click()
  await page.evaluate(() => {
    const transact = IDBDatabase.prototype.transaction
    IDBDatabase.prototype.transaction = function (...args) {
      if (args[0] === 'working' && args[1] === 'readwrite') {
        IDBDatabase.prototype.transaction = transact
        throw new DOMException('Simulated storage limit', 'QuotaExceededError')
      }
      return transact.apply(this, args)
    }
  })
  await button(page, 'Confirm relay').click()
  await expect(page.getByText(/run out of local storage/)).toBeVisible()
  await expect(map(page).locator('[data-chain-node="relay:2"]')).toBeVisible()
  expect(await working(page)).toEqual(seed)
  await button(page, 'Retry local save').click()
  await expect.poll(async () => (await working(page))?.draft.inputs.signals?.relays).toHaveLength(3)
})
