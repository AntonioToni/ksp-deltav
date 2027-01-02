import { expect, test, type Page } from '@playwright/test'
import { test as returningPlayer } from './fixtures/returningPlayer'
import { button, career, field, restore } from './fixtures/timeline'
import { accessWorkingRecord } from './fixtures/workingRecords'

const link = (page: Page, name: string) => page.getByRole('navigation', { name: 'Workspaces' })
  .getByRole('link', { name, exact: true })
const title = (page: Page) => field(page, 'Event title')
const notes = (page: Page) => page.getByRole('textbox', { name: 'Notes', exact: true })
const edit = async (page: Page, eventId: string) => {
  await button(page, 'Agenda').click()
  await page.locator('[data-event="' + eventId + '"]').click()
  await button(page, 'Edit event').click()
}

function stored(page: Page, id: string) {
  return page.evaluate(key => new Promise<{ token: string; json: string }>((resolve, reject) => {
    const request = indexedDB.open('ksp-deltav:campaigns')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('campaigns', 'readonly')
      const row = tx.objectStore('campaigns').get(key)
      tx.oncomplete = () => { db.close(); resolve(row.result) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }), id)
}

for (const partial of [false, true]) {
  returningPlayer('loading another tab’s working plan preserves a ' + (partial ? 'partial' : 'valid') + ' Timeline draft', async ({ page, context }) => {
    const data = career()
    const eventId = data.missions[0]!.events[1]!.id
    const time = partial ? '03:' : '03:02:00.15'
    await page.goto('/timeline')
    await restore(page, data)
    await edit(page, eventId)
    const before = await stored(page, data.id)
    await title(page).fill('My correction')
    await field(page, 'Time').fill(time)
    await page.locator('.editor summary').click()
    await notes(page).fill('My draft notes')
    await notes(page).selectText()
    expect(await accessWorkingRecord(page)).toBeUndefined()

    const mission = await context.newPage()
    await mission.goto('/')
    await mission.locator('[data-node-id="stock:kerbin:surface"]').press('Enter')
    await page.bringToFront()
    const load = button(page, 'Load saved plan')
    await expect(load).toBeVisible()
    expect((await accessWorkingRecord(page))?.draft.inputs.mission.startId).toBe('stock:kerbin:surface')
    await load.click()
    await expect(load).toHaveCount(0)
    await expect(button(page, 'Agenda')).toHaveAttribute('aria-pressed', 'true')
    await expect(title(page)).toHaveValue('My correction')
    await expect(field(page, 'Time')).toHaveValue(time)
    await expect(notes(page)).toHaveValue('My draft notes')
    expect(await notes(page).evaluate(node => (node as HTMLTextAreaElement).selectionEnd)).toBe('My draft notes'.length)
    expect(await stored(page, data.id)).toEqual(before)
    await mission.close()
    if (partial) {
      await expect(button(page, 'Save')).toBeDisabled()
      await button(page, 'Cancel').click()
      await link(page, 'Mission').click()
      await expect(button(page, 'Choose origin')).toContainText('Kerbin')
      expect(await stored(page, data.id)).toEqual(before)
    } else {
      await button(page, 'Save').click()
      await expect(page.locator('.editor')).toHaveCount(0)
      expect((await stored(page, data.id)).token).not.toEqual(before.token)
      await page.reload()
      await page.locator('.entry button').first().click()
      await edit(page, eventId)
      await expect(title(page)).toHaveValue('My correction')
      await expect(field(page, 'Time')).toHaveValue(time)
      await page.locator('.editor summary').click()
      await expect(notes(page)).toHaveValue('My draft notes')
    }
  })
}

const snapshot = (page: Page) => page.evaluate(() => ({
  url: location.href, length: history.length, state: history.state, key: window.navigation?.currentEntry?.key,
}))

async function historyDraft(page: Page, extraStep: boolean) {
  const data = career()
  await page.goto('/?campaign=A#notes')
  await link(page, 'Timeline').click()
  await restore(page, data)
  await expect(page.locator('.campaign')).toBeVisible()
  await page.evaluate(() => history.replaceState({ ...history.state, unrelated: 42 }, ''))
  await link(page, 'Signals').click()
  await expect(link(page, 'Signals')).toHaveAttribute('aria-current', 'page')
  const signals = await snapshot(page)
  if (extraStep) {
    await link(page, 'Bodies').click()
    await expect(link(page, 'Bodies')).toHaveAttribute('aria-current', 'page')
    await page.evaluate(() => history.go(-2))
  } else await page.goBack()
  await page.locator('.entry button').first().click()
  await edit(page, data.missions[0]!.events[1]!.id)
  await title(page).fill('Still here')
  return { timeline: await snapshot(page), signals }
}

test('declining Back twice keeps the existing Forward entry after Save', async ({ page }) => {
  const { timeline, signals } = await historyDraft(page, false)
  const prompts: string[] = []
  page.on('dialog', async d => { prompts.push(d.type()); await d.dismiss() })
  for (let i = 1; i <= 2; i++) {
    await page.goBack()
    await expect.poll(() => snapshot(page)).toEqual(timeline)
    await expect(title(page)).toBeFocused()
    await expect(title(page)).toHaveValue('Still here')
    expect(prompts).toEqual(Array(i).fill('confirm'))
  }
  await button(page, 'Save').click()
  await expect(page.locator('.editor')).toHaveCount(0)
  await page.goForward()
  await expect(link(page, 'Signals')).toHaveAttribute('aria-current', 'page')
  expect(await snapshot(page)).toEqual(signals)
  expect(prompts).toHaveLength(2)
})

test('declining Forward and a multi-entry traversal keeps Back, including without the Navigation API', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'navigation', { value: undefined }) })
  const { timeline } = await historyDraft(page, true)
  let prompts = 0
  page.on('dialog', async d => {
    prompts++
    if (prompts === 3) await d.accept()
    else await d.dismiss()
  })
  await page.goForward()
  await expect.poll(() => snapshot(page)).toEqual(timeline)
  await expect(title(page)).toBeFocused()
  expect(prompts).toBe(1)
  await page.evaluate(() => history.go(2))
  await expect.poll(() => prompts).toBe(2)
  await expect.poll(() => snapshot(page)).toEqual(timeline)
  await expect(title(page)).toHaveValue('Still here')
  await page.goBack()
  await expect(link(page, 'Mission')).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/\/\?campaign=A#notes$/)
  expect(prompts).toBe(3)
})

test('Timeline prompts only on same-tab departures and preserves the draft on a declined unload', async ({ page, context }) => {
  const data = career()
  await page.goto('/timeline')
  await restore(page, data)
  await edit(page, data.missions[0]!.events[1]!.id)
  await title(page).fill('Still here')
  const prompts: string[] = []
  page.on('dialog', async d => { prompts.push(d.type()); await d.dismiss() })
  const tab = context.waitForEvent('page')
  await link(page, 'Bodies').click({ modifiers: ['Control'] })
  const other = await tab
  await expect(other).toHaveURL(/\/bodies$/)
  await other.close()
  expect(prompts).toEqual([])
  await link(page, 'Bodies').click()
  await expect(title(page)).toBeFocused()
  expect(prompts).toEqual(['confirm'])
  await page.close({ runBeforeUnload: true })
  await expect.poll(() => prompts).toEqual(['confirm', 'beforeunload'])
  await expect(title(page)).toHaveValue('Still here')
  await expect(page).toHaveURL(/\/timeline$/)
})
