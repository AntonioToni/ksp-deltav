// Local production only. Use separate synthetic browser contexts for every size.
import { strict as assert } from 'node:assert'
import { chromium, expect } from '@playwright/test'
import { returningPlayerState } from './fixtures/returningPlayer.ts'
import { seedAttached } from './fixtures/attachedPlans.ts'
import { button, manual } from './fixtures/timeline.ts'
import { showNetworkView } from './helpers/networkWorkspace.ts'
import { showSignalsView } from './helpers/signalsWorkspace.ts'

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? '/usr/bin/chromium' })
const output = process.env.REVIEW_OUTPUT
const errors = []
const frames = () => document.fonts.ready.then(() => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
const baseURL = 'http://127.0.0.1:4219'

async function inspect(width, height, zoom = false) {
  const page = await browser.newPage({ baseURL, storageState: returningPlayerState(baseURL), viewport: { width, height }, hasTouch: width < 900, reducedMotion: 'reduce' })
  page.on('pageerror', e => errors.push(e.message))
  const main = width === 1440 || width === 390 && height === 844
  const shot = async name => {
    await page.evaluate(frames)
    if (['mission', 'network', 'signals', 'timeline'].includes(name)) {
      const action = name === 'timeline' ? button(page, 'Attached plans') : entry
      await action.scrollIntoViewIfNeeded()
      const host = await action.evaluate(button => {
        const { x, y, width, height } = button.getBoundingClientRect()
        const map = document.querySelector('[aria-label="Interactive Delta-V map"]')?.getBoundingClientRect()
        return {
          hit: [8, width / 2, width - 8].every(dx => [8, height / 2, height - 8].every(dy =>
            button.contains(document.elementFromPoint(x + dx, y + dy)))),
          height: Math.round(height), map: map && [map.width, map.height],
          clipped: button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1,
          overflow: document.documentElement.scrollWidth - innerWidth,
        }
      })
      console.log(width, height, name, JSON.stringify(host))
      assert.ok(host.hit && !host.clipped && !host.overflow)
    }
    if (name === 'radio' || name === 'recovery') {
      await page.locator('.ap-body').evaluate(e => { e.scrollTop = e.scrollHeight })
    }
    if (output && main) await page.screenshot({ path: output + '/' + name + '-' + width + '.png', animations: 'disabled' })
  }
  const go = async route => {
    await page.goto(route)
    if (zoom) await page.addStyleTag({ content: 'html {font-size:125% !important}' })
  }
  const entry = button(page, 'Add to Timeline')
  const review = page.locator('.ap-review')
  const save = review.getByRole('button', { name: 'Update plan', exact: true })
  const choose = async data => {
    await review.getByLabel('Campaign', { exact: true }).selectOption(data.id)
    await review.getByLabel('Mission', { exact: true }).selectOption(data.missions[0].id)
  }
  const select = name => review.getByLabel('Plan source').selectOption({ label: name })
  const check = async label => {
    await page.evaluate(frames)
    const result = await review.evaluate(el => {
      const area = el.querySelector('.ap-body'), footer = el.querySelector('footer')
      const box = e => e.getBoundingClientRect()
      return {
        outside: Math.max(...[el, area, footer, ...el.querySelectorAll('select, .ap-error')].map(e => e.scrollWidth - e.clientWidth)),
        visible: box(footer).bottom <= innerHeight + .1 && box(area).bottom <= box(footer).top + .1,
        body: Math.round(box(area).height), footer: Math.round(box(footer).height),
      }
    })
    console.log(width, height, label, result)
    assert.ok(result.outside <= 1 && result.visible && result.body > 60)
  }

  const data = await seedAttached(page, { attached: 'mission', long: !main, wholeSeconds: true })
  await go('/')
  await button(page, 'Show breakdown').click()
  await expect(entry).toBeEnabled()
  await shot('mission')
  await go('/network-deployment')
  await showNetworkView(page, 'Deployment')
  await entry.scrollIntoViewIfNeeded()
  await shot('network')
  await entry.click()
  await choose(data)
  await select('Mun relay survey')
  await expect(save).toBeEnabled()
  await check('incremental')
  await shot('update')
  await save.click()
  await button(page, 'Stay here').click()
  await go('/signals')
  await showSignalsView(page, 'Setup')
  await expect(entry).toBeEnabled()
  await shot('signals')
  await entry.click()
  await choose(data)
  await select('Extended range')
  await expect(review.getByRole('alert')).toContainText('share radio')
  await check('conflict')
  await shot('radio')
  await select('Working plan')
  await expect(save).toBeEnabled()
  await button(page, 'Replace entire plan').click()
  await expect(review.getByLabel('Remove unselected sections')).toBeVisible()
  await review.locator('.ap-body').evaluate(e => { e.scrollTop = e.scrollHeight })
  await check('replacement')
  await shot('replace')
  await button(page, 'Cancel').click()
  await expect(save).toBeEnabled()
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.transaction.db.name.endsWith(':campaigns')) {
        IDBObjectStore.prototype.put = put
        throw new DOMException('Full', 'QuotaExceededError')
      }
      return put.apply(this, args)
    }
  })
  await save.click()
  await expect(review.getByRole('alert')).toContainText('space')
  await check('quota')
  await shot('recovery')
  await save.click()
  await expect(button(page, 'Stay here')).toBeVisible()
  await shot('success')
  await button(page, 'Stay here').click()
  await go('/timeline')
  await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
  await manual(page)
  await button(page, 'Attached plans').waitFor()
  await shot('timeline')
  const metrics = await page.evaluate(() => {
    const $ = s => document.querySelector(s), rect = e => e.getBoundingClientRect()
    const queue = $('.queue'), ruler = $('.ruler .track'), heading = $('.section-title')
    const top = Math.max(queue ? rect(queue).top : 0, heading ? rect(heading).bottom : 0)
    return {
      rows: queue && [...queue.querySelectorAll('.event')].filter(row =>
        rect(row).y >= top - .1 && rect(row).bottom <= Math.min(rect(queue).bottom, rect($('.body')).bottom) + .1).length,
      plot: ruler && [rect(ruler).width, rect($('.lane-scroll')).bottom - rect(ruler).bottom],
    }
  })
  console.log(width, height, 'Timeline', metrics)
  if (main && width === 390) {
    assert.ok(metrics.rows >= 6)
    await button(page, 'Timeline').click()
    await page.locator('.ruler .track').waitFor()
    await page.evaluate(frames)
    const chart = await page.locator('.gantt').boundingBox()
    console.log('Compact chart', chart)
    assert.equal(chart.width, width)
  }
  if (width === 1280) assert.ok(metrics.plot[0] >= 1023 && metrics.plot[1] >= 269)
  await page.close()
  if (!main) return
  const full = await browser.newPage({ baseURL, storageState: returningPlayerState(baseURL), viewport: { width, height }, hasTouch: width < 900 })
  const campaign = await seedAttached(full, { full: true })
  await full.goto('/')
  await button(full, 'Show breakdown').click()
  await button(full, 'Add to Timeline').click()
  await full.locator('.ap-review').getByLabel('Campaign', { exact: true }).selectOption(campaign.id)
  await full.locator('.ap-review').getByLabel('Mission', { exact: true }).selectOption(campaign.missions[0].id)
  await expect(full.locator('.ap-error')).toContainText('eight')
  await full.locator('.ap-body').evaluate(e => { e.scrollTop = e.scrollHeight })
  if (output) await full.screenshot({ path: output + '/capacity-' + width + '.png', animations: 'disabled' })
  await full.close()
}

try {
  for (const [w, h, large] of [[390,844],[1440,900],[1280,720],[320,568],[667,375],[390,462,true]]) {
    await inspect(w, h, large)
  }
  assert.deepEqual(errors, [])
} finally { await browser.close() }
