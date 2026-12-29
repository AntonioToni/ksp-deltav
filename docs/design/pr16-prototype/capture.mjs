// Run from the design checkout with the archive server on loopback. Local Chromium only.
import { expect, chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const output = process.env.REVIEW_OUTPUT
if (!output) throw Error('Set REVIEW_OUTPUT to a fresh directory')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const errors = []
const desktop = [1440, 900], phone = [390, 844]
const check = expect.configure({ timeout: 90000 })
async function run(study, work) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true, reducedMotion: 'reduce' })
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(90000)
  const route = study === 'context' ? 'signals' : 'bodies'
  await page.goto('http://127.0.0.1:4246/' + route + '?study=' + study, { waitUntil: 'domcontentloaded' })
  const button = name => page.getByRole('button', { name, exact: true })
  const search = page.getByRole('textbox', { name: 'Search bodies' })
  const heading = page.locator('.bl .identity h2:visible')
  const pick = id => page.locator('[data-body="' + id + '"]')
  async function size([width, height]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(300)
  }
  async function shot(name) {
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].filter(el => el.clientWidth).map(el => el.decode()))
    })
    await page.waitForTimeout(350)
    const overflow = await page.evaluate(() => [...document.querySelectorAll(
      'html,body,main,.bl,.bl :is(aside,article,.entry,.results,.detail,nav,.identity,.factGrid,section,dl,dd,button)'
    )].filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.outerHTML.slice(0, 110)))
    expect(overflow, name).toEqual([])
    await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
    console.log(name)
  }
  try {
    await work({ page, size, shot, button, search, heading, pick })
  } finally { await page.close() }
}

async function manager(page, button) {
  await button('Planetary system, planet packs & add-ons').click()
  await page.getByRole('menuitem', { name: 'Manage planet packs', exact: true }).click()
  return page.getByRole('dialog', { name: 'Planet packs', exact: true })
}
async function use(page, dialog, name) {
  await dialog.getByRole('button', { name: 'Use ' + name, exact: true }).click()
  const confirm = page.getByRole('alertdialog')
  await check(confirm.or(page.getByRole('button', { name: 'Planetary system, planet packs & add-ons' }))).toBeVisible()
  if (await confirm.isVisible()) await confirm.getByRole('button', { name: 'Switch system' }).click()
  await check(dialog).toBeHidden()
}

try {
  for (const study of ['a','b']) await run(study, async ({ page, size, shot, button, search, heading, pick }) => {
    await check(heading).toHaveText('Duna')
    await shot(study + '-desktop')
    if (study === 'a') {
      await size([1280,720])
      await shot('laptop')
      await size([820,1024])
      await shot('tablet')
      await size([844,390])
      await shot('landscape')
      await size([320,568])
      await shot('narrow')
    }
    await size(phone)
    await shot(study + '-phone')
    if (study === 'b') {
      await button('Browse bodies').tap()
      await search.fill('ike')
      await shot('b-find')
      await page.keyboard.press('Escape')
      await check(search).toHaveValue('')
      await page.keyboard.press('Escape')
      await check(button('Browse bodies')).toBeFocused()
      await button('Ike').tap()
      await check(heading).toHaveText('Ike')
      return
    }
    await button('Find body').tap()
    await button('Expand Kerbin').tap()
    await shot('a-tree')
    await search.fill('zzzz')
    await shot('empty')
    await search.fill('ike')
    await pick('stock:ike').tap()
    await check(heading).toHaveText('Ike')
    await shot('ike')
    await button('Results').tap()
    await check(search).toHaveValue('ike')
    await check(pick('stock:ike')).toBeFocused()
    await button('Clear query').tap()
    await check(button('Collapse Kerbin')).toBeVisible()
    await button('Close browser').tap()
    await size(desktop)
    await page.locator('.bl summary').last().press('Enter')
    await check(page.locator('.bl details[open] a').first()).toBeVisible()
    await shot('sources')
    await pick('stock:kerbol').press('Enter')
    await check(heading).toHaveText('Kerbol')
    await shot('star')
    await search.fill('vall')
    await pick('stock:vall').press('Enter')
    await page.keyboard.press('Escape')
    await check(search).toHaveValue('')
    await button('Show Vall in hierarchy').click()
    await check(pick('stock:vall')).toBeFocused()
    await search.focus()
    await size(phone)
    await check(search).toBeFocused()
    await search.fill('ike')
    await pick('stock:ike').tap()
    await page.locator('.bl article').evaluate(el => { el.scrollTop = el.scrollHeight })
    await button('Results').tap()
    await search.fill('duna')
    await pick('stock:duna').tap()
    await check(heading).toBeFocused()
    await check(page.locator('.bl article')).toHaveJSProperty('scrollTop', 0)
  })

  await run('a&example=network', async ({ page, button, search, pick, heading, shot, size }) => {
    await check(heading).toHaveText('Duna')
    await pick('stock:ike').click()
    await shot('override')
    const packs = await manager(page, button)
    await packs.getByRole('tab', { name: 'Add-ons', exact: true }).click()
    const wormholes = packs.getByRole('switch', { name: 'Wormholes', exact: true })
    await wormholes.setChecked(true)
    await use(page, packs, 'OPM + Kcalbeloh')
    await check(search).toHaveValue('')
    await search.fill('noi')
    await pick('kcalbeloh:noira').press('Enter')
    await check(heading).toHaveText('Noira')
    await shot('noira')
    await size(phone)
    await check(pick('kcalbeloh:noira')).toBeFocused()
    await pick('kcalbeloh:noira').tap()
    await button('Results').tap()
    await shot('find-moon')
    await pick('kcalbeloh:noira').tap()
    await shot('deep')
    await page.evaluate(() => { document.documentElement.style.fontSize = '125%' })
    await size([320,568])
    await shot('larger-type')
    await page.locator('.bl article').evaluate(el => { el.scrollTop = el.scrollHeight })
    await shot('larger-end')
  })

  await run('a', async ({ page, button, pick, heading, shot, size }) => {
    await check(heading).toHaveText('Duna')
    const packs = await manager(page, button)
    await packs.getByLabel('Import planet pack', { exact: true }).setInputFiles('docs/examples/custom-pack.json')
    await use(page, packs, 'Haven example system')
    await size(phone)
    await button('Find body').tap()
    await page.getByRole('textbox', { name: 'Search bodies' }).fill('peb')
    await pick('example:pebble').tap()
    await check(heading).toHaveText('Pebble')
    await shot('custom')
    await page.locator('.bl article').evaluate(el => { el.scrollTop = el.scrollHeight })
    await shot('custom-end')
  })

  await run('context', async ({ page, button, shot, size }) => {
    for (const [view, name] of [[desktop,'popover'], [phone,'sheet']]) {
      await size(view)
      if (name === 'sheet') await button('Analysis').tap()
      const map = page.getByTestId('signal-orbit-map')
      const trigger = button('Body information for Duna')
      await trigger.waitFor()
      await page.waitForTimeout(1200)
      const camera = await map.getAttribute('data-camera')
      if (name === 'sheet') await trigger.tap()
      else await trigger.press('Enter')
      await check(page.getByRole('dialog', { name: 'Duna' })).toBeVisible()
      await shot(name)
      await page.keyboard.press('Escape')
      await check(trigger).toBeFocused()
      await trigger.click()
      await button('View full body details').click()
      await check(button('Return to Signals')).toBeVisible()
      await button('Return to Signals').click()
      await check(trigger).toBeFocused()
      await trigger.press('Space')
      await check(page.getByRole('dialog', { name: 'Duna' })).toBeVisible()
      await page.mouse.click(10, 10)
      await check(trigger).toBeFocused()
      await check(map).toHaveAttribute('data-camera', camera)
    }
  })
  expect(errors).toEqual([])
} finally {
  await browser.close()
}
