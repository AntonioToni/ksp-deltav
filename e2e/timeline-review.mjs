// Run with Node 24 against a local production build. Uses temporary browser profiles.
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { chromium } from '@playwright/test'
import { returningPlayerState } from './fixtures/returningPlayer.ts'
import { button, career, field, manual, restore } from './fixtures/timeline.ts'
import { buildCampaignFixture } from './fixtures/campaignBundle.ts'

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
const baseURL = 'http://127.0.0.1:4218'
const output = process.env.REVIEW_OUTPUT
const errors = []
const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
const viewport = (width, height) => ({ width, height })
async function pageAt(width = 1280, height = 720, scale = 1) {
  const context = await browser.newContext({ baseURL, viewport: viewport(width, height), deviceScaleFactor: scale, hasTouch: width < 1000 })
  context.setDefaultTimeout(10000)
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('/timeline')
  await button(page, 'New campaign').waitFor()
  return page
}
async function load(page, data) {
  await restore(page, data)
  await manual(page, '0', data.system.calendar === 'earth')
  await page.locator('.cue').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(frames)
}

async function performanceRun(size) {
  const page = await pageAt()
  const data = career(size)
  await load(page, data)
  const id = data.missions[0].events[1].id
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics
    .filter(m => ['LayoutDuration', 'RecalcStyleDuration', 'ScriptDuration'].includes(m.name)).map(m => [m.name, m.value]))
  const before = await metrics()
  const samples = await page.evaluate(async id => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
    const $ = selector => document.querySelector(selector)
    async function time(selector, verify) {
      await new Promise(resolve => requestIdleCallback(resolve))
      const target = $(selector)
      const start = performance.now()
      target.click()
      await frame()
      await frame()
      const elapsed = Math.round(performance.now() - start)
      if (!verify()) throw Error('Wrong outcome ' + selector)
      return elapsed
    }
    const selection = [], agenda = [], timeline = [], gaps = []
    for (let i = 0; i < 8; i++) {
      selection.push(await time('[data-marker="' + id + '"]', () => $('.detail h2')?.textContent === 'Course correction'))
      $('[aria-label="Close event details"]').click()
      await frame()
      await frame()
      if ($('.detail h2')) throw Error('Inspector still open')
    }
    for (let i = 0; i < 8; i++) {
      agenda.push(await time('[data-mode=Agenda]', () => $('.priority .queue') && $('[data-mode=Agenda][aria-pressed=true]')))
      timeline.push(await time('[data-mode=Timeline]', () => $('.wide-chart .gantt') && $('[data-mode=Timeline][aria-pressed=true]')))
    }
    const track = $('.plot-row .track')
    const from = $('.gantt').dataset.start
    const box = track.getBoundingClientRect()
    const point = (type, x) => track.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true,
      pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: box.left + x, clientY: box.top + 20 }))
    point('pointerdown', 480)
    let last = await frame()
    for (let i = 1; i <= 30; i++) {
      point('pointermove', 480 - i * 6)
      const now = await frame()
      gaps.push(Math.round(now - last))
      last = now
    }
    point('pointerup', 300)
    await frame()
    if (from === $('.gantt').dataset.start) throw Error('Pan did not move')
    const zoom = []
    for (const label of ['Zoom in', 'Zoom out', 'Next window', 'Previous window']) {
      const range = $('.range').textContent
      zoom.push(await time('[aria-label="' + label + '"]', () => $('.range').textContent !== range))
    }
    return { selection, agenda, timeline, gaps, zoom, nodes: document.querySelectorAll('.tl *').length }
  }, id)
  const after = await metrics()
  const cpuMs = Object.fromEntries(Object.keys(after).map(name => [name, Math.round(1000 * (after[name] - before[name]))]))
  console.log(size, JSON.stringify({ ...samples, cpuMs }))
  await page.context().close()
}

try {
  console.log(browser.version())
  const runs = process.argv.slice(2)
  if (runs.includes('perf')) for (const n of [18, 500, 2000]) await performanceRun(n)
  if (runs.includes('gallery')) await gallery()
  if (runs.includes('analysis')) await scheduling()
  if (runs.includes('storage')) await storage()
  assert.deepEqual(errors, [])
} finally { await browser.close() }

async function fixture(page, code) {
  await page.route('**/__timeline-test', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto('/__timeline-test')
  await page.addScriptTag({ content: code })
}

async function gallery() {
  assert(output, 'Use a fresh REVIEW_OUTPUT directory outside the checkout.')
  await mkdir(output)
  async function capture(page, name) {
    await page.mouse.move(0, 0)
    await page.evaluate(frames)
    const result = await page.evaluate(() => {
      const $ = sel => document.querySelector(sel)
      const rect = el => el.getBoundingClientRect()
      const queue = $('.queue')
      const ruler = $('.ruler .track')
      const heading = $('.section-title')
      const top = Math.max(queue ? rect(queue).top : 0, heading ? rect(heading).bottom : 0)
      const rows = queue?.clientWidth ? [...queue.querySelectorAll('.event')].filter(row =>
        rect(row).y >= top - 0.1 && rect(row).bottom <= Math.min(rect(queue).bottom, rect($('.body')).bottom) + 0.1) : null
      const plot = ruler && [rect(ruler).width, rect($('.lane-scroll')).bottom - rect(ruler).bottom].map(Math.round)
      const overflow = [...document.querySelectorAll('html,body,main,.tl,.body,.workbar,.queue,.lane-scroll,[data-results-scroll],.commands,nav,.event,.cue,.rail-head,.lower-head,.switch,.chart-tools')]
        .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => [el.className, el.scrollWidth - el.clientWidth])
      return { rows: rows?.length, queue: queue && Math.round(rect(queue).width), plot, overflow }
    })
    console.log(name, JSON.stringify(result))
    await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled' })
    assert.deepEqual(result.overflow, [])
    return result
  }
  const home = await browser.newPage({ baseURL, storageState: returningPlayerState(baseURL) })
  await home.goto('/')
  await home.locator('[data-map-viewport]').waitFor()
  const resources = await home.evaluate(() => performance.getEntriesByType('resource')
    .filter(r => /\.js$/.test(r.name)).map(r => [r.name.split('/').pop(), r.decodedBodySize]))
  console.log('Initial Mission JS', JSON.stringify(resources))
  assert(!resources.some(([file]) => /timeline|campaign|krpc/i.test(file)))
  await home.close()
  const page = await pageAt()
  const data = career()
  await capture(page, 'empty')
  await button(page, 'New campaign').click()
  await field(page, 'Campaign name').fill('Kerbalism career')
  await capture(page, 'new')
  await button(page, 'Cancel').click()
  await restore(page, data, false)
  await button(page, 'Confirm restore').waitFor()
  await capture(page, 'restore')
  await button(page, 'Confirm restore').click()
  await manual(page)
  for (const [width, height] of [[1280,720],[1440,900],[1920,1080],[2560,1440]]) {
    await page.setViewportSize(viewport(width, height))
    const chart = await capture(page, 'timeline-' + width)
    assert(chart.plot?.[0] > 0)
    await button(page, 'Agenda').click()
    const agenda = await capture(page, 'agenda-' + width)
    assert.equal(agenda.queue, 312)
    await button(page, 'Timeline').click()
  }
  await page.setViewportSize(viewport(1280, 720))
  await button(page, 'Collapse mission rail').click()
  await button(page, 'Maximize chart').click()
  await capture(page, 'maximized')
  await page.keyboard.press('Escape')
  await button(page, 'Restore mission rail').click()
  await page.setViewportSize(viewport(1440, 900))
  await page.locator('.cue').click()
  await capture(page, 'direct')
  await button(page, 'Inspect Relay release').click()
  await manual(page, '2')
  await button(page, 'Edit event').click()
  await field(page, 'Time').fill('03:05')
  await page.locator('.preview').getByText(/1 min prep overlap/).waitFor()
  await capture(page, 'prep')
  await field(page, 'Time').fill('03:06')
  await capture(page, 'clear')
  const other = await page.context().newPage()
  await other.goto('/timeline')
  await other.locator('.entry button').first().click()
  await button(other, 'Agenda').click()
  await other.locator('.queue .event').filter({ hasText: 'Relay release' }).click()
  await button(other, 'Edit event').click()
  await field(other, 'Time').fill('03:09')
  await button(other, 'Save').click()
  await page.locator('.stale').waitFor()
  await capture(page, 'stale')
  await other.close()
  await page.context().close()
  const phone = await pageAt(390, 844)
  await load(phone, career())
  const firstView = await capture(phone, 'phone-agenda')
  assert(firstView.rows >= 5)
  assert.equal(firstView.plot, null)
  await phone.locator('.cue').tap()
  await button(phone, 'Expand event details').tap()
  await capture(phone, 'phone-review')
  await button(phone, 'Inspect Relay release').tap()
  await button(phone, 'Edit event').tap()
  await capture(phone, 'phone-editor')
  await phone.setViewportSize(viewport(390, 460))
  await field(phone, 'Minutes').focus()
  await capture(phone, 'keyboard')
  for (const name of ['Save', 'Cancel']) {
    const box = await button(phone, name).boundingBox()
    assert(box && box.height >= 44 && box.y + box.height <= 460)
  }
  await button(phone, 'Cancel').tap()
  await button(phone, 'Close event details').tap()
  await phone.setViewportSize(viewport(390, 844))
  await button(phone, 'Timeline').tap()
  await capture(phone, 'phone-timeline')
  await button(phone, 'Checklist (3)').tap()
  await capture(phone, 'checklist')
  await button(phone, 'Agenda').tap()
  for (const [name, w, h] of [['narrow',320,568],['landscape',844,390],['short',568,320],['tablet',768,1024]]) {
    await phone.setViewportSize(viewport(w,h))
    await phone.locator('.queue').evaluate(el => { el.scrollTop = 0 })
    await capture(phone, name)
    const last = phone.locator('.event').last()
    await last.scrollIntoViewIfNeeded()
    assert(await last.evaluate(el => {
      const row = el.getBoundingClientRect()
      const queue = el.closest('.queue').getBoundingClientRect()
      return row.bottom <= queue.bottom + 1 && row.top >= queue.top - 1
    }))
  }
  await phone.context().close()
  const zoom = await pageAt(720,450,2)
  await load(zoom, career())
  await capture(zoom, 'zoom')
  await zoom.context().close()
  const code = await buildCampaignFixture()
  for (const pack of ['opm-kcalbeloh', 'rss']) {
    const p = await pageAt(1440,900)
    await fixture(p, code)
    const system = await p.evaluate(async pack => {
      const { campaigns, ok } = window.campaignFixture
      const record = ok(await campaigns.create('Template', pack))
      ok(await campaigns.delete(record))
      return record.campaign.system
    }, pack)
    await p.goto('/timeline')
    await load(p, career(pack === 'rss' ? 18 : 500, 'spread', system))
    if (pack === 'rss') await p.locator('.cue').click()
    else await p.locator('.lane-scroll').evaluate(el => { el.scrollTop = 320 })
    await capture(p, pack === 'rss' ? 'earth' : 'dense')
    await p.context().close()
  }
}

async function scheduling() {
  const built = await build({ configFile: false, logLevel: 'silent', build: { write: false, lib: {
    entry: fileURLToPath(new URL('../src/timeline/schedule.ts', import.meta.url)), name: 'Schedule', formats: ['iife'],
  } } })
  const page = await pageAt()
  await fixture(page, (Array.isArray(built) ? built[0] : built).output[0].code)
  for (const [size, shape] of [[18, 'spread'], [500, 'spread'], [2000, 'spread'], [2000, 'uniform'], [2000, 'burst']]) {
    const data = career(size, shape)
    const result = await page.evaluate(data => {
      const items = data.missions.flatMap(m => m.events.map(e => ({ ...e, missionId: m.id })))
      let pairs, partners
      const timings = []
      for (let i = 0; i < 8; i++) {
        const start = performance.now()
        let analysis
        for (let j = 0; j < 20; j++) analysis = window.Schedule.analyze(items, 0)
        timings.push((performance.now() - start) / 20)
        pairs = items.reduce((n, item) => n + analysis.summary(item.id).count, 0) / 2
        partners = analysis.partners(items[1].id).length
      }
      return { pairs, partners, timings }
    }, data)
    if (shape === 'burst') assert.equal(result.pairs, 1999000)
    console.log(size, shape, JSON.stringify(result))
  }
  await page.context().close()
}

// Use real API writes, deletes and broadcast hints on a disposable origin.
// Time only the operations under discussion. Even creation of tombstones is outside the samples.
async function storage() {
  const code = await buildCampaignFixture()
  for (const live of [10, 50, 100]) {
    const p = await pageAt()
    await fixture(p, code)
    const result = await p.evaluate(async live => {
      const { campaigns, ok, observeCampaigns } = window.campaignFixture
      const create = async () => ok(await campaigns.create('Storage sample', 'stock'))
      let record = await create()
      for (let i = 1; i < live; i++) await create()
      const rows = []
      let removed = 0
      for (const deleted of [0, live, live * 5]) {
        for (; removed < deleted; removed++) ok(await campaigns.delete(await create()))
        const sample = { live, deleted }
        const now = () => performance.now()
        async function measure(key, action) {
          const start = now()
          const value = ok(await action())
          sample[key] = now() - start
          return value
        }
        for (const key of ['initial', 'repeat']) {
          const list = await measure(key, () => campaigns.list())
          if (list.length !== live || list.some(e => e.status === 'error')) throw Error('List mismatch')
        }
        const loaded = await measure('load', () => campaigns.load(record.campaign.id))
        const start = now()
        let change
        for (let i = 0; i < 1000; i++) {
          const draft = structuredClone({ kind: 'rename', title: loaded.campaign.name })
          draft.title = 'Changed ' + deleted
          change = { type: 'rename', name: draft.title }
        }
        sample.edit = (now() - start) / 1000
        let stop
        const refreshed = new Promise((resolve, reject) => {
          stop = observeCampaigns(() => {
            stop()
            measure('refresh', () => campaigns.load(loaded.campaign.id)).then(resolve, reject)
          })
        })
        record = await measure('save', () => campaigns.update(loaded, change))
        if ((await refreshed).token !== record.token) throw Error('Stale refresh')
        rows.push(sample)
      }
      return rows
    }, live)
    console.log('storage', JSON.stringify(result))
    await p.context().close()
  }
}
