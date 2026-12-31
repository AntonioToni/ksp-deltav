// Local study only. No campaign or planner data outside the synthetic page.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'

const url = 'http://127.0.0.1:4320'
const out = process.env.REVIEW_OUTPUT
if (out) await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? '/usr/bin/chromium',
})
console.log('Chromium', browser.version())
const red = 'Red Horizon › Duna expedition'
let failures = 0
let ran = 0

async function run(name, path, test, width = 390) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) return
  ran++
  const page = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : 844 },
    hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block',
  })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (new URL(r.url()).origin !== url) errors.push('Request outside the study') })
  const dialog = page.locator('.study')
  const button = name => page.getByRole('button', { name, exact: true }).first()
  const main = dialog.locator('footer .primary')
  const dest = dialog.getByLabel('Campaign and mission')
  const source = dialog.getByLabel('Plan source')
  const check = name => dialog.getByRole('checkbox', { name, exact: typeof name === 'string' })
  const boxes = ['Mission route', 'Network & Deployment', 'Signals'].map(check)
  const maneuvers = check(/unscheduled maneuvers/)
  const state = () => page.evaluate(() => {
    const { catalog, publications, working, eve } = window.study.read()
    return { catalog, publications, plans: JSON.stringify({ working, eve }, (_, v) => v instanceof Map ? [...v] : v) }
  })
  const invariant = async before => {
    const now = await state()
    assert.equal(now.publications, before.publications)
    assert.equal(now.plans, before.plans)
    assert.ok(JSON.stringify(now.catalog) === JSON.stringify(before.catalog), 'Unexpected change to campaign state')
  }
  async function sections(bits) {
    await expect(boxes[0]).toBeVisible()
    for (const [i, box] of boxes.entries()) await expect(box).toBeChecked({ checked: bits[i] === '1' })
  }
  async function entry() {
    const add = button('Add to Timeline')
    if (!await add.isVisible()) await button('Show breakdown').tap()
    await add.tap()
    await expect(dialog.locator('.choice')).toHaveCount(3)
  }
  async function timeline() {
    await button('Attached plans').tap()
    await button('Add plan').tap()
    await expect(dialog.locator('.choice')).toHaveCount(3)
  }
  async function shot(key) {
    await page.evaluate(() => document.fonts.ready)
    if (key === 'full' || key === 'tight') {
      await dialog.locator('.scroll').evaluate(el => { el.scrollTop = el.scrollHeight })
    }
    assert.ok(await dialog.evaluate(el => [el, ...el.querySelectorAll('.scroll,[role=alert]')].every(node =>
      node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().right <= innerWidth + 1)))
    await expect(main).toBeInViewport({ ratio: 0.99 })
    if (out) await page.screenshot({path:join(out, key + '-' + width + '.png')})
  }
  const alert = dialog.getByRole('alert')
  const pick = label => dest.selectOption({ label })
  try {
    await page.goto(url + path)
    await page.waitForFunction(() => window.study?.read)
    const before = await state()
    await test({ page, dialog, button, main, dest, source, boxes, maneuvers, entry, timeline,
      sections, shot, alert, pick, before, state, invariant })
    assert.deepEqual(errors, [])
    console.log('PASS', name)
  } catch (e) {
    failures++
    console.error('FAIL', name, e.message.slice(0, 900), errors)
    if (out) await page.screenshot({path:join(out, 'failed-' + name + '.png')})
  } finally { await page.close() }
}

try {
  await run('selection', '/', async ({ dialog, button, main, boxes, maneuvers, entry, sections,
    dest, source, pick, before, invariant, shot }) => {
    await entry()
    await sections('100')
    await expect(dest).toHaveValue('')
    await expect(main).toBeDisabled()
    await expect(maneuvers).not.toBeChecked()
    await boxes[0].uncheck()
    await sections('000')
    await expect(maneuvers).toHaveCount(0)
    await expect(dialog).toContainText('Choose at least one')
    for (const box of boxes) await box.check()
    await maneuvers.check()
    await pick(red)
    await expect(main).toBeEnabled()
    await expect(main).toHaveText('Add plan & checklist')
    await sections('111')
    await pick(red + ' II')
    await sections('100')
    await expect(maneuvers).not.toBeChecked()
    await boxes[1].check()
    await maneuvers.check()
    await source.selectOption('named')
    await sections('100')
    await expect(maneuvers).not.toBeChecked()
    await expect(main).toBeEnabled()
    await boxes[0].uncheck()
    await expect(main).toBeDisabled()
    await shot('clear')
    await button('Cancel').tap()
    await expect(dialog).toHaveCount(0)
    await expect(button('Add to Timeline')).toBeFocused()
    await invariant(before)
  })

  for (const kind of ['quota', 'unavailable']) {
    await run(kind, '/', async ({ page, entry, pick, main, alert, before, state, invariant, shot, boxes }) => {
      await entry()
      await pick(red)
      await boxes[2].check()
      await expect(main).toBeEnabled()
      await page.evaluate(type => window.study.failNext(type), kind)
      await main.tap()
      await expect(alert).toContainText(kind === 'quota' ? 'space is full' : 'Storage is unavailable')
      await invariant(before)
      await shot(kind)
      await main.press('Enter')
      await expect(page.getByText('Plan saved', { exact:true })).toBeVisible()
      const now = await state()
      assert.equal(now.publications, 1)
      assert.equal(now.plans, before.plans)
      assert.deepEqual(now.catalog[0].missions[0].snapshot.plan.sections, ['mission', 'signals'])
    })
  }

  await run('double', '/', async ({ entry, pick, main, before, state, button, maneuvers }) => {
    await entry()
    await pick(red)
    await maneuvers.check()
    await expect(main).toBeEnabled()
    await main.dblclick()
    await expect(button('View in Timeline')).toBeVisible()
    const result = await state()
    assert.equal(result.publications, 1)
    assert.equal(result.catalog[0].missions[0].events.length, before.catalog[0].missions[0].events.length + 10)
    assert.equal(result.plans, before.plans)
  })

  for (const kind of ['rename','delete','working','destination','removed']) {
    await run(kind, '/', async ({ page, entry, source, pick, main, alert, before, state, invariant, shot }) => {
      await entry()
      await pick(red)
      const named = kind === 'rename' || kind === 'delete'
      if (named) await source.selectOption('named')
      await expect(main).toBeEnabled()
      await page.evaluate(type => {
        if (type === 'working') window.study.breakDraft()
        else if (['rename','delete'].includes(type)) window.study.changeNamed(type === 'delete')
        else window.study.interrupt(type === 'removed' ? 'deleted' : 'campaign')
      }, kind)
      const changed = await state()
      await main.tap()
      await expect(alert).toContainText('Nothing was saved')
      await invariant(named ? before : changed)
      if (kind === 'delete') await shot('source-deleted')
      if (kind === 'removed') await shot('mission-removed')
    })
  }

  await run('atlas', '/', async ({ entry, pick, source, main, alert, shot, state, before }) => {
    await entry()
    await pick(red)
    await source.selectOption('atlas')
    await expect(alert).toContainText(/matching|match/)
    await expect(main).toBeDisabled()
    await shot('incompatible')
    await pick('Atlas programme › Duna relay')
    await expect(main).toBeEnabled()
    await main.tap()
    const now = await state()
    assert.equal(now.publications, 1)
    assert.equal(now.plans, before.plans)
    assert.equal(now.catalog[2].missions[0].snapshot.plan.customPack.id, 'duna-atlas')
  })

  for (const missing of [true,false]) {
    await run(missing ? 'new' : 'empty-career', missing ? '/?none' : '/', async ({ entry, button,
      dialog, pick, main, before, state, invariant, shot }) => {
      for (const save of [false,true]) {
        await entry()
        if (missing) await expect(dialog).toContainText('No campaigns yet')
        await pick(missing ? 'New campaign and mission…' : 'Pioneer › New mission…')
        await dialog.getByRole('textbox',{name:'New mission'}).fill('Polar science')
        await button('Preview destination').tap()
        await expect(dialog).toContainText('created only when you save')
        await expect(main).toBeEnabled()
        await invariant(before)
        if (!save) {
          if (missing) await shot('new-destination')
          await button('Cancel').tap()
          await expect(dialog).toHaveCount(0)
          await invariant(before)
        } else {
          await main.tap()
          const now = await state()
          assert.equal(now.publications, 1)
          assert.equal(now.catalog.length, before.catalog.length + Number(missing))
          const mission = now.catalog[missing ? 0 : 1].missions[0]
          assert.equal(mission.title, 'Polar science')
          assert.deepEqual(mission.snapshot.plan.sections, ['mission'])
        }
      }
    })
  }

  await run('full', '/?full', async ({ entry, pick, alert, main, before, invariant, shot, state }) => {
    await entry()
    await pick('Long career › Expedition 1')
    await expect(alert).toContainText('All 8 plans')
    await expect(main).toBeDisabled()
    await invariant(before)
    await shot('full')
    await pick('Long career › Expedition 2 · replace')
    await expect(main).toHaveText('Replace plan')
    await expect(main).toBeEnabled()
    await main.tap()
    const after = await state()
    assert.equal(after.publications,1)
    const previous = before.catalog[0].missions[1].snapshot
    const replaced = after.catalog[0].missions[1].snapshot
    assert.equal(replaced.id, previous.id)
    assert.notEqual(replaced.revision, previous.revision)
    assert.equal(after.catalog[0].missions.filter(m=>m.snapshot).length,8)
  })

  await run('tight', '/?tight', async ({ entry, pick, boxes, alert, main, invariant, before, shot, state }) => {
    await entry()
    await pick(red)
    await expect(main).toBeEnabled()
    await boxes[1].check()
    await expect(alert).toContainText('2 MiB')
    await expect(main).toBeDisabled()
    await invariant(before)
    await shot('tight')
    await boxes[1].uncheck()
    await expect(main).toBeEnabled()
    await main.tap()
    const after = await state()
    assert.equal(after.publications,1)
    assert.deepEqual(after.catalog[0].missions[0].snapshot.plan.sections,['mission'])
  })

  for (const param of ['sole','empty','long','incomplete','invalid']) {
    await run(param, '/timeline?' + param, async ({ page, timeline, sections, boxes, main, source,
      dialog, button, before, invariant, shot, state }) => {
      if (param === 'invalid') await page.evaluate(() => window.study.breakDraft())
      const prior = param === 'invalid' ? await state() : before
      await timeline()
      await sections(param === 'sole' ? '100' : '000')
      if (param === 'sole') {
        await expect(main).toBeEnabled()
        for (const box of boxes.slice(1)) await expect(box).toBeDisabled()
      } else {
        await expect(main).toBeDisabled()
        if (param === 'incomplete' || param === 'invalid') {
          await expect(boxes[0]).toBeDisabled()
          await boxes[1].check()
        } else {
          if (param === 'long') await source.selectOption('named')
          await boxes[0].check()
        }
        await expect(main).toBeEnabled()
      }
      if (param === 'long' || param === 'incomplete') await shot(param)
      await button('Cancel').tap()
      if (param === 'empty') await expect(dialog).toContainText('0 events')
      await invariant(prior)
    }, param === 'long' ? 320 : 390)
  }

  await run('backup', '/', async ({ page, entry, pick, main, button, maneuvers, state, shot }) => {
    await entry()
    await pick(red)
    await maneuvers.check()
    await expect(main).toBeEnabled()
    await main.tap()
    await button('View in Timeline').tap()
    const saved = await state()
    await button('Remove plan').tap()
    const [download] = await Promise.all([page.waitForEvent('download'),button('Download campaign backup').tap()])
    const chunks = []
    for await (const chunk of await download.createReadStream()) chunks.push(chunk)
    const document = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    assert.equal(document.kind, 'ksp-deltav-campaign')
    assert.deepEqual(document.campaign, saved.catalog[0])
    await shot('backup')
    await button('Cancel').tap()
    assert.deepEqual(await state(),saved)
    await button('Remove plan').tap()
    await page.locator('[data-remove]').tap()
    await expect(button('Add plan')).toBeVisible()
    const now = await state()
    assert.equal(now.publications,2)
    assert.equal(now.plans,saved.plans)
    assert.ok(!now.catalog[0].missions[0].snapshot)
    assert.deepEqual(now.catalog[0].missions[0].events,saved.catalog[0].missions[0].events)
  })
} finally { await browser.close() }
console.log(ran - failures, 'of', ran, 'passed')
if (!ran || failures) process.exitCode = 1
