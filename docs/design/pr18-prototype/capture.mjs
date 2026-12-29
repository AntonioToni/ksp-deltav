// Run from the checkout against install.py's disposable archive. No product test entry.
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { measure as benchmark } from './measure.mjs'
import { chromium, expect } from '@playwright/test'

const output = process.env.REVIEW_OUTPUT
assert(output, 'Choose a fresh REVIEW_OUTPUT directory outside the repository.')
await mkdir(output)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
const errors = []
const sizes = {
  desktop: [1440, 900], wide: [1920, 1080], large: [2560, 1440], laptop: [1280, 720], tablet: [768, 1024], phone: [390, 844],
  narrow: [320, 568], landscape: [844, 390], short: [568, 320], zoom: [720, 450], keyboard: [390, 460],
}
const viewport = ([width, height]) => ({ width, height })

async function exercise(run) {
  const study = 'hybrid'
  const touch = run === 'phone'
  const scale = run === 'zoom' ? 2 : 1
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
      for (const n of document.querySelectorAll('html,body,main,.tl,.body,.workbar,.queue,.lane-scroll,[data-results-scroll],.commands,nav,.event,.cue,.rail-head,.lower-head,.switch,.chart-tools')) {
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
      const queue = document.querySelector('.queue') || document.querySelector('.upcoming')
      const heading = queue.querySelector('.section-title')
      const top = heading ? box(heading).bottom : box(queue).top
      const end = Math.min(box(queue).bottom, box(document.querySelector('.body')).bottom)
      const rows = !box(queue).width ? [] : [...queue.querySelectorAll('.event-line')].filter(el => box(el).top >= top - 0.1 && box(el).bottom <= end + 0.1)
      const track = document.querySelector('.gantt:not(.closeup) .ruler .track')
      const ruler = track && box(track)
      const chart = ruler && [ruler.width, Math.min(box(track.closest('.lane-scroll')).bottom, box(document.querySelector('.body')).bottom) - ruler.bottom].map(Math.round)
      return { completeRows: rows.length, chart, queue: Math.round(box(queue).width) }
    })
    console.log(study, key, JSON.stringify(counts))
    if (key === 'phone') assert(counts.completeRows >= 5)
    if (key.startsWith('agenda-')) assert(counts.queue >= 300 && counts.queue <= 320)
    return counts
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
    if (run === 'measure') {
      await benchmark(page)
      await check()
      return
    }
    if (run === 'examples') {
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
      for (const key of ['multiple', 'unknown', 'quiet']) {
        await start('desktop', 'case=' + key)
        await press(mode('Agenda'))
        if (key === 'quiet') {
          await expect($('.cue')).toContainText('No upcoming interventions')
          await expect($('.closeup')).toHaveCount(0)
        } else {
          await press($('.cue'))
          await expect($('.verdict')).toHaveCount(key === 'multiple' ? 2 : 1)
          if (key === 'multiple') {
            await expect(button('Inspect Relay release')).toBeVisible()
            await expect(button('Inspect Station trim burn')).toBeVisible()
          } else {
            await expect($('.verdict')).toContainText('Duration unknown')
            await expect($('.verdict')).not.toContainText('No overlap')
          }
        }
        await capture(key)
      }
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
      await press(mode('Timeline'))
      await ready()
      await $('.lane-scroll').evaluate(el => { el.scrollTop = el.children[6].getBoundingClientRect().top - el.getBoundingClientRect().top - 44 })
      await ready()
      await capture('dense')
      const scroll = await $('.lane-scroll').evaluate(el => el.scrollTop)
      assert(scroll > 0)
      await press(mode('Agenda'))
      await press(mode('Timeline'))
      await ready()
      assert.equal(await $('.lane-scroll').evaluate(el => el.scrollTop), scroll)
      await press('Maximize chart')
      await esc()
      await ready()
      assert.equal(await $('.lane-scroll').evaluate(el => el.scrollTop), scroll)
      await $('.lane-scroll').evaluate(el => { el.scrollTop = 0 })
      await press('Collapse mission rail')
      await expect(button('Fit Duna Expedition')).toBeVisible()
      await press('Restore mission rail')
      await check()
      return
    }
    if (scale === 2) {
      await start('zoom')
      await capture('zoom')
      await press(row('correction'))
      await press('Edit event')
      await check()
      return
    }
    if (touch) {
      await start('phone')
      await expect(mode('Agenda')).toHaveAttribute('aria-pressed', 'true')
      await expect($('.cue')).toHaveAttribute('aria-expanded', 'false')
      await capture('phone-agenda')
      await measure('phone')
      await press($('.cue'))
      await expect($('.detail .verdict')).toContainText('03:03–03:04')
      await press('Expand event details')
      await capture('phone-review')
      await press('Close event details')
      await expect($('.cue')).toBeFocused()
      await press(mode('Timeline'))
      await capture('phone-timeline')
      await size('desktop')
      await expect(mode('Timeline')).toHaveAttribute('aria-pressed', 'true')
      await size('landscape')
      await expect(mode('Timeline')).toHaveAttribute('aria-pressed', 'true')
      await press(mode('Agenda'))
      await size('desktop')
      await expect(mode('Agenda')).toHaveAttribute('aria-pressed', 'true')
      await size('phone')
      await prep()
      await press(row('correction'))
      await press('Inspect Relay release')
      await edit('03:05', '1 min prep overlap')
      await press('Expand event details')
      await capture('phone-editor')
      await size('keyboard')
      await field('Time').focus()
      await fitsInput()
      await tab()
      await expect(field('Duration (seconds)')).toBeFocused()
      await fitsInput()
      await capture('keyboard')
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
      await page.evaluate(() => { document.documentElement.style.fontSize = '125%' })
      await capture('enlarged')
      for (const key of ['tablet', 'narrow', 'landscape', 'short']) {
        await start(key)
        await check()
        await expect(mode('Agenda')).toHaveAttribute('aria-pressed', 'true')
        await capture(key)
        if (key === 'short') {
          await $('.queue').focus()
          for (const id of ['visit-1', 'correction', 'release']) {
            await tab()
            await expect(row(id)).toBeFocused()
            await expect(row(id)).toBeInViewport({ ratio: 0.99 })
          }
          await page.keyboard.press('Enter')
          await expect($('.detail h2')).toHaveText('Relay release')
          await esc()
          await expect(row('release')).toBeFocused()
        }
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
        await press(mode('Timeline'))
        await check()
        await expect(marker('correction')).toBeInViewport()
      }
      return
    }
    await start('desktop', 'probe')
    await expect($('.frame')).toHaveAttribute('data-probes', '24')
    await expect($('.frame')).toHaveAttribute('data-hybrid-probes', '11')
    await expect(page.getByRole('navigation', { name: 'Workspaces' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Campaign views' })).toBeVisible()
    await expect(mode('Timeline')).toHaveAttribute('aria-pressed', 'true')
    if (run === 'sizes') {
      for (const key of ['laptop', 'desktop', 'wide', 'large']) {
        const width = sizes[key][0]
        await size(key)
        await capture('timeline-' + width)
        await measure('timeline-' + width)
        await press(mode('Agenda'))
        await capture('agenda-' + width)
        await measure('agenda-' + width)
        await press(mode('Timeline'))
      }
      return
    }
    await size('laptop')
    const base = await measure('full')
    await press('Collapse upcoming events')
    await expect($('.cue')).toBeInViewport()
    await press('Collapse mission rail')
    const plot = $('.gantt:not(.closeup) .ruler .track')
    assert((await plot.boundingBox()).width > base.chart[0])
    await capture('collapsed')
    await measure('collapsed')
    await press('Maximize chart')
    await expect($('.upcoming')).toBeHidden()
    await expect(button('Zoom in')).toBeVisible()
    await capture('maximized')
    await measure('maximized')
    await esc()
    await expect(button('Maximize chart')).toBeFocused()
    await expect(button('Expand upcoming events')).toBeVisible()
    await press('Expand upcoming events')
    await press('Restore mission rail')
    await press('Widen mission rail')
    assert((await plot.boundingBox()).width < base.chart[0])
    await press('Narrow mission rail')
    await expect($('.gantt')).toHaveAttribute('data-rail', '2')
    await press('Full agenda')
    await expect(mode('Agenda')).toHaveAttribute('aria-pressed', 'true')
    await $('.queue').focus()
    await tab()
    await expect(row('visit-1')).toBeFocused()
    await tab()
    await expect(row('correction')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect($('.detail h2')).toHaveText('Course correction')
    await esc()
    await expect(row('correction')).toBeFocused()
    await press($('.cue'))
    await expect($('.right .verdict')).toContainText('03:03–03:04 with Relay release')
    await capture('agenda-review')
    await esc()
    await expect($('.cue')).toBeFocused()
    await press(mode('Timeline'))
    await size('desktop')
    const origin = marker('release')
    await origin.focus()
    await page.keyboard.press('Enter')
    await expect(button('Close event details')).toBeFocused()
    await expect($('.detail')).toContainText('03:03–03:04 with Course correction')
    await expect($('.cue')).toHaveAttribute('data-next-id', 'correction')
    await capture('timeline-review')
    await esc()
    await expect(origin).toBeFocused()
    await press($('.cue'))
    await expect($('.detail .times')).toContainText('Relay release')
    await esc()
    await expect($('.cue')).toBeFocused()
    await expect(origin).toHaveAttribute('aria-pressed', 'true')
    await prep()
    await press(row('release'))
    await edit('03:05', '1 min prep overlap')
    await expect(row('release')).toContainText('03:05')
    await expect(marker('release')).toHaveAttribute('title', /03:05/)
    await capture('prep')
    await press(mode('Checklist'))
    await expect(field('Time')).toHaveValue('03:05')
    await press(mode('Agenda'))
    await expect(row('release')).toContainText('1 min prep overlap')
    await expect($('.clock')).toContainText('02:50')
    await expect($('.buffer')).toHaveText('Prep 2 min')
    await press('Cancel')
    await expect(row('release')).toContainText('03:03')
    await edit('03:06', 'No overlap')
    await capture('clear')
    await press('Save')
    await expect(row('release')).toHaveAttribute('aria-pressed', 'true')
    await expect(row('release')).toContainText('03:06')
    await expect(marker('release')).toHaveAttribute('title', /03:06/)
    await press($('.notice'))
    await press(mode('Timeline'))
    await press('Next window')
    const moved = await $('.range').textContent()
    await press(mode('Agenda'))
    await expect($('.range')).toHaveText(moved)
    await expect($('.clock')).toContainText('02:50')
    await press(mode('Timeline'))
    await press('Return to manual time')
    await press($('.ruler button[title="Inspect Y1 D42 03:00"]'))
    const anchor = await $('.inspect-line').first().boundingBox()
    await press('Zoom in')
    await ready()
    assert(Math.abs((await $('.inspect-line').first().boundingBox()).x - anchor.x) < 1)
    await press('Zoom out')
    await field('Time range').selectOption('21600')
    await expect($('.inspection')).toContainText('03:00')
    await press('Fit Duna Expedition')
    await expect(field('Time range')).toHaveValue('9201600')
    await press('Return to manual time')
    await expect($('.range')).not.toContainText('Outside calendar')
    await press(marker('correction'))
    await expect(page.getByRole('dialog')).toHaveAccessibleName('Events in this group')
    await capture('year-group')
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
    await field('Event title').fill('Only a draft')
    await press('Cancel')
    await expect($('.detail h2')).toHaveText('Inspect docking port')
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
    await press(row('air'))
    await capture('overdue')
    await press('Close event details')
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
  const runs = process.argv.slice(2)
  for (const run of runs.length ? runs : ['sizes', 'desktop', 'phone', 'zoom', 'examples', 'measure']) {
    assert(['sizes', 'desktop', 'phone', 'zoom', 'examples', 'measure'].includes(run))
    await exercise(run)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
