// Verify the portable document in memory, without a server or file: navigation.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

assert(process.argv[2], 'Usage: node check-cursor.mjs /tmp/PR18C-cursor.html')
const html = await readFile(process.argv[2], 'utf8')
const assets = new URL('../../assets/context-menu-review/cursor/', import.meta.url)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })

async function check(width, height, touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, offline: true, hasTouch: touch, isMobile: touch })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('request', request => { if (!request.url().startsWith('data:')) errors.push(request.url()) })
  await page.setContent(html)

  const scenario = page.getByRole('combobox', { name: 'Scenario' })
  const radio = name => page.getByRole('radio', { name, exact: true })
  const choose = name => touch ? radio(name).tap() : radio(name).click()
  const original = page.getByRole('region', { name: 'Original placement' })
  const cursor = page.getByRole('region', { name: 'Cursor placement' })
  const offset = pane => pane.evaluate(el => [el.scrollLeft, el.scrollTop])
  const fits = async () => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert(await page.getByRole('region').evaluateAll(panes => panes.every(el =>
      el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)))
  }
  await expect(scenario).toHaveValue('mission')
  await expect(radio('Cursor')).toBeChecked()
  await expect(radio('Fit')).toBeChecked()
  await expect(cursor).toBeVisible()
  await expect(original).toBeHidden()
  await fits()
  await choose('Side by side')
  for (const id of ['mission', 'path', 'system', 'laptop-mission', 'laptop-path', 'laptop-system']) {
    await scenario.selectOption(id)
    const size = id.startsWith('laptop-') ? [1280, 720] : [1440, 900]
    for (const [variant, pane] of [['original', original], ['cursor', cursor]]) {
      const name = id + '-' + variant + '.png'
      const url = 'data:image/png;base64,' + (await readFile(new URL(name, assets))).toString('base64')
      const decoded = await pane.getByRole('img').evaluate(async (img, expected) => {
        await img.decode()
        return [img.naturalWidth, img.naturalHeight, img.src === expected, Boolean(img.alt)]
      }, url)
      assert.deepEqual(decoded, [...size, true, true], name)
    }
    const left = await original.getByRole('img').boundingBox()
    const right = await cursor.getByRole('img').boundingBox()
    assert(left.x + left.width <= right.x && left.y === right.y)
    assert(left.width === right.width && left.height === right.height)
    await fits()
  }
  await scenario.selectOption('mission')
  await choose('Original')
  const fit = await original.getByRole('img').boundingBox()
  if (touch) await choose('Cursor')
  else await page.keyboard.press('ArrowRight')
  await expect(radio('Cursor')).toBeChecked()
  assert.deepEqual(await cursor.getByRole('img').boundingBox(), fit)
  await choose('1:1')
  const actual = await cursor.getByRole('img').boundingBox()
  assert.deepEqual([actual.width, actual.height], [1440, 900])
  await cursor.evaluate(el => el.scrollTo(20, 50))
  await choose('Original')
  assert.deepEqual(await offset(original), [20, 50])
  await choose('Side by side')
  await original.evaluate(el => el.scrollTo(80, 60))
  await expect.poll(() => offset(cursor)).toEqual([80, 60])
  await cursor.evaluate(el => el.scrollTo(120, 40))
  await expect.poll(() => offset(original)).toEqual([120, 40])
  await choose('Fit')
  await fits()
  await expect(page.getByRole('alert')).toHaveCount(0)
  assert.deepEqual(errors, [])
  await page.close()
  console.log(width, '×', height, 'verified all 12 captures, placement, scale and linked scrolling offline')
}

try {
  await check(1440, 900)
  await check(1280, 720)
  await check(320, 568, true)
} finally {
  await browser.close()
}
