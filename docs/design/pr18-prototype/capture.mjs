// Run from the checkout against install.py's disposable archive. No product test entry.
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'

const output = process.env.REVIEW_OUTPUT
assert(output, 'Choose a fresh REVIEW_OUTPUT directory outside the repository.')
await mkdir(output)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
const errors = []
const sizes = {
  desktop: [1440, 900], laptop: [1280, 720], tablet: [768, 1024], phone: [390, 844],
  narrow: [320, 568], landscape: [844, 390], zoom: [720, 450], keyboard: [390, 460],
}
const viewport = ([width, height]) => ({ width, height })

async function exercise(study, touch, scale = 1, examples = false) {
  const page = await browser.newPage({ hasTouch: touch, reducedMotion: 'reduce', deviceScaleFactor: scale })
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', request => {
    if (!request.url().startsWith('http://127.0.0.1:4248/') && !request.url().startsWith('data:')) errors.push(request.url())
  })
  await page.addInitScript(() => {
    // Observe and forward calls. Never supply stored records to the studies.
    for (const [target, method] of [[IDBFactory.prototype, 'open'], [Storage.prototype, 'getItem'], [Storage.prototype, 'setItem']]) {
      const original = target[method]
      target[method] = function (...args) {
        if (method === 'open' || String(args[0]).includes('ksp-deltav')) console.error('Unexpected storage access', method)
        return original.apply(this, args)
      }
    }
  })
  const $ = selector => page.locator(selector)
  const button = name => page.getByRole('button', { name, exact: true })
  const field = name => page.getByLabel(name, { exact: true })
  const mode = name => $('[data-mode=' + name + ']')
  const row = id => $('[data-event=' + id + ']')
  const marker = id => $('.gantt:not(.closeup) [data-marker=' + id + ']')
  const tab = () => page.keyboard.press('Tab')
  const esc = () => page.keyboard.press('Escape')
  const press = async target => {
    const b = typeof target === 'string' ? button(target) : target
    if (touch) await b.tap()
    else await b.click()
  }
  async function ready() {
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map(img => img.decode()))
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    })
  }
  async function size(key) {
    await page.setViewportSize(viewport(sizes[key]))
    await ready()
  }
  async function start(key, params = '') {
    await page.setViewportSize(viewport(sizes[key]))
    await page.goto('http://127.0.0.1:4248/timeline?study=' + study + '&' + params)
    await $('.campaign').waitFor()
    await ready()
  }
  async function check() {
    await ready()
    const issues = await page.evaluate(() => {
      const bad = []
      for (const n of document.querySelectorAll('html,body,main,.tl,.body,.workbar,.queue,.lane-scroll,[data-results-scroll],.commands,nav,.event,.spot')) {
        if (n.clientWidth && n.scrollWidth > n.clientWidth + 1) bad.push(n.className || n.tagName)
      }
      if (document.documentElement.scrollHeight > innerHeight + 1) bad.push('page scroll')
      return bad
    })
    assert.deepEqual(issues, [])
    assert.deepEqual(errors, [])
  }
  async function capture(name) {
    await page.mouse.move(0, 0)
    await check()
    await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
    console.log(name)
  }
  async function measure(key) {
    const counts = await page.evaluate(() => {
      const box = el => el.getBoundingClientRect()
      const queue = document.querySelector('.queue')
      const top = box(queue.querySelector('.section-title')).bottom
      const end = Math.min(box(queue).bottom, box(document.querySelector('.body')).bottom)
      const rows = [...queue.querySelectorAll('.event-line')].filter(el => box(el).top >= top - 0.1 && box(el).bottom <= end + 0.1)
      const track = document.querySelector('.gantt:not(.closeup) .ruler .track')
      const ruler = track && box(track)
      const chart = ruler && [ruler.width, Math.min(box(track.closest('.lane-scroll')).bottom, end) - ruler.bottom].map(Math.round)
      return { completeRows: rows.length, chart }
    })
    console.log(study, key, counts)
  }
  async function prep() {
    await press('Manual reference time')
    const minutes = field('Preparation before each action (minutes)')
    await minutes.fill('-1')
    await press('Apply')
    await expect(page.getByRole('alert')).toContainText('zero or more')
    await minutes.fill('2')
    await press('Apply')
    await expect($('.buffer')).toHaveText('Prep 2 min')
  }
  async function edit(t, message) {
    await press('Edit event')
    await field('Time').fill(t)
    await expect($('.preview')).toContainText(message)
  }
  async function fitsInput() {
    await ready()
    const box = await page.locator(':focus').boundingBox()
    const actions = await $('.commands').boundingBox()
    const top = (await $('[data-results-scroll]').boundingBox()).y
    assert(box.y >= top - 1 && box.y + box.height <= actions.y + 1, JSON.stringify({ box, actions, top }))
    for (const action of ['Cancel', 'Save']) await expect(button(action)).toBeInViewport({ ratio: 0.99 })
  }
  async function filters() {
    await press('Filters')
    await page.getByRole('combobox', { name: 'Mission' }).selectOption('duna')
    await page.getByRole('combobox', { name: 'Status' }).selectOption('planned')
    await field('Interventions only').check()
    await press('Apply')
    await expect($('.filters')).toContainText('Duna Expedition · planned · Interventions')
    await expect(row('release')).toHaveCount(0)
    await press(row('correction'))
    await expect($('.detail')).toContainText('Hidden by your filters')
    await press('Reveal hidden event')
    await expect($('.detail h2')).toHaveText('Relay release')
    await expect($('.filters')).toHaveCount(0)
    await press('Close event details')
    await expect(row('correction')).toBeFocused()
  }
  try {
    if (examples) {
      await start('phone', 'case=checklist')
      await capture('checklist')
      await start('phone', 'case=empty')
      await capture('empty')
      await start('phone', 'case=unset')
      await capture('unset')
      await press('Filters')
      await page.getByRole('combobox', { name: 'Mission' }).selectOption('minmus')
      await page.getByRole('combobox', { name: 'Status' }).selectOption('completed')
      await press('Apply')
      await expect($('.empty')).toContainText('No matches')
      await capture('filtered-empty')
      await press($('.filters button'))
      await expect(row('correction')).toBeVisible()
      await start('desktop', 'case=rss')
      await expect($('.clock')).toContainText('1950 D365 · 23:50')
      await press(row('correction'))
      await expect($('.detail')).toContainText('1951 D1 · 00:00')
      await capture('earth')
      await start('desktop', 'case=stale')
      await press(row('release'))
      await edit('03:06', 'No overlap')
      await expect(button('Save')).toBeDisabled()
      await $('.stale').scrollIntoViewIfNeeded()
      await capture('stale')
      await press('Reapply my draft')
      await expect(button('Save')).toBeEnabled()
      await press('Save')
      await expect(row('release')).toContainText('03:06')
      await start('laptop', 'case=dense')
      await press(mode('Lanes'))
      await ready()
      await $('.lane-scroll').evaluate(el => { el.scrollTop = el.children[6].getBoundingClientRect().top - el.getBoundingClientRect().top - 44 })
      await ready()
      await capture('dense')
      const scroll = await $('.lane-scroll').evaluate(el => el.scrollTop)
      assert(scroll > 0)
      await press(mode('Agenda'))
      await press(mode('Lanes'))
      await ready()
      assert.equal(await $('.lane-scroll').evaluate(el => el.scrollTop), scroll)
      await $('.lane-scroll').evaluate(el => { el.scrollTop = 0 })
      const timings = await page.evaluate(async () => {
        const frames = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
        const samples = []
        for (let i = 0; i < 6; i++) {
          const marker = document.querySelector('[data-marker=correction]')
          const t = performance.now()
          marker.click()
          await frames()
          samples.push(Math.round(performance.now() - t))
          if (document.querySelector('.detail h2')?.textContent !== 'Course correction') throw Error('Wrong selection')
          document.querySelector('[aria-label="Close event details"]').click()
          await frames()
        }
        return samples
      })
      console.log('Dense lanes, first then five repeats, ms', timings)
      await check()
      return
    }
    if (scale === 2) {
      await start('zoom')
      await capture(study + '-zoom')
      await press(row('correction'))
      await press('Edit event')
      await check()
      return
    }
    if (touch) {
      await start('phone')
      await capture(study + '-phone')
      await measure('phone')
      await prep()
      await press(row('correction'))
      await press('Inspect Relay release')
      await edit('03:05', '1 min prep overlap')
      await press('Expand event details')
      await capture(study + '-editor')
      await size('keyboard')
      await field('Time').focus()
      await fitsInput()
      await tab()
      await expect(field('Duration (seconds)')).toBeFocused()
      await fitsInput()
      if (study === 'b') await capture('keyboard')
      await press('Cancel')
      await expect($('.detail')).toContainText('03:03')
      await size('phone')
      await edit('03:06', 'No overlap')
      await press('Save')
      await expect(row('correction')).toBeFocused()
      await expect(row('release')).toContainText('03:06')
      await press($('.notice'))
      await press($('.campaign'))
      await Promise.all([page.waitForEvent('load'), press('Reset example')])
      await expect(row('release')).toContainText('03:03')
      await filters()
      for (const key of ['tablet', 'narrow', 'landscape']) {
        await start(key)
        await check()
        if (study === 'b' || key === 'narrow') await capture(study + '-' + key)
        await press(row('correction'))
        await press('Edit event')
        await check()
        await expect(field('Event title')).toBeFocused()
        await tab()
        await expect(button('Remove start')).toBeFocused()
        for (const label of ['Year', 'Day', 'Time', 'Duration (seconds)']) {
          await tab()
          await expect(field(label)).toBeFocused()
          await fitsInput()
        }
        await esc()
        await esc()
        await expect(row('correction')).toBeFocused()
        await press(mode('Lanes'))
        await check()
        await expect(marker('correction')).toBeInViewport()
      }
      return
    }
    await start('desktop', 'probe')
    await expect($('.frame')).toHaveAttribute('data-probes', '24')
    await capture(study + '-desktop')
    await size('laptop')
    await measure('laptop')
    await capture(study + '-laptop')
    await size('desktop')
    const origin = study === 'a' ? marker('release') : $('[data-partner=release]')
    await origin.focus()
    await page.keyboard.press('Enter')
    await expect(button('Close event details')).toBeFocused()
    await expect($('.detail')).toContainText('03:03–03:04 with Course correction')
    await capture(study + '-conflict')
    await esc()
    await expect(origin).toBeFocused()
    await prep()
    await press(row('release'))
    await edit('03:05', '1 min prep overlap')
    await expect(row('release')).toContainText('03:05')
    await expect(marker('release')).toHaveAttribute('title', /03:05/)
    await press('Cancel')
    await expect(row('release')).toContainText('03:03')
    await edit('03:06', 'No overlap')
    if (study === 'b') await capture('clear')
    await press('Save')
    await expect(row('release')).toHaveAttribute('aria-pressed', 'true')
    await expect(row('release')).toContainText('03:06')
    await expect(marker('release')).toHaveAttribute('title', /03:06/)
    await press($('.notice'))
    await press(mode('Lanes'))
    await press('Next window')
    await press('Return to manual time')
    await press($('.ruler button[title="Inspect Y1 D42 03:00"]'))
    const anchor = await $('.inspect-line').first().boundingBox()
    await press('Zoom in')
    await ready()
    assert(Math.abs((await $('.inspect-line').first().boundingBox()).x - anchor.x) < 1)
    await press('Zoom out')
    await press('Fit Duna Expedition')
    await expect(field('Time range')).toHaveValue('9201600')
    await press('Return to manual time')
    await expect($('.range')).not.toContainText('Outside calendar')
    await press(marker('correction'))
    await expect(page.getByRole('dialog')).toHaveAccessibleName('Events in this group')
    if (study === 'a') await capture('year-group')
    await press('03:00 · Course correction')
    await expect($('.detail h2')).toHaveText('Course correction')
    await esc()
    await field('Time range').selectOption('2700')
    await press('Return to manual time')
    await press(marker('correction'))
    await press(mode('Agenda'))
    await expect(row('correction')).toHaveAttribute('aria-pressed', 'true')
    await press('Close event details')
    await press(mode('Checklist'))
    await press('Move down Inspect docking port')
    await expect($('.event').first()).toHaveAttribute('data-event', 'transfer')
    await press(row('undated'))
    await press('Schedule')
    await field('Time').fill('03:28:00.25')
    await field('Duration (seconds)').fill('0')
    await press('Save')
    await expect(row('undated')).toContainText('Milestone')
    await press(row('undated'))
    await press('Edit event')
    await field('Event title').fill('Inspect inner port')
    await press('Save')
    await press(row('undated'))
    await expect($('.detail')).toContainText('03:28:00.25')
    await expect($('.detail')).toContainText('Before unloading.')
    await expect($('.detail')).toContainText('Intervention')
    await press('Edit event')
    await press('Remove start')
    await press('Save')
    await expect(mode('Checklist')).toHaveAttribute('aria-pressed', 'true')
    await expect(row('undated')).toContainText('Inspect inner port')
    await press($('.notice'))
    await press(mode('Agenda'))
    await expect(row('air')).toContainText('Past due · planned')
    if (study === 'b') {
      await press(row('air'))
      await capture('overdue')
      await press('Close event details')
    }
    await expect(row('scan')).toContainText('Duration unknown')
    await press('Manual reference time')
    await field('Time').fill('06:00')
    await press('Apply')
    await expect(page.getByRole('alert')).toContainText('valid')
    await field('Time').fill('02:40')
    await press('Apply')
    await expect($('.clock')).toContainText('02:40')
    await press('Manual reference time')
    await press('Unset clock')
    await expect($('.clock')).toContainText('Set reference')
    await check()
  } finally {
    await page.close()
  }
}

try {
  console.log(browser.version())
  await exercise('b', true, 1, true)
  for (const study of ['a','b']) {
    await exercise(study, false)
    await exercise(study, true)
    await exercise(study, false, 2)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
