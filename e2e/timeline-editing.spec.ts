import { test, expect, type Page } from '@playwright/test'
import { test as returningPlayer } from './fixtures/returningPlayer'
import { button, career, field, restore } from './fixtures/timeline'
import type { Campaign } from '../src/campaign'

async function load(page: Page, data = career()) {
  await page.goto('/timeline')
  await restore(page, data)
  await page.locator('.workbar').waitFor()
}

async function add(page: Page, kind: 'mission' | 'event') {
  if (await button(page, 'Add').isVisible()) await button(page, 'Add').click()
  await button(page, 'Add ' + kind).click()
}

async function save(page: Page) {
  await button(page, 'Save').click()
  await expect(page.locator('.editor')).toHaveCount(0)
}

// Read the committed aggregate independently of editor and preview state.
function stored(page: Page, id: string) {
  return page.evaluate(key => new Promise<Campaign>((resolve, reject) => {
    const req = indexedDB.open('ksp-deltav:campaigns')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction('campaigns')
      const row = tx.objectStore('campaigns').get(key)
      tx.oncomplete = () => { db.close(); resolve(JSON.parse(row.result.json).campaign) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }), id)
}

test('adds another mission with real midnight defaults and independent span fields', async ({ page, isMobile }) => {
  const data = career()
  await load(page, data)
  if (isMobile) {
    await expect(button(page, 'Add')).toHaveText('Add')
    await button(page, 'Add').click()
    await page.keyboard.press('Escape')
    await expect(button(page, 'Add')).toBeFocused()
  } else {
    await expect(button(page, 'Add mission')).toHaveText('Mission')
    await expect(button(page, 'Add event')).toHaveText('Event')
  }
  await add(page, 'mission')
  await field(page, 'Mission title').fill('Crew rotation')
  await button(page, 'Set mission span').click()
  const groups = page.locator('.editor fieldset')
  for (const [i, year, day] of [[0, '1', '250'], [1, '2', '10']] as const) {
    await expect(groups.nth(i)).toHaveCSS('border-radius', '12px')
    await expect(field(page, 'Time').nth(i)).toHaveValue('00:00')
    await field(page, 'Year').nth(i).fill(year)
    await field(page, 'Day').nth(i).fill(day)
  }
  await save(page)
  expect((await stored(page, data.id)).missions.at(-1)?.span).toEqual({ startUT: 5378400, endUT: 9396000 })
  await page.locator('.campaign').click()
  await button(page, 'Manage missions & order').click()
  await button(page, 'Edit mission').last().click()
  await expect(field(page, 'Day').first()).toHaveValue('250')
  await expect(field(page, 'Day').last()).toHaveValue('10')
  await field(page, 'Time').last().fill('06:00')
  await expect(field(page, 'Time').last()).toHaveAccessibleDescription(/05:59/)
  await expect(button(page, 'Save')).toBeDisabled()
  await field(page, 'Time').last().fill('03:15')
  await expect(field(page, 'Time').first()).toHaveValue('00:00')
  await button(page, 'Remove span').click()
  await button(page, 'Set mission span').click()
  await expect(field(page, 'Time').last()).toHaveValue('03:15')
})

test('keeps filters while adding a mission, reveals it and schedules its event by date alone', async ({ page }) => {
  const data = career()
  await load(page, data)
  await button(page, 'Filters').click()
  await page.getByRole('combobox', { name: 'Mission', exact: true }).selectOption(data.missions[0]!.id)
  await button(page, 'Apply').click()
  await add(page, 'mission')
  await field(page, 'Mission title').fill('New relay')
  await save(page)
  await expect(page.locator('.filters')).toContainText('Duna Expedition')
  await button(page, 'Reveal mission').click()
  await add(page, 'event')
  const id = (await stored(page, data.id)).missions.at(-1)!.id
  await expect(page.getByRole('combobox', { name: 'Mission', exact: true })).toHaveValue(id)
  await field(page, 'Event title').fill('Brake')
  await button(page, 'Schedule').click()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('250')
  await expect(field(page, 'Time')).toHaveValue('00:00')
  const timeBox = (await field(page, 'Time').boundingBox())!
  const durationBox = (await field(page, 'Duration type').boundingBox())!
  expect(durationBox.y - timeBox.y - timeBox.height).toBeGreaterThanOrEqual(6)
  await save(page)
  expect((await stored(page, data.id)).missions.at(-1)?.events[0]).toMatchObject({ title: 'Brake', utS: 5378400 })
})

test('keeps advanced fields, focus and last error inside the sheet with reachable actions', async ({ page }) => {
  const data = career()
  data.missions[0]!.title = 'A'.repeat(120)
  await load(page, data)
  await add(page, 'event')
  await field(page, 'Event title').fill('Correction')
  await page.locator('.editor summary').click()
  await page.getByRole('combobox', { name: 'Provenance' }).selectOption('source')
  await field(page, 'Notes').fill('N'.repeat(4096))
  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox', { name: 'Provenance' })).toBeFocused()
  const source = field(page, 'Source text')
  await source.focus()
  await expect(source).toBeFocused()
  const panel = page.locator('[data-results-scroll]')
  await panel.evaluate(el => { el.scrollTop = el.scrollHeight })
  const geometry = await panel.evaluate(el => {
    const left = el.getBoundingClientRect().left + el.clientLeft
    const controls = [...el.querySelectorAll<HTMLElement>('.editor input:not([type=checkbox]),.editor textarea,.editor select')]
    const boxes = [el, ...el.querySelectorAll<HTMLElement>('.editor,details,details label')]
    return {
      radius: [...new Set(controls.map(node => getComputedStyle(node).borderRadius))],
      extra: Math.max(...boxes.map(node => node.scrollWidth - node.clientWidth)),
      gutter: Math.min(...controls.flatMap(node => {
        const rect = node.getBoundingClientRect()
        return [rect.left - left, left + el.clientWidth - rect.right]
      })),
      clearance: el.querySelector('.commands')!.getBoundingClientRect().top - el.querySelector('.preview .warn')!.getBoundingClientRect().bottom,
    }
  })
  expect(geometry.radius).toEqual(['12px'])
  expect(geometry.extra).toBeLessThanOrEqual(1)
  expect(geometry.gutter).toBeGreaterThanOrEqual(12)
  expect(geometry.clearance).toBeGreaterThanOrEqual(0)
  await expect(button(page, 'Save')).toBeDisabled()
  await source.fill('Journal')
  await page.keyboard.press('Tab')
  await expect(button(page, 'Cancel')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Save')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.editor')).toHaveCount(0)
})

test('confirms the precise repeated visit and deletes only its ID', async ({ page }) => {
  const data = career()
  const visits = data.missions[3]!.events.filter(e => e.title === 'Station visit')
  visits[1]!.utS = visits[0]!.utS! + .125
  visits[0]!.utS = visits[1]!.utS
  await load(page, data)
  await button(page, 'Agenda').click()
  await page.locator('[data-event="' + visits[1]!.id + '"]').click()
  await button(page, 'Delete event').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Station visit from Kerbin Station in Kerbalism career')
  await expect(dialog).toContainText('Y1 D42 02:54:00.125')
  await expect(dialog).toContainText('Stored position 4')
  await expect(dialog).toContainText(visits[1]!.id.slice(-8))
  await button(page, 'Confirm deletion').click()
  await expect(dialog).toHaveCount(0)
  const remaining = (await stored(page, data.id)).missions[3]!.events.map(e => e.id)
  expect(remaining).toContain(visits[0]!.id)
  expect(remaining).not.toContain(visits[1]!.id)
})

test('toggles the action cue and restores focus without changing a selection into an edit', async ({ page, isMobile }) => {
  const data = career()
  await load(page, data)
  const cue = page.locator('.cue')
  await cue.click()
  await expect(page.locator('.detail h2')).toHaveText('Course correction')
  await expect(cue).toHaveAttribute('aria-expanded', 'true')
  if (isMobile) await button(page, 'Close event details').click()
  else await cue.click()
  await expect(page.locator('.detail')).toHaveCount(0)
  await expect(cue).toHaveAttribute('aria-expanded', 'false')
  await expect(cue).toBeFocused()
  await button(page, 'Agenda').click()
  await cue.click()
  await expect(page.getByLabel('Intervention comparison')).toBeVisible()
  if (!isMobile) {
    await cue.click()
    await expect(page.getByLabel('Intervention comparison')).toHaveCount(0)
  }
})

test('requires preparation to fit the saved intervention even when the draft moves it later', async ({ page }) => {
  const data = career()
  const mission = data.missions[0]!
  mission.events = [{ ...mission.events[1]!, utS: 60 }]
  data.missions = [mission]
  await load(page, data)
  await page.locator('.cue').click()
  const move = async () => {
    await button(page, 'Edit event').click()
    await field(page, 'Time').fill('00:10')
    await expect(page.locator('.preview')).toContainText('Y1 D1 00:10')
  }
  const prepare = async () => {
    await button(page, 'Manual reference time').click()
    await page.getByLabel(/Preparation before each/).fill('5')
    await button(page, 'Apply').click()
  }
  await move()
  await prepare()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('saved intervention')
  await page.keyboard.press('Escape')
  await expect(page.locator('.editor').getByLabel('Time', { exact: true })).toHaveValue('00:10')
  await button(page, 'Cancel').click()
  await expect(page.locator('.buffer')).toHaveText('Prep 0 min')
  await expect(page.locator('.detail')).toContainText('Y1 D1 00:01')
  await expect(page.locator('.detail')).not.toContainText('Outside calendar')
  expect(await stored(page, data.id)).toEqual(data)

  await move()
  await save(page)
  await prepare()
  await expect(page.locator('.cue')).toContainText('Prep 00:05')
  await page.locator('.campaign').click()
  await button(page, 'All campaigns').click()
  await page.locator('.entry button').click()
  await expect(page.locator('.buffer')).toHaveText('Prep 5 min')
  await expect(page.locator('.clock')).toContainText('Set reference')
  expect((await stored(page, data.id)).missions[0]!.events[0]!.utS).toBe(600)
})

test('allows tabbing through optional clock fields and checks the draft before applying preparation', async ({ page }) => {
  await load(page)
  await button(page, 'Manual reference time').click()
  const dialog = page.getByRole('dialog')
  const prep = page.getByLabel(/Preparation before each/)
  await field(page, 'Year').focus()
  await page.keyboard.press('Tab')
  await expect(field(page, 'Day')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(field(page, 'Time')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(prep).toBeFocused()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await field(page, 'Year').fill('1')
  await button(page, 'Apply').click()
  await expect(field(page, 'Day')).toHaveAccessibleDescription(/Enter a day/)
  await field(page, 'Year').clear()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await prep.fill('1')
  await button(page, 'Apply').click()
  await expect(page.locator('.clock')).toContainText('Set reference')

  await page.locator('.cue').click()
  await button(page, 'Edit event').click()
  await field(page, 'Day').fill('1')
  await field(page, 'Time').fill('00:01')
  await button(page, 'Manual reference time').click()
  await prep.fill('5')
  await button(page, 'Apply').click()
  await expect(dialog.getByRole('alert')).toContainText('draft')
  await page.keyboard.press('Escape')
  await button(page, 'Close event details').click()
  await button(page, 'Discard draft').click()
  await expect(page.locator('.buffer')).toHaveText('Prep 1 min')
  await expect(page.locator('.detail')).toContainText('Y1 D42 02:59')
})

test('keeps prep and the exact clock through same-name switches without storing either', async ({ page }) => {
  const a = career(), b = career()
  const ut = 233 * 21600 + 1200
  a.missions = a.missions.slice(0, 1)
  a.missions[0]!.events = [{ ...a.missions[0]!.events[1]!, utS: ut }]
  const library = async () => {
    await page.locator('.campaign').click()
    await button(page, 'All campaigns').click()
  }
  const clock = () => button(page, 'Manual reference time').click()
  const prep = page.getByLabel(/Preparation before each/)
  await load(page, a)
  await clock()
  await expect(field(page, 'Time')).toHaveValue('00:00')
  await prep.fill('5')
  await button(page, 'Apply').click()
  await library()
  await restore(page, b)
  await expect(page.locator('.buffer')).toHaveText('Prep 0 min')
  await clock()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('1')
  await field(page, 'Time').fill('00:00:00.125')
  await prep.fill('2')
  await button(page, 'Apply').click()
  await library()
  await page.locator('.entry button').filter({ hasText: a.id.slice(-8) }).click()
  await expect(page.locator('.buffer')).toHaveText('Prep 5 min')
  await expect(page.locator('.clock')).toContainText('Set reference')
  await expect(page.locator('.cue')).toContainText('Prep 00:15')
  await clock()
  await expect(prep).toHaveValue('5')
  await expect(field(page, 'Year')).toHaveValue('')
  await page.keyboard.press('Escape')
  expect(await stored(page, a.id)).toEqual(a)
  await library()
  await page.locator('.entry button').filter({ hasText: b.id.slice(-8) }).click()
  await expect(page.locator('.clock')).toContainText('00:00:00.125')
  await expect(page.locator('.buffer')).toHaveText('Prep 2 min')
  await clock()
  await prep.fill('0')
  await button(page, 'Apply').click()
  await expect(page.locator('.clock')).toContainText('00:00:00.125')
  await expect(page.locator('.buffer')).toHaveText('Prep 0 min')
})

test('retains the page clock on rename and navigation, resets it after identical restoration', async ({ page }) => {
  const a = career()
  await load(page, a)
  await button(page, 'Manual reference time').click()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('1')
  await page.getByLabel(/Preparation before each/).fill('2')
  await button(page, 'Apply').click()
  await page.locator('.campaign').click()
  await button(page, 'Rename campaign').click()
  await field(page, 'Campaign name').fill('New name')
  await save(page)
  const renamed = await stored(page, a.id)
  await page.locator('a[href="/bodies"]:visible').first().click()
  await page.getByRole('region', { name: 'Body library' }).waitFor()
  await page.locator('a[href="/timeline"]:visible').first().click()
  await page.locator('.entry button').click()
  await expect(page.locator('.clock')).toContainText('Y1 D1 00:00')
  await expect(page.locator('.buffer')).toHaveText('Prep 2 min')
  await button(page, 'Manual reference time').click()
  await button(page, 'Unset clock').click()
  await expect(page.locator('.buffer')).toHaveText('Prep 2 min')
  await page.locator('.campaign').click()
  await button(page, 'Delete campaign').click()
  await button(page, 'Confirm deletion').click()
  await restore(page, renamed)
  await expect(page.locator('.clock')).toContainText('Set reference')
  await expect(page.locator('.buffer')).toHaveText('Prep 0 min')
})

test('saves in a five-minute window and reveals the last offscreen mission without zooming out', async ({ page }) => {
  const data = career(500)
  await load(page, data)
  await button(page, 'Timeline').click()
  await field(page, 'Time range').selectOption('600')
  await button(page, 'Zoom in').click()
  await add(page, 'event')
  const last = data.missions.at(-1)!
  await page.getByRole('combobox', { name: 'Mission', exact: true }).selectOption(last.id)
  await field(page, 'Event title').fill('Final correction')
  await button(page, 'Schedule').click()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('250')
  await field(page, 'Time').fill('03:00')
  await save(page)
  await expect(page.locator('.gantt')).toHaveAttribute('data-span', '300')
  const target = (await stored(page, data.id)).missions.at(-1)!.events.at(-1)!
  await expect(page.locator('[data-marker="' + target.id + '"]')).toBeInViewport()
})

returningPlayer('shared outlined inputs retain the theme radius while a plan name has keyboard focus', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Plans').click()
  await button(page, 'Save as').click()
  const name = field(page, 'Plan name')
  await name.fill('Flight')
  await expect(name).toBeFocused()
  const shell = page.locator('.MuiOutlinedInput-root').filter({ has: name })
  await expect(shell).toHaveCSS('border-radius', '12px')
  await expect(shell.locator('fieldset')).toHaveCSS('border-radius', '12px')
})
