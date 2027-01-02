import { expect, test } from './fixtures/returningPlayer'
import { attachmentFixture, readAttached, seedAttached } from './fixtures/attachedPlans'
import { watchInspection } from './fixtures/eventSignals'
import { button } from './fixtures/timeline'

for (const restore of [false, true]) {
  test('a saved receipt cannot reopen a silently ' + (restore ? 'restored' : 'deleted') + ' campaign',
    async ({ page, context }) => {
      const { id, missions } = await seedAttached(page)
      const other = await context.newPage()
      await attachmentFixture(other)
      await page.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
      await page.bringToFront()
      await page.goto('/')
      await button(page, 'Show breakdown').click()
      const entry = button(page, 'Add to Timeline')
      await entry.click()
      const review = page.getByRole('dialog', { name: 'Add to Timeline' })
      await review.getByLabel('Campaign', { exact: true }).selectOption(id)
      await review.getByLabel('Mission', { exact: true }).selectOption(missions[0]!.id)
      await button(page, 'Add plan').click()
      const receipt = page.getByRole('dialog', { name: 'Plan saved' })
      await expect(receipt).toBeVisible()
      const before = await readAttached(page, id)
      const watch = await watchInspection(page)

      // Restore identical portable bytes under a new generation in the other tab.
      const current = await other.evaluate(async ({ id, restore }) => {
        const { campaigns } = window.AttachmentFixture.campaign
        const base = await campaigns.load(id)
        if (base.status !== 'ok') throw Error(base.message)
        const backup = await campaigns.export(id)
        if (backup.status !== 'ok') throw Error(backup.message)
        const removed = await campaigns.delete(base.value)
        if (removed.status !== 'ok') throw Error(removed.message)
        if (!restore) return
        const checked = await campaigns.inspect(backup.value)
        if (checked.status !== 'ok') throw Error(checked.message)
        const restored = await checked.value.commit()
        if (restored.status !== 'ok') throw Error(restored.message)
        return restored.value
      }, { id, restore })
      const view = button(page, 'View in Timeline')
      await expect(view).toBeEnabled()
      await view.click()
      await expect(receipt.getByRole('alert')).toContainText(/changed|deleted/i)
      await expect(view).toBeDisabled()
      await expect(page).toHaveURL('/')
      if (restore) {
        expect(current!.token).not.toBe(before.token)
        expect(current!.campaign).toEqual(before.campaign)
        await button(page, 'Review latest').click()
        await expect(review).toContainText('No changes to save.')
        await page.goBack()
        expect(await readAttached(page, id)).toEqual(current)
      } else {
        await button(page, 'Stay here').click()
        await expect(readAttached(page, id)).rejects.toThrow('Missing campaign')
      }
      await expect(entry).toBeFocused()
      expect((await watch()).attempts).toEqual([])
    })
}

test('Back supersedes a pending trip to an empty campaign even after rapid re-entry', async ({ page }) => {
  const { id } = await seedAttached(page, { empty: true })
  await page.goto('/')
  await button(page, 'Show breakdown').click()
  const entry = button(page, 'Add to Timeline')
  await entry.click()
  const review = page.getByRole('dialog', { name: 'Add to Timeline' })
  const choose = () => review.getByLabel('Campaign', { exact: true }).selectOption(id)
  await choose()
  const open = button(page, 'Open Timeline')
  await expect(open).toBeEnabled()
  const watch = await watchInspection(page)
  // Hold real reads in this tab, leaving the underlying application untouched.
  const gate = await page.evaluateHandle(() => {
    let hold = true, reads = 0
    const cursor = IDBObjectStore.prototype.openCursor
    IDBObjectStore.prototype.openCursor = function (...args) {
      const request = cursor.apply(this, args)
      if (this.name === 'campaigns') {
        reads++
        const wait = () => { if (hold) this.count().onsuccess = wait }
        wait()
      }
      return request
    }
    return { reads: () => reads, release() { hold = false; IDBObjectStore.prototype.openCursor = cursor } }
  })
  try {
    await open.evaluate((el: HTMLButtonElement) => { el.click(); el.click() })
    await expect.poll(() => gate.evaluate(value => value.reads())).toBe(1)
    await expect(open).toBeDisabled()
    await page.goBack()
    await expect(entry).toBeFocused()
    await entry.press('Enter')
    await expect(review).toBeVisible()
  } finally { await gate.evaluate(value => value.release()) }
  await choose()
  await expect(open).toBeEnabled()
  await expect(page).toHaveURL('/')
  expect((await watch()).attempts).toEqual([])
  await open.click()
  await expect(page.locator('.tl .campaign')).toContainText('Red Horizon')
})
